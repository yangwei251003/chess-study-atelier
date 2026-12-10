"""Cross-check CC0 training starts against a native engine without the puzzle continuation."""
import json,sys
from pathlib import Path
import chess
import chess.engine
from topics import TACTICS

HERE=Path(__file__).parent
if __name__=='__main__':
    seeds=json.loads((HERE/'puzzle-seeds.json').read_text(encoding='utf8'))
    cases=[]
    with chess.engine.SimpleEngine.popen_uci(sys.argv[1]) as engine:
        engine_name=engine.id['name']
        engine.configure({'Threads':1,'Hash':32})
        for key in TACTICS:
            for row in seeds[key]:
                b=chess.Board(row['FEN']);moves=row['Moves'].split()
                b.push_uci(moves[0])
                best=engine.analyse(b,chess.engine.Limit(depth=16),game=object())
                played=b.parse_uci(moves[1]);preferred=best['pv'][0]
                entry=dict(id=row['PuzzleId'],prescribed=played.uci(),computed=preferred.uci(),depth=best['depth'])
                if preferred!=played:
                    pair=engine.analyse(b,chess.engine.Limit(depth=18),multipv=2,root_moves=[preferred,played],game=object())
                    entry['pairedScores']=[{'move':item['pv'][0].uci(),'depth':item['depth'],'score':str(item['score'].pov(b.turn))} for item in pair]
                cases.append(entry)
    (HERE/'tactic-audit.json').write_text(json.dumps({'engine':engine_name,'cases':cases},indent=2)+'\n',encoding='utf8')
    print('Matches',sum(c['prescribed']==c['computed'] for c in cases),'of',len(cases))
