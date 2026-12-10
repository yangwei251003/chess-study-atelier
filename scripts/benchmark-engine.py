"""Compare the real browser worker with a longer full, native Stockfish search.

Run against the Vite DEV server, with the same browser and budgets as the report.
Dependencies: python-chess, playwright; run playwright install msedge if needed.
"""
import argparse
import json
import statistics
import time
from pathlib import Path

import chess
import chess.engine
from playwright.sync_api import sync_playwright


def describe(info):
    score = info["score"].white()
    return dict(move=info["pv"][0].uci(), pv=[m.uci() for m in info["pv"][:12]],
                depth=info["depth"], cp=score.score(), mate=score.mate())


def native_search(engine, board, ms, moves=None, count=3):
    opts = dict(multipv=count, game=object())
    if moves:
        opts["root_moves"] = [chess.Move.from_uci(m) for m in moves]
    info = engine.analyse(board, chess.engine.Limit(time=ms / 1000), **opts)
    return [describe(row) for row in info]


def check_pv(fen, line):
    board = chess.Board(fen)
    for move in line:
        board.push_uci(move)


def browser_tests(pw, args, rows):
    browser = pw.chromium.launch(channel=args.browser, headless=True)
    ctx = browser.new_context()
    page = ctx.new_page()
    page.goto(args.url)
    page.evaluate("async () => {window.eng = await import('/src/engine/index.js')}")
    ready = """async()=>{const t=performance.now();if(!await eng.warmEngine())throw Error('load failed');return Math.round(performance.now()-t)}"""
    bench = dict(browser=browser.version, coldMs=page.evaluate(ready))
    for row in rows:
        result = page.evaluate("""async ([fen,ms]) => {
            const start=performance.now(), ans=await eng.analyse(fen,{ms,alternatives:false});
            const {move,pv,depth,score,mate,source}=ans;
            return {move,pv,depth,score,mate:mate??null,source,elapsedMs:Math.round(performance.now()-start)}
        }""", [row["fen"], args.worker_ms])
        assert result["source"] == "Stockfish 19 Lite NNUE" and result["pv"][0] == result["move"], result
        check_pv(row["fen"], result["pv"])
        row["worker"] = result
    fen = rows[1]["fen"]
    bench["cancel"] = page.evaluate("""async fen=>{
       const c=new AbortController(), start=performance.now();
       const pending=eng.analyse(fen,{ms:30000,signal:c.signal});
       await new Promise(r=>setTimeout(r,180));const cancelled=performance.now();c.abort();
       const outcome=await pending.then(()=> 'resolved',e=> e.name);
       const elapsedMs=Math.round(performance.now()-cancelled);
       const recovered=await eng.analyse(fen,{ms:220,alternatives:false});
       return {outcome,elapsedMs,nextSource:recovered.source,totalMs:Math.round(performance.now()-start)}
    }""",fen)
    assert bench["cancel"]["outcome"]=="AbortError" and bench["cancel"]["nextSource"]=="Stockfish 19 Lite NNUE"
    bench["quickMs"] = page.evaluate("""fen => {const t=performance.now(); eng.quickAnalysis(fen); return Math.round(performance.now()-t)}""",fen)
    bench["detail"] = page.evaluate("""async fen=>{
       const r=await eng.analyse(fen,{ms:8000,played:'a2a3'});
       return {source:r.source,move:r.move,pv:r.pv,depth:r.depth,score:r.score,replyLines:r.replyLines,comparison:r.comparison}
    }""", chess.STARTING_FEN)
    detail = bench["detail"]
    assert len(detail["replyLines"])==2
    assert len({r["moves"][1] for r in detail["replyLines"]})==2
    assert detail["comparison"]["played"]=="a2a3" and any(r["move"]=="a2a3" for r in detail["comparison"]["lines"])
    for line in detail["replyLines"]:
        assert line["moves"][0]==detail["move"]
        check_pv(chess.STARTING_FEN,line["moves"])
    # Destroy the actual Worker: its wasm bytes must now come from durable Cache Storage.
    page.evaluate("eng.releaseEngine()")
    ctx.set_offline(True)
    bench["offlineReloadMs"] = page.evaluate(ready)
    bench["offlineSource"] = page.evaluate("async fen=>(await eng.analyse(fen,{ms:180,alternatives:false})).source",fen)
    assert bench["offlineSource"]=="Stockfish 19 Lite NNUE"
    ctx.close()
    ctx=browser.new_context()
    page=ctx.new_page()
    # Cold profile with engine files unreachable, then restore connectivity and retry.
    ctx.route("**/engine/sf19/**",lambda route:route.abort())
    page.goto(args.url)
    page.evaluate("async () => {window.eng = await import('/src/engine/index.js')}")
    bench["failure"] = page.evaluate("""async fen=>{const r=await eng.analyse(fen,{ms:250});return {source:r.source,warning:r.warning,move:r.move}}""",fen)
    assert bench["failure"]["warning"] and bench["failure"]["source"]=="本机快速候选"
    check_pv(fen,[bench["failure"]["move"]])
    ctx.unroute("**/engine/sf19/**")
    bench["retryMs"] = page.evaluate(ready)
    ctx.close()
    browser.close()
    return bench


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", default="http://127.0.0.1:5173")
    parser.add_argument("--native", required=True, help="full Stockfish 19 executable")
    parser.add_argument("--corpus",type=Path,default=Path(__file__).resolve().parents[1]/"docs"/"engine-benchmark.json")
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--worker-ms",type=int,default=650)
    parser.add_argument("--native-ms",type=int,default=3200)
    parser.add_argument("--browser",default="msedge")
    parser.add_argument("--use-saved-reference",action="store_true",help="reuse the native rows that have already been computed")
    args=parser.parse_args()
    dataset=json.loads(args.corpus.read_text(encoding="utf-8"))
    rows=dataset if isinstance(dataset,list) else dataset["positions"]
    with sync_playwright() as pw:
        bench=browser_tests(pw,args,rows)
    with chess.engine.SimpleEngine.popen_uci(args.native) as engine:
        engine.configure({"Hash":64,"Threads":2})
        bench["nativeName"]=engine.id["name"]
        for row in rows:
            board=chess.Board(row["fen"])
            if not args.use_saved_reference or "native" not in row:
                row["native"]=native_search(engine,board,args.native_ms)
            ref=row["native"][0]
            pick=row["worker"]["move"]
            row["exact"]=ref["move"]==pick
            if row["exact"]:
                row["lossCp"]=0
                continue
            pair=native_search(engine,board,args.native_ms,[ref["move"],pick],count=2)
            row["pair"]=pair
            values={v["move"]:v for v in pair}
            best_cp=values[ref["move"]]["cp"]
            played_cp=values[pick]["cp"]
            row["lossCp"]=int((best_cp-played_cp)*(1 if board.turn else -1)) if best_cp is not None and played_cp is not None else None
    bench.update(workerMs=args.worker_ms,nativeMs=args.native_ms,nativeThreads=2,nativeHashMiB=64,
        checked=len(rows),matches=sum(row["exact"] for row in rows),
        within30cp=sum(row["lossCp"] is not None and row["lossCp"]<=30 for row in rows),
        workerMedianDepth=statistics.median(row["worker"]["depth"] for row in rows),
        workerMedianMs=statistics.median(row["worker"]["elapsedMs"] for row in rows))
    report=dict(source="Lichess puzzles, CC0; see engine-strength.md",test=bench,positions=rows)
    args.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print({k:v for k,v in bench.items() if k not in ("detail",)},flush=True)


if __name__ == "__main__":
    main()
