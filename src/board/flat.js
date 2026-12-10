import { center, FILES } from './motion.js';

const paths = {
  p: 'M-19,26 Q-20,22 -14,20 Q-10,15 -8,5 L-11,3 L-11,0 Q-7,-1 -6,-4 A10,10 0 1,1 6,-4 Q7,-1 11,0 L11,3 L8,5 Q10,15 14,20 Q20,22 19,26 Z',
  r: 'M-22,26 L-21,21 L-17,19 L-14,15 L-12,-5 L-18,-10 L-18,-26 L-11,-26 L-11,-20 L-5,-20 L-5,-26 L5,-26 L5,-20 L11,-20 L11,-26 L18,-26 L18,-10 L12,-5 L14,15 L17,19 L21,21 L22,26 Z',
  n: 'M-21,26 L-20,21 L-15,18 Q-16,6 -8,-3 L-17,3 Q-21,4 -22,-1 L-23,-5 L-13,-18 Q-11,-23 -6,-25 L-7,-34 L0,-29 L6,-33 L8,-26 Q22,-17 19,8 L15,18 L19,21 L21,26 Z',
  b: 'M-21,26 L-19,21 L-13,18 L-8,2 L-14,-1 L-14,-5 L-8,-7 Q-21,-14 -2,-30 L3,-33 L-1,-20 L3,-14 L7,-27 Q20,-15 9,-7 L14,-5 L14,-1 L8,2 L13,18 L19,21 L21,26 Z',
  q: 'M-21,26 L-20,21 L-15,18 Q-9,8 -10,2 L-15,-1 L-14,-5 L-19,-23 L-9,-15 L-8,-29 L0,-17 L8,-29 L10,-15 L19,-23 L14,-5 L15,-1 L10,2 Q9,8 15,18 L20,21 L21,26 Z',
  k: 'M-22,26 L-20,21 L-15,18 L-9,1 L-14,-1 L-14,-6 L-7,-8 Q-17,-18 -5,-22 L-3,-22 L-3,-26 L-9,-26 L-9,-31 L-3,-31 L-3,-37 L3,-37 L3,-31 L9,-31 L9,-26 L3,-26 L3,-22 L5,-22 Q17,-18 7,-8 L14,-6 L14,-1 L9,1 L15,18 L20,21 L22,26 Z'
};
const outlines = new Map();
function paintPiece(ctx, piece, side, point) {
  const position = point(piece.x, piece.z);
  const scale = (side / 67) * piece.scale;
  ctx.save();
  ctx.translate(position.x, position.y);
  ctx.globalAlpha = piece.fade;
  ctx.fillStyle = 'rgba(35,34,24,.17)';
  ctx.beginPath();
  ctx.ellipse(0, side * 0.32, side * (0.27 - piece.y * 0.045), side * 0.062, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(0, -piece.y * side * 0.48);
  ctx.rotate(piece.lean);
  ctx.scale(scale, scale);
  const ivory = piece.color === 'w';
  const gradient = ctx.createLinearGradient(-24, -8, 24, 10);
  gradient.addColorStop(0, ivory ? '#fff9e8' : '#5b5147');
  gradient.addColorStop(0.45, ivory ? '#f5e8c9' : '#3c332f');
  gradient.addColorStop(1, ivory ? '#c7bba0' : '#211f1d');
  ctx.fillStyle = gradient;
  ctx.strokeStyle = ivory ? '#655b48' : '#201d1a';
  ctx.lineWidth = 1.55;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (!outlines.has(piece.type)) outlines.set(piece.type, new Path2D(paths[piece.type]));
  const body = outlines.get(piece.type);
  ctx.fill(body);
  ctx.stroke(body);
  ctx.strokeStyle = ivory ? '#8f8269' : '#9b8978';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(-15, 20);
  ctx.quadraticCurveTo(0, 22, 15, 20);
  ctx.stroke();
  if (piece.type === 'n') {
    ctx.beginPath();
    ctx.moveTo(6, -22);
    ctx.quadraticCurveTo(11, -15, 13, -5);
    ctx.moveTo(-13, -6);
    ctx.lineTo(-9, -7);
    ctx.stroke();
    ctx.fillStyle = ivory ? '#524b3e' : '#ccbfa0';
    ctx.beginPath();
    ctx.arc(-7, -18, 1.75, 0, Math.PI * 2);
    ctx.fill();
  } else if (piece.type === 'q') {
    ctx.fillStyle = ivory ? '#f8e8be' : '#837366';
    for (const [x, y] of [
      [-19, -24],
      [-8, -29],
      [8, -29],
      [19, -24]
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 2.15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (piece.type === 'r') {
    ctx.beginPath();
    ctx.moveTo(-14, -11);
    ctx.lineTo(14, -11);
    ctx.stroke();
  }
  ctx.restore();
}

export function flatView(canvas) {
  const ctx = canvas.getContext('2d');
  let width = 0,
    height = 0,
    side = 0,
    flip = false;
  function point(x, z) {
    return { x: width / 2 + (flip ? -x : x) * side, y: height / 2 + (flip ? -z : z) * side };
  }
  function arrow(route) {
    if (!route?.[0] || !route?.[1]) return;
    const a = center(route[0]),
      b = center(route[1]),
      p = point(a.x, a.z),
      q = point(b.x, b.z),
      angle = Math.atan2(q.y - p.y, q.x - p.x);
    const length = Math.hypot(q.x - p.x, q.y - p.y);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(angle);
    ctx.strokeStyle = '#bc722a';
    ctx.fillStyle = '#bc722a';
    ctx.lineWidth = side * 0.09;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(side * 0.18, 0);
    ctx.lineTo(length - side * 0.24, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(length - 0.06 * side, 0);
    ctx.lineTo(length - side * 0.34, -side * 0.17);
    ctx.lineTo(length - side * 0.34, side * 0.17);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  function draw(frame, opts, settings) {
    if (!width || !height || !ctx) return;
    flip = settings.flipped;
    const outer = 8.48 * side;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.fillStyle = '#6e513c';
    ctx.shadowColor = 'rgba(41,35,27,.30)';
    ctx.shadowBlur = side * 0.26;
    ctx.shadowOffsetY = side * 0.12;
    ctx.fillRect((width - outer) / 2, (height - outer) / 2, outer, outer);
    ctx.restore();
    for (let rank = 1; rank <= 8; rank++)
      for (let file = 0; file < 8; file++) {
        const sq = FILES[file] + rank,
          c = center(sq),
          p = point(c.x, c.z);
        const x = p.x - side / 2,
          y = p.y - side / 2;
        ctx.fillStyle = (file + rank) % 2 === 1 ? '#809982' : '#e4dec7';
        ctx.fillRect(x, y, side + 0.4, side + 0.4);
        if (opts.last?.includes(sq)) {
          ctx.fillStyle = 'rgba(221,171,72,.34)';
          ctx.fillRect(x, y, side, side);
        }
        if (opts.selected === sq || opts.check === sq) {
          ctx.strokeStyle = opts.check === sq ? (opts.mate ? '#bb792e' : '#ab463d') : '#1e6552';
          ctx.lineWidth = side * 0.065;
          ctx.strokeRect(
            x + ctx.lineWidth / 2,
            y + ctx.lineWidth / 2,
            side - ctx.lineWidth,
            side - ctx.lineWidth
          );
        }
        if (opts.targets?.includes(sq)) {
          ctx.fillStyle = 'rgba(17,74,56,.54)';
          ctx.beginPath();
          ctx.arc(p.x, p.y, side * 0.105, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    if (settings.coordinates) {
      ctx.font = '600 ' + Math.max(8, side * 0.16) + 'px Georgia,serif';
      ctx.fillStyle = '#f0e3c9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < 8; i++) {
        const { x } = point(i - 3.5, 0),
          { y } = point(0, 3.5 - i);
        ctx.fillText(FILES[i], x, height / 2 + 4.13 * side);
        ctx.fillText(String(i + 1), width / 2 - 4.13 * side, y);
      }
    }
    if (opts.check) {
      const king = center(opts.check),
        q = point(king.x, king.z);
      ctx.save();
      ctx.strokeStyle = opts.mate ? '#b78a3f' : '#a85445';
      ctx.lineWidth = side * 0.035;
      ctx.setLineDash([side * 0.055, side * 0.11]);
      ctx.lineCap = 'round';
      for (const sq of opts.attackers || []) {
        const src = center(sq),
          a = point(src.x, src.z);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
      }
      if (frame.signal >= 0 && frame.signal < 1) {
        const t = frame.signal;
        ctx.globalAlpha = Math.sin(Math.PI * t) * 0.89;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(q.x, q.y, side * (0.43 + t * (opts.mate ? 0.37 : 0.21)), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const piece of [...frame.pieces].sort((a, b) => a.y - b.y)) {
      if (piece.fade > 0.005) paintPiece(ctx, piece, side, point);
    }
    arrow(opts.arrow);
    if (frame.impact >= 0 && frame.impact < 1 && opts.last?.[1]) {
      const c = center(opts.last[1]),
        p = point(c.x, c.z);
      ctx.strokeStyle = 'rgba(244,222,164,' + 0.65 * (1 - frame.impact) + ')';
      ctx.lineWidth = side * 0.035;
      ctx.beginPath();
      ctx.ellipse(
        p.x,
        p.y + side * 0.2,
        side * (0.2 + 0.28 * frame.impact),
        side * (0.08 + 0.12 * frame.impact),
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
  }
  return {
    draw,
    point,
    resize(w, h) {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      width = w;
      height = h;
      side = Math.min(w / 8.66, h / 8.7);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    },
    dispose() {}
  };
}
