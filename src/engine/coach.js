import { Chess, DEFAULT_POSITION } from 'chess.js'

const names = { p:'兵', n:'马', b:'象', r:'车', q:'后', k:'王' }
const points = { p:1, n:3.2, b:3.3, r:5, q:9, k:0 }
export const uci = move => move.from + move.to + (move.promotion || '')
const sideName = color => color === 'w' ? '白方' : '黑方'
const other = color => color === 'w' ? 'b' : 'w'
const notation = /^[a-h][1-8][a-h][1-8][qrbn]?$/

export function playUci(game, text) {
  if (!notation.test(text)) throw new Error('无效坐标着法')
  return game.move({ from:text.slice(0,2), to:text.slice(2,4), ...(text[4] ? {promotion:text[4]} : {}) })
}

// Keep the repetition context when the caller has it. A standalone FEN cannot supply it.
export function rootPosition(fen, rootFen, history) {
  if (!history?.length) {
    const board = new Chess(fen)
    return {board, command:'position fen ' + board.fen()}
  }
  const game = new Chess(rootFen || DEFAULT_POSITION)
  const start = game.fen()
  for (const text of history) playUci(game, text)
  if (game.fen() !== new Chess(fen).fen()) throw new Error('局面和历史着序不一致')
  return {board:game, command:'position fen ' + start + ' moves ' + history.join(' ')}
}

function activity(piece, square) {
  const x = square.charCodeAt(0)-97, y = +square[1]-1
  const center = 3.5-(Math.abs(3.5-x)+Math.abs(3.5-y))/2
  const progress = piece.color === 'w' ? y : 7-y
  if (piece.type === 'p') return progress*.045 + center*.04
  if (piece.type === 'n' || piece.type === 'b') return center*.11 + (progress>0?.1:0)
  return 0
}

function cheap(game) {
  const candidates = game.moves({verbose:true})
  let best = null, max = -Infinity
  for (const move of candidates) {
    const piece = {color:move.color,type:move.piece}
    let value = (points[move.captured] || 0) + activity(piece,move.to)-activity(piece,move.from)
    if (move.san.endsWith('#')) return move
    if (move.promotion) value += points[move.promotion]-1
    if (move.san.startsWith('O-O')) value += .65
    if (move.san.endsWith('+')) value += .06
    const after = new Chess(move.after)
    if (after.isAttacked(move.to,other(move.color))) {
      const defended = after.isAttacked(move.to,move.color)
      value -= points[move.promotion || move.piece] * (defended ? .13 : .92)
    }
    if (value > max) { max = value; best = move }
  }
  return best
}

export function verifiedMoves(fen, line, limit = 12) {
  const game = new Chess(fen), result=[]
  for (const m of line.slice(0,limit)) {
    try { playUci(game,m); result.push(m) } catch { break }
  }
  return result
}

function currentThreat(game) {
  if (game.isCheck()) return sideName(game.turn())+'正被将军，先检查能否移王、挡将或吃掉将军子。'
  const turn=game.turn(), candidates = game.board().flat().filter(p=>
    p && p.color===turn && p.type!=='k' && game.isAttacked(p.square,other(turn)))
  candidates.sort((a,b)=>points[b.type]-points[a.type])
  const target=candidates[0]
  return target ? sideName(turn)+'的'+target.square+'格'+names[target.type]+'受到攻击，需连同保护子一起计算。' : ''
}

function facts(game, m) {
  const before = game.fen(), result=playUci(game,m)
  const piece=names[result.piece], dest=result.to, their=other(result.color)
  const ideas=[]
  if(result.san.endsWith('#')) return {san:result.san,idea:'封住对方全部解将手段',weight:10}
  if(game.isStalemate())return {san:result.san,idea:'对方未被将军却已无合法着，形成逼和',weight:10}
  if(result.san.startsWith('O-O')) ideas.push(result.san.startsWith('O-O-O')?'向后翼易位，王和车同时转位':'向王翼易位，王和车同时转位')
  if(result.captured) ideas.push(result.isEnPassant()?'吃过路兵，同时改变相邻两列的兵形':'吃下对方的'+names[result.captured])
  if(result.promotion)ideas.push('升变为'+names[result.promotion])
  if(game.isCheck())ideas.push(game.moves().length===1?'将军，对方仅有一种合法解将':'将军，迫使对方应将')
  const prior=new Chess(before)
  const attacks=game.board().flat().filter(p=>p && p.color===their && ['q','r','b','n'].includes(p.type)
    && game.attackers(p.square,result.color).includes(dest) && !prior.attackers(p.square,result.color).includes(result.from))
  attacks.sort((a,b)=>points[b.type]-points[a.type])
  if(attacks.length)ideas.push('新攻'+attacks.slice(0,2).map(p=>p.square+'格'+names[p.type]).join('和'))
  const protectedPawn=game.board().flat().find(p=>p && p.color===result.color && p.square!==dest && p.type !== 'k'
    && game.isAttacked(p.square,their) && game.attackers(p.square,result.color).includes(dest)
    && !prior.attackers(p.square,result.color).includes(result.from))
  if(!ideas.length && protectedPawn)ideas.push('给受攻的'+protectedPawn.square+'格'+names[protectedPawn.type]+'增加保护')
  if(!ideas.length && prior.isAttacked(result.from,their) && !game.isAttacked(dest,their))ideas.push(piece+'脱离受攻的'+result.from+'格')
  if(!ideas.length && result.piece==='p' && ['d4','d5','e4','e5'].includes(dest))ideas.push('把兵推进中心，改变相邻斜线的控制')
  if(!ideas.length && ['n','b'].includes(result.piece) && result.from[1]===(result.color==='w'?'1':'8'))ideas.push('从底线出'+piece+'，加入争夺')
  if(!ideas.length) ideas.push('将'+piece+'调至'+dest)
  return {san:result.san,idea:ideas.slice(0,2).join('，'),weight:result.promotion?8:result.captured?7:game.isCheck()?6:attacks.length?5:protectedPawn?3:1}
}

export function explain(fen, pv) {
  if (!pv?.length) return '当前局面没有可展示的续着。'
  const game = new Chess(fen), threat=currentThreat(game)
  const steps=[]
  for(const m of pv.slice(0,9)){try{steps.push(facts(game,m))}catch{break}}
  if(!steps.length) return '当前局面没有可核验的续着。'
  const [first,reply,answer]=steps
  let text=threat+'可试 '+first.san+'，'+first.idea+'。'
  if(reply)text+='若对手 '+reply.san+'，'+reply.idea+'；'
  if(answer)text+='我方可接 '+answer.san+'，'+answer.idea+'。'
  else if(reply)text=text.slice(0,-1)+'。'
  const later=steps.slice(4).filter((step,i)=>i%2===0 && step.weight>=5).sort((a,b)=>b.weight-a.weight)[0]
  if(later)text+='沿这条线还有 '+later.san+'，'+later.idea+'。'
  return text
}

export function quickAnalysis(fen) {
  const game=new Chess(fen)
  if (game.isGameOver()) return terminalResult(game)
  const first=cheap(game), line=first?[uci(first)]:[]
  if(first){playUci(game,line[0]);const second=cheap(game);if(second)line.push(uci(second))}
  return {move:line[0]||'',pv:line,depth:first?1:0,score:null,source:first?'本机快速候选':'终局',explanation:first?explain(fen,line):'此局面没有合法着。',replyLines:[],alternatives:[]}
}

export function terminalResult(board) {
  const mate=board.isCheckmate()
  const reason=mate?'当前局面已将死。':board.isThreefoldRepetition()?'相同局面已出现三次。':
    board.isStalemate()?'轮到走棋的一方未被将军，但没有合法着，形成逼和。':
    board.isInsufficientMaterial()?'现有子力不足以将死。':'当前局面已和棋。'
  return {move:'',pv:[],depth:0,score:mate?null:0,...(mate?{winner:other(board.turn())}:{}),
    source:'终局',explanation:reason,replyLines:[],alternatives:[]}
}
