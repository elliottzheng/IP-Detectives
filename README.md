# IP探案社

初中信息科技《数字身份辨设备》（IP 地址）课堂互动推理游戏。

第 1 话《直播夜的假通知》：学生扮演侦探，在法庭推理中运用 IP 地址知识，
找出真凶、帮被告洗清嫌疑。老师电脑运行一个零依赖的 Node 服务器，大屏投影
剧情，学生用浏览器参与质证和答题。

引擎与剧集内容分离，`episodes/ep01/` 是一份完整、可参照的剧集包，复制
`episodes/_template/` 即可编写新的一话。

## 下载即玩（Release）

到 Releases 页面下载 `IP探案社-v1.0.0-win.zip`，解压到任意目录，
双击 **`启动游戏.bat`**，浏览器会自动打开游戏。压缩包已内置 Windows 版
`runtime/node.exe`，**不需要安装 Node.js**，也无需联网。

- 单机游玩：`启动游戏.bat`，直接进入第 1 话，进度自动保存在解压目录的 `data/solo/`。
- 课堂模式：`启动课堂.bat`，大屏、老师控制台、学生端一套齐全（用法见下文）。
- 关闭黑色命令行窗口即结束运行。
- 首次运行时如果出现 Windows 防火墙提示，课堂模式请勾选允许访问。

## 从源码运行

从仓库直接运行需要 Node.js 18 或更高版本；Windows 也可以自行把
`node.exe` 放到 `runtime/node.exe`（启动脚本会优先使用它，该目录不提交到
仓库，只随 Release 发布）。

单机游玩（一个人当普通游戏玩）：

```bash
node server.js --solo
```

Windows 下双击 `启动游戏.bat`。浏览器会打开 `http://localhost:8080/`，
跳过登录和老师控制台，直接以个人模式从头游玩：顶栏有上一步 / 下一步 /
目录（选章节、从头再玩），可以按方向键或回车推进，质证自动判定，想不出来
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
| 侦探训练营 | `http://localhost:8080/review.html` | 课后复习 |

## 目录结构

```text
.
├── server.js                  # 启动入口：node server.js [端口] [剧集ID] [--solo]
├── 启动课堂.bat                # Windows 课堂模式
├── 启动游戏.bat                # Windows 单机游玩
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
└── public/                    # 通用前端与共享素材
    ├── index.html / stage.html / teacher.html / mobile.html / review.html
    ├── css/
    ├── js/core/               # parser、common、registries、音频与抠像
    ├── js/widgets/            # 进制转换器、仿真命令行
    ├── js/                    # 大屏、学生端、控制台、大厅、训练营
    └── assets/                # 跨剧集共享素材（剧集内素材优先）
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
6. 启动：`node server.js 8080 ep02`。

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

仓库本身不包含 `runtime/`。制作 Release 压缩包时，复制一份工作区，把
Windows 版 `node.exe` 放到副本的 `runtime/node.exe`，压缩为顶层目录为
`IP探案社/` 的 `IP探案社-v1.0.0-win.zip`，在托管平台创建 Release、上传
该压缩包即可。单文件均小于 100MB，可直接用普通 git 托管，无需 Git LFS。
