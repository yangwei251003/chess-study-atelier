import { Chess } from 'chess.js'
import { explain, playUci, quickAnalysis, rootCommand, verifiedMoves } from './coach.js'
import { borrowEngine, subscribe } from './worker-client.js'
export { quickAnalysis } from './coach.js'
export { warmEngine, isEngineReady, releaseEngine } from './worker-client.js'

const source = 'Stockfish 19 Lite NNUE'
const aborted = () => new DOMException('分析已取消', 'AbortError')
let queue = Promise.resolve(), current

function withSignal(job, signal) {
  return new Promise((resolve, reject) => {
    const cancel = () => reject(aborted())
    if (signal.aborted) { cancel(); return }
    signal.addEventListener('abort', cancel, {once:true})
    job.then(resolve, reject).finally(() => signal.removeEventListener('abort', cancel))
  })
}

function readInfo(line, white) {
  if (!line.startsWith('info depth ') || /upperbound|lowerbound/.test(line)) return
  const depth = /\bdepth (\d+)/.exec(line)
  const score = /\bscore (cp|mate) (-?\d+)/.exec(line)
  const pv = /\bpv (.+)$/.exec(line)
  if (!depth || !score || !pv) return
  const n = +score[2] * (white ? 1 : -1)
  return { slot:+(/\bmultipv (\d+)/.exec(line)?.[1] || 1), depth:+depth[1], pv:pv[1].trim().split(/\s+/),
    score:score[1]==='cp' ? n/100 : null, ...(score[1]==='mate' ? {mate:n} : {}) }
}

function search(engine, position, fen, ms, count, signal, only=[]) {
  const white = new Chess(fen).turn()==='w'
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(aborted()); return }
    // Keep the newest estimate of each actual move. A partially completed iteration can reorder slots.
    const estimates = new Map()
    let stopTimer, deadline, stopping=false
    function finish(value, error) {
      clearTimeout(stopTimer);clearTimeout(deadline)
      engine.receiver=engine.failed=undefined
      signal.removeEventListener('abort', stop)
      if (signal.aborted) reject(aborted())
      else if (error) reject(error)
      else resolve(value)
    }
    function stop() {
      if (stopping) return
      stopping=true
      stopTimer=setTimeout(()=>engine.close(Error('引擎停止应答，可重新分析')),850)
      try {engine.send('stop')} catch(error){finish(null,error)}
    }
    function row(estimate) {
      const pv=verifiedMoves(fen,estimate.pv,14)
      return {move:pv[0]||'', pv, depth:estimate.depth,score:estimate.score,...(estimate.mate!==undefined?{mate:estimate.mate}:{})}
    }
    engine.failed = error => finish(null,error)
    engine.receiver = line => {
      if (line.startsWith('bestmove ')) {
        if (signal.aborted) {finish();return}
        const best = line.split(/\s+/)[1]
        const sorted = [...estimates.values()].sort((a,b)=>b.depth-a.depth || a.slot-b.slot)
        const first = row(estimates.get(best) || {pv:[best],depth:0,score:null})
        if (!first.move) {finish(null,Error('引擎未返回合法着法'));return}
        const others = sorted.filter(v=>v.pv[0]!==best).slice(0,count-1).map(row).filter(v=>v.move)
        finish([first,...others])
      } else {
        const info = readInfo(line,white)
        if(info)estimates.set(info.pv[0],info)
      }
    }
    signal.addEventListener('abort',stop,{once:true})
    deadline=setTimeout(stop,ms+1800)
    try {
      engine.send('setoption name MultiPV value '+count)
      engine.send(position)
      engine.send('go movetime '+ms+(only.length?' searchmoves '+only.join(' '):''))
    } catch(error){finish(null,error)}
  })
}

function along(command,move) {return command + (command.includes(' moves ') ? ' ' : ' moves ') + move}
function detail(fen,row) {return {...row,explanation:explain(fen,row.pv)}}

async function run(fen, opts, signal) {
  const board = new Chess(fen)
  const position = rootCommand(fen,opts.rootFen,opts.history)
  const subscribeOff = subscribe(opts.onStatus)
  const status = text => {try {opts.onStatus?.(text)} catch {}}
  try {
    if (board.isGameOver()) return {move:'',pv:[],depth:0,score:board.isCheckmate()?null:0,
      ...(board.isCheckmate()?{winner:board.turn()==='w'?'b':'w'}:{}),source:'终局',
      explanation:board.isCheckmate()?'当前局面已将死。':'当前局面已和棋。',replyLines:[],alternatives:[]}
    let engine
    try {engine=await withSignal(borrowEngine(),signal)}
    catch(error) {
      if(signal.aborted)throw aborted()
      return {...quickAnalysis(fen),warning:error.message}
    }
    const budget = Math.max(80,Math.min(60000,Math.round(Number(opts.ms)||2400)))
    const multi = opts.alternatives!==false
    const count = multi?3:1
    const compareMove = opts.played && verifiedMoves(fen,[opts.played])[0]
    const pairBudget=compareMove?Math.floor(budget*.26):0
    const replyBudget=multi?Math.floor((budget-pairBudget)*.25):0
    status('本机搜索候选着')
    const candidates=await search(engine,position,fen,Math.max(60,budget-pairBudget-replyBudget),count,signal)
    const primary=candidates[0]
    const result={...detail(fen,primary),source,replyLines:[],alternatives:candidates.slice(1).map(row=>detail(fen,row))}
    playUci(board,primary.move)
    const replyRow=(title,moves)=>({title,moves,explanation:explain(fen,moves)})
    if(primary.pv.length>=2)result.replyLines.push(replyRow('主变 · 对手的预计应手',primary.pv))
    if(multi && !board.isGameOver()) {
      status('核对对手的其他抵抗')
      const lines=await search(engine,along(position,primary.move),board.fen(),Math.max(60,replyBudget),2,signal)
      if(!result.replyLines.length)result.replyLines.push(replyRow('主变 · 对手的预计应手',[primary.move,...lines[0].pv]))
      const second=lines.find(row=>row.move!==result.replyLines[0].moves[1])
      if(second)result.replyLines.push(replyRow('变例 · 对手的另一种抵抗',[primary.move,...second.pv]))
    }
    if(compareMove) {
      if(compareMove===primary.move) {
        result.comparison={best:primary.move,played:compareMove,depth:primary.depth,lines:[detail(fen,primary)],loss:0,explanation:'实战着与本次搜索首选相同。'}
      } else {
        status('在相同条件下比较实战着')
        const pair=await search(engine,position,fen,Math.max(80,pairBudget),2,signal,[primary.move,compareMove])
        const best=pair.find(row=>row.move===primary.move),played=pair.find(row=>row.move===compareMove)
        const loss=best?.score!=null && played?.score!=null ? Math.round((best.score-played.score)*(board.turn()==='b'?1:-1)*100)/100 : null
        result.comparison={best:primary.move,played:compareMove,depth:Math.min(...pair.map(row=>row.depth)),
          lines:pair.map(row=>detail(fen,row)),loss,explanation:played?explain(fen,played.pv):'这次短搜索尚未给出实战着的完整比较。'}
      }
    }
    return result
  } finally {subscribeOff()}
}

/** FEN is the position before opts.played. Signed pawn scores and signed mate distances use White's perspective. */
export function analyse(fen,opts={}) {
  current?.abort()
  const controller=new AbortController()
  current=controller
  const cancel=()=>controller.abort()
  if(opts.signal?.aborted)cancel()
  else opts.signal?.addEventListener('abort',cancel,{once:true})
  const task=queue.then(()=> {
    if(controller.signal.aborted)throw aborted()
    return run(fen,opts,controller.signal)
  })
  queue=task.catch(()=>{})
  return withSignal(task,controller.signal).finally(()=>{
    opts.signal?.removeEventListener('abort',cancel)
    if(current===controller)current=undefined
  })
}
