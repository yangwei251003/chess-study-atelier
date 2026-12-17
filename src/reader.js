import {
  Chess,
  DEFAULT_POSITION,
  play,
  uci,
  key,
  replay,
  indexed,
  outcome,
  intendedClaims,
  notation,
} from "./game";
import { createBoard } from "./board/index";
import {
  quickAnalysis,
  analyse,
  isEngineReady,
  warmEngine,
} from "./engine/index";
import { read, save, last, record } from "./storage";
import { el, esc, ico, btn, ib, toast, modal, group, safeLink } from "./ui";
export function reader(ctx) {
  let recall = null;
  let collapsed = false,
    lastDecision = null,
    drillEnd = false;
  let s,
    g,
    idx,
    line,
    p,
    trail,
    mode,
    anchor,
    flipped,
    speed = read("speed", 1),
    tab,
    view,
    sel = "",
    hint,
    status = "",
    feedback = "",
    board,
    anim = false,
    playing = false,
    ticket = 0,
    cancel,
    delay,
    review,
    starOnly = false,
    markEnd = "",
    defense = 0,
    replying = false,
    timeline = [],
    scoresCache = [],
    previewAdvice = null,
    reviewList = [];
  const pref = () => ctx.settings;
  const path = () => idx.paths[line] || [],
    active = () => !!board && el("board")?.isConnected;
  const clean = () => {
    cancel?.abort();
    cancel = null;
    hint = null;
    status = "";
  };
  function checkpoint() {
    return {
      recall,
      id: s.id,
      line,
      p,
      trail: [...trail],
      mode,
      anchor,
      flipped,
      review,
      markEnd,
      timeline: [...timeline],
      lastDecision,
      drillEnd,
    };
  }
  function store() {
    save("session", checkpoint());
  }
  const matched = () => {
    const seen = new Set();
    const branches = [...(idx.pos.get(key(g.fen())) || [])];
    // The same move may belong to several lines until the fork.
    return branches.sort((a,b)=>Number(b.l===line && b.p===p)-Number(a.l===line && a.p===p)).filter(
      (x) => !seen.has(x.m) && seen.add(x.m),
    );
  };
  function frame() {
    const end = outcome(g),
      hist = g.history({ verbose: true }),
      m = hist.at(-1);
    return {
      last: m ? [m.from, m.to] : [],
      arrow: hint?.move ? [hint.move.slice(0, 2), hint.move.slice(2, 4)] : [],
      selected: sel || null,
      targets: sel
        ? g.moves({ square: sel, verbose: true }).map((v) => v.to)
        : [],
      check: g.isCheck()
        ? g.findPiece({ type: "k", color: g.turn() })[0]
        : null,
      mate: !!end.mate,
      draw: !!(end.draw || markEnd),
      speed,
    };
  }
  function display() {
    board?.setPosition(g.fen(), frame());
  }
  function speakAt(text, pv = [], fen = g.fen()) {
    return ctx.audio.speakLine && pv.length
      ? ctx.audio.speakLine({ pv, fen, explanation: text })
      : ctx.audio.speak(text);
  }
  function configure() {
    board?.configure({
      flipped,
      flat: !!pref().flat,
      sound: pref().sound !== false,
      reduced: !!pref().reduced,
      coordinates: pref().coords !== false,
      rotate: !!pref().rotate,
    });
  }
  function stop() {
    ticket++;
    clearTimeout(delay);
    playing = false;
    anim = false;
    replying = false;
    sel = "";
    clean();
    ctx.audio?.stopVoice();
    if (board) display();
  }
  function detach() {
    if (board) {
      stop();
      board.dispose();
      board = null;
    }
  }
  function open(study, opts = {}) {
    detach();
    s = study;
    idx = indexed(s);
    line = opts.line ?? 0;
    p = opts.p ?? (s.id === "italian" ? 6 : 0);
    trail = opts.trail || path().slice(0, p);
    timeline = opts.timeline || [...trail];
    scoresCache = [];
    reviewList = [];
    collapsed = !!opts.collapsed;
    drillEnd = !!opts.drillEnd;
    lastDecision = opts.lastDecision || null;
    mode = opts.mode || "read";
    flipped = opts.flipped ?? false;
    anchor = opts.anchor || null;
    review = !!opts.review;
    recall = opts.recall ?? null;
    markEnd = opts.markEnd || "";
    feedback = "";
    tab = "coach";
    view = null;
    starOnly = false;
    g = replay(s.fen, trail);
    ctx.shell("reader", s.title);
    el("page").innerHTML =
      '<div class="reader-heading"><div><div class="eyebrow"><i></i>' +
      esc(group[s.category]) +
      "<em></em>" +
      esc(s.category === "import" ? (s.initial ? "FEN" : "PGN") : s.eco || s.topic || "棋局研读") +
      "</div><h1>" +
      esc(s.title) +
      "</h1>" +
      (s.category === "import" ? "" : "<p>" + esc(s.en || s.subtitle || s.topic) + "</p>") +
      "</div>" +
      btn("library", "library", "课程目录", "outline directory") +
      '</div><div class="workgrid"><section class="boardcol"><div class="boardcard"><header class="boardhead"><span>' +
      ico("box", 15) +
      ' <b id="render-name">立体棋盘</b></span><span>' +
      ib("flip", "flip-vertical-2", "翻转棋盘") +
      ib("camera", "maximize-2", "复位视角") +
      ib("board-prefs", "sliders-horizontal", "棋盘设置") +
      '</span></header><div id="board"></div><div id="transport"></div></div><div class="board-actions" id="board-actions"></div><section class="score card" id="score"></section></section><aside class="coachcol"><section class="coach card"><div class="coach-head"><span class="coach-emblem">' +
      ico("compass", 24) +
      '</span><div><h2>局面教练</h2><small>POSITION COACH</small></div><i class="online"></i>' +
      btn(
        "collapse",
        "chevron-down",
        "",
        "mobile-collapse",
        'aria-label="收起或展开局面讲解"',
      ) +
      '</div><div class="tabs" id="coach-tabs"></div><div id="coach-content"></div></section><section class="current card" id="current"></section></aside></div>';
    board = createBoard(el("board"), square);
    configure();
    display();
    chrome();
    store();
    if (mode === "free") void warmEngine().catch(() => {});
    return api;
  }
  function idea() {
    if (
      !review &&
      s.id === "italian" &&
      key(g.fen()) === key(replay(s.fen, idx.paths[0].slice(0, 6)).fen())
    )
      return "黑方刚走 …Nf6。黑马从 f6 攻击 e4 的白兵。你打算先护住中心，还是借这个节奏反击？";
    const n =
      path().slice(0, p).join(" ") === trail.join(" ")
        ? s.lines[line].notes?.[p - 1]
        : null;
    const detail = ctx.master?.[s.id]?.[p - 1]?.text;
    return (
      detail ||
      n ||
      (mode === "free"
        ? "先检查双方的将军、吃子和直接威胁。需要比较续着时，可以让本机教练计算当前局面。"
        : s.description ||
          s.goal ||
          "观察对方上一步怎样改变了局面，再试走你的应法。")
    );
  }
  function chrome() {
    if (!active()) return;
    el("render-name").textContent =
      pref().flat || el("board").querySelector("[data-fallback]")
        ? "平面棋盘"
        : "立体棋盘";
    const detached = mode === "free" || mode === "try",
      count = detached ? timeline.length : path().length,
      turn = g.turn() === "w" ? "白方" : "黑方";
    el("transport").innerHTML =
      '<div class="transport"><span class="turn"><i class="' +
      g.turn() +
      '"></i>' +
      turn +
      "走棋</span><div>" +
      ib("start", "chevrons-left", "回到起点") +
      ib("prev", "chevron-left", "上一步") +
      btn(
        "auto",
        playing ? "pause" : "play",
        "",
        "play",
        'aria-label="' + (playing ? "暂停" : "自动播放") + '"',
      ) +
      ib("next", "chevron-right", "下一步") +
      ib("end", "chevrons-right", "跳到末步") +
      '</div><select id="speed" aria-label="播放速度">' +
      [0.5, 1, 1.5, 2]
        .map(
          (v) =>
            "<option " +
            (v === speed ? "selected" : "") +
            ">" +
            v +
            "×</option>",
        )
        .join("") +
      '</select></div><input aria-label="着法进度" id="scrub" type="range" min="0" max="' +
      Math.max(count, trail.length) +
      '" value="' +
      trail.length +
      '">';
    el("board-actions").innerHTML =
      btn("restart", "rotate-ccw", "重开") +
      btn("undo", "undo-2", "悔棋") +
      btn(
        "mode",
        "swords",
        mode === "memorize"
          ? "背谱训练"
          : mode === "free"
            ? "自由对弈"
            : mode === "try"
              ? "应变练习"
              : "研读模式",
      ) +
      btn("hint", "lightbulb", "指导", "primary");
    el("coach-tabs").innerHTML = [
      ["coach", "局面讲解"],
      ["lines", "变例树"],
      ["notes", "笔记"],
    ]
      .map(
        ([id, label]) =>
          '<button data-tab="' +
          id +
          '" class="' +
          (tab === id ? "chosen" : "") +
          '">' +
          label +
          "</button>",
      )
      .join("");
    const end = outcome(g);
    el("coach-content")
      .closest(".coach")
      .classList.toggle("collapsed", collapsed);
    if (tab === "coach") {
      let h =
        '<div class="coach-inner"><div class="rubric"><i></i>' +
        (end.end || markEnd ? "对局结果" : review ? "回忆与判断" : "观察对手") +
        "</div><h3>" +
        esc(
          end.end ||
            markEnd ||
            (review
              ? "你会怎样接下去？"
              : s.id === "italian" && trail.length === 6 && g.turn() === "w"
                ? "黑马出动，中心承压"
                : g.isCheck()
                  ? "先处理王的威胁"
                  : turn + "的决定"),
        ) +
        '</h3><p class="explain">' +
        esc(
          review && !hint ? "先在棋盘上试走。需要线索时点「指导」。" : idea(),
        ) +
        "</p>";
      if (
        s.id === "italian" &&
        trail.join(" ") === idx.paths[0].slice(0, 6).join(" ") &&
        !review
      )
        h +=
          '<div class="threat"><span>威胁线路</span><b>f6</b>' +
          ico("arrow-right", 15) +
          "<b>e4</b></div>";
      if (recall) h += '<div class="recall-notice">关键一着 · ' + esc(recall.name) +
        '</div>' + btn("plan", "calendar-days", "回到复习卡", "outline");
      if (feedback)
        h += '<p class="feedback" role="status">' + esc(feedback) + "</p>";
      if (hint) {
        h +=
          '<div class="hint"><div class="rubric">' +
          esc(hint.source) +
          " " +
          (hint.depth ? "· 深度 " + hint.depth : "") +
          "</div><p>" +
          esc(hint.explanation) +
          "</p>";
        if (hint.score != null || hint.mate != null)
          h +=
            "<small>白方视角 " +
            (hint.mate != null
              ? "M" + hint.mate
              : (hint.score > 0 ? "+" : "") + hint.score.toFixed(2)) +
            "</small>";
        const reply = variations();
        h +=
          reply
            .map(
              (r, i) =>
                '<button class="pv" data-preview="' +
                i +
                '">' +
                ico("play", 13) +
                "<b>" +
                esc(r.title) +
                "</b> " +
                esc(
                  notation(g.fen(), r.moves || r.pv || [])
                    .slice(
                      r.title ===
                        notation(
                          g.fen(),
                          (r.moves || r.pv || []).slice(0, 1),
                        )[0]
                        ? 1
                        : 0,
                      10,
                    )
                    .join(" "),
                ) +
                "</button>" +
                (r.explanation
                  ? "<small>" + esc(r.explanation) + "</small>"
                  : ""),
            )
            .join("") + "</div>";
      }
      h +=
        '<div class="coach-tools">' +
        btn("hint", "lightbulb", hint ? "重新指导" : "查看候选着", "dark") +
        btn("speak", "volume-2", "朗读", "outline") +
        '</div><div class="deep">' +
        btn("deep8", "compass", "深算 8 秒") +
        btn("deep30", "clock-3", "长考 30 秒") +
        "</div>";
      if (status)
        h +=
          '<p class="status" role="status">' +
          esc(status) +
          " " +
          btn("cancel", "x", "停止") +
          "</p>";
      if (lastDecision && !review)
        h += btn("judge", "target", "复核我的应着", "outline");
      if (s.pairedId)
        h +=
          '<button class="linebtn" data-study="' +
          esc(s.pairedId) +
          '">' +
          ico("repeat-2", 15) +
          " 对照相似局面</button>";
      if (s.tablebase)
        h +=
          '<p class="rubric">Syzygy 表库 · ' +
          esc(s.subtitle) +
          " · DTZ " +
          s.tablebase.dtz +
          "</p>";
      if (
        (s.category === "import" ||
          s.category === "master" ||
          mode === "free") &&
        trail.length
      )
        h += btn("compare", "compass", "比较上一实着", "outline");
      if (s.category === "import" && !s.initial) {
        h += btn("audit", "search", "扫描本线关键错着", "outline");
        if (reviewList.length)
          h +=
            '<div class="nodes">' +
            reviewList
              .map(
                (z) =>
                  '<button data-audit-ply="' +
                  z.p +
                  '">' +
                  esc(z.text) +
                  "</button>",
              )
              .join("") +
            "</div>";
      }
      if (end.claim && !markEnd)
        h += btn("claim", "flag", "申请和棋 · " + end.claim);
      else if (!end.end && !markEnd && intendedClaims(g).length)
        h += btn("planned-claim", "flag", "指定下一着申请和棋");
      if (s.category === "master" && ctx.related) {
        const related = ctx.related(s);
        h +=
          '<div class="related"><div class="rubric">相关研习</div>' +
          related
            .map(
              (item) =>
                '<button class="linebtn" data-study="' +
                esc(item.id) +
                '">' +
                ico("book-open", 14) +
                esc(item.title) +
                "</button>",
            )
            .join("") +
          "</div>";
      }
      if (view) h += btn("back-preview", "undo-2", "返回试演前局面", "outline");
      else if (anchor) h += btn("restore", "undo-2", "回到原谱", "outline");
      el("coach-content").innerHTML = h + "</div>";
    } else if (tab === "lines") {
      el("coach-content").innerHTML =
        '<div class="coach-inner"><div class="rubric">棋谱分支</div>' +
        s.lines
          .map(
            (l, i) =>
              '<button class="linebtn ' +
              (i === line ? "on" : "") +
              '" data-line="' +
              i +
              '">' +
              ico("git-branch", 15) +
              "<span>" +
              esc(l.name) +
              "</span>" +
              ico("chevron-right", 13) +
              "</button>",
          )
          .join("") +
        "</div>";
    } else {
      const k = noteKey(),
        n = read("notes", {})[k] || {};
      el("coach-content").innerHTML =
        '<div class="coach-inner"><label>当前局面批注<textarea id="note" rows="4" placeholder="记下你想验证的变化…">' +
        esc(n.text) +
        '</textarea></label><div class="coach-tools">' +
        btn("save-note", "notebook-pen", "保存批注", "dark") +
        btn("star", "star", n.star ? "已星标" : "标记重点", "outline") +
        "</div></div>";
    }
    const complete = last("mark", s.id);
    el("current").innerHTML =
      '<div class="sectionlabel">' +
      ico("book-open", 17) +
      " 研习进度</div><strong>" +
      esc(s.lines[line].name) +
      '</strong><div class="progress"><i style="width:' +
      Math.min(100, Math.round((100 * p) / Math.max(1, count))) +
      '%"></i></div><div class="smallrow"><span>' +
      p +
      " / " +
      count +
      ' 着</span><button data-action="mark">' +
      esc(complete || "标记学习状态") +
      " " +
      ico("chevron-down", 12) +
      "</button></div>" +
      (s.source
        ? "<footer>" + safeLink(s.lines[line].source || s.source) + "</footer>"
        : "");
    const moves = detached
        ? notation(s.fen, timeline)
        : (scoresCache[line] ??= notation(s.fen, path())),
      startNum = +s.fen.split(" ")[5],
      offset = s.fen.split(" ")[1] === "b" ? 1 : 0;
    const stars = read("notes", {});
    el("score").innerHTML =
      "<header><div>" +
      ico("book-open") +
      '<h2>着法记录</h2></div><button data-action="stars" class="textbtn">' +
      ico("star", 14) +
      (starOnly ? "显示全部" : "重点着") +
      '</button></header><div class="moves">' +
      moves
        .map((m, i) => {
          if (review && i >= trail.length) return "";
          if (
            starOnly &&
            !stars[
              s.id +
                "|" +
                (detached ? timeline : path()).slice(0, i + 1).join(" ")
            ]?.star
          )
            return "";
          return (
            ((i + offset) % 2 === 0 || i === 0
              ? "<small>" +
                (startNum + Math.floor((i + offset) / 2)) +
                ".</small>"
              : "") +
            '<button data-ply="' +
            (i + 1) +
            '" class="' +
            (i + 1 === trail.length ? "active" : "") +
            '">' +
            esc(m) +
            "</button>"
          );
        })
        .join("") +
      (moves.length ? "" : "在棋盘上走出第一着。") +
      "</div>" +
      (s.keys
        ? '<div class="nodes">关键局面 ' +
          s.keys
            .map(
              (k) =>
                '<button data-ply="' +
                k +
                '">' +
                (Math.floor(k / 2) + 1) +
                (k % 2 ? "…" : ".") +
                " 自选</button>",
            )
            .join(" ") +
          "</div>"
        : "") +
      "</div>";
  }
  function variations() {
    if (!hint) return [];
    const rows = hint.replyLines?.length
      ? [...hint.replyLines]
      : [{ title: "示范续着", moves: hint.pv }];
    for (const a of hint.alternatives || [])
      if (a.pv?.length && !rows.some((r) => r.moves?.[0] === a.move))
        rows.push({ title: "候选着", moves: a.pv, explanation: a.explanation });
    for (const a of hint.comparison?.lines || [])
      rows.push({
        title: a.move === hint.comparison.played ? "实战着" : "比较着",
        moves: a.pv,
        explanation: a.explanation,
      });
    return rows;
  }
  function noteKey() {
    return s.id + "|" + trail.join(" ");
  }
  function locate(moves) {
    const found = idx.paths.findIndex((v) => moves.every((m, i) => v[i] === m));
    if (found >= 0) {
      line = found;
      p = moves.length;
    } else p = trail.length;
  }
  async function commit(move, opts = {}) {
    if (anim) return false;
    clean();
    let before = g.fen(),
      v;
    try {
      v = play(g, move);
    } catch {
      return false;
    }
    sel = "";
    trail.push(uci(v));
    p = trail.length;
    if (!view) timeline = [...trail];
    anim = true;
    const serial = ticket;
    await board.animate(before, v, g.fen(), frame());
    if (ticket !== serial || !board) return false;
    anim = false;
    if (!view) store();
    chrome();
    if (
      opts.speak &&
      ctx.audio.state.voice &&
      (!opts.demo || pref().demoVoice)
    ) {
      const text = opts.narration || idea();
      if (opts.demo) await speakAt(text, [uci(v)], before);
      else void speakAt(text, [uci(v)], before);
    }
    return true;
  }
  function goto(n, l = line) {
    recall = null;
    const old = [...trail],
      detached = mode === "free" || mode === "try";
    stop();
    feedback = "";
    markEnd = "";
    drillEnd = false;
    view = null;
    line = l;
    const seq = detached ? timeline : path();
    trail = seq.slice(0, Math.max(0, n));
    p = trail.length;
    g = replay(s.fen, trail);
    display();
    chrome();
    store();
  }
  function setLine(l) {
    if (l < 0 || l >= s.lines.length) return;
    const old = [...trail];
    mode = "read";
    anchor = null;
    let n = 0;
    while (n < old.length && idx.paths[l][n] === old[n]) n++;
    goto(n, l);
    feedback = s.lines[l].intro || "可逐步播放本条变化。";
    chrome();
  }
  async function next(auto = false) {
    if (anim) return;
    if (view) {
      return;
    }
    const seq = ["read", "memorize"].includes(mode) ? path() : timeline;
    if (p >= seq.length) {
      playing = false;
      chrome();
      return;
    }
    const oldFuture = [...timeline];
    const ok = await commit(seq[p], { speak: true, demo: auto });
    if (
      ok &&
      oldFuture.length > trail.length &&
      oldFuture.slice(0, trail.length).join(" ") === trail.join(" ")
    ) {
      timeline = oldFuture;
      store();
      chrome();
    }
    if (!ok) return;
    if (auto && playing) {
      if (p < seq.length) delay = setTimeout(() => next(true), 650 / speed);
      else {
        playing = false;
        chrome();
      }
    }
  }
  function setMode(m) {
    stop();
    drillEnd = false;
    if (!anchor && m !== "read")
      anchor = { line, p, trail: [...trail], flipped };
    recall = null;
    mode = m;
    review = m === "memorize";
    feedback =
      m === "free"
        ? "从当前局面续弈。电脑会回棋，深度指导由你开启。"
        : m === "memorize"
          ? "按指定主变回忆下一着。"
          : "可试走不同应法，对手将自动应对。";
    if (m === "free") void warmEngine().catch(() => {});
    chrome();
    store();
  }
  async function square(sq) {
    if (
      anim ||
      replying ||
      playing ||
      view ||
      drillEnd ||
      markEnd ||
      outcome(g).end
    )
      return;
    const pc = g.get(sq);
    if (pc?.color === g.turn()) {
      sel = sel === sq ? "" : sq;
      display();
      return;
    }
    if (!sel) return;
    const moves = g
      .moves({ square: sel, verbose: true })
      .filter((m) => m.to === sq);
    if (!moves.length) {
      sel = "";
      display();
      return;
    }
    if (moves.length > 1) {
      modal(
        "选择升变棋子",
        moves
          .map(
            (m) =>
              '<button data-promote="' +
              uci(m) +
              '">' +
              { q: "后", r: "车", b: "象", n: "马" }[m.promotion] +
              "</button>",
          )
          .join(""),
      );
      return;
    }
    await human(uci(moves[0]));
  }
  function proofAt() {
    let node = s.proof?.tree;
    for (const m of trail) node = node?.[m];
    return node;
  }
  function mistake(m, better, why) {
    if (s.category === "import" || s.category === "free") return;
    record("mistake", s.id + "|" + key(g.fen()), {
      study: s.id,
      fen: g.fen(),
      trail: [...trail],
      line,
      played: m,
      better,
      why,
      date: Date.now(),
    });
  }
  async function human(m) {
    if (anim || playing || view) return;
    const choices = matched(),
      match = choices.find((v) => v.m === m),
      expected = path()[p],
      proof = proofAt(),
      proven = proof && Object.hasOwn(proof, m),
      atExercise = ["tactic", "mate", "ending", "strategy"].includes(
        s.category,
      );
    lastDecision = { line, p, trail: [...trail], move: m };
    const okExercise =
        proven || match || (!trail.length && s.accepted?.includes(m)),
      why = idea();
    if (
      mode === "memorize" &&
      expected && m !== expected &&
      !(s.category === "mate" && proven)
    ) {
      mistake(m, expected, why);
      feedback = "与指定主变不同。可再试一次，或在应变练习中比较这着。";
      sel = "";
      display();
      chrome();
      return;
    }
    if (
      atExercise &&
      mode !== "free" &&
      !okExercise &&
      (expected || (proven === false && proof && Object.keys(proof).length))
    ) {
      mistake(m, expected, why);
      feedback =
        "这着尚未满足本题目标。点指导比较关键续着，或进入自由对弈检验。";
      sel = "";
      display();
      chrome();
      return;
    }
    if (mode === "read") {
      anchor = { p, line, trail: [...trail], flipped };
      mode = "try";
    }
    const single = recall && mode==="memorize" &&
      key(recall.fen)===key(g.fen()) && expected===recall.target;
    if (match) {
      line = match.l;
      p = match.p;
    }
    feedback = match
      ? s.lines[line].intro || "这着进入棋谱中的变化。"
      : proven
        ? "这个起手能在限定步数内将杀。"
        : "进入谱外局面，可点指导计算候选着。";
    if (!(await commit(m))) return;
    if (
      mode === "memorize" &&
      okExercise &&
      !["import", "free"].includes(s.category)
    )
      record(
        "done",
        "review|" + s.id + "|" + key(replay(s.fen, trail.slice(0, -1)).fen()),
        { at: Date.now(), target: expected },
      );
    if (single && okExercise) {
      recall = null;
      feedback = "已完成关键一着。已有错题卡的排期可在学习计划查看。";
      store();
      chrome();
      toast(feedback);
      return;
    }
    if (outcome(g).end) {
      if (atExercise && okExercise) record("mark", s.id, "掌握");
      return;
    }
    if (
      atExercise &&
      ((p >= path().length && okExercise && !proven) ||
        (s.category === "ending" && !match && okExercise))
    ) {
      record("mark", s.id, "掌握");
      drillEnd = true;
      store();
      feedback = "已完成本题。可以复习相似局面，检验能否迁移。";
      chrome();
      return;
    }
    const old = ticket;
    replying = true;
    let reply = mode === "free" ? null : matched().find((v) => v.l === line)?.m;
    const defs = proofAt();
    if (defs && Object.keys(defs).length) {
      const list = Object.keys(defs);
      reply = list[defense++ % list.length];
    }
    if (match && !["import", "master", "free"].includes(s.category))
      record(
        "done",
        "skill|" + s.id + "|" + (mode === "memorize" ? "recall" : "apply"),
        { ply: p, date: Date.now() },
      );
    if (!reply) {
      try {
        if (isEngineReady()) {
          cancel = new AbortController();
          reply = (
            await analyse(g.fen(), {
              rootFen: s.fen,
              history: trail,
              ms: 320,
              signal: cancel.signal,
              alternatives: false,
            })
          ).move;
        } else {
          reply = quickAnalysis(g.fen()).move;
          void warmEngine().catch(() => {});
        }
      } catch {
        if (ticket === old) replying = false;
        return;
      }
    }
    if (ticket === old) replying = false;
    if (ticket === old && reply && !anim) {
      await commit(reply, { speak: true });
    }
  }
  function guide() {
    if (anim || view) return;
    clean();
    tab = "coach";
    const choices = matched(),
      selected = choices.find((x) => x.l === line) || choices[0],
      proof = proofAt();
    if (proof && Object.keys(proof).length) {
      const pv = [];
      let n = proof;
      while (n && Object.keys(n).length && pv.length < 12) {
        const m = Object.keys(n)[0];
        pv.push(m);
        n = n[m];
      }
      hint = {
        source: "全防守验证",
        move: pv[0],
        pv,
        explanation: s.goal || s.description,
      };
    } else if (s.category === "master" && ctx.master?.[s.id]?.[p]) {
      const item = ctx.master[s.id][p];
      hint = {
        source: "原生 Stockfish 复核",
        move: item.played,
        pv: item.pv,
        explanation: item.text,
        replyLines: [
          { title: "实战着", moves: item.pv },
          ...(item.alternative
            ? [{ title: "替代方案", moves: item.alternative.pv }]
            : []),
        ],
      };
    } else if (selected && mode !== "free") {
      const lines = choices.map((x) => ({
        title: x.san,
        moves: idx.paths[x.l].slice(x.p, x.p + 8),
        explanation: s.lines[x.l].intro || "",
      }));
      hint = {
        source: s.category === "master" ? "名局实战" : "课内谱例",
        move: selected.m,
        pv: idx.paths[selected.l].slice(selected.p, selected.p + 8),
        replyLines: lines,
        explanation:
          s.lines[selected.l].intro ||
          s.lines[selected.l].notes?.[selected.p] ||
          s.goal ||
          s.description,
      };
    } else {
      return deep(2000);
    }
    display();
    chrome();
    if (ctx.audio.state.voice) void speakAt(hint.explanation, hint.pv);
  }
  async function deep(ms, played) {
    if (anim || view || outcome(g).end) return;
    clean();
    tab = "coach";
    const fen = g.fen(),
      ac = new AbortController();
    cancel = ac;
    hint = quickAnalysis(fen);
    status = "本机计算 · " + ms / 1000 + " 秒预算";
    display();
    chrome();
    try {
      const result = await analyse(fen, {
        rootFen: s.fen,
        history: [...trail],
        ms,
        signal: ac.signal,
        played,
        onStatus: (t) => {
          if (cancel === ac) {
            status = t;
            chrome();
          }
        },
      });
      if (cancel !== ac || g.fen() !== fen || !board) return;
      hint = result;
      status = result.warning || "";
      if (result.comparison)
        hint.explanation =
          (result.comparison.loss != null
            ? "同局面复算，实战着与首选相差 " +
              result.comparison.loss.toFixed(2) +
              " 兵。"
            : "") +
          result.comparison.explanation +
          " " +
          hint.explanation;
      display();
      chrome();
      if (ctx.audio.state.voice) void speakAt(hint.explanation, hint.pv);
    } catch (e) {
      if (!ac.signal.aborted) {
        status = "计算暂不可用，可继续下棋或重试。";
        chrome();
      }
    }
  }
  async function preview(i) {
    if (anim || view || !hint) return;
    const seq = (variations()[i]?.moves || hint.pv || []).slice(0, 10);
    const snapshot = checkpoint();
    previewAdvice = hint;
    stop();
    view = snapshot;
    const t = ticket;
    feedback = "正在试演，结束后回到原局。";
    chrome();
    for (const m of seq) {
      if (t !== ticket || !view) break;
      const sample = g.fen();
      const mv = play(new Chess(sample), m),
        entry = matched().find((x) => x.m === m),
        narration = entry
          ? s.lines[entry.l].notes?.[entry.p] || s.lines[entry.l].intro
          : "试演 " + mv.san + "。";
      feedback = "试演 " + mv.san + "。" + (entry ? narration : "");
      if (!(await commit(m, { speak: true, demo: true, narration }))) break;
      await new Promise((r) => setTimeout(r, 250 / speed));
    }
    if (view && t === ticket) {
      open(s, snapshot);
      hint = previewAdvice;
      display();
      feedback = "试演结束，已返回原局面。";
      chrome();
    }
  }
  function changeSettings() {
    configure();
    if (!anim) display();
    chrome();
  }
  function actions(id) {
    if (!active()) return false;
    if (id === "collapse") {
      collapsed = !collapsed;
      chrome();
    } else if (id === "judge" && lastDecision) {
      const d = lastDecision;
      const origin = checkpoint();
      open(s, {
        line: d.line,
        p: d.p,
        trail: d.trail,
        mode: "try",
        flipped,
        anchor: origin,
      });
      deep(8000, d.move);
    } else if (id === "next") next();
    else if (id === "auto") {
      if (playing) {
        clearTimeout(delay);
        playing = false;
        chrome();
      } else if (!anim && !view) {
        playing = true;
        next(true);
        chrome();
      }
    } else if (["start", "prev", "undo", "end", "restart"].includes(id)) {
      if (id === "restart") {
        if (anchor && mode !== "free")
          open(s, { ...anchor, mode, anchor, review });
        else goto(0);
      } else
        goto(
          id === "end"
            ? (mode === "read" || mode === "memorize" ? path() : timeline)
                .length
            : id === "start"
              ? 0
              : Math.max(
                  0,
                  p -
                    (id === "undo" &&
                    ["free", "try", "memorize"].includes(mode) &&
                    trail.length >= 2
                      ? 2
                      : 1),
                ),
        );
    } else if (id === "flip") {
      flipped = !flipped;
      configure();
      store();
    } else if (id === "camera") board.resetCamera();
    else if (id === "hint") guide();
    else if (id === "deep8" || id === "deep30")
      deep(id === "deep8" ? 8000 : 30000);
    else if (id === "cancel") {
      clean();
      status = "已停止分析";
      display();
      chrome();
    } else if (id === "speak") {
      void speakAt(hint?.explanation || idea(), hint?.pv || []).then((ok) => {
        if (!ok)
          toast(
            ctx.audio.state.voice
              ? "当前设备未提供此段的微软普通话音色，可继续阅读文字。"
              : "请在偏好设置开启教师语音。",
          );
      });
    } else if (id === "audit") auditGame();
    else if (id === "mode")
      modal(
        "选择研习方式",
        [
          "read|逐步研读|按棋谱播放并阅读局面评注",
          "try|应变练习|自己走棋，让对方沿变化应对",
          "memorize|背谱训练|隐藏提示，按所选主变回忆",
          "free|自由对弈|从这里接入中局，本机引擎执对手",
        ]
          .map((x) => {
            const [v, t, b] = x.split("|");
            return (
              '<button class="option" data-mode="' +
              v +
              '"><strong>' +
              t +
              "</strong><small>" +
              b +
              "</small></button>"
            );
          })
          .join("") +
          btn("switch-side", "flip-vertical-2", "换边执对方训练", "outline"),
      );
    else if (id === "switch-side") {
      el("dialog").close();
      flipped = !flipped;
      configure();
      setMode(mode === "free" ? "free" : "try");
      if (!anim) nextOpponent();
    } else if (id === "restore" && anchor) {
      open(s, { mode: "read", ...anchor });
    } else if (id === "back-preview" && view) {
      const old = view;
      open(s, old);
      hint = previewAdvice;
      display();
      chrome();
    } else if (id === "stars") {
      starOnly = !starOnly;
      chrome();
    } else if (id === "mark")
      modal(
        "标记学习状态",
        ["掌握", "待复习", "重点"]
          .map(
            (t) =>
              '<button class="option" data-mark="' + t + '">' + t + "</button>",
          )
          .join(""),
      );
    else if (id === "star" || id === "save-note") {
      const ns = read("notes", {}),
        k = noteKey(),
        n = ns[k] || {};
      n.text = el("note").value;
      if (id === "star") n.star = !n.star;
      ns[k] = n;
      save("notes", ns);
      chrome();
      toast("本机批注已保存");
    } else if (id === "planned-claim")
      modal(
        "按拟走着法申请和棋",
        intendedClaims(g)
          .map(
            (v) =>
              '<button class="option" data-claim="' +
              v.m +
              '">' +
              esc(v.san) +
              " · " +
              v.reason +
              "</button>",
          )
          .join(""),
      );
    else if (id === "claim" && outcome(g).claim) {
      markEnd = outcome(g).claim + " · 申请和棋";
      display();
      chrome();
      store();
    } else return false;
    return true;
  }
  async function nextOpponent() {
    if (outcome(g).end) return;
    const move = path()[p] || quickAnalysis(g.fen()).move;
    if (move) await commit(move, { speak: true });
  }
  async function auditGame() {
    if (anim || view) return;
    clean();
    const ac = new AbortController();
    cancel = ac;
    reviewList = [];
    const moves = path(),
      boardPos = new Chess(s.fen);
    try {
      for (let i = 0; i < moves.length; i++) {
        if (ac.signal.aborted) return;
        status = "逐着复盘 " + (i + 1) + " / " + moves.length + " · 可随时停止";
        chrome();
        const res = await analyse(boardPos.fen(), {
          rootFen: s.fen,
          history: moves.slice(0, i),
          ms: 450,
          played: moves[i],
          alternatives: false,
          signal: ac.signal,
        });
        if (ac.signal.aborted) return;
        const san = play(boardPos, moves[i]).san,
          loss = res.comparison?.loss;
        if (
          loss >= 0.6 ||
          (res.comparison?.lines?.some((x) => x.mate != null) &&
            res.comparison?.best !== moves[i])
        )
          reviewList.push({
            p: i + 1,
            text:
              Math.floor(i / 2) +
              1 +
              (i % 2 ? "…" : ".") +
              san +
              (loss != null ? " · " + loss.toFixed(2) + " 兵" : " · 杀棋变化"),
          });
      }
      status = reviewList.length
        ? "已列出值得深算的着法。"
        : "当前快扫预算内没有发现明显失分。";
      chrome();
    } catch (e) {
      if (!ac.signal.aborted) {
        status = "复盘中断，可以重新扫描。";
        chrome();
      }
    }
  }
  const api = {
    open,
    detach,
    actions,
    changeSettings,
    refresh: chrome,
    preview,
    setLine,
    get study() {
      return s;
    },
    get game() {
      return g;
    },
    get active() {
      return active();
    },
    setMode,
    mark(t) {
      record("mark", s.id, t);
      chrome();
    },
    setTab(t) {
      tab = t;
      chrome();
    },
    claim(m) {
      const v = intendedClaims(g).find((x) => x.m === m);
      if (v) {
        stop();
        markEnd = v.reason + " · 指定 " + v.san + " 申请和棋";
        display();
        chrome();
        store();
      }
    },
    promote: human,
    jump: goto,
    setSpeed(v) {
      speed = v;
      save("speed", v);
      chrome();
    },
    compare() {
      if (trail.length) {
        const m = trail.at(-1);
        goto(trail.length - 1);
        deep(8000, m);
      } else toast("先前进一步，选择要比较的实着。");
    },
  };
  return api;
}
