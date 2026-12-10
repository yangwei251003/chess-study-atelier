# 素材、实现参考与许可

本站原创源码按仓库根目录的 AGPL-3.0-or-later 分发。第三方引擎、网络权重、规则库与图标保留各自的许可，所用依赖版本见锁文件。[项目许可](../LICENSE) · [依赖声明](../public/licenses/)

- 本机搜索使用 Stockfish.js 19.0.1 的 Stockfish 19 Lite 单线程 NNUE，GPLv3。发布目录附对应源代码、构建系统、网络权重和校验值。棋力报告列出实际设备、时间预算和原生对照。[引擎分发说明](../public/engine/sf19/SOURCE.md)
- 规则回放采用 chess.js，导入 PGN 使用 chessops，三维棋盘使用 Three.js，界面图标来自 Lucide，进度客户端来自 Supabase。棋子几何与触发时间轴为本项目实现。[chess.js](https://github.com/jhlywa/chess.js) · [chessops](https://github.com/niklasf/chessops) · [Three.js](https://github.com/mrdoob/three.js) · [Lucide](https://lucide.dev/license)
- 学习交互调研参考 Lichess Studies 的分支研读和交互练习、Chessable 的反复回忆及 Chess.com 的候选复盘。开源实现另查阅了 PyChess 对终局与申请和棋的区分；界面、模型和教材均在本项目组织。[Lichess Studies](https://lichess.org/study) · [Chessable](https://www.chessable.com/) · [Chess.com Game Review](https://www.chess.com/analysis) · [PyChess GameModel](https://github.com/pychess/pychess/blob/d434d37d35736601cd8c384c8947ad4e06921f8d/lib/pychess/Utils/GameModel.py)
- 战术与限步杀的来源题号、局面和训练标签来自 Lichess 的 CC0 数据库。每道题保留对应来源网址，中文说明和验算记录在本仓库。[Lichess 开放数据](https://database.lichess.org/#puzzles) · [残局表库](https://tablebase.lichess.ovh/)
- 世冠赛使用比赛双方、年份、轮次、实战着法和结果。编谱脚本从固定版本的 PGN 提取这些棋局事实，逐着说明与关键节点评注由本项目生成，关键线再用独立规则库重放。[数据快照](https://github.com/mainali123/Chess-Dataset/tree/5721c8a71a0f9850d54fe6d5b2d8060abcab1357/World_Chess_Champoinship) · [提取脚本](../scripts/compile-games.py) · [关键节点复算](../scripts/annotate-masters.py)
- 九首纯音乐沿用弈研棋室原创器乐曲，保留乐谱与合成程序。普通走子、吃子、将军及将杀音效由 Web Audio 合成。[原创乐谱](../scripts/music/scores.json) · [音效实现](../src/board/sound.js)
- 微软普通话录音采用 `zh-CN-XiaoxiaoNeural`，制作时在微软服务端合成。录音、对应文本和构建程序可核对。模型归微软所有，仓库的源码许可不授予微软模型或语音服务的权利。[微软语音目录](https://learn.microsoft.com/zh-cn/azure/ai-services/speech-service/language-support?tabs=tts) · [录音索引](../public/voice/index.json)
