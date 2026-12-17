import "./style.css";
import { schedule, restoreCard } from "./recall";
import { createAudio } from "./audio";
import { DEFAULT_POSITION, indexed, loadNotation, replay } from "./game";
import { reader } from "./reader";
import { library, planner } from "./library";
import {
  read,
  save,
  pairCode,
  joinPair,
  allEvents,
  syncStatus,
  subscribe,
  sync,
} from "./storage";
import { el, esc, btn, ib, ico, toast, modal } from "./ui";
const app = el("app"),
  base = import.meta.env.BASE_URL,
  settings = read("settings", {
    sound: true,
    reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
  });
const navs = [
  ["reader", "book-open", "棋谱研读"],
  ["library", "layers", "专题训练"],
  ["masters", "library", "名局典藏"],
  ["plan", "calendar-days", "学习计划"],
];
let section = "reader",
  rd,
  lib,
  plan,
  audio,
  loading = true,
  requested = location.hash === "#plan" ? "plan" : "",
  pending,
  studies = [],
  master = {};
const find = (id) => studies.find((s) => s.id === id);
const free = {
  id: "free",
  category: "free",
  title: "自由对弈",
  en: "Open Board",
  topic: "本机对手",
  description: "从任意局面开始，自由试走。",
  fen: DEFAULT_POSITION,
  lines: [{ name: "本机对局", moves: [] }],
};
function shell(page, title) {
  section = page;
  app.innerHTML =
    '<aside class="sidebar"><div class="brand"><img src="' +
    base +
    'knight.svg" alt=""><div><b>弈研棋室</b><small>CHESS ATELIER</small></div></div><div class="sidebody"><div class="navlabel">研习空间</div><nav>' +
    navs
      .map(([id, i, t]) => btn(id, i, t, page === id ? "nav on" : "nav"))
      .join("") +
    '</nav><div class="navlabel toolslabel">棋室工具</div><nav>' +
    btn("new-free", "swords", "自由对弈", "nav") +
    btn("import", "upload", "导入棋谱", "nav") +
    '</nav></div><button data-action="sync" class="profile"><span class="avatar">' +
    ico("graduation-cap", 21) +
    '</span><span><b>我的棋室</b><small id="syncstate">' +
    esc(syncStatus()) +
    "</small></span>" +
    ico("chevron-right", 15) +
    '</button></aside><div class="main"><header class="top"><span class="crumb">' +
    ico("layout-grid", 16) +
    "<span>研习空间</span><i>/</i><b>" +
    esc(navs.find((n) => n[0] === page)?.[2] || title) +
    '</b></span><span class="mobilebrand"><img src="' +
    base +
    'knight.svg" alt="">弈研棋室</span><div class="toptools">' +
    btn("music", "music-2", "棋室音乐") +
    ib("settings", "settings-2", "偏好设置") +
    ib("mobile-tools", "menu", "更多棋室工具") +
    '</div></header><main id="page"></main></div><nav class="bottomnav">' +
    navs.map(([id, i, t]) => btn(id, i, t, page === id ? "on" : "")).join("") +
    "</nav>";
}
function leave() {
  rd?.detach();
  audio?.stopVoice();
}
const masterLinks = new Map();
function related(s) {
  if (masterLinks.has(s.id)) return masterLinks.get(s.id);
  const moves = s.lines[0].moves,
    opening = studies
      .filter((v) => v.category === "opening")
      .map((v) => {
        let n = 0;
        for (const l of v.lines) {
          let i = 0;
          while (
            i < moves.length &&
            i < l.moves.length &&
            moves[i] === l.moves[i]
          )
            i++;
          n = Math.max(n, i);
        }
        return { v, n };
      })
      .sort((a, b) => b.n - a.n)[0];
  const end = replay(s.fen, moves),
    pieces = end.board().flat().filter(Boolean),
    rooks = pieces.filter((p) => p.type === "r").length;
  const ideas = studies.filter((v) => v.category === "strategy"),
    target = studies.find(
      (v) =>
        v.category === "ending" &&
        (rooks ? v.title.includes("车") : v.title.includes("兵")),
    );
  const ideasKey = moves.includes("O-O-O")
    ? "王的安全"
    : moves.some((v) => v === "d4" || v === "d5")
      ? "中心突破"
      : "领先出子";
  const result = [
    opening.n >= 4 ? opening.v : null,
    ideas.find((x) => x.topic === ideasKey),
    pieces.length <= 12 ? target : null,
  ].filter(Boolean);
  masterLinks.set(s.id, result);
  return result;
}
const ctx = {
  settings,
  related,
  get studies() {
    return studies;
  },
  get master() {
    return master;
  },
  find,
  shell,
  leave,
  get audio() {
    return audio;
  },
};
function openStudy(s, opts = {}) {
  if (!s) return toast("棋谱仍在加载，请稍后重试。");
  rd.open(s, opts);
  window.scrollTo(0, 0);
}
function prefs() {
  modal(
    "棋盘与声音",
    [
      ["flat", "平面棋盘", "切换立体与平面视图"],
      ["coords", "棋盘坐标", "显示行与列"],
      ["rotate", "自由视角", "开启后在棋盘上拖动调整镜头"],
      ["reduced", "减少动态", "缩短移动和视觉反馈"],
      ["demoVoice", "演示旁白", "自动播放与指导试演时，等这一着读完再往下走"],
      ["sound", "棋子音效", "落子、吃子、将军与将杀"],
      ["voice", "教师语音 · 微软晓晓", "普通话神经语音朗读课程与谱例"],
    ]
      .map(
        ([k, t, sub]) =>
          '<label class="setting"><span><strong>' +
          t +
          "</strong><small>" +
          sub +
          '</small></span><input type="checkbox" data-pref="' +
          k +
          '" ' +
          ((
            k === "voice"
              ? audio.state.voice
              : (settings[k] ?? ["coords", "sound"].includes(k))
          )
            ? "checked"
            : "") +
          "></label>",
      )
      .join("") +
      (audio.offlineInfo
        ? '<div class="voice-storage">' +
          btn("voice-demo", "volume-2", "试听晓晓", "outline") +
          btn("voice-pack", "headphones", "保存微软晓晓离线语音", "outline") +
          '<small id="voice-space" role="status"></small></div>'
        : ""),
  );
  audio
    .offlineInfo?.()
    .then((v) => {
      if (el("voice-space"))
        el("voice-space").textContent =
          (v.ready ? "已离线可用" : "按需下载") +
          " · " +
          (v.bytes / 1048576).toFixed(1) +
          " MiB";
    })
    .catch(() => {});
}
function music() {
  const st = audio.state;
  modal(
    "棋室音乐",
    '<label class="setting"><strong>播放纯音乐</strong><input type="checkbox" data-pref="music" ' +
      (st.music ? "checked" : "") +
      '></label><div class="filters">' +
      ["calm", "tense"]
        .map(
          (m, i) =>
            '<button class="' +
            (st.mood === m ? "selected" : "") +
            '" data-mood="' +
            m +
            '">' +
            ["舒缓雅致", "激烈焦灼"][i] +
            "</button>",
        )
        .join("") +
      "</div>" +
      audio.tracks
        .filter((t) => t.mood === st.mood)
        .map(
          (t) =>
            '<button class="option track ' +
            (t.id === st.trackId ? "chosen" : "") +
            '" data-track="' +
            t.id +
            '">' +
            ico(t.id === st.trackId ? "volume-2" : "play", 16) +
            "<span><strong>" +
            esc(t.title) +
            "</strong><small>" +
            esc(t.ensemble) +
            "</small></span></button>",
        )
        .join("") +
      '<label class="setting">配乐音量<input id="music-volume" type="range" min="0" max="100" value="' +
      Math.round(st.volume * 100) +
      '"></label>' +
      btn("next-track", "skip-forward", "下一首", "outline"),
  );
}
function importBox() {
  const imports = read("imports", []);
  modal(
    "导入私人棋谱",
    '<p>粘贴含变例、评注的单局 PGN，或从一个 FEN 局面开始。棋谱仅保存在这台设备。</p><label>棋谱名称（可选）<input id="import-title" maxlength="64" placeholder="留空按选手、赛事或首着命名"></label><textarea id="paste" rows="6" placeholder="1. e4 e5 (1... c5) 2. Nf3 或 FEN"></textarea><input type="file" id="pgn-file" accept=".pgn,.fen,.txt"><p id="import-err" role="alert"></p>' +
      btn("do-import", "upload", "打开棋盘", "dark") +
      imports
        .map(
          (s) =>
            '<button class="option" data-study="' +
            esc(s.id) +
            '">' +
            esc(s.title) +
            "</button>",
        )
        .join(""),
  );
}
function syncBox() {
  modal(
    "配对两台设备",
    "<p>在已有进度的设备生成一次性配对码，在另一台输入。两端会自动同步课程状态、错题与计划，各自的当前棋局留在本地。</p>" +
      btn("make-code", "refresh-cw", "生成配对码", "outline") +
      '<output id="pair-out"></output><label>另一台设备的配对码<input id="pair-in" autocomplete="off" placeholder="粘贴配对码"></label>' +
      btn("join", "cloud", "连接设备", "dark") +
      '<p id="pair-msg" role="status">' +
      esc(syncStatus()) +
      "</p>",
  );
}
function planBox() {
  const c = plan.config();
  modal(
    "定制学习计划",
    '<div class="formgrid">' +
      [
        [
          "focus",
          "提升方向",
          ["综合能力", "开局精进", "将杀强化", "中局提升"],
          c.focus,
        ],
        ["days", "计划周期", [7, 30], c.days],
        ["minutes", "每日分钟", [30, 60, 90], c.minutes],
      ]
        .map(
          ([id, t, opts, v]) =>
            "<label>" +
            t +
            '<select id="p-' +
            id +
            '">' +
            opts
              .map(
                (o) =>
                  '<option value="' +
                  o +
                  '" ' +
                  (o === v ? "selected" : "") +
                  ">" +
                  esc(o) +
                  (id === "days" ? " 天" : "") +
                  "</option>",
              )
              .join("") +
            "</select></label>",
        )
        .join("") +
      "</div>" +
      btn("save-plan", "check", "应用计划", "dark"),
  );
}
function navAction(id) {
  if (id === "reader") {
    if (rd.active) return;
    const snap = read("session", {});
    return openStudy(
      find(snap.id) || find("italian"),
      find(snap.id) ? snap : {},
    );
  }
  if (id === "library" || id === "masters") return lib.show(id === "masters");
  if (id === "plan") return plan.show();
  if (id === "new-free") return openStudy(free, { mode: "free" });
  if (id === "import") return importBox();
  if (id === "sync") return syncBox();
}
async function click(e) {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset,
    id = d.action;
  if (navs.some(([route])=>route===id)) {
    requested = id;
    if (loading || pending) {
      toast("正在读取棋谱，加载后自动打开所选页面。");
      return;
    }
  }
  if (loading && !(id === "settings" || id === "close")) {
    toast("正在打开课程");
    return;
  }
  if (id === "close") {
    el("dialog").close();
    return;
  }
  if (d.claim) {
    el("dialog").close();
    rd.claim(d.claim);
    return;
  }
  if (d.promote) {
    el("dialog").close();
    await rd.promote(d.promote);
    return;
  }
  if (d.study) {
    el("dialog").close();
    openStudy(find(d.study));
    return;
  }
  if (d.review) {
    openStudy(find(d.review), { p: 0, mode: "memorize", review: true });
    return;
  }
  if (id === "sample-recall") {
    const s = find("italian");
    if (!s) return toast("请先加载意大利开局。");
    const g = replay(s.fen, s.lines[0].moves.slice(0,6));
    openStudy(s,{p:6, line:0, mode:"memorize", review:true,
      recall:{fen:g.fen(),target:indexed(s).paths[0][6],name:s.lines[0].name}});
    return;
  }
  if (d.recall) {
    const item = schedule(allEvents()).find(m=>m.id===d.recall);
    const study = item && find(item.study);
    const card = restoreCard(item,study);
    if (!card) return toast("局面已更新，请重新打开学习计划。");
    openStudy(study, {line:card.line,trail:[...card.trail],p:card.trail.length,
      mode:"memorize",review:true,recall:{fen:card.fen,target:card.target,name:card.name}});
    return;
  }
  if (d.cat) {
    lib.cat(d.cat);
    return;
  }
  if (d.day) {
    plan.day(+d.day);
    return;
  }
  if (d.task) {
    const [k, i] = d.task.split("|");
    plan.task(k, +i);
    return;
  }
  if (d.auditPly) {
    rd.jump(+d.auditPly);
    rd.compare();
    return;
  }
  if (d.tab) {
    rd.setTab(d.tab);
    return;
  }
  if (d.line !== undefined) {
    rd.setLine(+d.line);
    return;
  }
  if (d.ply) {
    rd.jump(+d.ply);
    return;
  }
  if (d.preview !== undefined) {
    rd.preview(+d.preview);
    return;
  }
  if (d.mode) {
    el("dialog").close();
    if (d.mode === "read") {
      rd.open(rd.study, { p: 0 });
    } else rd.setMode(d.mode);
    return;
  }
  if (d.mark) {
    rd.mark(d.mark);
    el("dialog").close();
    return;
  }
  if (d.track) {
    audio.setTrack(d.track);
    audio.setMusic(true);
    music();
    return;
  }
  if (d.mood) {
    audio.setMood(d.mood);
    music();
    return;
  }
  if (!id) return;
  if (["library", "masters", "plan"].includes(id) && pending) {
    try {
      await pending;
    } catch {
      return toast("专题下载中断，请检查网络后刷新重试。");
    }
  }
  if (
    [
      "reader",
      "library",
      "masters",
      "plan",
      "new-free",
      "import",
      "sync",
    ].includes(id)
  ) {
    if (el("dialog").open) el("dialog").close();
    navAction(id);
    window.scrollTo(0, 0);
    return;
  }
  if (id === "settings" || id === "board-prefs") return prefs();
  if (id === "music") return music();
  if (id === "voice-demo") {
    if (!audio.state.voice) {
      audio.setVoice(true);
      const toggle = document.querySelector('[data-pref="voice"]');
      if (toggle) toggle.checked = true;
    }
    const ok = await audio.speak("", "italian-threat");
    if (!ok) toast("试听未能开始，请重新点击。");
    return;
  }
  if (id === "voice-pack") {
    b.disabled = true;
    const out = el("voice-space");
    try {
      const r = await audio.prepareOffline((n, t) => {
        out.textContent = "正在保存 " + n + " / " + t;
      });
      out.textContent = "已离线保存 " + r.files + " 个文件";
    } catch {
      out.textContent = "网络或存储空间不足，可以重新下载。";
    } finally {
      b.disabled = false;
    }
    return;
  }
  if (id === "next-track") {
    audio.next();
    music();
    return;
  }
  if (id === "mobile-tools")
    return modal(
      "棋室工具",
      btn("new-free", "swords", "自由对弈", "option") +
        btn("import", "upload", "导入棋谱", "option") +
        btn("sync", "cloud", "设备配对", "option"),
    );
  if (id === "more") return lib.more();
  if (id === "plan-config") return planBox();
  if (id === "save-plan") {
    plan.save({
      days: +el("p-days").value,
      minutes: +el("p-minutes").value,
      focus: el("p-focus").value,
    });
    el("dialog").close();
    return;
  }
  if (id === "do-import") {
    try {
      const s = loadNotation(el("paste").value),
        imports = read("imports", []);
      s.title = el("import-title").value.trim() || s.title;
      save("imports", [s, ...imports]);
      studies.push(s);
      el("dialog").close();
      openStudy(s, { mode: s.initial ? "free" : "read" });
    } catch (err) {
      el("import-err").textContent = err.message;
    }
    return;
  }
  if (id === "make-code" || id === "join") {
    b.disabled = true;
    const msg = el("pair-msg");
    msg.textContent = "正在连接…";
    try {
      if (id === "make-code") {
        el("pair-out").textContent = await pairCode();
        msg.textContent = "已生成，请在另一台设备输入。";
      } else {
        await joinPair(el("pair-in").value);
        msg.textContent = "已配对，正在同步学习进度。";
      }
    } catch (err) {
      msg.textContent = "连接失败，请检查网络与配对码后重试。";
    } finally {
      b.disabled = false;
    }
    return;
  }
  if (id === "compare") {
    rd.compare();
    return;
  }
  rd.actions(id);
}
document.addEventListener("click", (e) => {
  click(e).catch((err) => {
    console.error(err);
    toast("此操作未完成，请重试。");
  });
});
document.addEventListener("change", async (e) => {
  const t = e.target;
  if (t.dataset.pref) {
    const k = t.dataset.pref;
    if (k === "music") audio.setMusic(t.checked);
    else if (k === "voice") audio.setVoice(t.checked);
    else {
      settings[k] = t.checked;
      save("settings", settings);
      rd.changeSettings();
    }
  } else if (t.id === "speed") rd.setSpeed(parseFloat(t.value));
  else if (t.id === "scrub") rd.jump(+t.value);
  else if (t.id === "topic") lib.topic(t.value);
  else if (t.id === "pgn-file" && t.files[0])
    el("paste").value = await t.files[0].text();
});
document.addEventListener("input", (e) => {
  if (e.target.id === "search") lib.search(e.target.value);
  if (e.target.id === "music-volume") audio.setVolume(+e.target.value / 100);
});
el("dialog").addEventListener("click", (e) => {
  if (e.target === el("dialog")) el("dialog").close();
});
let seenEvents = "";
function syncUpdates() {
  if (el("syncstate")) el("syncstate").textContent = syncStatus();
  const ev = allEvents(),
    signature = ev.length + "|" + (ev.at(-1)?.id || "");
  if (signature === seenEvents) return;
  seenEvents = signature;
  if (
    !loading &&
    !el("dialog").open &&
    document.activeElement?.tagName !== "TEXTAREA"
  ) {
    if (section === "reader" && rd.active) rd.refresh();
    else if (section === "plan")
      queueMicrotask(() => {
        if (section === "plan" && plan) plan.show();
      });
  }
}
subscribe(syncUpdates);
async function init() {
  audio = createAudio();
  rd = reader(ctx);
  lib = library(ctx);
  plan = planner(ctx);
  shell("reader", "棋谱研读");
  el("page").innerHTML = '<div class="loading">正在展开棋谱…</div>';
  const get = async (n) => {
    const r = await fetch(base + "content/" + n + ".json");
    if (!r.ok) throw Error(n);
    return r.json();
  };
  const op = await get("openings"),
    snap = read("session", {});
  studies = [...op, free, ...read("imports", [])];
  const ready = !snap.id || !!find(snap.id);
  function resume() {
    try {
      openStudy(find(snap.id) || op[0], find(snap.id) ? snap : {});
    } catch {
      openStudy(op[0]);
    }
  }
  if (ready) {
    loading = false;
    resume();
  }
  pending = Promise.all(
    ["exercises", "masters", "tactic-extension"].map(get),
  ).then(([ex, ma, extra]) => {
    studies.push(...ex, ...extra, ...ma);
    pending = null;
  });
  try {
    await pending;
  } catch (err) {
    if (ready) {
      pending = null;
      if (requested === "plan") plan.show();
      toast("进阶专题下载中断，当前开局仍可练习。");
      return;
    }
    throw err;
  }
  loading = false;
  if (!ready) resume();
  if (requested && requested !== "reader") navAction(requested);
  get("master-analysis")
    .then((data) => {
      master = data;
      if (rd.active && rd.study.category === "master") rd.refresh();
    })
    .catch(() => {});
  if (import.meta.env.PROD && "serviceWorker" in navigator)
    navigator.serviceWorker.register(base + "sw.js").catch(() => {});
}
init().catch((e) => {
  console.error(e);
  el("page").innerHTML =
    '<div class="loading">课程加载失败。请检查网络后重新打开页面。<button onclick="location.reload()">重试</button></div>';
});
