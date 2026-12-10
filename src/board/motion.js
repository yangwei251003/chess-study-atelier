export const FILES = 'abcdefgh';
export const SQUARES = Array.from({ length: 64 }, (_, i) => FILES[i % 8] + (8 - Math.floor(i / 8)));
export function center(square) {
  return { x: FILES.indexOf(square[0]) - 3.5, z: 4.5 - Number(square[1]) };
}

export function readPieces(fen) {
  const pieces = [];
  for (const [rank, row] of fen.split(' ')[0].split('/').entries()) {
    let file = 0;
    for (const value of row) {
      if (/^[1-8]$/.test(value)) {
        file += Number(value);
        continue;
      }
      const key = FILES[file++] + (8 - rank);
      pieces.push({
        key,
        type: value.toLowerCase(),
        color: value === value.toUpperCase() ? 'w' : 'b',
        ...center(key),
        y: 0,
        lean: 0,
        fade: 1,
        scale: 1
      });
    }
  }
  return pieces;
}
export const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, n) => a + (b - a) * n;
export const contact = 0.72;

export function checkingPieces(fen, square) {
  if (!square) return [];
  const pieces = readPieces(fen),
    king = pieces.find((p) => p.key === square);
  if (!king) return [];
  return pieces
    .filter((p) => {
      if (p.color === king.color) return false;
      const dx = king.x - p.x,
        dz = king.z - p.z,
        ax = Math.abs(dx),
        az = Math.abs(dz);
      if (p.type === 'p') return ax === 1 && dz === (p.color === 'w' ? -1 : 1);
      if (p.type === 'n') return ax * az === 2;
      if (p.type === 'k') return Math.max(ax, az) === 1;
      const diagonal = ax === az,
        straight = dx === 0 || dz === 0;
      if (!(diagonal && 'bq'.includes(p.type)) && !(straight && 'rq'.includes(p.type))) return false;
      for (let n = 1; n < Math.max(ax, az); n++) {
        const x = p.x + n * Math.sign(dx),
          z = p.z + n * Math.sign(dz);
        if (pieces.some((other) => other.x === x && other.z === z)) return false;
      }
      return true;
    })
    .map((p) => p.key);
}

export function motion(before, move, after, options) {
  const pieces = readPieces(before);
  const source = center(move.from),
    goal = center(move.to);
  const isCastle = move.flags?.includes('k') || move.flags?.includes('q');
  const isEp = move.flags?.includes('e');
  const captureSquare = isEp ? move.to[0] + move.from[1] : move.captured ? move.to : '';
  const rookFrom = (move.to[0] === 'g' ? 'h' : 'a') + move.from[1];
  const rookTo = (move.to[0] === 'g' ? 'f' : 'd') + move.from[1];
  const distance = Math.hypot(goal.x - source.x, goal.z - source.z);
  const reduced = options.reduced;
  const duration =
    (reduced ? 360 : 800 + Math.min(145, distance * 28) + (captureSquare ? 230 : 0) + (isCastle ? 125 : 0)) /
    options.speed;
  const final = readPieces(after);

  function sample(progress) {
    const p = clamp(progress),
      travel = ease(clamp((p - 0.07) / (contact - 0.07)));
    const arc = Math.sin(Math.PI * travel);
    const bounce = Math.sin(Math.PI * clamp((p - contact) / 0.17));
    const impact = clamp((p - contact) / (1 - contact));
    const frame = pieces.map((piece) => {
      if (piece.key === move.from) {
        const switched = move.promotion && p > 0.82;
        return {
          ...piece,
          x: lerp(source.x, goal.x, travel),
          z: lerp(source.z, goal.z, travel),
          y:
            (reduced ? 0.08 : move.piece === 'n' ? 0.86 : 0.25 + distance * 0.027) * arc +
            bounce * (reduced ? 0 : 0.055),
          type: switched ? move.promotion : piece.type,
          scale: move.promotion && p > contact ? 0.87 + 0.13 * ease(clamp((p - 0.82) / 0.16)) : 1
        };
      }
      if (isCastle && piece.key === rookFrom) {
        const t = ease(clamp((p - 0.22) / 0.59)),
          from = center(rookFrom),
          to = center(rookTo);
        return {
          ...piece,
          x: lerp(from.x, to.x, t),
          z: lerp(from.z, to.z, t),
          y: Math.sin(Math.PI * t) * (reduced ? 0.06 : 0.17)
        };
      }
      if (piece.key === captureSquare) {
        const retreat = ease(impact),
          sign = piece.color === 'w' ? 1 : -1;
        return {
          ...piece,
          x: piece.x + ((goal.x - source.x) / distance) * retreat * 0.2,
          z: piece.z + ((goal.z - source.z) / distance) * retreat * 0.17,
          y: Math.sin(Math.PI * retreat) * (reduced ? 0.015 : 0.11),
          lean: retreat * sign * 0.35,
          scale: 1 - 0.27 * retreat,
          fade: 1 - retreat
        };
      }
      return piece;
    });
    return {
      pieces: p >= 1 ? final : frame,
      impact: p >= contact ? impact : -1,
      phase: p < 0.07 ? 'lift' : p < contact ? 'travel' : 'land'
    };
  }
  return { sample, duration, captureSquare };
}
