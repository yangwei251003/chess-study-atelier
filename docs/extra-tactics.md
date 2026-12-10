# 双将与过载专题

这 10 道实战题分别来自 10 局独立对局。每道题保存原始局面、对手引入着、题解主线、原局链接和原创逐着中文评注。应用将它们与原有 60 道战术题合并，形成 14 个专题、70 题。题目数据取自 2026-12-02 版 Lichess CC0 公开数据库。对手走完引入着后的局面才是训练起点。[数据与格式说明](https://database.lichess.org/#puzzles)

## 双将

检查双将的一幕时，棋盘会同时有两枚棋子攻击对王。逐题重建了该局面，记录两枚将军子、王的位置和全部合法应将。四道限步将杀题另以穷举检验全部守方应手，保留实战题解及其他合乎限步目标的收束。四题共有 12 个经检查的将死叶节点。另一道题展示在被将时反以双将赢得子力。

| 题目 | 盘上机制 |
| --- | --- |
| 同一着启动车与象 | Bh5+ 腾开 e 线，e1 车与 h5 象同时将军。黑王走 f8 或 d8 都能在下一着被将死。[原题 00bou](https://lichess.org/training/00bou) |
| 先引王，再打开斜线 | 主线 Qxf7+ Kxf7 Rd7#。d7 车沿横线将军，a2 象也得到通往 f7 的斜线。另收黑王拒绝吃后的走法。[原题 00TJN](https://lichess.org/training/00TJN) |
| 弃后腾开 h 线 | 白象吃 g2 后，黑 h3 兵离开 h 线并将军，h8 车也同时将军，随后杀在 h1。[原题 02zCV](https://lichess.org/training/02zCV) |
| 升变与车线同时到位 | g7 兵在 f8 升后，f8 后和 g6 车双将。对唯一的 Kh7，四种立即将死的收束均可在棋盘上验证。[原题 05bmj](https://lichess.org/training/05bmj) |
| 在被将时反以双将 | Nxf3+ 吃去将军兵，f3 马和 b6 象同时将军。实战线最终换后，黑方净得一马一兵。[原题 038rm](https://lichess.org/training/038rm) |

## 过载

五个原题均含 Lichess 的「引离」标签。这里按具体盘面关系另编入过载专题。每题开头的同一防守子同时保护两个目标，并且是第二个目标唯一的直接保护子。进攻方先吃第一个目标，守方若用该子回吃，第二个目标便失去保护。每道评注也提供守方放弃题解回吃时的一条引擎应变，便于比较代价。

| 题目 | 守子及职责 | 回吃后的兑现 |
| --- | --- | --- |
| 底线车的两项职责 | d1 白车护 d3 象与 a1 车 | 黑后在 a1 吃车将军。[原题 00rAM](https://lichess.org/training/00rAM) |
| 让白后在两翼之间选择 | c6 白后护 g2、c5 两象 | 白后回 g2 后，d6 黑象吃 c5 并将军。[原题 0ClcP](https://lichess.org/training/0ClcP) |
| 攻底线前先把守车引开 | a3 黑车护 c3 马与 a8 车 | 黑车赴 c3 吃后，白车沿 a 线切入，用连续将军收回投入。[原题 0MeYe](https://lichess.org/training/0MeYe) |
| 先将军，再收回被弃的后 | g5 黑后护 f5 象与 d8 车 | 白方先走 Rxd8+，抢到再用 Bxf5 吃后的时间。[原题 0Uq8t](https://lichess.org/training/0Uq8t) |
| 用过载制造带将的马叉 | c2 白后护 c3、e2 两象 | 黑马落 e2 将军，同时攻击 c3 后与 c1 车。[原题 0MxX5](https://lichess.org/training/0MxX5) |

## 复验

完整原生 Stockfish 19 在每题根节点做深度 17、最多三主变的对照搜索。10/10 首选与源题一致。五个过载局面还排除题解回吃，让引擎在其他合法应手中再搜至深度 16。评估与主变保存在 [audit.json](../scripts/extra-tactics/audit.json)。局面和节奏分析以有限搜索为依据。

`python-chess` 验证着序、双将和守子职责。独立的 `chess.js` 对照源棋谱重放，复核两着攻击同一王及全部应将、承担两项职责的同一防守子、将死树、来源去重并重放引擎的 278 个半回合。整合后可运行以下命令。

```sh
python -m pip install python-chess
python scripts/extra-tactics/build.py
node scripts/extra-tactics/verify.cjs
```

使用 `python scripts/extra-tactics/build.py --engine /path/to/stockfish` 可重新生成原生搜索记录。源材料、评注和生成脚本位于 [scripts/extra-tactics](../scripts/extra-tactics/)。
