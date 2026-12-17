import { el, esc, ico, btn, group } from "./ui";
import { last, read, allEvents, record } from "./storage";
import { Chess, play } from "./game";
import { schedule, restoreCard } from "./recall";
const symbols = { p: "♟", r: "♜", b: "♝", n: "♞", q: "♛", k: "♚" };
function diagram(study) {
  let g = new Chess(study.fen);
  if (study.category === "opening" || study.category === "master") {
    for (const m of study.lines[0].moves.slice(
      0,
      study.category === "master" ? (study.keys?.[1] ?? 14) : 9,
    ))
      play(g, m);
  }
  return (
    '<div class="mini" aria-hidden="true">' +
    g
      .board()
      .flat()
      .map(
        (p, i) =>
          '<i class="' +
          ((i + (i >> 3)) % 2 ? "sh" : "lt") +
          " " +
          (p?.color || "") +
          '">' +
          (p ? symbols[p.type] : "") +
          "</i>",
      )
      .join("") +
    "</div>"
  );
}
export function library(ctx) {
  let cat = "opening",
    query = "",
    topic = "",
    limit = 12,
    masters = false;
  function drawCards() {
    const items = ctx.studies.filter(
      (s) =>
        (masters ? s.category === "master" : s.category === cat) &&
        (!topic || s.topic === topic) &&
        [s.title, s.topic, s.en, s.subtitle, s.eco, ...(s.players || [])]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    );
    el("results").innerHTML =
      items
        .slice(0, limit)
        .map(
          (s, i) =>
            '<button class="studycard" data-study="' +
            esc(s.id) +
            '"><div class="thumb t' +
            (i % 4) +
            '">' +
            diagram(s) +
            '</div><div class="studyinfo"><small>' +
            esc(s.eco || s.topic) +
            "</small><h3>" +
            esc(s.title) +
            "</h3><p>" +
            esc(s.en || s.subtitle || s.goal || s.description) +
            "</p><footer><span>" +
            esc(
              last("mark", s.id) ||
                (s.lines.length > 1
                  ? s.lines.length + " 条变化"
                  : s.lines[0].moves.length + " 着"),
            ) +
            "</span>" +
            ico("arrow-up-right", 16) +
            "</footer></div></button>",
        )
        .join("") || "<p>没有符合条件的棋谱。</p>";
    el("more").innerHTML =
      limit < items.length
        ? btn(
            "more",
            "chevron-down",
            "继续显示（余 " + (items.length - limit) + " 项）",
            "outline",
          )
        : "";
  }
  function show(m = false) {
    masters = m;
    ctx.leave();
    ctx.shell(m ? "masters" : "library", m ? "名局典藏" : "专题训练");
    const topics = [
      ...new Set(
        ctx.studies
          .filter((s) => s.category === (m ? "master" : cat))
          .map((s) => s.topic),
      ),
    ];
    el("page").innerHTML =
      '<div class="pageheading"><div class="eyebrow"><i></i> ' +
      (m ? "GAME ARCHIVE" : "STUDY LIBRARY") +
      "</div><h1>" +
      (m ? "名局典藏" : "专题训练") +
      "</h1><p>" +
      (m
        ? "从世界冠军的实战中，自选关键着，检验自己的局面判断。"
        : "从开局的一个分岔出发，把相同的判断带进下一盘棋。") +
      "</p></div>" +
      (m
        ? ""
        : '<div class="filters">' +
          Object.entries(group)
            .filter(([k]) =>
              ["opening", "tactic", "strategy", "mate", "ending"].includes(k),
            )
            .map(
              ([k, v]) =>
                '<button data-cat="' +
                k +
                '" class="' +
                (k === cat ? "selected" : "") +
                '">' +
                v +
                "</button>",
            )
            .join("") +
          "</div>") +
      '<div class="searchrow"><label>' +
      ico("search", 16) +
      '<input id="search" type="search" placeholder="搜索棋谱、专题或棋手" value="' +
      esc(query) +
      '"></label><select aria-label="按主题筛选" id="topic"><option value="">全部主题</option>' +
      topics
        .map(
          (t) =>
            "<option " +
            (topic === t ? "selected" : "") +
            ">" +
            esc(t) +
            "</option>",
        )
        .join("") +
      '</select></div><div class="cards" id="results"></div><div id="more"></div>';
    drawCards();
  }
  return {
    show(m = false) {
      query = "";
      topic = "";
      limit = 12;
      show(m);
    },
    cat(c) {
      cat = c;
      query = "";
      topic = "";
      limit = 12;
      show(false);
    },
    search(q) {
      query = q;
      limit = 12;
      drawCards();
    },
    topic(t) {
      topic = t;
      limit = 12;
      drawCards();
    },
    more() {
      limit += 12;
      drawCards();
    },
  };
}
const dayKey = (d) =>
  [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
const dayAfter = (key, i) => {
  const d = new Date(key + "T12:00:00");
  d.setDate(d.getDate() + i);
  return dayKey(d);
};
export function planner(ctx) {
  let day = 0;
  const defaultPlan = () => ({
    start: dayKey(new Date()),
    days: 7,
    minutes: 30,
    focus: "综合能力",
  });
  function config() {
    const existing = last("plan", "active");
    if (existing) return existing;
    const plan = defaultPlan();
    record("plan", "active", plan);
    return plan;
  }
  function tasks(c, n) {
    const pool = ctx.studies.filter(
      (s) => !["master", "import", "free"].includes(s.category),
    );
    const arr = [
      ["opening", "tactic", "strategy"],
      ["opening", "mate", "ending"],
      ["strategy", "tactic", "ending"],
    ][n % 3];
    const focus = {
      开局精进: "opening",
      将杀强化: "mate",
      中局提升: "strategy",
    }[c.focus];
    if (focus) arr[0] = focus;
    return arr
      .map((cat, i) => {
        const list = pool.filter((s) => s.category === cat),
          item = list[(n + i) % list.length];
        const id = last("swap", dayAfter(c.start, n) + "|" + i) || item?.id;
        return ctx.find(id) || item;
      })
      .filter(Boolean);
  }
  function show() {
    const first = config();
    ctx.leave();
    ctx.shell("plan", "学习计划");
    const c = first,
      today = dayKey(new Date()),
      date = dayAfter(c.start, day),
      items = tasks(c, day);
    const now = Date.now();
    const cards = schedule(allEvents(), now).map(m=>restoreCard(m,ctx.find(m.study))).filter(Boolean);
    const ready = cards.filter(m=>m.due<=now), later = cards.filter(m=>m.due>now);
    function entry(m) {
      const study = ctx.find(m.study);
      const side = m.fen.split(" ")[1] === "w" ? "白" : "黑";
      const next = m.due<=now ? "现在复习" : new Date(m.due).toLocaleString("zh-CN",{
        month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"
      });
      const similar=peer(study);
      return `<div class="reviewitem recall">
        <div class="recall-top">${diagram({fen:m.fen})}
        <div><strong>${esc(study.title)}</strong><br>${esc(m.name)}
        <small>${side}方走 · 第 ${Math.floor(m.trail.length/2)+1} 回合</small>
        <small>偏离 ${m.misses} 次 · 连续回忆 ${m.streak} 次</small></div></div>
        <button class="recall-go" data-recall="${esc(m.id)}">${m.due<=now?next:'提前练习 · '+next} →</button>
        <details><summary>看两着的分歧</summary>
          <p>上次走了 ${esc(m.playedSan)}，本线要求 <b>${esc(m.san)}</b>。${m.alternative?'上次的走法属于另一条谱线。':'这里只比较指定续着，不评定棋力。'}</p>
          ${similar?' <button class="textbtn" data-review="'+esc(similar.id)+'">换一道相似题</button>':''}
        </details></div>`
    }
    const marks = new Map();
    for (const e of allEvents().filter((e) => e.kind === "mark"))
      marks.set(e.key, e);
    function peer(s) {
      return (
        ctx.find(s?.pairedId) ||
        ctx.studies.find(
          (v) =>
            v.id !== s?.id &&
            v.category === s?.category &&
            v.topic === s?.topic,
        )
      );
    }
    const due = [...marks.values()].filter(
      (e) => e.value !== "掌握" || Date.now() - e.at >= 86400000 * 3,
    );
    el("page").innerHTML =
      '<div class="pageheading"><div class="eyebrow"><i></i> PRACTICE JOURNAL</div><h1>学习计划</h1><p>按自己的节奏安排棋盘训练，随时回到曾经犹豫的局面。</p></div><div class="planlayout"><section class="card journal"><header><h2>我的' +
      (c.days === 7 ? "周" : "月") +
      "计划</h2>" +
      btn("plan-config", "settings-2", "调整计划", "outline") +
      "</header><p>" +
      esc(c.focus) +
      " · 每日 " +
      c.minutes +
      ' 分钟</p><div class="dates">' +
      Array.from(
        { length: c.days },
        (_, i) =>
          '<button class="' +
          (day === i ? "selected" : "") +
          '" data-day="' +
          i +
          '">' +
          dayAfter(c.start, i).slice(5) +
          "</button>",
      ).join("") +
      "</div><h3>" +
      (date === today ? "今天" : date) +
      "的训练</h3>" +
      items
        .map((s, i) => {
          const k = date + "|" + i,
            state = last("done", k)
              ? "已完成"
              : last("skip", k)
                ? "已跳过"
                : "待练习";
          return (
            '<article class="task"><span class="taskicon">' +
            ico(["book-open", "target", "flag"][i]) +
            "</span><div><small>" +
            group[s.category] +
            " · " +
            Math.round(c.minutes / 3) +
            " 分钟 · " +
            state +
            '</small><button data-study="' +
            esc(s.id) +
            '"><strong>' +
            esc(s.title) +
            '</strong></button><div class="task-actions"><button data-task="done|' +
            i +
            '">完成 / 补卡</button><button data-task="swap|' +
            i +
            '">换题</button><button data-task="skip|' +
            i +
            '">跳过</button></div></div></article>'
          );
        })
        .join("") +
      '</section><aside class="card journal"><h2>待复习</h2>' +
      `<div class="recall-list"><h3>关键一着 · ${ready.length} 局到期</h3>
      <p>常错局面优先。到期答对后隔 1、3、7、14、30 天复习。提前答对不延后，走错立即重练。</p>
      ${!cards.length && ctx.find("italian")?'<button class="recall-go" data-action="sample-recall">试练一着 · 意大利开局 →</button><p>白方走。试着巩固中心，偏离时会生成第一张卡。</p>':''}
      ${ready.map(entry).join("")}
      ${later.length?' <details class="later"><summary>已排期 · '+later.length+' 局</summary>'+later.map(entry).join("")+'</details>':''}</div>` +
      due
        .filter((e) => ctx.find(e.key))
        .map(
          (e) =>
            '<button class="linebtn" data-review="' +
            esc(e.key) +
            '">' +
            ico("bookmark", 14) +
            esc(ctx.find(e.key).title) +
            "</button>",
        )
        .join("") +
      (!due.length && !cards.length
        ? "<p>标为待复习的课程和练错的局面会出现在这里。</p>"
        : "") +
      "</aside></div>";
  }
  return {
    show,
    config,
    day(i) {
      day = i;
      show();
    },
    save(c) {
      day = 0;
      record("plan", "active", { ...c, start: dayKey(new Date()) });
      show();
    },
    task(kind, i) {
      const c = config(),
        k = dayAfter(c.start, day) + "|" + i;
      if (kind === "swap") {
        const old = tasks(c, day)[i],
          pool = ctx.studies.filter((s) => s.category === old.category),
          newStudy = pool[(pool.indexOf(old) + 1) % pool.length];
        record("swap", k, newStudy.id);
      } else {
        record(kind === "done" ? "skip" : "done", k, false);
        record(kind, k, true);
      }
      show();
    },
  };
}
