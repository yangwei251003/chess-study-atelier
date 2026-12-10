// Reads the exact sentences used by the study reader. Speech spelling is independent of the written SAN.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.argv[2] || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const openings = JSON.parse(fs.readFileSync(path.join(root, 'public/content/openings.json'), 'utf8'));
const italianNotes = JSON.parse(fs.readFileSync(new URL('./italian-notes.json', import.meta.url), 'utf8'));
const reader = fs.readFileSync(path.join(root, 'src/reader.js'), 'utf8');
const digits = '零一二三四五六七八';
function spoken(text) {
  return text
    .replace(/…Nf6/g, '马到 F 六')
    .replace(/\b([a-h])([1-8])\b/g, (_, letter, rank) => letter.toUpperCase() + ' ' + digits[Number(rank)])
    .replace(/\s+([。，、])/g, '$1');
}
const ordered = [];
function add(id, text) {
  if (text && !ordered.some((item) => item.text === text)) ordered.push({ id, text, spoken: spoken(text) });
}
const threat = reader.match(/return\s+(['"])(黑方刚走 [^'"]+)\1/u)?.[2];
if (!threat) throw Error('The first Italian threat prompt was not found in reader.js');
add('italian-threat', threat);
for (const opening of openings) {
  add(opening.id + '-goal', opening.description);
  opening.lines.forEach((line, i) => {
    add(opening.id + '-line-' + (i + 1), line.intro);
    if (opening.id === 'italian') {
      const notes = line.notes || italianNotes[i];
      if (notes.length !== line.moves.length) throw Error('Italian annotations do not match the move list');
      notes.forEach((note, p) => add('italian-line-' + (i + 1) + '-ply-' + (p + 1), note));
    }
  });
}
add('free-thought', '先检查双方的将军、吃子和直接威胁。需要比较续着时，可以让本机教练计算当前局面。');
add('observe-and-try', '观察对方上一步怎样改变了局面，再试走你的应法。');
const lessons = ['exercises.json', 'tactic-extension.json'].flatMap((name) => {
  const file = path.join(root, 'public/content', name);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
});
const pieceNames = { K: '王', Q: '后', R: '车', B: '象', N: '马' };
function readNotation(text) {
  return text
    .replace(/O-O-O/g, '长易位')
    .replace(/O-O/g, '短易位')
    .replace(
      /(?<![A-Za-z])([KQRBN])([a-h1-8]{0,2})(x?)([a-h][1-8])(?:=([QRBN]))?([+#]?)(?![A-Za-z0-9])/g,
      (_, piece, origin, take, to, promote, check) =>
        (origin ? origin + ' 路' : '') +
        pieceNames[piece] +
        (take ? '吃到' : '到') +
        to +
        (promote ? '升变成' + pieceNames[promote] : '') +
        (check === '#' ? '将杀' : check === '+' ? '将军' : '')
    )
    .replace(/\b([a-h])x([a-h][1-8])\b/g, '$1 路兵吃到 $2')
    .replace(/([a-h])([1-8])/g, (_, f, r) => f.toUpperCase() + ' ' + digits[Number(r)]);
}
for (const lesson of lessons) {
  const name = lesson.id.toLowerCase();
  add(name + '-intro', lesson.description);
  add(name + '-first', lesson.lines[0]?.notes?.[0]);
  add(name + '-goal', lesson.goal);
}
const games = JSON.parse(fs.readFileSync(path.join(root, 'public/content/master-analysis.json'), 'utf8'));
for (const [id, notes] of Object.entries(games))
  for (const [ply, note] of Object.entries(notes)) add('master-' + id.toLowerCase() + '-' + ply, note.text);
for (const item of ordered)
  if (
    ![
      'italian',
      'spanish',
      'scotch',
      'sicilian',
      'french',
      'caro',
      'queens',
      'indian',
      'free',
      'observe'
    ].includes(item.id.split('-')[0])
  )
    item.spoken = spoken(readNotation(item.text));
process.stdout.write(JSON.stringify(ordered, null, 2));
