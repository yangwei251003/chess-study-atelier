"""Extract the historical moves and metadata, with original position-specific teaching notes."""
import io,json,re,sys,pathlib,tempfile,concurrent.futures
import chess,chess.pgn,requests
ROOT=pathlib.Path(__file__).resolve().parent.parent
CACHE=pathlib.Path(tempfile.gettempdir())/'intchess-atelier-scores'; CACHE.mkdir(exist_ok=True)
years=[1886,1889,1894,1908,1921,1927,1935,1960,1972,1985,2000]
names={'Steinitz':'斯坦尼茨','Zukertort':'朱克托特','Chigorin':'奇戈林','Lasker':'拉斯克','Tarrasch':'塔拉什','Capablanca':'卡帕布兰卡','Alekhine':'阿廖欣','Euwe':'尤伟','Tal':'塔尔','Botvinnik':'鲍特维尼克','Fischer':'菲舍尔','Spassky':'斯帕斯基','Kasparov':'卡斯帕罗夫','Karpov':'卡尔波夫','Kramnik':'克拉姆尼克','Anand':'阿南德','Carlsen':'卡尔森'}
pieces=' 兵马象车后王'
def zh(name):return next((v for k,v in names.items() if k.lower() in name.lower()), name.split(',')[0])
def fetch(year):
 url=f'https://raw.githubusercontent.com/mainali123/Chess-Dataset/5721c8a71a0f9850d54fe6d5b2d8060abcab1357/World_Chess_Champoinship/WorldChamp{year}.pgn';f=CACHE/f'{year}.pgn'
 if not f.exists():
  for retry in range(3):
   try:
    req=requests.get(url,timeout=24);req.raise_for_status();assert b'[Event ' in req.content
    f.write_bytes(req.content);break
   except Exception:
    if retry==2:raise RuntimeError(f'Could not fetch the pinned {year} match from {url}')
 games=[];buf=io.StringIO(f.read_bytes().decode('latin1'))
 while g:=chess.pgn.read_game(buf):
  if not g.errors and len(list(g.mainline_moves()))>=25:games.append(g)
 return [(g,year,url) for g in games]
def purpose(b,m):
 name=pieces[b.piece_type_at(m.from_square)];to=chess.square_name(m.to_square)
 check=b.gives_check(m);capture=b.is_capture(m);taken=b.piece_type_at(m.to_square) or chess.PAWN
 a=b.copy(stack=False);a.push(m)
 if a.is_checkmate():return '封住了所有合法解将线路，形成将死。',12
 if b.is_castling(m):return '王车易位完成。王离开中央，同时车靠近中心线。',6
 if m.promotion:return '兵到达底线并升变，重新评估双方子力。',8
 if capture:return f'{name}在 {to} 吃掉对方的{pieces[taken]}。'+('同时将军，对手要先应将。' if check else '沿实战续着核对对手能否回吃或获得先手。'),3+taken
 if check:return f'{name}走到 {to} 将军，下一步须从吃子、遮挡或移王中寻找合法应对。',6
 old=set(b.attacks(m.from_square));new=[s for s in a.attacks(m.to_square) if s not in old and a.piece_at(s) and a.color_at(s)!=b.turn and a.piece_type_at(s) in (2,3,4,5)]
 if new:return f'{name}落在 {to}，新攻击 {chess.square_name(new[0])} 的{pieces[a.piece_type_at(new[0])]}。先判断对方是否有反先或防守资源。',5
 if b.piece_type_at(m.from_square)==1 and chess.square_file(m.to_square) in (3,4):return f'兵推进到 {to}，改变中心兵的接触点；比较兑兵与保持张力后的开放线路。',4
 if b.piece_type_at(m.from_square) in (2,3) and chess.square_rank(m.from_square) in (0,7):return f'{name}从底线出动到 {to}，观察它能支援哪个中心格。',4
 return f'{name}从 {chess.square_name(m.from_square)} 调到 {to}。先找对手下一步的将军、吃子和直接威胁，再与实战比较。',1
def study(g,year,url,num):
 b=g.board();moves=[];notes=[];weights=[]
 for m in g.mainline_moves():
  n,w=purpose(b,m);moves.append(b.san(m));notes.append(n);weights.append(w);b.push(m)
 size=len(moves); phases=[(4,min(18,size//2)),(max(10,size//3),max(12,2*size//3)),(max(16,2*size//3),size-1)]
 keys=[max(range(i,j),key=lambda x:weights[x]) for i,j in phases]
 h=g.headers; white=zh(h['White']);black=zh(h['Black']);round=h.get('Round','?')
 plans=[]
 for color in (0,1):
  idx=max(range(4+color,min(24,size),2),key=lambda i:weights[i])
  plans.append(('白方' if color==0 else '黑方')+f'在 {idx//2+1}. '+moves[idx]+' 后，'+notes[idx])
 return dict(id=f'master-{year}-{round}-{num}',category='master',topic=f'{year} 世界冠军赛',title=f'{white} － {black}',subtitle=f'{year} 世界冠军赛 · 第 {round} 局',description=' '.join(plans),source={'title':f'世界冠军赛 {year} · 第 {round} 局原始着法','url':url},fen=chess.STARTING_FEN,players=[h['White'],h['Black']],result=h.get('Result','*'),keys=keys,lines=[{'name':'实战主线','moves':moves,'notes':notes}])
if __name__=='__main__':
 with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex: pools=[v for v in ex.map(fetch,years) if v]
 selection=[]
 for i in range(10):
  for games in pools:
   decisive=sorted(games,key=lambda v:v[0].headers.get('Result')=='1/2-1/2')
   if i<len(decisive):selection.append(decisive[i])
   if len(selection)==50:break
  if len(selection)==50:break
 assert len(selection)==50
 data=[study(*v,i) for i,v in enumerate(selection)]
 (ROOT/'public/content/masters.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),encoding='utf8')
 print('Accepted',len(data),'games,',sum(len(s['lines'][0]['moves']) for s in data),'plies from',len(pools),'matches.')
