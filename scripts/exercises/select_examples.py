"""Select Lichess CC0 examples from a complete CSV or an initial zstd stream segment.
python select_examples.py puzzles.csv.zst selected.json
"""
import csv
import io
import json
import sys
from pathlib import Path

import chess
import zstandard
from topics import MATES, TACTICS


def ladder(board):
    if not board.is_checkmate() or len(board.checkers()) != 1:
        return False
    king = board.king(board.turn)
    checker = next(iter(board.checkers()))
    if board.piece_type_at(checker) != chess.ROOK:
        return False
    x, y = chess.square_file(king), chess.square_rank(king)
    for index in (0, 1):
        edge, other = (x, y) if index == 0 else (y, x)
        coord = chess.square_file if index == 0 else chess.square_rank
        if edge not in [0, 7] or coord(checker) != edge:
            continue
        inner = 1 if edge == 0 else 6
        escapes = {chess.square(inner, v) if index == 0 else chess.square(v, inner)
                   for v in range(max(0, other - 1), min(7, other + 1) + 1)}
        for rook in board.pieces(chess.ROOK, not board.turn):
            if coord(rook) == inner and rook not in escapes and escapes.issubset(board.attacks(rook)):
                return True
    return False


def choose(source):
    slots = {t: [None] * (5 if t in TACTICS else 3) for t in (*TACTICS, *MATES)}
    used = set()
    with source.open('rb') as raw, zstandard.ZstdDecompressor().stream_reader(raw) as data:
        for row in csv.DictReader(io.TextIOWrapper(data, encoding='utf8')):
            if not row.get('GameUrl') or None in row.values():
                continue
            if int(row['Popularity']) < 85 or int(row['NbPlays']) < 100 or int(row['Rating']) < 1280:
                continue
            tags = set(row['Themes'].split())
            game = row['GameUrl'].split('#')[0].split('/game/')[-1].split('/')[0]
            if game in used:
                continue
            target = None
            moves = row['Moves'].split()
            root = chess.Board(row['FEN'])
            root.push_uci(moves[0])
            if 'mate' not in tags and len(moves) >= 4:
                for key in TACTICS:
                    if key in tags and None in slots[key]:
                        i = slots[key].index(None)
                        if root.turn != (i % 2 == 0):
                            continue
                        target = key, i
                        break
            elif 'mateIn2' in tags or 'mateIn3' in tags:
                depth = 2 if 'mateIn2' in tags else 3
                keys = tags.intersection(MATES)
                if None in slots['ladderMate'] and len(root.pieces(chess.ROOK, root.turn)) >= 2:
                    final = root.copy(stack=False)
                    for move in moves[1:]:
                        final.push_uci(move)
                    if ladder(final):
                        keys.add('ladderMate')
                for key in sorted(keys, key=lambda k: (k != 'ladderMate', k)):
                    for i in range(3):
                        if slots[key][i] or depth != (2 if i < 2 else 3) or root.turn != (i != 1):
                            continue
                        target = key, i
                        break
                    if target:
                        break
            if target:
                key, i = target
                slots[key][i] = {k: row[k] for k in ['PuzzleId', 'FEN', 'Moves', 'Rating', 'Themes', 'GameUrl']}
                used.add(game)
                if all(None not in entries for entries in slots.values()):
                    return slots
    raise ValueError({k: [i for i, entry in enumerate(v) if not entry] for k, v in slots.items() if None in v})


if __name__ == '__main__':
    rows = choose(Path(sys.argv[1]))
    Path(sys.argv[2]).write_text(json.dumps(rows, indent=2) + '\n', encoding='utf8')
