import { Chess, DEFAULT_POSITION } from "chess.js";
import { parsePgn } from "chessops/pgn";
export { Chess, DEFAULT_POSITION };
export function play(g, m) {
  if (typeof m === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))
    return g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
  return g.move(m);
}
export const uci = (m) => m.from + m.to + (m.promotion || "");
export const key = (fen) => fen.split(" ").slice(0, 4).join(" ");
export function replay(root, moves) {
  const g = new Chess(root);
  for (const m of moves) play(g, m);
  return g;
}
export function notation(root, moves) {
  const g = new Chess(root);
  return moves.map((m) => play(g, m).san);
}
export function indexed(study) {
  if (study._index) return study._index;
  const pos = new Map(),
    paths = study.lines.map((line, l) => {
      const g = new Chess(study.fen);
      return line.moves.map((m, p) => {
        const k = key(g.fen()),
          result = play(g, m);
        if (!pos.has(k)) pos.set(k, []);
        pos.get(k).push({ l, p, m: uci(result), san: result.san });
        return uci(result);
      });
    });
  return (study._index = { pos, paths });
}
function lockedPawns(g) {
  const pieces = g.board().flat().filter(Boolean),
    pawns = pieces.filter((p) => p.type === "p");
  if (
    !pawns.length ||
    pieces.length !== pawns.length + 2 ||
    g.isCheck() ||
    g.fen().split(" ")[3] !== "-"
  )
    return false;
  const step = (s, dx, dy) => {
    const x = s.charCodeAt(0) - 97 + dx,
      y = Number(s[1]) + dy;
    return x >= 0 && x < 8 && y >= 1 && y <= 8 ? "abcdefgh"[x] + y : null;
  };
  for (const pawn of pawns) {
    const dy = pawn.color === "w" ? 1 : -1,
      front = step(pawn.square, 0, dy);
    if (!front || g.get(front)?.type !== "p") return false;
    for (const dx of [-1, 1]) {
      const t = step(pawn.square, dx, dy);
      if (t && g.get(t)?.type === "p" && g.get(t).color !== pawn.color)
        return false;
    }
  }
  for (const side of ["w", "b"]) {
    const opponent = pawns.filter((p) => p.color !== side),
      attacked = new Set(
        opponent.flatMap((p) =>
          [-1, 1].map((dx) => step(p.square, dx, p.color === "w" ? 1 : -1)),
        ),
      );
    const queue = [g.findPiece({ type: "k", color: side })[0]],
      seen = new Set(queue);
    for (const square of queue)
      for (const dx of [-1, 0, 1])
        for (const dy of [-1, 0, 1]) {
          const t = step(square, dx, dy);
          if (!t || seen.has(t) || attacked.has(t)) continue;
          const pc = g.get(t);
          if (pc?.type === "p") {
            if (pc.color !== side) return false;
            continue;
          }
          seen.add(t);
          queue.push(t);
        }
  }
  return true;
}
export function intendedClaims(g) {
  const history = g.history({ verbose: true }),
    present = g.fen(),
    counts = new Map(),
    halves = +present.split(" ")[4];
  if (halves < 99 && history.length < 7) return [];
  for (const fen of [...history.map((m) => m.before), present]) {
    const k = key(fen);
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  return g
    .moves({ verbose: true })
    .filter(
      (m) =>
        Number(m.after.split(" ")[4]) >= 100 ||
        (counts.get(key(m.after)) || 0) >= 2,
    )
    .map((m) => ({
      m: uci(m),
      san: m.san,
      reason: Number(m.after.split(" ")[4]) >= 100 ? "五十回合" : "三次重复",
    }));
}
export function outcome(g) {
  if (g.isCheckmate())
    return {
      end: (g.turn() === "w" ? "黑方" : "白方") + "将杀获胜",
      mate: true,
    };
  if (g.isStalemate()) return { end: "逼和", draw: true };
  if (lockedPawns(g))
    return { end: "兵链封锁，双方均无法形成将杀 · 和棋", draw: true };
  if (g.isInsufficientMaterial())
    return { end: "子力不足以将杀 · 和棋", draw: true };
  const current = key(g.fen()),
    hist = g.history({ verbose: true }),
    reps = 1 + hist.filter((m) => key(m.before) === current).length,
    halves = +g.fen().split(" ")[4];
  if (reps >= 5 || halves >= 150)
    return {
      end: reps >= 5 ? "五次重复 · 自动和棋" : "七十五回合 · 自动和棋",
      draw: true,
    };
  return { claim: reps >= 3 ? "三次重复" : halves >= 100 ? "五十回合" : "" };
}
export function loadNotation(raw) {
  const src = raw.trim();
  if (!src || src.length > 300000)
    throw Error("请输入单局 PGN 或 FEN（最多 30 万字符）。");
  let fen,
    lines = [],
    title = "导入局面",
    initial = false;
  if (src.split(/\s+/)[0].includes("/") && !src.startsWith("[")) {
    fen = new Chess(src).fen();
    lines = [{ name: "自由推演", moves: [] }];
    initial = true;
  } else {
    const all = parsePgn(src);
    if (all.length !== 1) throw Error("请每次导入一局 PGN。");
    const game = all[0];
    fen = new Chess(game.headers.get("FEN") || DEFAULT_POSITION).fen();
    const header = (name) => {
      const value = game.headers.get(name)?.trim();
      return value && !/^\?+$/.test(value) ? value : "";
    };
    const white = header("White"), black = header("Black");
    function descend(node, g, moves, notes) {
      if (moves.length > 900 || lines.length > 250)
        throw Error("此棋谱超出单局容量。");
      if (!node.children.length) {
        lines.push({
          name: lines.length ? "变例 " + lines.length : "导入主线",
          moves,
          notes,
        });
        return;
      }
      for (const child of node.children) {
        const next = new Chess(g.fen()),
          v = play(next, child.data.san);
        descend(
          child,
          next,
          [...moves, v.san],
          [...notes, (child.data.comments || []).join(" ")],
        );
      }
    }
    descend(game.moves, new Chess(fen), [], []);
    if (!lines[0]?.moves.length)
      throw Error("没有读到可推演着法，请检查记谱。");
    const players = white && black
      ? white + " － " + black
      : white ? "白方 " + white : black ? "黑方 " + black : "";
    const opening = lines[0].moves.slice(0, 2).join(" ");
    title = players || header("Event") || opening + " · " + new Date().toLocaleString("zh-CN", { hour12: false });
  }
  return {
    id: "import-" + crypto.randomUUID(),
    category: "import",
    topic: "私人棋谱",
    title,
    description: initial
      ? "从指定局面开始推演。导入前的重复历史未知。"
      : "逐着研读、查看变例与原评注，或比较实着。",
    fen,
    lines,
    initial,
  };
}
