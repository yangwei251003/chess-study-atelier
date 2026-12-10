import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import chess
from proofs import certify, verify_tree
from topics import MATES

HERE = Path(__file__).parent

def prove(job):
    row, depth = job
    b = chess.Board(row['FEN'])
    line = row['Moves'].split()
    b.push_uci(line[0])
    tree, nodes = certify(b.fen(), depth)
    assert line[1] in tree
    leaves = verify_tree(b, tree, b.turn, 2 * depth - 1)
    return row['PuzzleId'], dict(maxMoves=depth, tree=tree, checkedNodes=nodes, matingLeaves=leaves)

if __name__ == '__main__':
    rows = json.loads((HERE/'puzzle-seeds.json').read_text(encoding='utf8'))
    jobs = [(row, (len(row['Moves'].split()) // 2)) for key in MATES for row in rows[key]]
    results = {}
    with ProcessPoolExecutor(max_workers=3) as pool:
        for id_, result in pool.map(prove, jobs):
            results[id_] = result
            print(id_, result['checkedNodes'], result['matingLeaves'], flush=True)
    (HERE/'mate-proofs.json').write_text(json.dumps(results, indent=2) + '\n', encoding='utf8')
