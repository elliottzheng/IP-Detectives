// 网络、HTTP 安全辅助与静态文件服务（零依赖，Node 18+）
const fs = require("fs");
const path = require("path");
const os = require("os");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

// 按“像不像学生能连上的真实网卡”排序，带 30 秒缓存避免每次 SSE 广播反复系统调用
let lanCache = null;
let lanCacheAt = 0;
function lanIPs(force) {
  const now = Date.now();
  if (!force && lanCache && now - lanCacheAt < 30000) return lanCache;
  const r = [];
  for (const [n, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === "IPv4" && !a.internal) {
        let score = 0;
        if (/ethernet|以太网|本地连接/i.test(n)) score += 5;
        else if (/wlan|wi-?fi|无线/i.test(n)) score += 3;
        if (/tun|tap|vpn|sing|clash|wireguard|wg\d|zerotier|tailscale|easytier|^et_|vmware|virtual|vbox|hyper-v|vethernet|wsl|docker|loopback|bluetooth/i.test(n)) score -= 5;
        if (a.netmask === "255.255.255.252" || a.netmask === "255.255.255.255") score -= 3;
        if (/^169\.254\./.test(a.address)) score -= 4;
        r.push({ name: n, ip: a.address, score });
      }
    }
  }
  lanCache = r.sort((x, y) => y.score - x.score);
  lanCacheAt = now;
  return lanCache;
}

function clientIP(req) {
  return (req.socket.remoteAddress || "").replace(/^::ffff:/, "").replace(/^::1$/, "127.0.0.1");
}

function isLocal(req) {
  const ip = clientIP(req);
  return ip === "127.0.0.1" || lanIPs().some((x) => x.ip === ip);
}

function teacherOK(req, url, teacherKey) {
  return isLocal(req) || url.searchParams.get("key") === teacherKey;
}

// 安全的目录拼接：使用 path.relative 防止前缀碰撞路径穿越
function safeJoin(rootDir, relPath) {
  const root = path.resolve(rootDir);
  const cleaned = String(relPath || "").replace(/^[/\\]+/, "");
  const full = path.resolve(root, cleaned);
  const rel = path.relative(root, full);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return full;
}

// 带大小限制的 JSON 请求体读取（默认上限 5MB）
function readJsonBody(req, maxBytes = 5 * 1024 * 1024) {
  return new Promise((resolve) => {
    let size = 0;
    let overflow = false;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > maxBytes) { overflow = true; return; }
      chunks.push(c);
    });
    req.on("end", () => {
      if (overflow) return resolve({ __overflow: true });
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}")); }
      catch (e) { resolve({}); }
    });
    req.on("error", () => resolve({}));
  });
}

function sendJson(res, obj, code = 200) {
  res.writeHead(code, { "Content-Type": MIME[".json"], "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

function serveFile(req, res, file) {
  if (!file) { res.writeHead(403); return res.end("403"); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end("404"); }
    const type = MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
    const isAsset = /[\\/]assets[\\/]/.test(file);
    const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
    const lastMod = st.mtime.toUTCString();
    const baseHeaders = {
      "Content-Type": type,
      "Accept-Ranges": "bytes",
      ETag: etag,
      "Last-Modified": lastMod,
      "Cache-Control": isAsset ? "public, max-age=604800, stale-while-revalidate=86400" : "no-cache",
    };

    const pipeStream = (opts) => {
      const stream = fs.createReadStream(file, opts);
      const cleanup = () => { if (!stream.destroyed) stream.destroy(); };
      res.on("close", cleanup);
      res.on("error", cleanup);
      stream.on("error", () => { cleanup(); if (!res.headersSent) { res.writeHead(500); res.end(); } else res.end(); });
      stream.pipe(res);
    };

    const range = req.headers.range;
    if (range && /^(audio|video)/.test(type)) {
      const m = String(range).match(/^bytes=(\d*)-(\d*)$/);
      if (m) {
        let start = m[1] ? parseInt(m[1], 10) : 0;
        let end = m[2] ? parseInt(m[2], 10) : st.size - 1;
        if (!m[1] && m[2]) { start = Math.max(0, st.size - end); end = st.size - 1; }
        if (isNaN(start) || isNaN(end) || start < 0 || start >= st.size || start > end) {
          res.writeHead(416, { "Content-Range": `bytes */${st.size}` });
          return res.end();
        }
        end = Math.min(end, st.size - 1);
        res.writeHead(206, Object.assign({}, baseHeaders, {
          "Content-Range": `bytes ${start}-${end}/${st.size}`,
          "Content-Length": end - start + 1,
        }));
        return pipeStream({ start, end });
      }
    }

    if (!range && req.headers["if-none-match"] === etag) {
      res.writeHead(304, baseHeaders);
      return res.end();
    }

    res.writeHead(200, Object.assign({}, baseHeaders, { "Content-Length": st.size }));
    pipeStream();
  });
}

// 通用 IPv4 清洗与校验（服务端唯一实现）
function isPrivateIP(ip) {
  const m = String(ip || "").match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const a = +m[1], b = +m[2];
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

function cleanIP(s) {
  return String(s || "")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, "")
    .replace(/^[^0-9０-９]+/, "")
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))
    .replace(/[。．，,、·•｡]/g, ".")
    .replace(/\s+/g, "");
}

function validIPv4(s) {
  const m = cleanIP(s).match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  return !!m && m.slice(1).every((x) => +x <= 255);
}

function ipKind(ip, pl) {
  ip = cleanIP(ip);
  if (!validIPv4(ip)) return "bad";
  if (/^255\./.test(ip) || ip === "0.0.0.0") return "mask";
  return pl && ip === pl.ip ? "match" : "diff";
}

module.exports = {
  MIME, lanIPs, clientIP, isLocal, teacherOK, safeJoin,
  readJsonBody, sendJson, serveFile,
  isPrivateIP, cleanIP, validIPv4, ipKind,
};
