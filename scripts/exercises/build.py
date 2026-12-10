"""Build the web content from reproducible evidence. No network calls."""
import json
from pathlib import Path
from urllib.parse import urlencode

import chess
from topics import TACTICS, MATES
from plans import PLANS
from proofs import verify_tree

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
OUTPUT = ROOT/'public/content/exercises.json'
NAMES = {chess.KING:'王',chess.QUEEN:'后',chess.ROOK:'车',chess.BISHOP:'象',chess.KNIGHT:'马',chess.PAWN:'兵'}
VALUE = {chess.PAWN:1,chess.KNIGHT:3,chess.BISHOP:3,chess.ROOK:5,chess.QUEEN:9}
sq = chess.square_name

def read(name):
    return json.loads((HERE/name).read_text(encoding='utf8'))

def name_at(board, square):
    return NAMES[board.piece_type_at(square)]+'（'+sq(square)+'）'

def material(board, color):
    return sum(count*(len(board.pieces(piece,color))-len(board.pieces(piece,not color))) for piece,count in VALUE.items())

def restrictions(board):
    king=board.king(board.turn)
    blocked=[];controlled=[]
    for target in chess.SquareSet(chess.BB_KING_ATTACKS[king]):
        if board.color_at(target)==board.turn:
            blocked.append(sq(target))
        else:
            trial=board.copy(stack=False)
            trial.remove_piece_at(king)
            trial.remove_piece_at(target)
            trial.set_piece_at(target,chess.Piece(chess.KING,board.turn))
            guards=list(trial.attackers(not board.turn,target))
            if guards:controlled.append(sq(target)+'由'+name_at(trial,guards[0])+'控制')
    parts=['守王在 '+sq(king)+'。']
    if blocked:parts.append('己子堵住 '+'、'.join(blocked)+'。')
    if controlled:parts.append('；'.join(controlled[:3])+'。')
    return ''.join(parts)

def observe(board, text):
    move=board.parse_uci(text);piece=board.piece_type_at(move.from_square);us=board.turn
    castling=board.is_castling(move)
    captured=chess.PAWN if board.is_en_passant(move) else board.piece_type_at(move.to_square)
    was_check=board.is_check()
    before={square for square,p in board.piece_map().items() if p.color!=us and p.piece_type not in [chess.PAWN,chess.KING] and board.is_attacked_by(us,square)}
    board.push(move)
    if board.is_checkmate():
        return name_at(board,move.to_square)+'落定后将死。'+restrictions(board)
    if board.is_stalemate():return '守方没有合法着，王并未受将，局面逼和。'
    if board.is_insufficient_material():return '盘上剩余子力不足以将死，局面和棋。'
    parts=[]
    if castling:parts.append('王完成易位，车同时进入 '+sq(chess.square(5 if chess.square_file(move.to_square)==6 else 3,chess.square_rank(move.to_square)))+'。')
    elif captured:parts.append(NAMES[piece]+'从 '+sq(move.from_square)+' 吃去'+NAMES[captured]+'，落在 '+sq(move.to_square)+'。')
    else:parts.append(NAMES[piece]+'从 '+sq(move.from_square)+' 调到 '+sq(move.to_square)+'。')
    if move.promotion:parts.append('抵达底线后升变为'+NAMES[move.promotion]+'。')
    if board.is_check():
        checks=list(board.checkers());defenses=board.legal_moves.count()
        origin='、'.join(name_at(board,c) for c in checks)
        parts.append(('形成双将，' if len(checks)>1 else '')+origin+'正在将军，守方有 '+str(defenses)+' 种合法应将。')
    elif was_check:parts.append('这着化解了上一步的将军。')
    new_targets=[s for s,p in board.piece_map().items() if p.color!=us and p.piece_type not in [chess.PAWN,chess.KING] and s not in before and board.is_attacked_by(us,s)]
    if new_targets:
        parts.append('新进入攻击范围的有'+'、'.join(name_at(board,s) for s in new_targets[:2])+'。')
    if len(parts)==1:
        friends=[s for s in board.attacks(move.to_square) if board.color_at(s)==us and board.piece_type_at(s)!=chess.KING and board.is_attacked_by(not us,s)]
        if friends:parts.append('从新格支援正在受攻的'+name_at(board,friends[0])+'。')
        elif not captured:
            targets=[s for s in board.attacks(move.to_square) if board.color_at(s)!=us]
            if targets:
                ordered=sorted(targets,key=lambda s:(chess.square_distance(s,board.king(not us)),s))
                parts.append('留意它在 '+sq(ordered[0])+' 一带的控制。')
    return ''.join(parts)

def variation(name,fen,moves,text=''):
    board=chess.Board(fen)
    notes=[observe(board,m) for m in moves]
    if text:notes[0]=text+' '+notes[0]
    return dict(name=name,moves=moves,notes=notes)

def puzzle_studies():
    seeds=read('puzzle-seeds.json');proofs=read('mate-proofs.json')
    for key, rows in seeds.items():
        mate=key in MATES
        topic,idea=(MATES if mate else TACTICS)[key]
        for index,row in enumerate(rows):
            before=chess.Board(row['FEN'])
            setup,*solution=row['Moves'].split()
            setup_san=before.san(before.parse_uci(setup))
            before.push_uci(setup)
            turn=before.turn
            id_=row['PuzzleId'];fen=before.fen()
            line=variation('题解主线',fen,solution)
            side='白' if turn else '黑'
            out=dict(id=('mate-' if mate else 'tactic-')+id_,category='mate' if mate else 'tactic',
                     topic=topic,theme=key,title=topic+' · 第'+str(index+1)+'局',
                     subtitle='实战例 '+str(index+1)+' · '+('白先' if turn else '黑先'),
                     description='对手刚走 '+setup_san+'。'+idea,fen=fen,lines=[line],
                     source={'title':'Lichess 实战题 '+id_+' · CC0','url':'https://lichess.org/training/'+id_,
                             'gameUrl':row['GameUrl'],'license':'CC0-1.0','sourceId':id_},
                     accepted=[solution[0]],goal='计算并在盘上走出题解关键着。')
            if mate:
                proof=proofs[id_];out['proof']=proof;out['mateIn']=proof['maxMoves']
                out['accepted']=list(proof['tree']);out['goal']=side+'方在 '+str(proof['maxMoves'])+' 着内强制将死对手。'
                verify_tree(before,proof['tree'],turn,len(solution))
                for m in solution:before.push_uci(m)
                assert before.is_checkmate()
                out['subtitle']+=' · '+str(proof['maxMoves'])+' 着杀'
            else:
                balance=material(before,turn)
                for m in solution:before.push_uci(m)
                delta=material(before,turn)-balance
                line['notes'][-1]+=' 至此按后9、车5、象马3、兵1粗计，'+side+'方相对起点的净子力变化为 '+('%+d' % delta)+'。'
                out['answerBasis']='实战题库给出的训练主线'
            yield out

def tablebase_studies():
    seeds=read('ending-seeds.json');evidence=read('tablebase-evidence.json')
    opposites={'win':'loss','loss':'win','draw':'draw'}
    for idx,(seed,trail) in enumerate(zip(seeds,evidence,strict=True)):
        key,topic,title,fen,intro=seed
        board=chess.Board(fen)
        root=trail[0];root_wdl=root['category'];turn=board.turn
        assert root_wdl in opposites
        def acceptable(position):
            moves=position['moves']
            immediate=[m for m in moves if m['category']=='loss' and m['dtm']==0]
            if immediate:return immediate
            return [m for m in moves if m['category']==opposites[position['category']]]
        acceptable_root=acceptable(root)
        moves=[];notes=[]
        for pos in trail:
            pick=next(m for m in acceptable(pos) if m['uci']==pos['played']);m=pick['uci']
            notes.append(observe(board,m))
            if not board.is_game_over():
                result=pick['category']
                if result=='draw':notes[-1]+=' 表库在这一节点判和。'
                elif result=='loss':notes[-1]+=' 表库判行棋后的对方例负。'
                elif result=='win':notes[-1]+=' 表库判行棋后的对方例胜。'
            moves.append(m)
        root_white=root_wdl if turn else opposites[root_wdl]
        label={'win':'白胜','draw':'和棋','loss':'黑胜'}[root_white]
        lines=[dict(name='表库示范',moves=moves,notes=notes)]
        if key=='lucena' and moves[-1]=='d4b4':
            notes[2]+=' 车在第四横线等候遮将。'
            notes[-1]+=' 这就是搭桥：白车挡在白王与黑车之间，黑若换车，白王能回吃并护送 b 兵升变。'
        if key=='philidor' and fen.startswith('8/'):
            notes[0]+=' 保持第六横线的封锁，阻止白王提前越过。'
            notes[3]+=' 白兵走到第五横线以后，白王失去了在兵前藏身的空间。'
        # Carry a rule-safe counterexample when the goal changes at a single move.
        accepted={m['uci'] for m in acceptable_root}
        other=next((m for m in root['moves'] if m['uci'] not in accepted),None)
        if title=='后王配合与逼和陷阱':
            other=next(m for m in root['moves'] if m['uci']=='b5b6')
        if other:
            b=chess.Board(fen);text=observe(b,other['uci'])
            label2={'win':'轮到走的一方例胜','draw':'和棋','loss':'轮到走的一方例负'}[other['category']]
            lines.append(dict(name='比较另一着',moves=[other['uci']],notes=[text+' 表库结论为'+label2+'。']))
        if acceptable_root and acceptable_root[0]['dtm']==0 and root_wdl=='win':goal='寻找一步将死，避免逼和。'
        elif root_wdl=='draw':goal='找出维持理论和棋的应法。'
        elif root_wdl=='win':goal='选择一着保留理论胜势的应法。'
        else:goal='从防守方试走，观察对手怎样兑现理论胜势。'
        yield dict(id='ending-'+key+'-'+str(1+idx%2),category='ending',topic=topic,theme=key,title=title,description=intro,
                   subtitle=('白先' if turn else '黑先')+' · 表库 '+label,fen=fen,goal=goal,accepted=sorted(accepted),
                   pairedId='ending-'+key+'-'+str(2-idx%2),lines=lines,
                   tablebase=dict(wdl=root_wdl,outcomeForWhite=root_white,dtz=root['dtz'],dtm=root['dtm'],
                                  perspective='side-to-move',scope='standard',halfmoveClock=chess.Board(fen).halfmove_clock),
                   source=dict(title='Lichess Syzygy 表库 · 本项目选位与评注',url='https://tablebase.lichess.ovh/standard?'+urlencode({'fen':fen})))

def strategy_studies():
    report=read('plan-evidence.json')
    for i,(plan,evidence) in enumerate(zip(PLANS,report['rows'],strict=True)):
        key,topic,title,opening,idea,options=plan;fen=evidence['fen'];lines=[]
        for option in evidence['lines']:
            line=variation(option['name'],fen,option['moves'],option['observation'])
            line['analysis']={k:option[k] for k in ('authoredPlies','depth','evaluation')}
            line['analysis']['perspective']='root-side'
            point=option['evaluation'];perspective='白方' if chess.Board(fen).turn else '黑方'
            evaluation=('预报将死距离 '+str(point['mate']) if 'mate' in point else '评分 '+('%+.2f' % (point['cp']/100)))
            line['notes'][option['authoredPlies']-1]+=' 在给定分支的此处，'+report['engine']+' 深度16，从'+perspective+'看'+evaluation+'。'
            if title=='异侧易位后的速度' and option['name']=='先推进 h 兵':
                line['notes'][0]+=' 此处 h4 代价很大：检查 …Nxd4 对白方中路的打击，比兵攻快了一拍。'
            lines.append(line)
        yield dict(id='strategy-'+key+'-'+str(i%2+1),category='strategy',topic=topic,theme=key,title=title,
                   description=idea,subtitle=('白先' if chess.Board(fen).turn else '黑先')+' · 两种方案',
                   fen=fen,startingMoves=opening.split(),lines=lines,goal='试演两种方案，比较最先变化的攻防关系。',
                   studyMode='compare',pairedId='strategy-'+key+'-'+str(2-i%2),
                   source={'title':'原创对照 · '+report['engine']+' 深度 16 续着','url':'https://github.com/official-stockfish/Stockfish'})

if __name__=='__main__':
    studies=[*puzzle_studies(),*tablebase_studies(),*strategy_studies()]
    assert len({x['id'] for x in studies})==len(studies)
    output=OUTPUT;output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps(studies,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    print(len(studies),'studies at',output)
