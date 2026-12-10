// Validate the exported diagrams with the same independent JS rules as the UI.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Chess } = require("chess.js");
const studies = JSON.parse(fs.readFileSync(path.join(__dirname, "../../public/content/exercises.json"), "utf8"));
const decode = text => ({from:text.slice(0,2), to:text.slice(2,4), promotion:text[4]});
const encode = move => move.from + move.to + (move.promotion || "");
let visited = 0, mates = 0;
function verify(game, node, attacker) {
  const entries = Object.entries(node);
  if (entries.length === 0) {
    assert(game.isCheckmate());
    assert.notEqual(game.turn(), attacker);
    mates++;
    return;
  }
  if (game.turn() !== attacker) {
    assert.deepEqual(entries.map(([m]) => m).sort(), game.moves({verbose:true}).map(encode).sort());
  }
  for (const [move, child] of entries) {
    game.move(decode(move));
    verify(game, child, attacker);
    game.undo();
  }
}
for (const study of studies) {
  for (const line of study.lines) {
    const board = new Chess(study.fen);
    for (const move of line.moves) {
      assert(!board.isGameOver());
      board.move(decode(move));
      visited++;
    }
  }
  if (study.proof) {
    const game = new Chess(study.fen);
    verify(game, study.proof.tree, game.turn());
  }
}
console.log({studies:studies.length, legalPlies:visited, verifiedMatingLeaves:mates});
