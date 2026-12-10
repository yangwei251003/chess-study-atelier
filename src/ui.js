export const el = (id) => document.getElementById(id);
export const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const ico = (name, size = 18) =>
  '<svg class="ico" aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24"><use href="' +
  import.meta.env.BASE_URL +
  "icons.svg#" +
  name +
  '"/></svg>';
export const btn = (action, name, label = "", cls = "", attrs = "") =>
  '<button type="button" data-action="' +
  action +
  '" class="' +
  cls +
  '" ' +
  attrs +
  ">" +
  ico(name) +
  (label ? "<span>" + esc(label) + "</span>" : "") +
  "</button>";
export const ib = (action, name, label) =>
  btn(
    action,
    name,
    "",
    "iconbtn",
    'title="' + esc(label) + '" aria-label="' + esc(label) + '"',
  );
let timer;
export function toast(text) {
  el("toast").textContent = text;
  el("toast").classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(() => el("toast").classList.remove("show"), 3500);
}
export function modal(title, body) {
  const d = el("dialog");
  d.innerHTML =
    '<div class="dialog-title"><h2>' +
    esc(title) +
    "</h2>" +
    ib("close", "x", "关闭") +
    '</div><div class="dialog-body">' +
    body +
    "</div>";
  if (!d.open) d.showModal();
}
export const group = {
  opening: "开局体系",
  tactic: "中局战术",
  strategy: "中局计划",
  ending: "实用残局",
  mate: "将杀图形",
  master: "大师名局",
  import: "私人棋谱",
  free: "自由对弈",
};
export function safeLink(src) {
  try {
    let u = new URL(src.url);
    if (["https:", "http:"].includes(u.protocol))
      return (
        '<a target="_blank" rel="noreferrer" href="' +
        esc(u.href) +
        '">' +
        esc(src.title || "棋谱来源") +
        " ↗</a>"
      );
  } catch {}
  return esc(src?.title);
}
