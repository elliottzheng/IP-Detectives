// SSE 连接管理与快照合并广播（单次 bump 只计算一次共享基础态）
function createSSE({ buildShared, buildForClient, onScheduleSave }) {
  const clients = new Set();
  let bumpTimer = null;

  function sendOne(c, shared) {
    if (!c || !c.res || c.res.writableEnded || c.res.destroyed) {
      clients.delete(c);
      return;
    }
    try {
      const payload = buildForClient(shared, c.role, c.pid);
      c.res.write("data: " + JSON.stringify(payload) + "\n\n");
    } catch (e) {
      clients.delete(c);
    }
  }

  function flush() {
    bumpTimer = null;
    if (!clients.size) return;
    const shared = buildShared();
    clients.forEach((c) => sendOne(c, shared));
  }

  function bump(incSeq) {
    if (incSeq) incSeq();
    if (onScheduleSave) onScheduleSave();
    if (bumpTimer) return;
    bumpTimer = setTimeout(flush, 60);
  }

  function add(c) {
    clients.add(c);
    sendOne(c, buildShared());
  }

  function remove(c) {
    clients.delete(c);
  }

  const heartbeat = setInterval(() => {
    clients.forEach((c) => {
      if (!c || !c.res || c.res.writableEnded || c.res.destroyed) { clients.delete(c); return; }
      try { c.res.write(": ping\n\n"); } catch (e) { clients.delete(c); }
    });
  }, 15000);
  if (heartbeat.unref) heartbeat.unref();

  return { add, remove, bump, flush, clients };
}

module.exports = { createSSE };
