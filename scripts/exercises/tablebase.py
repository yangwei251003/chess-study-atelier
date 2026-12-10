"""Cache reproducible tablebase evidence for the original comparison diagrams."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json, time
import chess
import requests

HERE = Path(__file__).parent
API = 'https://tablebase.lichess.ovh/standard'
def probe(fen):
    for attempt in range(5):
        try:
            response = requests.get(API, params={'fen': fen}, timeout=20)
            response.raise_for_status()
            data = response.json()
            return dict(category=data['category'], dtz=data['dtz'], dtm=data.get('dtm'),
                        moves=[{k:m.get(k) for k in ('uci','category','dtz','dtm')} for m in data['moves']])
        except (requests.RequestException, ValueError):
            if attempt == 4: raise
            time.sleep(2 + attempt * 2)

def select_moves(data):
    # The server orders root moves by its tablebase policy. Use DTM for the two
    # explicit mate-in-one tasks only, where the learning goal is immediate mate.
    immediate = [m for m in data['moves'] if m['dtm'] == 0 and m['category']=='loss']
    return immediate or data['moves']

def choose_for_lesson(board, key, fen, ply, data):
    primary = select_moves(data)
    wanted = []
    if key == 'lucena' and fen.startswith('1K6/'):
        san = 'Rd1+ Ke7 Rd4 Ra1 Kc7 Rc1+ Kb6 Rb1+ Kc6 Rc1+ Kb5 Rb1+ Rb4'.split()
        if ply < len(san):
            wanted = [board.parse_san(san[ply]).uci()]
    if key == 'philidor' and fen.startswith('8/'):
        if ply == 0: wanted = ['a6b6']
        elif board.turn == chess.WHITE:
            wanted = ['e4e5','e5d5','e5f5']
        else:
            white_advanced = board.piece_at(chess.E5) == chess.Piece(chess.PAWN,chess.WHITE)
            rookmoves = [m for m in board.legal_moves if board.piece_type_at(m.from_square) == chess.ROOK]
            if white_advanced:
                wanted = [m.uci() for m in rookmoves if board.gives_check(m)]
                wanted += [m.uci() for m in rookmoves if chess.square_rank(m.to_square) < 2]
            else:
                wanted = [m.uci() for m in rookmoves if chess.square_rank(m.to_square) == 5]
    outcome = primary[0]['category']
    for move in wanted:
        matching = next((m for m in primary if m['uci'] == move and m['category'] == outcome),None)
        if matching: return matching['uci']
    return primary[0]['uci']


def run_case(row):
    key, topic, title, fen, description = row
    b = chess.Board(fen)
    assert b.is_valid(), (title,b.status())
    trail=[]
    limit = 13 if key=='lucena' and fen.startswith('1K6/') else 9 if key=='philidor' else 5
    for ply in range(limit):
        if b.is_game_over():break
        data=probe(b.fen())
        move=choose_for_lesson(b,key,fen,ply,data)
        data['played']=move
        trail.append(data)
        b.push_uci(move)
    print(title,trail[0]['category'],flush=True)
    return trail

if __name__=='__main__':
    rows=json.loads((HERE/'ending-seeds.json').read_text(encoding='utf8'))
    with ThreadPoolExecutor(max_workers=4) as pool:
        data=list(pool.map(run_case,rows))
    (HERE/'tablebase-evidence.json').write_text(json.dumps(data,indent=2)+'\n',encoding='utf8')
