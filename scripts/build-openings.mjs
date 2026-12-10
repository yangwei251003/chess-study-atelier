import { Chess, DEFAULT_POSITION } from "chess.js";
import fs from "node:fs";
const chapters = [
  [
    "italian",
    "意大利开局",
    "Italian Game",
    "C50–C59",
    "辨认对手的威胁，选择出子、护兵或反击中心的时机。",
    [
      [
        "双马防御 · 稳固中心",
        "e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O d6 c3 O-O Re1 a6",
        "d3 支撑 e4 兵，同时打开 c1 象的斜线。完成易位后再准备中心推进。",
      ],
      [
        "双马防御 · 立即反击",
        "e4 e5 Nf3 Nc6 Bc4 Nf6 d4 exd4 O-O Nxe4 Re1 d5 Bxd5 Qxd5 Nc3",
        "以 d4 挑战黑方 e5 兵，争取用中心线上的先手补偿物质。核对黑方吃兵后的强制着。",
      ],
      [
        "意大利古典体系",
        "e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2",
        "黑象先到 c5。白方用 c3 支持 d4，黑方可用将军争取兑子和出子时间。",
      ],
      [
        "双马防御 · 进攻 f7",
        "e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6",
        "白马与白象共同瞄准 f7。黑方以中心反击换取主动，白方需要计算后续先手。",
      ],
      [
        "慢意大利 · 保留张力",
        "e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 O-O O-O c3 d6 Re1 a6",
        "先保护白王并保留兵形弹性。判断何时 d4 比多走一步准备着更迫切。",
      ],
    ],
  ],
  [
    "spanish",
    "西班牙开局",
    "Ruy Lopez",
    "C60–C99",
    "围绕 e5 兵的守卫者，比较保留象对和主动交换。",
    [
      [
        "墨菲防御",
        "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O",
        "象退到 a4 保持牵制的可能，白车走 e1 后为中心兵提供后援。",
      ],
      [
        "交换变例",
        "e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O f6 d4 exd4 Nxd4",
        "白方造成重兵，黑方获得双象和开放线路；比较进入残局的代价。",
      ],
      [
        "柏林防御",
        "e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8",
        "黑方王失去易位权但后已换掉，进入以兵形和双象为中心的中局。",
      ],
      [
        "延迟兑子",
        "e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 d3 b5 Bb3 Bc5 c3 d6",
        "保住中心兵，先完成出子，再决定是否打开中心。",
      ],
    ],
  ],
  [
    "scotch",
    "苏格兰开局",
    "Scotch Game",
    "C44–C45",
    "用早一步 d4 打开中心，练中心换兵后的子力协调。",
    [
      [
        "古典变例",
        "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7",
        "黑象压住 d4，白象支援后，黑后可从 f6 增援威胁。",
      ],
      [
        "施密特防御",
        "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5",
        "白方以推进 e5 抢空间，黑方依托中心线路展开反击。",
      ],
      [
        "苏格兰弃兵",
        "e4 e5 Nf3 Nc6 d4 exd4 Bc4 Nf6 O-O Nxe4 Re1 d5",
        "白象先出动，形成与意大利开局相通的局面。",
      ],
      [
        "简化中心",
        "e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6",
        "白后居中，黑方争取带先手出子。",
      ],
    ],
  ],
  [
    "sicilian",
    "西西里防御",
    "Sicilian Defense",
    "B20–B99",
    "黑方从侧翼攻击 d4，比较开放中心与准备 c3 的节奏。",
    [
      [
        "开放西西里",
        "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6",
        "半开放 c 线为黑车提供目标；白方保有空间和较快出子的机会。",
      ],
      [
        "阿拉平 · ...d5",
        "e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3",
        "白方准备双兵中心。黑方先冲击 e4，白方比较用兵推进还是换兵。",
      ],
      [
        "阿拉平 · ...Nf6",
        "e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4",
        "白中心获得空间，黑马反复攻击中心链根。",
      ],
      [
        "封闭体系",
        "e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6 f4",
        "双方先做侧翼象，白方在王翼推进前应保护中心。",
      ],
    ],
  ],
  [
    "french",
    "法兰西防御",
    "French Defense",
    "C00–C19",
    "认清兵链的基点，判断换兵、推进或支援。",
    [
      [
        "推进变例",
        "e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6",
        "白方占有空间。黑方冲击 d4 兵链基点，后从 b6 加压。",
      ],
      [
        "交换变例",
        "e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 O-O O-O",
        "对称兵形下，开放 e 线和轻子位置决定主动权。",
      ],
      [
        "塔拉什变例",
        "e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6",
        "马从 d2 出动，白方保留 c 兵支援中心。",
      ],
      [
        "维纳维尔",
        "e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3",
        "黑方改变白兵结构，白方以空间和双象寻求主动。",
      ],
    ],
  ],
  [
    "caro",
    "卡罗康防御",
    "Caro-Kann Defense",
    "B10–B19",
    "黑方以 c6 支持 d5，练兵形变化和白格象的发展。",
    [
      [
        "推进体系",
        "e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5",
        "黑象先走到兵链外，再用 c5 冲击白方中心。",
      ],
      [
        "古典体系",
        "e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6",
        "黑象受到白马与 h 兵追赶，注意王翼兵格的交换。",
      ],
      [
        "交换体系",
        "e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Bf4",
        "白方保留中心 d 兵并快速出子，黑方沿 c 线寻找空间。",
      ],
      [
        "帕诺夫进攻",
        "e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6 Nf3",
        "c4 冲击黑 d 兵，考察孤后兵的活动性。",
      ],
    ],
  ],
  [
    "queens",
    "后翼弃兵",
    "Queen’s Gambit",
    "D06–D69",
    "以 c 兵引走守卫中央的黑兵，观察黑方选择固守还是接受。",
    [
      [
        "拒后翼弃兵",
        "d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7",
        "黑方支撑 d5，白方尽早把黑格象出动到兵链外。",
      ],
      [
        "接受弃兵",
        "d4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O",
        "白象取回 c4 兵，黑方立即用 c5 还击白中心。",
      ],
      [
        "斯拉夫防御",
        "d4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5",
        "黑方以 c6 支持 d5，轻子可以在 e 兵出动前发展。",
      ],
      [
        "跨体系对照 · 伦敦体系",
        "d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2",
        "白方选择伦敦结构，黑方及时以 c5 挑战 d4。",
      ],
    ],
  ],
  [
    "indian",
    "印度防御导览",
    "Indian Defenses",
    "D85 · E00–E99",
    "白方占据中心后，判断黑方将从何处冲击。",
    [
      [
        "王翼印度",
        "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5",
        "白方兵在中心并排，黑方以 e5 决定中心接触点。",
      ],
      [
        "尼姆佐印度",
        "d4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5",
        "黑象钉住 c3 马；白方比较双象、重兵与中心控制。",
      ],
      [
        "后翼印度",
        "d4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3 Bb4+ Bd2 Be7",
        "黑象从 a6 对 c4 施压，白方用 b3 增援。",
      ],
      [
        "格林菲尔德",
        "d4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7",
        "黑方让白方建立兵中心，随后以远射象和兵突破攻击它。",
      ],
    ],
  ],
];
const slugs = [
  "Italian_Game",
  "Ruy_Lopez",
  "Scotch_Game",
  "Sicilian_Defense",
  "French_Defense",
  "Caro-Kann_Defense",
  "Queens_Gambit",
  "Indian_Defense",
];
const data = chapters.map(([id, title, en, eco, description, lines], i) => ({
  id,
  category: "opening",
  topic: "开局研习",
  title,
  en,
  eco,
  description,
  fen: DEFAULT_POSITION,
  source: {
    title: "Lichess 开局探索 · " + title,
    url: "https://lichess.org/opening/" + slugs[i],
  },
  lines: lines.map(([name, line, intro]) => {
    const c = new Chess();
    const moves = line.split(" ").map((s) => {
      try {
        return c.move(s).san;
      } catch (e) {
        throw Error(id + " " + line + " // " + s);
      }
    });
    return { name, intro, moves };
  }),
}));
const notes = JSON.parse(
  fs.readFileSync("scripts/voice/italian-notes.json", "utf8"),
);
data[0].lines.forEach((l, i) => {
  if (l.moves.length !== notes[i].length) throw Error("notes length");
  l.notes = notes[i];
});
for (const { id, ...branch } of JSON.parse(
  fs.readFileSync("scripts/extra-openings.json", "utf8"),
)) {
  const s = data.find((c) => c.id === id);
  const board = new Chess(s.fen);
  for (const move of branch.moves) board.move(move);
  s.lines.push(branch);
}
fs.mkdirSync("public/content", { recursive: true });
fs.writeFileSync("public/content/openings.json", JSON.stringify(data));
console.log(
  data.length +
    " openings / " +
    data.reduce((a, s) => a + s.lines.length, 0) +
    " lines",
);
