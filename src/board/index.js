import { FILES, SQUARES, clamp, checkingPieces, contact, motion, readPieces } from './motion.js';
import { pieceSounds } from './sound.js';
import { flatView } from './flat.js';
import './board.css';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const names = { p: '兵', n: '马', b: '象', r: '车', q: '后', k: '王' };
const staticFrame = (fen) => ({ pieces: readPieces(fen), impact: -1, phase: 'idle' });
export function createBoard(host, onSquare) {
  const cfg = {
    flat: false,
    flipped: false,
    sound: true,
    coordinates: true,
    rotate: false,
    reduced: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false
  };
  const root = document.createElement('div');
  root.className = 'atelier-board';
  const paper = document.createElement('canvas'),
    glCanvas = document.createElement('canvas');
  glCanvas.hidden = true;
  glCanvas.setAttribute('aria-hidden', 'true');
  paper.setAttribute('aria-hidden', 'true');
  const input = document.createElement('div');
  input.className = 'board-input';
  input.setAttribute('role', 'group');
  input.setAttribute('aria-label', '国际象棋棋盘，方向键选格，回车走子');
  const cue = document.createElement('span');
  cue.className = 'board-cue';
  cue.hidden = true;
  cue.setAttribute('role', 'status');
  root.append(paper, glCanvas, input, cue);
  host.append(root);
  const events = new AbortController(),
    listener = { signal: events.signal },
    audio = pieceSounds();
  const flat = flatView(paper);
  let active = flat,
    three = null,
    attempted = false,
    disposed = false,
    width = 0,
    height = 0,
    focus = 'e2',
    raf = 0,
    settle = null,
    run = 0;
  let fen = START,
    frame = staticFrame(fen),
    opts = {},
    lastMatrix = '';
  const buttons = new Map();
  function focusSquare(sq) {
    if (!buttons.has(sq)) return;
    buttons.get(focus).tabIndex = -1;
    focus = sq;
    buttons.get(sq).tabIndex = 0;
  }
  let suppressClick = false;
  for (const sq of SQUARES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.square = sq;
    button.tabIndex = sq === focus ? 0 : -1;
    button.addEventListener(
      'click',
      (e) => {
        if (suppressClick && e.detail !== 0) return;
        audio.prime();
        focusSquare(sq);
        onSquare?.(sq);
      },
      listener
    );
    button.addEventListener(
      'keydown',
      (e) => {
        const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
        if (!delta) return;
        e.preventDefault();
        const sign = cfg.flipped ? -1 : 1;
        const next =
          FILES[clamp(FILES.indexOf(sq[0]) + sign * delta[0], 0, 7)] +
          clamp(Number(sq[1]) + sign * delta[1], 1, 8);
        focusSquare(next);
        buttons.get(next).focus({ preventScroll: true });
      },
      listener
    );
    buttons.set(sq, button);
    input.append(button);
  }
  function labels() {
    const pieces = new Map(readPieces(fen).map((p) => [p.key, p]));
    for (const [sq, b] of buttons) {
      const p = pieces.get(sq);
      b.setAttribute('aria-label', sq + ' ' + (p ? (p.color === 'w' ? '白' : '黑') + names[p.type] : '空格'));
      b.dataset.piece = p ? p.color + p.type : '';
      b.setAttribute('aria-pressed', String(sq === opts.selected));
    }
    root.dataset.fen = fen;
  }
  function draw() {
    if (disposed || !width || !height) return;
    active.draw(frame, opts, cfg);
    const p = active.point(-4, -4),
      q = active.point(4, -4),
      r = active.point(-4, 4);
    const transform =
      'matrix(' +
      [(q.x - p.x) / 800, (q.y - p.y) / 800, (r.x - p.x) / 800, (r.y - p.y) / 800, p.x, p.y].join(',') +
      ')';
    if (transform !== lastMatrix) {
      input.style.transform = transform;
      lastMatrix = transform;
    }
    root.dataset.phase = frame.phase;
    root.dataset.renderer = active === flat ? '2d' : '3d';
    root.dataset.rotate = String(cfg.rotate && active !== flat);
    const event = opts.mate ? '将杀' : opts.draw ? '和棋' : opts.check ? '将军' : '';
    if (cue.textContent !== event) cue.textContent = event;
    cue.hidden = !event;
  }
  function size() {
    width = root.clientWidth;
    height = root.clientHeight;
    if (!width || !height) return;
    flat.resize(width, height);
    three?.resize(width, height);
    draw();
  }
  function switchRenderer() {
    active = three && !cfg.flat ? three : flat;
    paper.hidden = active !== flat;
    glCanvas.hidden = active === flat;
    draw();
    if (three || cfg.flat || attempted || disposed) return;
    attempted = true;
    import('./three-view.js')
      .then(({ threeView }) => {
        if (disposed) return;
        three = threeView(glCanvas);
        three.resize(width || 1, height || 1);
        switchRenderer();
      })
      .catch(() => {
        if (!disposed) {
          root.dataset.fallback = 'webgl-unavailable';
          draw();
        }
      });
  }
  glCanvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      if (disposed) return;
      three?.dispose();
      three = null;
      root.dataset.fallback = 'webgl-context-lost';
      switchRenderer();
    },
    listener
  );
  glCanvas.addEventListener(
    'webglcontextrestored',
    () => {
      attempted = false;
      switchRenderer();
    },
    listener
  );
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(size);
  ro?.observe(host);
  window.addEventListener('resize', size, listener);
  document.addEventListener('pointerdown', () => audio.prime(), { capture: true, signal: events.signal });
  document.addEventListener('keydown', () => audio.prime(), { capture: true, signal: events.signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) audio.cancel();
    },
    listener
  );
  const pointers = new Map();
  function pinch() {
    const [a, b] = [...pointers.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  root.addEventListener(
    'pointerdown',
    (e) => {
      if (!pointers.size) suppressClick = false;
      if (!cfg.rotate || active === flat) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY });
      if (pointers.size > 1) suppressClick = true;
    },
    listener
  );
  root.addEventListener(
    'pointermove',
    (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      if (!suppressClick && Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < 5) return;
      const prev = pointers.size === 2 ? pinch() : null,
        dx = e.clientX - p.x,
        dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      suppressClick = true;
      try {
        root.setPointerCapture(e.pointerId);
      } catch {}
      if (prev) {
        const next = pinch();
        if (prev.d > 1) three.zoom(next.d / prev.d);
        three.pan(next.x - prev.x, next.y - prev.y);
      } else if (e.shiftKey || e.buttons === 2) three.pan(dx, dy);
      else three.orbit(dx, dy);
      draw();
    },
    listener
  );
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    root.addEventListener(type, (e) => pointers.delete(e.pointerId), listener);
  root.addEventListener(
    'contextmenu',
    (e) => {
      if (cfg.rotate) e.preventDefault();
    },
    listener
  );
  root.addEventListener(
    'wheel',
    (e) => {
      if (!cfg.rotate || active === flat) return;
      e.preventDefault();
      three.zoom(Math.exp(-e.deltaY * 0.0015));
      draw();
    },
    { passive: false, signal: events.signal }
  );
  function cancel() {
    ++run;
    cancelAnimationFrame(raf);
    raf = 0;
    audio.cancel();
    const done = settle;
    settle = null;
    done?.();
  }
  function setPosition(next, options = {}) {
    if (disposed) return;
    cancel();
    fen = next;
    frame = staticFrame(fen);
    opts = { ...options, attackers: checkingPieces(fen, options.check) };
    labels();
    draw();
  }
  function animate(before, move, after, options = {}) {
    if (disposed) return Promise.resolve();
    setPosition(before, {
      ...options,
      last: [move.from, move.to],
      selected: null,
      targets: [],
      check: null,
      mate: false,
      draw: false,
      arrow: null
    });
    const token = run;
    const ending = {
      ...options,
      last: options.last || [move.from, move.to],
      attackers: checkingPieces(after, options.check)
    };
    const action = motion(before, move, after, {
      ...cfg,
      ...options,
      speed: clamp(Number(options.speed) || 1, 0.25, 4)
    });
    const cueLength = cfg.reduced ? 260 : options.mate ? 850 : options.check ? 550 : 0;
    let start = null,
      landed = false;
    return new Promise((resolve) => {
      settle = resolve;
      function tick(time) {
        if (disposed || token !== run) return;
        if (start === null) start = time;
        const elapsed = time - start,
          p = clamp(elapsed / action.duration);
        frame = action.sample(p);
        frame.signal =
          cueLength && p >= contact ? clamp((elapsed - contact * action.duration) / cueLength) : 1;
        if (!landed && p >= contact) {
          landed = true;
          opts = ending;
          if (!document.hidden) audio.play(!!action.captureSquare, !!opts.check, !!opts.mate, !!opts.draw);
        }
        if (p === 1 && frame.signal === 1) {
          fen = after;
          opts = ending;
          frame = staticFrame(fen);
          labels();
          raf = 0;
          settle = null;
          draw();
          resolve();
        } else {
          draw();
          raf = requestAnimationFrame(tick);
        }
      }
      raf = requestAnimationFrame(tick);
    });
  }
  function configure(options = {}) {
    Object.assign(cfg, options);
    audio.enable(cfg.sound);
    switchRenderer();
    draw();
  }
  labels();
  size();
  switchRenderer();
  return {
    setPosition,
    animate,
    configure,
    resetCamera() {
      three?.reset();
      draw();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      cancel();
      ro?.disconnect();
      events.abort();
      audio.dispose();
      three?.dispose();
      flat.dispose();
      root.remove();
    }
  };
}
