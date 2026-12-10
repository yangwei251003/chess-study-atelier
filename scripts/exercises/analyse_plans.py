"""Continue authored comparisons using Stockfish. Pass a local official binary."""
from pathlib import Path
import json, sys
import chess
import chess.engine
from plans import PLANS

HERE = Path(__file__).parent

def branches(engine):
    all_lines = []
    for _, _, title, start, _, options in PLANS:
        root = chess.Board()
        for move in start.split():
            root.push_san(move)
        lines = []
        for name, prefix, observation in options:
            b = root.copy()
            moves = [b.push_san(m).uci() for m in prefix.split()]
            info = engine.analyse(b, chess.engine.Limit(depth=16),game=object())
            score=info['score'].pov(root.turn)
            value={'mate':score.mate()} if score.is_mate() else {'cp':score.score()}
            following=info['pv'][:6]
            for m in following:
                assert m in b.legal_moves
                moves.append(m.uci())
                b.push(m)
            lines.append(dict(name=name,moves=moves,observation=observation,
                              authoredPlies=len(prefix.split()),depth=info['depth'],evaluation=value))
        print(title,flush=True)
        all_lines.append(dict(fen=root.fen(),lines=lines))
    return all_lines

if __name__=='__main__':
    with chess.engine.SimpleEngine.popen_uci(sys.argv[1]) as engine:
        engine.configure({'Threads':1,'Hash':32})
        evidence=dict(engine=engine.id['name'],rows=branches(engine))
    (HERE/'plan-evidence.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
