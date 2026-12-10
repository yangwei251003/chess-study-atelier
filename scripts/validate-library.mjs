assert(forks.every(([, n]) => n >= 3));
assert.equal(stats.tactic, 70);
assert.equal(stats.strategy, 16);
assert.equal(stats.mate, 60);
assert.equal(stats.ending, 16);
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  Chess,
  DEFAULT_POSITION,
  indexed,
  key,
  loadNotation,
  outcome,
  play,
  replay,
} from "../src/game.js";
const get = (name) =>
  JSON.parse(fs.readFileSync("public/content/" + name + ".json", "utf8"));
const openings = get("openings"),
  exercises = get("exercises"),
  masters = get("masters"),
  analyses = get("master-analysis");
const extra = fs.existsSync("public/content/tactic-extension.json")
  ? get("tactic-extension")
  : [];
const all = [...openings, ...exercises, ...extra, ...masters],
  ids = new Set(),
  stats = {};
for (const s of all) {
  assert(!ids.has(s.id));
  ids.add(s.id);
  assert(s.source && s.lines.length);
  let count = 0;
  for (const l of s.lines) {
    assert(l.moves.length);
    const g = replay(s.fen, l.moves);
    assert(g.fen());
    count += l.moves.length;
    if (l.notes) assert.equal(l.notes.length, l.moves.length);
  }
  stats[s.category] = (stats[s.category] || 0) + 1;
  if (s.pairedId) assert(all.some((v) => v.id === s.pairedId));
  if (s.proof) {
    const check = (board, node, attacking) => {
      const moves = Object.keys(node);
      if (!moves.length) {
        assert(board.isCheckmate());
        return;
      }
      if (!attacking) assert.equal(moves.length, board.moves().length);
      for (const m of moves) {
        play(board, m);
        check(board, node[m], !attacking);
        board.undo();
      }
    };
    check(new Chess(s.fen), s.proof.tree, true);
  }
}
assert.equal(openings.length, 8);
assert.equal(masters.length, 50);
for (const s of masters) {
  assert.equal(s.keys.length, 3);
  for (const i of s.keys) {
    const pos = replay(s.fen, s.lines[0].moves.slice(0, i)).fen(),
      n = analyses[s.id][i];
    assert(n.text && n.pv[0] === n.played);
    replay(pos, n.pv);
    if (n.alternative) replay(pos, n.alternative.pv);
  }
}
const forks = openings.map((s) => [
  s.id,
  [...indexed(s).pos.values()].filter(
    (row) => new Set(row.map((x) => x.m)).size > 1,
  ).length,
]);
const pg = loadNotation("1. e4 e5 {中心接触} (1... c5 2. Nf3) 2. Nf3 *");
assert.equal(pg.lines.length, 2);
assert(pg.lines[0].notes.includes("中心接触"));
assert(loadNotation("k7/8/2K5/1Q6/8/8/8/8 w - - 0 1").initial);
const rep = new Chess();
for (let i = 0; i < 4; i++) {
  for (const m of ["Nf3", "Nf6", "Ng1", "Ng8"]) rep.move(m);
  if (i === 1) assert.equal(outcome(rep).claim, "三次重复");
}
assert(outcome(rep).draw);
assert.equal(
  outcome(new Chess("k7/8/8/8/8/4K3/6R1/8 w - - 100 100")).claim,
  "五十回合",
);
assert(outcome(new Chess("k7/8/8/8/8/4K3/6R1/8 w - - 150 100")).draw);
assert(outcome(replay(DEFAULT_POSITION, ["f3", "e5", "g4", "Qh4#"])).mate);
assert(outcome(new Chess("k7/8/1QK5/8/8/8/8/8 b - - 0 1")).draw);
const italian = openings[0],
  first = replay(italian.fen, italian.lines[0].moves.slice(0, 6));
assert.deepEqual(
  new Set(
    indexed(italian)
      .pos.get(key(first.fen()))
      .map((v) => v.san),
  ),
  new Set(["d3", "d4", "Ng5"]),
);
console.log(
  JSON.stringify(
    {
      studies: all.length,
      topics: stats,
      openingForks: forks,
      masterDecisions: 150,
    },
    null,
    2,
  ),
);
