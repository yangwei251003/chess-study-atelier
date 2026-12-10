// Independently verify the published JSON, frozen UCI evidence and the mating branches using chess.js.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {Chess}=require('chess.js')
const base=path.resolve(__dirname,'../..')
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'))
const studies=read(path.join(base,'public/content/tactic-extension.json'))
const baseStudies=read(process.argv[2] || path.join(base,'public/content/exercises.json'))
const seeds=read(path.join(__dirname,'seeds.json'))
const evidence=read(path.join(__dirname,'audit.json'))
const position=fen=>fen.split(' ').slice(0,4).join(' ')
const ids=new Set(baseStudies.map(x=>x.id))
const positions=new Set(baseStudies.map(x=>position(x.fen)))
const games=new Set()
const totals={studies:0,double:0,overload:0,checkedPvPlies:0,reviewedDoubleReplies:0,matingLeaves:0}
function uci(move){return move.from+move.to+(move.promotion||'')}
function step(g,u){return g.move({from:u.slice(0,2),to:u.slice(2,4),...(u[4]?{promotion:u[4]}:{})})}
function piece(g,s){const p=g.get(s);return p.color==='w'?p.type.toUpperCase():p.type}
function legalPv(fen,pv){
  const g=new Chess(fen)
  for(const m of pv) {step(g,m);totals.checkedPvPlies++}
}
function verifyMate(g,node,side,left){
  const moves=Object.keys(node)
  if(!moves.length){assert(g.isCheckmate());assert.notEqual(g.turn(),side);totals.matingLeaves++;return}
  assert(left>0)
  if(g.turn()!==side)assert.deepEqual(moves.sort(),g.moves({verbose:true}).map(uci).sort())
  for(const m of moves){step(g,m);verifyMate(g,node[m],side,left-1);g.undo()}
}
for(const s of studies){
  totals.studies++
  assert(!ids.has(s.id));assert(!positions.has(position(s.fen)))
  assert(!games.has(s.source.gameUrl))
  ids.add(s.id);positions.add(position(s.fen));games.add(s.source.gameUrl)
  const seed=seeds.find(x=>x.PuzzleId===s.source.sourceId)
  const [setup,...line]=seed.Moves.split(' ')
  const g=new Chess(seed.FEN)
  step(g,setup);assert.equal(g.fen(),s.fen)
  assert.deepEqual(s.lines[0].moves,line)
  assert.equal(s.lines[0].notes.length,line.length)
  assert(s.accepted.includes(line[0]))
  const proof=s.topicEvidence,attacker=g.turn(),defender=attacker==='w'?'b':'w'
  if(s.proof){
    verifyMate(new Chess(s.fen),s.proof.tree,attacker,s.proof.maxMoves*2-1)
    for(const variation of s.lines.slice(1)){
      assert.equal(variation.moves.length,variation.notes.length)
      const trial=new Chess(s.fen);variation.moves.forEach(m=>step(trial,m));assert(trial.isCheckmate())
    }
  }
  if(s.topic==='过载'){
    totals.overload++
    for(const ref of [proof.defender,proof.firstTarget,proof.secondTarget]){
      assert.equal(piece(g,ref.square),ref.piece)
    }
    assert(g.attackers(proof.firstTarget.square,defender).includes(proof.defender.square))
    assert.deepEqual(g.attackers(proof.secondTarget.square,defender),[proof.defender.square])
  }
  let found=0
  for(const [n,m] of line.entries()){
    const played=step(g,m)
    if(s.topic==='双将' && n%2===0){
      const king=g.findPiece({type:'k',color:defender})[0]
      const attackers=g.attackers(king,attacker).sort()
      if(attackers.length===2){
        found++;assert.equal(n,proof.ply)
        assert.deepEqual(attackers,proof.checkers.map(r=>r.square).sort())
        for(const ref of proof.checkers)assert.equal(piece(g,ref.square),ref.piece)
        const responses=g.moves({verbose:true})
        assert(responses.every(x=>x.piece==='k'));assert.deepEqual(responses.map(uci).sort(),proof.legalReplies)
        totals.reviewedDoubleReplies+=responses.length
      }
    } else if(s.topic==='过载'){
      if(n===0)assert.equal(played.to,proof.firstTarget.square)
      if(n===1){assert.equal(played.from,proof.defender.square);assert.equal(played.to,proof.firstTarget.square)
                 assert.deepEqual(g.attackers(proof.secondTarget.square,defender),[])}
      if(n===2)assert.equal(played.to,proof.secondTarget.square)
    }
  }
  if(s.topic==='双将'){totals.double++;assert.equal(found,1);if(proof.mateIn)assert(g.isCheckmate())}
  const data=evidence[seed.PuzzleId]
  assert.equal(data.engine,'Stockfish 19');assert.equal(data.top[0].move,line[0])
  data.top.forEach(x=>legalPv(s.fen,x.pv))
  if(data.declineRecapture){
    const game=new Chess(s.fen);step(game,line[0]);assert.notEqual(data.declineRecapture.move,line[1])
    legalPv(game.fen(),data.declineRecapture.pv)
  }
}
assert.equal(totals.double,5);assert.equal(totals.overload,5);console.log(totals)
