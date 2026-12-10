"""Build the reusable Microsoft Xiaoxiao move vocabulary. This script accepts no positions or user input."""
import asyncio, hashlib, json, subprocess, tempfile
from array import array
from pathlib import Path
import edge_tts

ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/"public/voice"
VOICE="zh-CN-XiaoxiaoNeural"
RATE="+9%"
HZ=24000
NUMBERS="零一二三四五六七八"
VOCAB={
    "recommend":"推荐走法。","reply":"对手可能应对。","continue":"随后可以。",
    "to":"走到。","capture":"吃到。","from":"从。","ep":"吃过路兵。",
    "short":"王翼短易位。","long":"后翼长易位。","check":"将军。","mate":"将杀。",
    "promote":"升变为。","white":"白方。","black":"黑方。",
    **{"piece-"+p:t+"。" for p,t in zip("pnbrqk","兵马象车后王")},
    **{f+str(r):f.upper()+" "+NUMBERS[r]+"。" for f in "abcdefgh" for r in range(1,9)}
}

async def main():
    temp=Path(tempfile.gettempdir())/"atelier-xiaoxiao-notation-v1"
    temp.mkdir(exist_ok=True); OUT.mkdir(parents=True,exist_ok=True)
    limit=asyncio.Semaphore(3)
    async def read(token,text):
        file=temp/(token+".mp3");pending=file.with_suffix(".pending")
        async with limit:
            if not file.exists():
                for attempt in range(3):
                    try:
                        await edge_tts.Communicate(text,VOICE,rate=RATE,pitch="+0Hz",connect_timeout=15,receive_timeout=40).save(str(pending))
                        if pending.stat().st_size<480:raise ValueError("missing voice "+token)
                        pending.replace(file);break
                    except Exception:
                        pending.unlink(missing_ok=True)
                        if attempt==2:raise
                        await asyncio.sleep(attempt+1)
            pcm=await asyncio.to_thread(subprocess.check_output,["ffmpeg","-v","error","-i",str(file),"-ac","1","-ar",str(HZ),"-f","s16le","-"])
            samples=array("h");samples.frombytes(pcm)
            voiced=[i for i,s in enumerate(samples) if abs(s)>65]
            if not voiced:raise ValueError("silent token "+token)
            take=samples[max(0,voiced[0]-600):min(len(samples),voiced[-1]+1300)]
            return token,take
    rows=await asyncio.gather(*(read(k,v) for k,v in VOCAB.items()))
    bank=array("h");tokens={}
    for token,clip in rows:
        tokens[token]=[round(len(bank)/HZ,6),round(len(clip)/HZ,6)]
        bank.extend(clip);bank.extend([0]*1200)
    data=bank.tobytes()
    filename="notation-"+hashlib.sha256(data).hexdigest()[:12]+".mp3"
    subprocess.run(["ffmpeg","-v","error","-y","-f","s16le","-ar",str(HZ),"-ac","1","-i","pipe:0","-c:a","libmp3lame","-b:a","64k",str(OUT/filename)],input=data,check=True)
    index={"voice":VOICE,"file":filename,"bytes":(OUT/filename).stat().st_size,"tokens":tokens}
    (OUT/"notation.json").write_text(json.dumps(index,ensure_ascii=False,indent=2)+"\n",encoding="utf8")
    print(f"{len(rows)} tokens, {len(bank)/HZ:.1f}s, {index['bytes']} bytes")
if __name__=="__main__":asyncio.run(main())
