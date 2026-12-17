![IP探案社 · 第 1 话 直播夜的假通知](docs/assets/banner.jpg)

# IP探案社

初中信息科技《数字身份辨设备》（IP 地址）· 沉浸式推理游戏课堂。

第 1 话《直播夜的假通知》：学校直播夜出现冒充校长的假通知，直播部技术员
陈鹿鸣因为「IP 地址对上了」被指控。学生扮演见习侦探，跟着江明辨律师和苏
小网，在法庭推理中运用 IP 地址知识揭穿伪证、找出真凶。

[![Code License](https://img.shields.io/badge/code-MIT-blue.svg)](LICENSE)
[![Content License](https://img.shields.io/badge/content-CC%20BY%204.0-gold.svg)](LICENSE-CONTENT)
[![Release](https://img.shields.io/badge/release-v1.0.1-green.svg)](https://github.com/elliottzheng/IP-Detectives/releases/tag/v1.0.1)

## 下载即玩（Release）

到 [Releases](https://github.com/elliottzheng/IP-Detectives/releases/tag/v1.0.1)
页面下载 `Source code (zip)`，解压到任意目录，双击 **`启动游戏.bat`**，
浏览器会自动打开游戏。包内已内置 Windows 版 `runtime/node.exe`，
**不需要安装 Node.js**，也无需联网。

- 单机游玩：`启动游戏.bat`，直接进入第 1 话，进度自动保存在解压目录的 `data/solo/`。
- 课堂模式：`启动课堂.bat`，大屏、老师控制台、学生端一套齐全（用法见
  [教师使用手册](docs/教师使用手册.md)）。
- 关闭黑色命令行窗口即结束运行。
- 首次运行时如果出现 Windows 防火墙提示，课堂模式请勾选允许访问。

## 从源码运行

Windows 版运行时已随仓库提供（`runtime/node.exe`，Node.js 22，MIT 许可），
启动脚本会优先使用它。其他系统或命令行直接运行需要 Node.js 18 或更高版本。

单机游玩（一个人当普通游戏玩）：

```bash
node server.js --solo
```

Windows 下双击 `启动游戏.bat`。浏览器会打开 `http://localhost:8080/`，
跳过登录和老师控制台，直接以个人模式从头游玩。画面保持沉浸式全屏演出：
顶栏默认隐藏，鼠标移到屏幕顶部才滑出（上一步 / 下一步 / 全屏）；证物册与
进制转换器常驻右上角，随时可以打开；单机模式不提供章节目录跳转。点击画面
或按空格、回车、方向键推进，底部有轻量操作提示；质证自动判定，想不出来
可以用“看答案”。进度自动保存在 `data/solo/`。

课堂模式：

```bash
node server.js 8080 ep01
```

Windows 可双击 `启动课堂.bat`（可选参数：`启动课堂.bat 8081 ep01`）。
启动后终端会显示访问地址和老师口令：

| 入口 | 地址 | 用途 |
|---|---|---|
| 大屏 | `http://localhost:8080/stage` | 投影画面，鼠标移动出现控制条 |
| 老师控制台 | `http://localhost:8080/teacher` | 含答案，不要投影 |
| 学生端 | `http://<老师电脑IP>:8080/` | 学生输入座号和姓名登录 |
| 侦探训练营 | `http://localhost:8080/review.html` | 课后复习，不用登录 |

## 截图

| 第 1 话标题画面 | 剧情对话 |
|---|---|
| ![标题画面](docs/assets/screenshots/01_title.jpg) | ![剧情对话](docs/assets/screenshots/02_office_scene.jpg) |
| **知识讲解页** | **侦探任务** |
| ![知识讲解](docs/assets/screenshots/03_investigate.jpg) | ![侦探任务](docs/assets/screenshots/04_task.jpg) |
| **法庭质证** | |
| ![法庭质证](docs/assets/screenshots/05_testimony.jpg) | |

## 内容与特色

- **完整 40 分钟课堂剧集**：序章 + 5 章调查与庭审 + 终章 IPv6 比对 + 尾声，
  配套课前待机大厅与课后侦探训练营。
- **把 IP 知识变成破案证据**：每段 0~255、公用/私有地址、NAT、`ipconfig`、
  网络号与主机号、A/B/C 类、IPv6 简写，全部对应到证言矛盾与证物。
- **原创角色与全程配音**：10 位角色、35 张表情立绘、动作片段与中文配音。
- **双模式**：课堂模式支持大屏、多学生端同步、个人红心与全班进度条；
  单机模式跳过登录，适合个人体验与备课演示。
- **可选真凶**：金一帆 / 钱多多 / 孙小雨三位嫌疑人，默认每堂课随机，
  终章证据与尾声演出随之切换。
- **可复用引擎**：`core/` + `public/` 为通用引擎，`episodes/ep01/` 是剧集包，
  复制 `episodes/_template/` 即可编写新的一话。
- **声音三路独立**：配音、音乐、音效可分别调节音量。

## 角色

江明辨（辩护律师）、苏小网（网络工程师）、严定论（检察官）、审判长、
郑博士（专家证人）、陈鹿鸣（被告）、钱多多、马跑跑（网警）、金一帆、孙小雨。

角色资料与立绘差分见 [角色图鉴](docs/characters/README.md)，交互式展示见
[角色展示页](docs/characters/index.html)。

## 文档

完整索引见 [docs/README.md](docs/README.md)。

| 文档 | 内容 |
|---|---|
| [教师使用手册](docs/教师使用手册.md) | 两种运行模式、课前准备、课上操作、计分、训练营、FAQ |
| [世界观与案件设定](docs/world/世界观与案件设定.md) | 故事舞台、时间线、证据链、可选真凶、证物表 |
| [角色图鉴](docs/characters/README.md) | 10 位角色设定与立绘 |
| [第一话故事与剧本说明](docs/story/第一话_直播夜的假通知_故事与剧本说明.md) | 章节结构、四场质证、任务一览 |
| [剧本修改记录](docs/story/剧本修改记录.md) | v1 → v2 → v3 → 课堂实测 → 开源版 |
| [教学设计](docs/teaching/教学设计.html) | 第 6 课《数字身份辨设备》教学设计 |
| [听课老师说明](docs/teaching/听课老师说明.html) | 听课老师体验说明 |
| [说课演示](docs/teaching/说课演示.html) | 交互式说课 HTML 与 [PDF 版](docs/teaching/说课演示.pdf) |
| [新剧集开发指南](docs/新剧集开发指南.md) | 剧集包结构、剧本 DSL、插件接口、素材约定 |
| [更新日志](CHANGELOG.md) | 版本变更记录 |

## 目录结构

```text
.
├── server.js                  # 启动入口：node server.js [端口] [剧集ID] [--solo]
├── 启动课堂.bat                # Windows 课堂模式
├── 启动游戏.bat                # Windows 单机游玩
├── runtime/                   # Windows 内置 Node 运行时（含 LICENSE-node.txt）
├── core/                      # 可复用的服务端引擎
│   ├── engine.js              # 状态机、质证调度、任务分发、房间隔离
│   ├── task-registry.js       # 服务端任务注册表
│   ├── persistence.js         # 名单共享、按剧集隔离课堂存档
│   ├── sse.js                 # SSE 广播
│   └── net.js                 # 局域网地址、路径校验、请求限流
├── episodes/
│   ├── ep01/                  # 第 1 话《直播夜的假通知》
│   │   ├── episode.json       # 元数据与默认设置
│   │   ├── cast.json          # 角色表、视频定位、反应台词
│   │   ├── script.txt         # 本话剧本
│   │   ├── server-plugin.js   # 本话服务端判分与钩子
│   │   ├── client-stage.js    # 大屏讲解页、任务面板、片尾
│   │   ├── client-student.js  # 学生端任务与课前大厅
│   │   ├── client-review.js   # 课后训练营题库与工具
│   │   ├── episode.css        # 本话补充样式
│   │   └── assets/            # 本话美术、音频、视频
│   └── _template/             # 新剧集最小可运行模板
├── public/                    # 通用前端与共享素材
│   ├── index.html / stage.html / teacher.html / mobile.html / review.html
│   ├── css/
│   ├── js/core/               # parser、common、registries、音频与抠像
│   ├── js/widgets/            # 进制转换器、仿真命令行
│   ├── js/                    # 大屏、学生端、控制台、大厅、训练营
│   └── assets/                # 跨剧集共享素材（剧集内素材优先）
├── docs/                      # 设定、角色、故事、教研与开发文档
├── CHANGELOG.md
├── LICENSE / LICENSE-CONTENT / NOTICE
└── README.md
```

## 编写新的一话

完整说明、剧本指令速查、插件接口和素材命名见
[docs/新剧集开发指南.md](docs/新剧集开发指南.md)。快速步骤：

1. 复制 `episodes/_template/` 为 `episodes/ep02/`。
2. 修改 `episode.json`（集数、标题、工具栏、默认设置）与 `cast.json`。
3. 编写 `script.txt`。内置 `@scene`、`@testimony`、`@cross`、`@task`、
   `@evidence`、`@offline`、`@verdict`、`@rank`、`@ending` 等指令，
   条件分支支持 `@if ending=a`，具体语法见 `public/js/core/parser.js`。
4. 需要专属交互时，在 `server-plugin.js`、`client-stage.js`、
   `client-student.js`、`client-review.js` 中调用注册表注册，无需改动
   `core/` 与 `public/js/`。
5. 新素材放进 `episodes/ep02/assets/`，访问路径仍是 `/assets/...`；
   未命中时自动回退到 `public/assets/`。
6. 启动：`node server.js 8080 ep02`（或加 `--solo` 单机测试）。

## 授权与署名

- 引擎代码采用 [MIT License](LICENSE)。
- 第一话内容（剧本、角色设定、美术、配音、视频等）采用
  [CC BY 4.0](LICENSE-CONTENT)，转载、改编或再发布时请保留署名。
- 第三方音乐与音效的来源和许可见 [NOTICE](NOTICE)，不适用 CC BY 授权。
- 署名示例：`《IP探案社》© 2026 郑英林（郑博士），依据 CC BY 4.0 使用`，
  如修改过请注明。

`data/` 与 `学生快捷方式_*.url` 是运行时生成的文件，已从版本控制中忽略。

## 维护者：初始化与发布

首次建立仓库：

```bash
git init
git add .
git commit -m "IP探案社 v1.0.0：引擎与第一话开源"
git branch -M main
git remote add origin <仓库地址>
git push -u origin main
git tag v1.0.0 && git push origin v1.0.0
```

仓库已包含 Windows 运行时 `runtime/node.exe`，Release 页面自动生成的
`Source code (zip)` 解压后即可一键启动，不需要另外上传压缩包。
仓库内单文件均小于 100MB，可直接用普通 git 托管，无需 Git LFS。
