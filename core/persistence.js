// 持久化层：班级名单跨剧集共享（data/roster.json），课堂状态与历史按剧集隔离（data/<epId>/）
const fs = require("fs");
const path = require("path");

function parseRoster(text) {
  const out = {}, bad = [];
  String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/).forEach((line, i) => {
    const c = line.split(/[,\t，;；]/).map((x) => x.trim()).filter((x, k, a) => x || k < a.length - 1);
    if (!line.trim() || /班级|座号|姓名/.test(line)) return;
    const [cls, seat, name] = c, n = parseInt(seat, 10);
    if (!cls || !name || !(n >= 1 && n <= 60)) { bad.push(i + 1); return; }
    (out[cls] = out[cls] || {})[n] = name.slice(0, 12);
  });
  return { out, bad };
}

function createPersistence(baseDataDir, episodeId) {
  const DATA_DIR = path.resolve(baseDataDir);
  const EP_DIR = path.join(DATA_DIR, episodeId);
  const ROSTER_FILE = path.join(DATA_DIR, "roster.json");
  const STATE_FILE = path.join(EP_DIR, "state.json");
  const HISTORY_DIR = path.join(EP_DIR, "history");

  const roster = { classes: {}, current: "" };
  try { Object.assign(roster, JSON.parse(fs.readFileSync(ROSTER_FILE, "utf8"))); } catch (e) {}

  function saveRoster() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const tmp = ROSTER_FILE + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(roster, null, 1));
      fs.renameSync(tmp, ROSTER_FILE);
    } catch (e) {}
  }

  let saveTimer = null;
  function saveStateSync(serialized) {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    try {
      fs.mkdirSync(EP_DIR, { recursive: true });
      const tmp = STATE_FILE + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify(serialized));
      fs.renameSync(tmp, STATE_FILE);
    } catch (e) {}
  }

  function scheduleSave(getSerialized) {
    if (saveTimer) return;
    saveTimer = setTimeout(() => { saveTimer = null; saveStateSync(getSerialized()); }, 300);
  }

  function loadRawState() {
    try {
      if (!fs.existsSync(STATE_FILE)) return null;
      const raw = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
      return raw && typeof raw === "object" ? raw : null;
    } catch (e) { return null; }
  }

  function archiveSession(serialized) {
    const stuN = Object.values(serialized.players || {}).filter((p) => p && !p.guest).length;
    const revN = Object.keys(serialized.review || {}).length;
    if (!stuN && !(serialized.records || []).length && !revN) return "";
    try {
      fs.mkdirSync(HISTORY_DIR, { recursive: true });
      const d = new Date(), pad = (n) => String(n).padStart(2, "0");
      const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
      const clsSafe = (serialized.cls || "未选班级").replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 20);
      const id = `${stamp}_${clsSafe}_${serialized.sid || "s"}`;
      fs.writeFileSync(path.join(HISTORY_DIR, id + ".json"), JSON.stringify(serialized));
      return id;
    } catch (e) { return ""; }
  }

  function listHistory() {
    try {
      if (!fs.existsSync(HISTORY_DIR)) return [];
      return fs.readdirSync(HISTORY_DIR).filter((f) => f.endsWith(".json")).sort().reverse().slice(0, 60).map((f) => {
        const id = f.slice(0, -5);
        try {
          const d = JSON.parse(fs.readFileSync(path.join(HISTORY_DIR, f), "utf8"));
          const pCount = Object.values(d.players || {}).filter((p) => p && !p.guest).length;
          return { id, cls: d.cls || "未选班级", startedAt: d.startedAt || 0, savedAt: d.savedAt || 0, players: pCount, records: (d.records || []).length, reviews: Object.keys(d.review || {}).length };
        } catch (e) { return { id, cls: id, startedAt: 0, savedAt: 0, players: 0, records: 0, reviews: 0 }; }
      });
    } catch (e) { return []; }
  }

  function loadHistory(sessionId) {
    const safe = String(sessionId || "").replace(/[^a-zA-Z0-9_\-\u4e00-\u9fff]/g, "");
    if (!safe) return null;
    const file = path.join(HISTORY_DIR, safe + ".json");
    if (!fs.existsSync(file)) return null;
    try { return Object.assign(JSON.parse(fs.readFileSync(file, "utf8")), { id: safe }); }
    catch (e) { return null; }
  }

  return {
    roster,
    parseRoster,
    saveRoster,
    saveStateSync,
    scheduleSave,
    loadRawState,
    archiveSession,
    listHistory,
    loadHistory,
  };
}

module.exports = { createPersistence, parseRoster };
