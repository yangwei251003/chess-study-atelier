import pathlib,sys,json
from playwright.sync_api import sync_playwright
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4173/'
with sync_playwright() as w:
 b=w.chromium.launch(channel='msedge',headless=True,args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
 c=b.new_context(viewport={'width':1366,'height':900});p=c.new_page();errs=[]
 p.on('pageerror',lambda e:errs.append(str(e)))
 def click(css):p.locator(css).first.click(timeout=7000)
 def act(s):click('[data-action="'+s+'"]')
 def text(id):return p.locator(id).first.inner_text()
 def state():return p.evaluate("JSON.parse(localStorage.getItem('atelier:session'))")
 def saved(n):p.wait_for_function("n=>JSON.parse(localStorage.getItem('atelier:session')).trail.length===n",arg=n,timeout=12000)
 def idle():p.wait_for_selector('.atelier-board[data-phase=idle]',timeout=7000)
 def mv(a,b):click('[data-square="'+a+'"]');click('[data-square="'+b+'"]')
 def imp(raw):
  act('import');p.locator('#paste').fill(raw);act('do-import');p.wait_for_selector('dialog[open]',state='hidden')
 p.goto(url,wait_until='domcontentloaded');saved(6)
 p.evaluate("localStorage.setItem('chess-atelier.audio.v1',JSON.stringify({music:false,voice:false}))");p.reload();saved(6)
 act('hint');p.wait_for_selector('[data-preview="2"]');fen=p.locator('.atelier-board').get_attribute('data-fen')
 click('[data-preview="1"]');p.wait_for_timeout(1100);act('back-preview');assert p.locator('.atelier-board').get_attribute('data-fen')==fen;assert state()['p']==6
 mv('d2','d3');saved(8);assert state()['trail'][-2:]==['d2d3','f8c5'];act('restore');saved(6)
 act('mode');click('[data-mode="memorize"]');assert 'Ng5' not in text('#score');mv('d2','d4');p.wait_for_timeout(130);assert state()['p']==6 and p.evaluate("JSON.parse(localStorage.getItem('atelier:learning')).some(e=>e.kind==='mistake')")
 act('mode');click('[data-mode="read"]');saved(0);click('[data-tab="lines"]');click('[data-line="2"]');act('next');saved(1)
 click('[data-tab="notes"]');p.locator('#note').fill('两种中心计划');act('save-note');act('star');p.reload();saved(1);click('[data-tab="notes"]');assert p.locator('#note').input_value()=='两种中心计划'
 act('library');click('[data-cat="mate"]');assert p.locator('.studycard').count()>0;click('.studycard');assert '将杀' in text('.eyebrow')
 act('masters');click('.studycard');click('.nodes [data-ply]');act('hint');assert '原生' in text('.hint');act('plan');act('plan-config');p.select_option('#p-minutes','60');act('save-plan');assert '60' in text('.journal');click('[data-task="swap|0"]');click('[data-task="done|0"]');assert '已完成' in text('.journal')
 imp('1. e4 e5 {中心} (1... c5 2. Nf3) 2. Nf3 *');click('[data-tab="lines"]');assert p.locator('.linebtn').count()==2;act('end');saved(3);click('[data-tab="coach"]');act('compare');p.wait_for_timeout(400);act('cancel')
 imp('7k/P7/8/8/8/8/5K2/8 w - - 0 1');mv('a7','a8');p.wait_for_selector('[data-promote="a7a8n"]');assert p.locator('[data-promote]').count()==4;click('[data-promote="a7a8n"]');saved(1);assert state()['trail']==['a7a8n']
 imp('1. f3 e5 2. g4 Qh4#');act('end');saved(4);assert '将杀' in text('#coach-content')
 act('new-free');mv('e2','e4');saved(2);initial=state()['trail'];act('prev');saved(1);act('next');saved(2);assert state()['trail']==initial
 act('deep30');p.wait_for_timeout(140);mv('g1','f3');saved(4);assert not p.locator('.hint').count()
 p.evaluate("navigator.serviceWorker.ready.then(r=>true)");p.reload();saved(4);c.set_offline(True);p.reload();p.wait_for_selector('#board');saved(4);act('library');click('[data-cat="ending"]');assert p.locator('.studycard').count()>0;c.set_offline(False)
 assert not errs,errs;print('PASS preview-restore, manual+reply, memorization, notes/stars, branches, library, masters, plans, import+annotation, promotion, mate, free history, stale search, offline reopen.')
 c.close();b.close()
