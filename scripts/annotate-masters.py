"""Compute two searched alternatives and position-specific Chinese notes for championship games.

python -m pip install python-chess
python scripts/annotate-masters.py --engine /path/to/stockfish
"""
import argparse
import concurrent.futures
import json
import os
from pathlib import Path

import chess
import chess.engine

ROOT = Path(__file__).resolve().parents[1]
NAMES = {chess.PAWN:"兵", chess.KNIGHT:"马", chess.BISHOP:"象", chess.ROOK:"车", chess.QUEEN:"后", chess.KING:"王"}
VALUE = {chess.PAWN:1, chess.KNIGHT:3, chess.BISHOP:3, chess.ROOK:5, chess.QUEEN:9, chess.KING:0}
ENGINE, LIMIT = None, None


def name(board, square):
    return chess.square_name(square) + "格" + NAMES[board.piece_type_at(square)]


def fact(b, m):
    player, other = b.turn, not b.turn
    sq, dest = chess.square_name(m.to_square), m.to_square
    prev, piece = m.from_square, b.piece_type_at(m.from_square)
    after = b.copy(stack=False)
    after.push(m)
    if after.is_checkmate():
        return "将死，对方无棋子能挡将、吃掉将军子或让王脱身"
    if after.is_stalemate():
        return "使对手无棋可走，成为逼和"
    if b.is_castling(m):
        rook = ("f" if b.is_kingside_castling(m) else "d") + sq[1]
        return "把王转至" + sq + "，车同时落在" + rook
    new_attacks = (after.attacks(dest) & after.occupied_co[other]) - b.attacks(prev)
    targets = sorted((s for s in new_attacks if after.piece_type_at(s) not in (chess.KING,chess.PAWN)),
                     key=lambda s: -VALUE[after.piece_type_at(s)])
    checks = after.is_check()
    capture = b.is_capture(m)
    captured = chess.PAWN if b.is_en_passant(m) else b.piece_type_at(dest)
    ideas = []
    if m.promotion:
        ideas.append("在" + sq + "升" + NAMES[m.promotion])
    if capture:
        ideas.append(("吃过路兵" if b.is_en_passant(m) else "吃掉" + sq + "格" + NAMES[captured]))
    if checks:
        replies = after.legal_moves.count()
        ideas.append(("将军，仅有一着能解将" if replies==1 else "将军，限制对手的应着"))
    if targets:
        ideas.append("新攻" + "、".join(name(after,s) for s in targets[:2]))
    if len(ideas)<2:
        pinned = [s for s in after.piece_map() if after.color_at(s)==other and after.is_pinned(other,s) and not b.is_pinned(other,s)]
        if pinned:
            ideas.append("把" + name(after,pinned[0]) + "牵制在王前")
    if not ideas and b.is_attacked_by(other,prev) and not after.is_attacked_by(other,dest):
        ideas.append("让" + NAMES[piece] + "脱离" + chess.square_name(prev) + "格的攻击")
    if not ideas:
        defended = (after.attacks(dest) & after.occupied_co[player]) - b.attacks(prev)
        threatened = sorted([s for s in defended if after.is_attacked_by(other,s)],
                            key=lambda s:-VALUE[after.piece_type_at(s)])
        if threatened:
            ideas.append("增援正受攻击的" + name(after,threatened[0]))
    if not ideas and piece == chess.PAWN:
        delta = 1 if player else -1
        ahead = range(chess.square_rank(dest)+delta,8 if player else -1,delta)
        files = range(max(0,chess.square_file(dest)-1),min(7,chess.square_file(dest)+1)+1)
        passed = not any(after.piece_at(chess.square(f,r))==chess.Piece(chess.PAWN,other) for f in files for r in ahead)
        contacts = after.attacks(dest) & after.pieces(chess.PAWN,other)
        if passed: ideas.append("把通路兵推至" + sq)
        elif contacts: ideas.append("在" + sq + "攻击" + name(after,min(contacts)) + "，保留兵接触")
    if not ideas and piece in (chess.ROOK,chess.QUEEN):
        file_pawns = chess.BB_FILES[chess.square_file(dest)] & after.pawns
        if not file_pawns:
            ideas.append("占住没有兵阻挡的" + sq[0] + "线")
        elif not file_pawns & after.occupied_co[player]:
            ideas.append("把" + NAMES[piece] + "放上己方半开放的" + sq[0] + "线")
    if not ideas:
        center = after.attacks(dest) & chess.SquareSet([chess.D4,chess.D5,chess.E4,chess.E5])
        if center:
            ideas.append("从" + sq + "控制中心的" + "、".join(chess.square_name(x) for x in center))
        else:
            ideas.append("将" + NAMES[piece] + "从" + chess.square_name(prev) + "转到" + sq)
    return "，".join(ideas[:2])


def compact(b, info):
    line = b.copy(stack=False)
    moves=[]
    for m in info["pv"][:10]:
        assert m in line.legal_moves
        moves.append(m.uci())
        line.push(m)
    score = info["score"].white()
    return dict(move=moves[0],pv=moves,depth=info["depth"],cp=score.score(),mate=score.mate())


def annotate(b, played):
    infos = ENGINE.analyse(b,LIMIT,multipv=2,game=object())
    comparative = next((x["pv"][0] for x in infos if x["pv"][0]!=played), None)
    if comparative is not None:
        infos = ENGINE.analyse(b,LIMIT,multipv=2,root_moves=[played,comparative],game=object())
    rows = {r["move"]:r for r in (compact(b,i) for i in infos)}
    real = rows[played.uci()]
    alt = rows.get(comparative.uci()) if comparative else None
    text = "实战 " + b.san(played) + "，" + fact(b,played) + "。"
    line = b.copy(stack=False)
    line.push(played)
    follow = [chess.Move.from_uci(m) for m in real["pv"][1:]]
    if follow:
        reply = follow[0]
        text += ("若对手 " if len(follow)>1 else "对手可走 ") + line.san(reply) + "，" + fact(line,reply)
        line.push(reply)
        if len(follow)>1:
            text += "，可接 " + line.san(follow[1]) + "，" + fact(line,follow[1])
        text += "。"
    if alt:
        text += "另一选择 " + b.san(comparative) + "，" + fact(b,comparative) + "。"
        def grade(r):
            if r["mate"] is not None:
                return ("白" if r["mate"]>0 else "黑") + str(abs(r["mate"])) + "步将死"
            return format(r["cp"]/100,"+.2f")
        text += "两条线的白方评估依次为 " + grade(real) + "、" + grade(alt) + "。"
    return dict(text=text,played=real["move"],pv=real["pv"],depth=real["depth"],
                cp=real["cp"],mate=real["mate"],alternative=alt)


def init(executable,seconds):
    global ENGINE, LIMIT
    ENGINE=chess.engine.SimpleEngine.popen_uci(executable)
    ENGINE.configure({"Threads":1,"Hash":32})
    LIMIT=chess.engine.Limit(time=seconds)
    # Process workers release their UCI children on ordinary pool shutdown.
    from multiprocessing.util import Finalize
    Finalize(ENGINE,ENGINE.quit,exitpriority=10)


def analyse_game(study):
    b=chess.Board(study["fen"])
    annotations={}
    for ply,san in enumerate(study["lines"][0]["moves"]):
        m=b.parse_san(san)
        if ply in study["keys"]:
            annotations[str(ply)]=annotate(b,m)
        b.push(m)
    assert set(annotations)==set(map(str,study["keys"]))
    return study["id"],annotations


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engine",required=True)
    parser.add_argument("--input",type=Path,default=ROOT/"public/content/masters.json")
    parser.add_argument("--output",type=Path,default=ROOT/"public/content/master-analysis.json")
    parser.add_argument("--seconds",type=float,default=1.1)
    parser.add_argument("--workers",type=int,default=min(2,os.cpu_count() or 1))
    opts=parser.parse_args()
    studies=json.loads(opts.input.read_text(encoding="utf8"))
    with concurrent.futures.ProcessPoolExecutor(max_workers=opts.workers,initializer=init,initargs=(opts.engine,opts.seconds)) as pool:
        result={}
        for id,entries in pool.map(analyse_game,studies):
            result[id]=entries
            if len(result)%10==0: print(len(result),"games",flush=True)
    opts.output.parent.mkdir(exist_ok=True,parents=True)
    opts.output.write_text(json.dumps(result,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf8")


if __name__=="__main__":
    main()
