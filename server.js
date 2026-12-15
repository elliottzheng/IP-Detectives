// IP探案社课堂引擎 —— 服务端入口（零依赖，Node 18+）
// 运行：node server.js [端口] [剧集ID]    例如：node server.js 8080 ep01
// 单机游玩：node server.js --solo        跳过登录与课堂流程，直接以个人模式游玩
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const P = require("./public/js/core/parser.js");
const net = require("./core/net.js");
const { TaskRegistry } = require("./core/task-registry.js");
const { createPersistence } = require("./core/persistence.js");
const { createEngine } = require("./core/engine.js");
const { createSSE } = require("./core/sse.js");

// 解析命令行参数：支持 `node server.js 8080 ep01`、`node server.js --port 8080 --ep ep02`、`node server.js --solo`
function parseCliArgs(argv) {
  let port = 8080, epId = process.env.EPISODE || "ep01", solo = false;
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--solo") { solo = true; continue; }
    if (argv[i] === "--ep" && argv[i + 1]) { epId = argv[++i]; continue; }
    if (argv[i] === "--port" && argv[i + 1]) { port = +argv[++i] || 8080; continue; }
    pos.push(argv[i]);
  }
  if (pos[0]) {
    if (/^\d+$/.test(pos[0])) { port = +pos[0]; if (pos[1]) epId = pos[1]; }
    else { epId = pos[0]; if (pos[1] && /^\d+$/.test(pos[1])) port = +pos[1]; }
  }
  return { port, epId: epId.replace(/[^a-zA-Z0-9_\-]/g, "") || "ep01", solo };
}

const { port: PORT, epId: EP_ID, solo: SOLO } = parseCliArgs(process.argv.slice(2));
const PUB = path.join(__dirname, "public");
const EPISODES_ROOT = path.join(__dirname, "episodes");
const EP_DIR = path.join(EPISODES_ROOT, EP_ID);
const TEACHER_KEY = crypto.randomBytes(3).toString("hex");

if (!fs.existsSync(path.join(EP_DIR, "episode.json"))) {
  console.error(`启动失败：找不到剧集包 episodes/${EP_ID}/episode.json`);
  process.exit(1);
}

/* ---------------- 加载剧集内容包 ---------------- */
function readJson(file, fallback = {}) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { return fallback; }
}
function loadEpisodeScript() {
  return P.parse(fs.readFileSync(path.join(EP_DIR, "script.txt"), "utf8"));
}
function listAvailableEpisodes() {
  try {
    return fs.readdirSync(EPISODES_ROOT, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith("_") && fs.existsSync(path.join(EPISODES_ROOT, d.name, "episode.json")))
      .map((d) => {
        const m = readJson(path.join(EPISODES_ROOT, d.name, "episode.json"));
        return { id: d.name, epLabel: m.epLabel || d.name, title: m.title || d.name, subtitle: m.subtitle || "" };
      });
  } catch (e) { return []; }
}

const episodeMeta = readJson(path.join(EP_DIR, "episode.json"));
const episodeCast = readJson(path.join(EP_DIR, "cast.json"));
const serverPluginPath = path.join(EP_DIR, "server-plugin.js");
const serverPlugin = fs.existsSync(serverPluginPath) ? require(serverPluginPath) : {};

P.setEpisodeData({ react: episodeCast.react || {}, dms: episodeCast.dms || [] });

const taskRegistry = new TaskRegistry();
if (serverPlugin.registerTasks) serverPlugin.registerTasks(taskRegistry, { net, meta: episodeMeta, cast: episodeCast });

const episode = { id: EP_ID, dir: EP_DIR, meta: episodeMeta, cast: episodeCast, serverPlugin };
const persistence = createPersistence(path.join(__dirname, "data", SOLO ? "solo" : "."), EP_ID);
const engine = createEngine({
  parser: P, net, taskRegistry, persistence, episode,
  script: loadEpisodeScript(), port: PORT, teacherKey: TEACHER_KEY,
  reloadScript: loadEpisodeScript,
});

const sse = createSSE({
  buildShared: () => engine.buildSharedSnapshot(),
  buildForClient: (shared, role, pid) => engine.buildClientState(shared, role, pid),
  onScheduleSave: () => engine.scheduleSave(),
});
engine.bindSSE(sse);

const EPISODE_PUBLIC = {
  id: EP_ID,
  meta: episodeMeta,
  cast: episodeCast,
  availableEpisodes: listAvailableEpisodes(),
};

/* ---------------- HTTP 路由 ---------------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  let p = "/";
  try { p = decodeURIComponent(url.pathname); } catch (e) { res.writeHead(400); return res.end("Bad URL"); }

  // SSE 推送流
  if (p === "/events") {
    const role = url.searchParams.get("role") || "student";
    if ((role === "teacher" || role === "stage") && !net.teacherOK(req, url, TEACHER_KEY)) { res.writeHead(403); return res.end(); }
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "X-Accel-Buffering": "no" });
    const c = { res, role, pid: url.searchParams.get("pid") };
    const counts = role === "student" && c.pid && engine.S.players[c.pid];
    if (counts) { engine.S.players[c.pid].alive = (engine.S.players[c.pid].alive || 0) + 1; engine.bump(); }
    sse.add(c);
    req.on("close", () => {
      sse.remove(c);
      if (counts && engine.S.players[c.pid]) { engine.S.players[c.pid].alive = Math.max(0, engine.S.players[c.pid].alive - 1); engine.bump(); }
    });
    return;
  }

  // API
  if (p === "/api/episode") return net.sendJson(res, EPISODE_PUBLIC);
  if (p === "/api/script") return net.sendJson(res, engine.getScript());
  if (p === "/api/who") {
    if (!net.teacherOK(req, url, TEACHER_KEY)) return net.sendJson(res, { err: "仅限老师电脑" }, 403);
    return net.sendJson(res, engine.whoList());
  }
  if (p === "/api/records") {
    if (!net.teacherOK(req, url, TEACHER_KEY)) return net.sendJson(res, { err: "仅限老师电脑" }, 403);
    const rep = engine.buildRecordsReport(url.searchParams.get("session") || "current");
    return rep ? net.sendJson(res, rep) : net.sendJson(res, { err: "找不到该堂课存档" }, 404);
  }
  if (p === "/api/records/export") {
    if (!net.teacherOK(req, url, TEACHER_KEY)) return net.sendJson(res, { err: "仅限老师电脑" }, 403);
    const sid = url.searchParams.get("session") || "current";
    const type = url.searchParams.get("type") === "log" ? "log" : "summary";
    const csv = engine.exportRecordsCsv(sid, type);
    if (!csv) return net.sendJson(res, { err: "找不到该堂课存档" }, 404);
    const fname = (type === "log" ? "学生逐条做题流水_" : "课堂成绩与逐题记录_") + EP_ID + "_" + (sid === "current" ? (persistence.roster.current || "当前课堂") : sid) + ".csv";
    res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename*=UTF-8''" + encodeURIComponent(fname) });
    return res.end(csv);
  }
  if (p === "/api/whoami") {
    return net.sendJson(res, {
      episodeId: EP_ID,
      ip: net.clientIP(req),
      local: net.isLocal(req),
      cls: persistence.roster.current,
      solo: SOLO,
      review: !!(engine.S.reviewOpen || engine.S.settings.free),
    });
  }
  if (p === "/api/roster/sample") {
    res.writeHead(200, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": "attachment; filename*=UTF-8''" + encodeURIComponent("班级名单样例.csv") });
    return res.end("\uFEFF班级,座号,姓名\r\n七年级1班,1,张三\r\n七年级1班,2,李四\r\n七年级1班,3,王五\r\n七年级2班,1,赵六\r\n七年级2班,2,孙七\r\n");
  }
  if (p === "/api/seats") {
    const roll = persistence.roster.current && persistence.roster.classes[persistence.roster.current];
    return net.sendJson(res, { cls: persistence.roster.current, seats: roll ? Object.keys(roll).map(Number).sort((a, b) => a - b) : [] });
  }

  if (req.method === "POST") {
    const b = await net.readJsonBody(req);
    if (b && b.__overflow) return net.sendJson(res, { err: "请求体过大" }, 413);
    if (p === "/api/roster") {
      if (!net.teacherOK(req, url, TEACHER_KEY)) return net.sendJson(res, { err: "仅限老师电脑" }, 403);
      return net.sendJson(res, engine.handleRoster(b));
    }
    if (p === "/api/solo") {
      if (!SOLO) return net.sendJson(res, { err: "当前不是单机模式" }, 403);
      return net.sendJson(res, engine.joinPlayer({ name: "侦探", seat: 1 }, req));
    }
    if (p === "/api/join") return net.sendJson(res, engine.joinPlayer(b, req));
    if (p === "/api/leave") return net.sendJson(res, engine.leavePlayer(b));
    if (p === "/api/review") {
      const r = engine.submitReview(b, req);
      const code = r.__code || 200; delete r.__code;
      return net.sendJson(res, r, code);
    }
    if (p === "/api/lobby") return net.sendJson(res, engine.handleLobby(b));
    if (p === "/api/free") return net.sendJson(res, engine.handleFree(b));
    if (p === "/api/answer") return net.sendJson(res, engine.answer(b.pid, b));
    if (p === "/api/press") return net.sendJson(res, engine.handlePress(b));
    if (p === "/api/teacher") {
      if (!net.teacherOK(req, url, TEACHER_KEY)) return net.sendJson(res, { err: "仅限老师电脑" }, 403);
      return net.sendJson(res, engine.handleTeacher(b));
    }
  }

  // 剧集包客户端插件与样式（禁止访问 server-plugin.js 等服务端代码）
  if (p.startsWith("/episode/")) {
    const rel = p.slice("/episode/".length);
    if (rel === "server-plugin.js" || rel.startsWith("server-")) { res.writeHead(403); return res.end("403"); }
    const f = net.safeJoin(EP_DIR, rel);
    return net.serveFile(req, res, f);
  }

  // 分层素材解析：优先查找 episodes/<ep>/assets/*，未命中自动回退到共享 public/assets/*
  if (p.startsWith("/assets/")) {
    const rel = p.slice("/assets/".length);
    const epAsset = net.safeJoin(path.join(EP_DIR, "assets"), rel);
    if (epAsset && fs.existsSync(epAsset)) return net.serveFile(req, res, epAsset);
    const sharedAsset = net.safeJoin(path.join(PUB, "assets"), rel);
    return net.serveFile(req, res, sharedAsset);
  }

  // 页面路由
  if (p === "/") return net.serveFile(req, res, path.join(PUB, "index.html"));
  if (p === "/stage") {
    if (!url.searchParams.has("viewer") && !net.teacherOK(req, url, TEACHER_KEY)) {
      res.writeHead(403, { "Content-Type": net.MIME[".html"] });
      return res.end("<h2>大屏只能在老师电脑上打开</h2>");
    }
    return net.serveFile(req, res, path.join(PUB, "stage.html"));
  }
  if (p === "/teacher") {
    if (!net.teacherOK(req, url, TEACHER_KEY)) {
      res.writeHead(403, { "Content-Type": net.MIME[".html"] });
      return res.end("<h2>控制台只能在老师电脑上打开</h2>");
    }
    return net.serveFile(req, res, path.join(PUB, "teacher.html"));
  }
  if (p === "/m" || p === "/mobile") {
    if (!net.teacherOK(req, url, TEACHER_KEY)) {
      res.writeHead(403, { "Content-Type": net.MIME[".html"] });
      return res.end("<h2>移动端控制台仅限老师扫码打开</h2>");
    }
    return net.serveFile(req, res, path.join(PUB, "mobile.html"));
  }

  const f = net.safeJoin(PUB, p);
  return net.serveFile(req, res, f);
});

if (!engine.loadState()) { engine.newSid(); engine.saveStateSync(); }
if (SOLO) { engine.S.settings.free = true; engine.saveStateSync(); }
["SIGINT", "SIGTERM"].forEach((sig) => process.on(sig, () => { engine.saveStateSync(); process.exit(0); }));

server.listen(PORT, "0.0.0.0", () => {
  const ips = net.lanIPs(true);
  const titleStr = `${episodeMeta.seriesTitle || "IP探案社"} · ${episodeMeta.epLabel || EP_ID} ${episodeMeta.title || ""}`;
  try {
    if (!SOLO && ips[0]) fs.writeFileSync(path.join(__dirname, `学生快捷方式_${EP_ID}.url`), `[InternetShortcut]\r\nURL=http://${ips[0].ip}:${PORT}/\r\n`);
  } catch (e) {}
  if (SOLO) {
    console.log(`\n  ==========  ${titleStr} · 单机游玩  ==========\n`);
    console.log("  打开浏览器访问： http://localhost:" + PORT + "/");
    console.log("  进度自动保存在 data/solo/；关闭本窗口即结束游戏。\n");
    return;
  }
  console.log(`\n  ==========  ${titleStr} · 已启动  ==========\n`);
  console.log(`  当前剧集：episodes/${EP_ID}（切换剧集：node server.js ${PORT} ep02）`);
  console.log("  法庭大屏（投影这个，鼠标一动出现控制条）： http://localhost:" + PORT + "/stage");
  console.log("  老师控制台（有答案，别投影；双屏扩展时用）： http://localhost:" + PORT + "/teacher");
  console.log("\n  学生在浏览器输入（任选其一，与学生同一网段的那个）：");
  ips.forEach((x) => console.log("     http://" + x.ip + ":" + PORT + "      (" + x.name + ")"));
  console.log("\n  远程控制口令：" + TEACHER_KEY + "（在其他设备打开控制台时加 ?key=" + TEACHER_KEY + "）");
  console.log("  关闭本窗口即结束课堂。\n");
});
server.on("error", (e) => {
  console.error("启动失败：", e.message, e.code === "EADDRINUSE" ? "（端口被占用，请换一个端口：node server.js 8081）" : "");
});
