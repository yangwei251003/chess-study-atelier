"""Read back the shipped artifact and assert every curriculum, line and proof invariant."""
from collections import Counter
from pathlib import Path
import json
import chess
from proofs import verify_tree
from topics import TACTICS,MATES

folder=Path(__file__).resolve().parent
studies=json.loads((folder.parents[1]/'public/content/exercises.json').read_text(encoding='utf8'))
counts=Counter(s['category'] for s in studies)
assert counts=={'tactic':60,'mate':60,'strategy':16,'ending':16},counts
ids={s['id']:s for s in studies}
assert len(ids)==len(studies)
assert len({s['source']['gameUrl'].split('/game/')[1].split('/')[0].split('#')[0] for s in studies if s['category'] in ('tactic','mate')})==120
assert {s['theme'] for s in studies if s['category']=='tactic'}==set(TACTICS)
assert {s['theme'] for s in studies if s['category']=='mate'}==set(MATES)
for category,expected,topics in [('tactic',5,12),('mate',3,20),('ending',2,8),('strategy',2,8)]:
    c=Counter(s['topic'] for s in studies if s['category']==category)
    assert len(c)==topics and set(c.values())=={expected},c
total=leaves=0
for study in studies:
    b=chess.Board(study['fen'])
    assert b.is_valid() and not b.is_game_over(claim_draw=True),study['id']
    for m in study.get('accepted',[]):assert b.parse_uci(m) in b.legal_moves
    if study.get('pairedId'):
        assert ids[study['pairedId']]['pairedId']==study['id']
    for line in study['lines']:
        assert len(line['notes'])==len(line['moves'])>0
        g=b.copy()
        for m,note in zip(line['moves'],line['notes']):
            assert not g.is_game_over(claim_draw=True)
            g.push_uci(m)
            assert note
            total+=1
    if study['category']=='mate':
        proof=study['proof']
        assert set(proof['tree'])==set(study['accepted'])
        leaves+=verify_tree(b,proof['tree'],b.turn,proof['maxMoves']*2-1)
    if study['category']=='strategy':
        g=chess.Board()
        for m in study['startingMoves']:g.push_san(m)
        assert g.fen()==study['fen'] and len(study['lines'])==2
print(dict(counts),total,'legal annotated halfmoves,',leaves,'verified mating leaves')
