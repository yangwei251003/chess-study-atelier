import { Chess, indexed, key, play, replay } from "./game.js";

const day = 86400000;
const intervals = [1, 3, 7, 14, 30];

// Keep different intended continuations at a transposition separate. Old
// completions without a move can only be attributed to an unambiguous card.
export function schedule(events, now = Date.now()) {
  const groups = new Map();
  for (const event of [...events].sort((a, b) => a.at - b.at)) {
    const { kind, value: v, at } = event;
    if (!v || !Number.isFinite(at)) continue;
    if (kind === "mistake" && v.study && v.fen && Array.isArray(v.trail)) {
      const group = groups.get(event.key) || new Map();
      groups.set(event.key, group);
      const move = v.better || "";
      const prior = group.get(move);
      group.set(move, {
        ...v,
        id: event.id,
        misses: (prior?.misses || 0) + 1,
        streak: 0,
        due: at,
        last: at,
      });
    } else if (kind === "done" && event.key?.startsWith("review|")) {
      const group = groups.get(event.key.slice(7));
      if (!group) continue;
      const card = v.target
        ? group.get(v.target)
        : group.size === 1
          ? group.values().next().value
          : null;
      if (!card || at < card.due) continue;
      const days = intervals[Math.min(card.streak, intervals.length - 1)];
      card.streak++;
      card.due = at + days * day;
    }
  }
  return Array.from(groups.values())
    .flatMap((g) => [...g.values()])
    .sort(
      (a, b) =>
        Number(a.due > now) - Number(b.due > now) ||
        (a.due <= now ? b.misses - a.misses : 0) ||
        a.due - b.due,
    );
}

export function restoreCard(card, study) {
  if (!study || !card || card.study !== study.id) return null;
  try {
    const g = replay(study.fen, card.trail);
    if (key(g.fen()) !== key(card.fen)) return null;
    const branches = indexed(study).pos.get(key(card.fen)) || [];
    const branch = branches.find(
      (x) =>
        x.l === card.line &&
        x.p === card.trail.length &&
        (!card.better || x.m === card.better),
    );
    if (!branch) return null;
    const played = play(new Chess(card.fen), card.played).san;
    return {
      ...card,
      target: branch.m,
      san: branch.san,
      playedSan: played,
      name: study.lines[branch.l].name || "指定续着",
      line: branch.l,
      alternative: branches.some((x) => x.m === card.played),
    };
  } catch {
    return null;
  }
}
