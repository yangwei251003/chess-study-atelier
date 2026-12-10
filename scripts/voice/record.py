"""Render the studio's own teaching copy with Microsoft Xiaoxiao; run from any directory.

Install edge-tts (7.x), and place ffmpeg and ffprobe on PATH.
python scripts/voice/record.py [corpus.json]
The corpus is an array of {id, text, spoken?}. Existing takes are content-addressed.
"""
import asyncio
import hashlib
import json
import math
import re
import subprocess
import sys
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "public/voice"
VOICE = "zh-CN-XiaoxiaoNeural"
RATE = "+9%"


def check_recording(file):
    info = subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
        "stream=codec_name,sample_rate:format=duration", "-of", "json", str(file)
    ])
    data = json.loads(info)
    if data["streams"][0]["codec_name"] != "mp3":
        raise ValueError(f"Unexpected recording format for {file.name}")
    seconds = float(data["format"]["duration"])
    if not math.isfinite(seconds) or seconds < .4:
        raise ValueError(f"Recording too short: {file.name}")
    pcm = subprocess.check_output([
        "ffmpeg", "-loglevel", "error", "-i", str(file), "-f", "s16le", "-ar", "8000", "-ac", "1", "-"
    ])
    samples = memoryview(pcm).cast("h")
    if not samples or max(map(abs, samples)) < 300:
        raise ValueError(f"No audible speech in {file.name}")
    return round(seconds, 3)


async def main():
    if len(sys.argv) > 1:
        items = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8-sig"))
    else:
        items = json.loads(subprocess.check_output(["node", str(Path(__file__).with_name("corpus.mjs"))]))
    if len({row["id"] for row in items}) != len(items):
        raise ValueError("Each coaching clip needs its own ID")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    limit = asyncio.Semaphore(6)
    async def render(row):
        src = row.get("spoken", row["text"]).strip()
        if not re.fullmatch(r"[a-z0-9-]+", row["id"]) or not src:
            raise ValueError(row["id"])
        version = hashlib.sha256((VOICE + RATE + src).encode()).hexdigest()[:10]
        filename = row["id"] + "-" + version + ".mp3"
        target = OUTPUT / filename
        async with limit:
            if target.exists():
                duration = await asyncio.to_thread(check_recording, target)
            else:
                pending = target.with_suffix(".part.mp3")
                for attempt in range(3):
                    try:
                        await edge_tts.Communicate(src, VOICE, rate=RATE, pitch="+0Hz", connect_timeout=15, receive_timeout=45).save(str(pending))
                        duration = await asyncio.to_thread(check_recording, pending)
                        pending.replace(target)
                        print(f'{row["id"]}: {duration:.1f}s', flush=True)
                        break
                    except Exception:
                        pending.unlink(missing_ok=True)
                        if attempt == 2: raise
                        await asyncio.sleep(1.5 * (attempt + 1))
            return {"id":row["id"], "text":row["text"], "file":filename,
                    "seconds":duration, "bytes":target.stat().st_size}
    clips = await asyncio.gather(*(render(row) for row in items))
    index = {"voice":VOICE, "rate":RATE, "pitch":"+0Hz", "clips":clips}
    pending = OUTPUT / "index.part.json"
    pending.write_text(json.dumps(index, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    pending.replace(OUTPUT / "index.json")
    print(f"{len(clips)} recordings, {sum(c['seconds'] for c in clips):.1f}s")

if __name__ == "__main__":
    asyncio.run(main())
