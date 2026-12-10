# 战术、将杀、残局与计划练习

[机器可读棋谱](../public/content/exercises.json)收录 152 个独立局面。每一着都能从题面 FEN 依次走出。中文注解由本项目按具体局面编写和生成。棋谱中的标准 SAN 如 `Nxd4` 表示马吃 d4 子，数据里的 `c6d4` 则表示起止格。

| 模块 | 内容 | 棋盘上的任务 |
| --- | --- | --- |
| 战术 | 12 类 × 5 道，不同的 60 盘实战 | 找关键着，然后验证反击、交换和最终的子力差 |
| 将杀 | 20 种图形 × 3 道，不同的 60 盘实战 | 每型含白先两着杀、黑先两着杀和白先三着杀 |
| 实用残局 | 8 类 × 2 个对照局面 | 基本成杀、王兵、对王、通路兵竞速、车的活跃性、卢塞纳、菲利多、轻子残局 |
| 局面计划 | 8 项 × 2 个局面，每盘两条变化 | 比较中心突破、领先出子、王的安全、开放线、弱格、好坏象、兵形转换和兑子时机 |

## 实战题来源与守方检验

120 道题均来自 [Lichess CC0 公开数据库](https://database.lichess.org/#puzzles)，每题保留原题链接和原对局链接。题面已经走过 CSV 所列的对方上一手。原始题分只用于挑选样本。棋室没有把题分转换为用户等级分。

战术的 12 类为双攻、牵制、串击、闪击、引离、腾挪清线、引入、拦截、中间着、消灭防守子、困子和弃子抢攻。以官方 Stockfish 19 原生程序单线程、32 MiB、深度 16，从局面单独搜索，60 个首选与题解首着一致。题解列出一条教学变化，实战中对手仍可换着。[逐题搜索记录](../scripts/exercises/tactic-audit.json)

19 种具名将杀沿用来源的[战术主题标签](https://lichess.org/training/themes)。第 20 类双车阶梯杀另行核对终局几何：被将王在边线，一车在同线将军，另一车沿相邻平行线控制所有在盘内的向内逃格。题解演示该图形，换防时最后杀形可以改变。

将杀从当前 FEN 搜索所有合法根着，先排除更短的强制将死，再要求每一个守方节点都覆盖全部合法应手。查得 60 题均各有一着达到最短限步要求。进攻方的后续节点保留一条可行续着，守方的所有应着都写入树。总计遍历 132,023 个搜索节点，导出 85 条将死叶。同一结局可由不同线路到达，叶数按路径计。[防守树](../scripts/exercises/mate-proofs.json)

## 局面判断与表库

8 项中局计划由作者设置比较分支，全部从初始阵列合法走到题面。每条线保留 1–2 个指定半回合，再用 Stockfish 19 单线程、32 MiB、深度 16 补至多 6 个半回合。评分属于**指定分支之后**的局面，统一换算到题面执子方视角。部分对照专门展示弱着，如龙式异侧易位盘过早走 h4。另有两条以同一首着起始，由黑方选择不同兵回吃的比较。[分支与评分记录](../scripts/exercises/plan-evidence.json) · [Stockfish 官方源码](https://github.com/official-stockfish/Stockfish)

16 个少子残局均向 [Lichess Syzygy 表库](https://github.com/lichess-org/lila-tablebase)按真实 FEN 查询。WDL 表示轮到行棋一方的胜、和、负；DTZ 衡量到重置五十回合计数的距离。来源返回 DTM 时另行保留。首着按保留结果判定，两道直接成杀题要求立即将死。根已例负时，界面应区分“尝试抵抗”和“找到胜着”。对照链接通过 `pairedId` 互指。卢塞纳盘的 13 个半回合一直演示到第四横线挡将；每个教学前缀都在表库保留原结果。[逐节点表库快照](../scripts/exercises/tablebase-evidence.json)

## 复核

在项目根安装 python-chess 1.999（chess 1.11.2）。重建成品只读取本库快照。使用网站已安装的 chess.js 可进行第二套独立规则验证。

```sh
python scripts/exercises/build.py
python scripts/exercises/validate.py
node scripts/exercises/verify-web.cjs
```

可选择重新执行 `certify.py` 穷举限步杀，`tablebase.py` 向表库更新快照，或为 `analyse_plans.py`、`check_tactics.py` 传入官方 Stockfish 原生可执行文件。引擎版本、硬件和计算预算会影响估分与主要变化。原始题目保存在 [puzzle-seeds.json](../scripts/exercises/puzzle-seeds.json)。重新筛选时可给 `select_examples.py` 传入官方 CSV.zst 和输出路径，需要 Python 的 zstandard 包。本次读取官方压缩文件最初 32 MiB，SHA-256 为 `0a2025b97e236be342635dcda66ce2d23b181cad32e174be334a8482e1fe838`。上游数据库会更新。

本次使用 python-chess 和网站 chess.js 双重回放 835 个带注解半回合。两套规则库均检查了所有 85 个最终将死节点和全部守方分支。
