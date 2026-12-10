"""Prove a checkmate bound from a supplied FEN and retain the full reply tree."""
import chess


def certify(fen, attacking_turns):
    board = chess.Board(fen)
    attacker = board.turn
    visited = 0
    # Within five plies a new game from FEN cannot reach a fivefold repetition.
    # The source cases are far from the 50-move claim boundary; refuse other cases.
    limit = 2 * attacking_turns - 1
    assert board.halfmove_clock + limit < 100
    memo = {}

    def solve(remaining, at_root=False):
        nonlocal visited
        visited += 1
        key = (board._transposition_key(), remaining, at_root)
        if key in memo:
            return memo[key]
        if board.is_checkmate():
            return {} if board.turn != attacker else None
        if remaining == 0 or board.is_insufficient_material():
            return None
        our_turn = board.turn == attacker
        children = {}
        legal = list(board.legal_moves)
        for move in legal:
            if our_turn and remaining == 1 and not board.gives_check(move):
                continue
            board.push(move)
            child = solve(remaining - 1)
            board.pop()
            if child is not None:
                children[move.uci()] = child
                if our_turn and not at_root:
                    break
            elif not our_turn:
                memo[key] = None
                return None
        result = children or None
        memo[key] = result
        return result

    for shorter in range(1, limit, 2):
        if solve(shorter, True) is not None:
            raise ValueError('Faster forced mate: ' + fen)
    tree = solve(limit, True)
    assert tree, fen
    return tree, visited


def verify_tree(board, tree, attacker, plies):
    if not tree:
        assert board.is_checkmate() and board.turn != attacker
        return 1
    assert plies > 0 and not board.is_game_over(claim_draw=True)
    legal = {m.uci() for m in board.legal_moves}
    if board.turn == attacker:
        assert set(tree) <= legal
    else:
        assert set(tree) == legal
    leaves = 0
    for move, continuation in tree.items():
        board.push_uci(move)
        leaves += verify_tree(board, continuation, attacker, plies - 1)
        board.pop()
    return leaves
