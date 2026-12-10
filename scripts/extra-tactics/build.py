"""Build ten additional tactic studies from frozen CC0 game positions and authored notes.

Run from the project checkout with python-chess. Rechecking the live engine evaluations
requires the full official Stockfish 19 executable; use --engine to rebuild audit.json.
"""
import argparse
import json
import sys
from pathlib import Path
import chess
import chess.engine
from lessons import DOUBLE, OVER

HERE=Path(__file__).resolve().parent
ROOT=HERE.parents[1]
SQUARE=chess.square_name
NAMES={1:'兵',2:'马',3:'象',4:'车',5:'后',6:'王'}


def write(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf8")


def read(path):
    return json.loads(path.read_text(encoding="utf8"))


def ref(board,s):
    return {"square":SQUARE(s),"piece":board.piece_at(s).symbol()}


def overloading(board,solution):
    a,d,c=[chess.Move.from_uci(m) for m in solution[:3]]
    side=board.turn
    assert board.is_capture(a) and d.to_square==a.to_square
    assert len({d.from_square,a.to_square,c.to_square})==3
    assert d.from_square in board.attackers(not side,a.to_square)
    assert board.attackers(not side,c.to_square)==chess.SquareSet([d.from_square])
    assert all(board.color_at(s)==(not side) for s in [d.from_square,a.to_square,c.to_square])
    result={"defender":ref(board,d.from_square),"firstTarget":ref(board,a.to_square),"secondTarget":ref(board,c.to_square)}
    board.push(a)
    assert d in board.legal_moves and board.is_capture(d)
    board.push(d)
    assert c in board.legal_moves and board.is_capture(c)
    assert not board.attackers(not side,c.to_square)
    return result


def checks(board,solution):
    found=[]
    for ply,uci in enumerate(solution):
        board.push_uci(uci)
        if ply%2 or len(board.checkers())!=2:continue
        replies=list(board.legal_moves)
        assert all(board.piece_type_at(m.from_square)==chess.KING for m in replies)
        found.append({"ply":ply,"king":SQUARE(board.king(board.turn)),"checkers":[ref(board,s) for s in board.checkers()],
                      "legalReplies":sorted(m.uci() for m in replies)})
    assert len(found)==1
    return found[0]


def estimate(board,info):
    return {"move":info["pv"][0].uci(),"depth":info["depth"],"pv":[m.uci() for m in info["pv"][:9]],
            "cpWhite":info["score"].white().score(),"mateWhite":info["score"].white().mate()}


def audit(engine,board,line,over):
    infos=engine.analyse(board,chess.engine.Limit(depth=17),multipv=3,game=object())
    assert infos[0]["pv"][0].uci()==line[0]
    out={"engine":engine.id["name"],"top":[estimate(board,x) for x in infos]}
    if over:
        board.push_uci(line[0])
        other=[m for m in board.legal_moves if m.uci()!=line[1]]
        if other:
            info=engine.analyse(board,chess.engine.Limit(depth=16),root_moves=other,game=object())
            out["declineRecapture"]=estimate(board,info)
    return out


def expand_mates(board,tree,remaining,attacking):
    if not tree:
        return
    if remaining==1 and board.turn==attacking:
        for move in list(board.legal_moves):
            board.push(move);mate=board.is_checkmate();board.pop()
            if mate:tree[move.uci()]={}
        return
    for move,child in tree.items():
        board.push_uci(move)
        expand_mates(board,child,remaining-1,attacking)
        board.pop()


def proof_lines(tree,path=()):
    if not tree:
        yield list(path)
    for move,child in tree.items():
        yield from proof_lines(child,(*path,move))


def add_variations(board,lines,tree):
    main=lines[0]
    for seq in proof_lines(tree):
        if seq==main["moves"]:continue
        game=board.copy(stack=False);notes=[];name=None
        for i,u in enumerate(seq):
            m=chess.Move.from_uci(u);san=game.san(m);mover=NAMES[game.piece_type_at(m.from_square)]
            if name is None and i<len(main["moves"]) and main["moves"][i]==u:
                notes.append(main["notes"][i]);game.push(m);continue
            if name is None:name=("另一应将 · " if i%2 else "另一收束 · ")+san
            game.push(m)
            if game.is_checkmate():
                checks="、".join(SQUARE(s)+" 格"+NAMES[game.piece_type_at(s)] for s in game.checkers())
                notes.append(f"{san} 后，{checks}将军。对手无合法解将，达到同一限步目标。")
            else:
                notes.append(f"{san} 使{mover}改到 {SQUARE(m.to_square)}。按新的王位重新确定收束点。")
        lines.append({"name":name,"moves":seq,"notes":notes})


def build(opts,engine):
    sys.path.insert(0,str(opts.helpers))
    from proofs import certify,verify_tree
    seeds=read(HERE/"seeds.json");old=read(opts.existing);evidence={} if engine else read(HERE/"audit.json")
    old_ids={r.get("source",{}).get("sourceId") for r in old}
    old_positions={" ".join(r["fen"].split()[:4]) for r in old}
    indices={"双将":0,"过载":0};studies=[]
    for row in seeds:
        id_=row["PuzzleId"];over=id_ in OVER;topic="过载" if over else "双将"
        title,intro,notes,*bound=(OVER if over else DOUBLE)[id_]
        b=chess.Board(row["FEN"]);setup,*solution=row["Moves"].split()
        setup_san=b.san(chess.Move.from_uci(setup));b.push_uci(setup);fen=b.fen()
        pos=" ".join(fen.split()[:4])
        assert id_ not in old_ids and pos not in old_positions
        old_ids.add(id_);old_positions.add(pos)
        assert len(notes)==len(solution) and len(solution)>=3
        probe=b.copy(stack=False)
        for u in solution:probe.push_uci(u)
        proof=None
        accepted=[solution[0]];lines=[{"name":"实战题解","moves":solution,"notes":notes}]
        if over:
            motif=overloading(b.copy(stack=False),solution)
            goal="利用同一守子兼顾两项职责的局面，算到第二个目标被兑现。"
        else:
            motif=checks(b.copy(stack=False),solution)
            turns=bound[0]
            if turns:
                tree,visited=certify(fen,turns)
                expand_mates(b.copy(stack=False),tree,2*turns-1,b.turn)
                motif.update(mateIn=turns,verifiedLeaves=verify_tree(b.copy(),tree,b.turn,2*turns-1),nodes=visited)
                accepted=list(tree)
                assert solution[0] in accepted
                assert solution in list(proof_lines(tree))
                proof={"tree":tree,"maxMoves":turns}
                add_variations(b,lines,tree)
                goal=f"主线中找到双将，并在不同应对下于{turns}着内将死。"
            else:
                goal="先摆脱被将，再以双将抢先手，算到换后后净得的子力。"
        if engine:evidence[id_]=audit(engine,b.copy(stack=False),solution,over)
        assert evidence[id_]["top"][0]["move"]==solution[0]
        alternative=evidence[id_].get("declineRecapture")
        if alternative:
            choice=b.copy(stack=False);choice.push_uci(solution[0]);pv=alternative['pv'][:4]
            san=choice.variation_san([chess.Move.from_uci(m) for m in pv])
            # Display this counterfactual in the note. The Lichess line itself remains intact.
            notes=notes.copy()
            notes[1]+=" 若守方改走，另可推演 "+san+"。"
            lines[0]["notes"]=notes
        indices[topic]+=1
        studies.append(dict(id="tactic-"+id_,category="tactic",topic=topic,theme="overloading" if over else "doubleCheck",
            title=topic+" · "+title,subtitle=f"实战例 {indices[topic]} · "+("白先" if b.turn else "黑先"),
            description="对手刚走 "+setup_san+"。"+intro,fen=fen,lines=lines,
            source=dict(sourceId=id_,title="Lichess 实战题 "+id_+" · CC0",url="https://lichess.org/training/"+id_,
                        gameUrl=row["GameUrl"],license="CC0-1.0"),
            accepted=accepted,goal=goal,topicEvidence=motif,**({"proof":proof} if proof else {}),
            answerBasis="题解主线来自 Lichess；机制经规则复验，首着经完整原生 Stockfish 19 复核。"))
    assert indices=={"双将":5,"过载":5}
    if engine:write(HERE/"audit.json",evidence)
    write(ROOT/"public/content/tactic-extension.json",studies)
    print("Verified 10 unique puzzles:",indices)


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--engine",help="native official Stockfish 19")
    ap.add_argument("--existing",type=Path,default=ROOT/"public/content/exercises.json")
    ap.add_argument("--helpers",type=Path,default=ROOT/"scripts/exercises")
    opts=ap.parse_args()
    if opts.engine:
        with chess.engine.SimpleEngine.popen_uci(opts.engine) as engine:
            assert engine.id["name"]=="Stockfish 19"
            engine.configure({"Hash":32,"Threads":2})
            build(opts,engine)
    else:build(opts,None)


if __name__=="__main__":main()
