import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { indexed, replay, key } from "../src/game.js";
import { schedule, restoreCard } from "../src/recall.js";

const study = JSON.parse(
  readFileSync("public/content/openings.json", "utf8"),
)[0];
const trail = indexed(study).paths[0].slice(0, 6);
const fen = replay(study.fen, trail).fen(),
  k = study.id + "|" + key(fen);
const miss = (at, line = 0) => ({
  kind: "mistake",
  id: String(at),
  at,
  key: k,
  value: {
    study: study.id,
    trail,
    fen,
    line,
    played: line ? "d2d3" : "d2d4",
    better: line ? "d2d4" : "d2d3",
  },
});
const hit = (at) => ({
  kind: "done",
  key: "review|" + k,
  at,
  value: { target: "d2d3" },
});
const day = 86400000;

test("Distinct replies to the same position remain independent", () => {
  const queue = schedule([miss(0), miss(2, 1), hit(3)], 4);
  assert.equal(queue.length, 2);
  assert.equal(queue[0].line, 1);
  assert.equal(restoreCard(queue[0], study).san, "d4");
  assert.equal(restoreCard(queue[1], study).alternative, true);
});
test("Repeat misses merge; early repetitions do not extend intervals", () => {
  const log = [miss(1), miss(2), hit(3), hit(4)];
  assert.equal(schedule(log, 6)[0].misses, 2);
  assert.equal(schedule(log, 6)[0].due, day + 3);
  log.push(hit(day + 3));
  assert.equal(schedule(log, day + 5)[0].due, day * 4 + 3);
  log.push(miss(day + 7));
  assert.equal(schedule(log, day + 9)[0].streak, 0);
});
test("Ignore unavailable studies and stale trails", () => {
  assert.equal(restoreCard(miss(0).value, undefined), null);
  assert.equal(restoreCard({ ...miss(0).value, trail: ["h1h8"] }, study), null);
  assert.deepEqual(schedule([], 1), []);
});
