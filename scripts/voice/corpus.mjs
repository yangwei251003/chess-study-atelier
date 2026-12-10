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
const threat = reader.match(/return '(黑方刚走 [^']+)'/u)?.[1];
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
process.stdout.write(JSON.stringify(ordered, null, 2));
