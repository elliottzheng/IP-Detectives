// 第 1 话《直播夜的假通知》服务端插件：注册专属任务、动态真凶、课前大厅与片尾彩蛋
const CULPRIT_LIST = ["jin", "qian", "sun"];
const CULPRIT_ANS = { qian: 1, jin: 2, sun: 3 };

function pickCulprit(mode) {
  return CULPRIT_LIST.includes(mode) ? mode : CULPRIT_LIST[Math.floor(Math.random() * CULPRIT_LIST.length)];
}

function registerTasks(registry, { net }) {
  registry.register({
    type: "ipconfig",
    label: () => "查本机IP",
    baseScore: 5,
    judge: (st, a, { player }) => (["match", "diff"].includes(net.ipKind(a.ip, player)) ? 1 : 0),
    answerKind: (st, a, pl) => net.ipKind(a.ip, pl),
    formatAns: (st, a, extra) => (a.ip || "") + (extra && extra.kind ? "(" + ({ match: "一致", mask: "子网掩码", diff: "不一致", bad: "格式错" }[extra.kind] || extra.kind) + ")" : ""),
    statKey: (st, rec) => rec.kind,
    whoKey: (st, rec) => rec.kind,
    onAnswerExtra: (st, a, pl) => { pl.reportedIp = net.cleanIP(a.ip); },
    handleAnswer: ({ st, a, pl, H, prevA, bump }) => {
      // 若上次填成别的网卡/网关(diff)，允许改回正确本机 IP 升级登记
      if (prevA && prevA.ok === 1) {
        if (prevA.kind !== "match") {
          const k2 = net.ipKind(a && a.ip, pl);
          if (k2 === "match") {
            const cip = net.cleanIP(a.ip);
            prevA.a = Object.assign({}, a, { ip: cip });
            prevA.kind = "match";
            prevA.tries = (prevA.tries || 1) + 1;
            pl.reportedIp = cip;
            bump();
            return { ok: 1, gain: 0, kind: "match", upgraded: true, hp: H.hp };
          }
          return { ok: k2 === "diff" ? 1 : 0, gain: 0, kind: k2, hp: H.hp };
        }
        return { ok: 1, already: true, kind: prevA.kind || net.ipKind(a && a.ip, pl) };
      }
      return undefined;
    },
  });

  registry.register({
    type: "bits",
    label: () => "8位二进制",
    baseScore: 5,
    judge: (st, a) => (+a.value === +st.target ? 1 : 0),
    formatAns: (st, a) => "值=" + a.value,
    statKey: (st, rec) => rec.a.value,
  });

  registry.register({
    type: "split",
    label: () => "位切分",
    judge: (st, a) => (+a.bits === +st.ans ? 1 : 0),
  });

  registry.register({
    type: "nat",
    label: () => "公私地址与NAT",
    judge: (st, a) => (a.s1 === "a" && +a.s3 === 2 ? 1 : 0),
    formatAns: (st, a) => "判=" + (a.s1 || "") + "/第3步=" + (a.s3 || ""),
  });

  registry.register({
    type: "publicip",
    label: () => "公网IP",
    judge: (st, a) => (net.validIPv4(a.ip) && !net.isPrivateIP(net.cleanIP(a.ip)) ? 1 : 0),
  });

  registry.register({
    type: "sim",
    label: () => "仿真实验",
    baseScore: 5,
    judge: (st, a) => (a.record === "norepeat" && (a.why || "a") === "a" ? 1 : 0),
    formatAns: (st, a) => (a.record === "norepeat" ? "不可重复" : a.record === "repeat" ? "可重复" : String(a.record || "")) + (a.why ? "/原因" + a.why : ""),
    statKey: (st, rec) => rec.a.record,
  });

  registry.register({
    type: "micro",
    label: () => "鉴定203分类",
    isChoice: (st, R) => !R.solo,
    waitStart: () => false, // 先用转换器算完直接选，不需要等待准备画面
    judge: (st, a) => (+a.value === +st.target && String(a.cls || "").toUpperCase() === "C" ? 1 : 0),
    formatAns: (st, a) => (a.cls || "") + "类" + (a.value ? "(" + a.value + ")" : ""),
    statKey: (st, rec) => String(rec.a.cls || "").toUpperCase(),
    whoKey: (st, rec) => String(rec.a.cls || ""),
    revealPoints: () => ({ base: 10, bonus: [5, 3, 1] }),
  });

  registry.register({
    type: "track",
    label: (st) => "两步追踪·" + (st.ip || ""),
    judge: (st, a) => (+a.cut === +st.cut && (!st.pickcls || a.cls === "C") && a.done ? 1 : 0),
    formatAns: (st, a) => (a.cls ? a.cls + "类/" : "") + "切" + a.cut + "位" + (a.miss ? "(错" + a.miss + "次)" : ""),
    scoreInstant: ({ a, bonus }) => Math.max(10 - (+a.miss || 0) * 2, 4) + bonus(),
  });

  registry.register({
    type: "ipv6",
    label: () => "IPv6锁定真凶",
    isChoice: (st, R) => !R.solo,
    waitStart: (st, R) => !R.solo,
    isFormal: () => true,
    judge: (st, a, { vars }) => (+a.choice === (CULPRIT_ANS[vars.culprit] || +st.ans) ? 1 : 0),
    formatAns: (st, a) => {
      const idx = +a.choice - 1, opts = String(st.opts || "").split("|");
      return ("ABCD"[idx] || String(a.choice || "")) + (opts[idx] ? "." + opts[idx].slice(0, 14) : "");
    },
    statKey: (st, rec) => rec.a.choice,
    whoKey: (st, rec) => String(rec.a.choice),
    revealPoints: () => ({ base: 20, bonus: [15, 10, 5] }),
  });

  registry.register({
    type: "mask",
    label: () => "极速打码挑战",
    waitStart: (st, R) => !R.solo,
    judge: (st, a) => {
      const picked = Array.isArray(a.picked) ? a.picked : [];
      return ["ip", "addr", "phone"].every((k) => picked.includes(k)) ? 1 : 0;
    },
    formatAns: (st, a) => "已打码" + (Array.isArray(a.picked) ? a.picked.length : 0) + "项",
    collectStats: (st, rec, dist) => {
      const picked = Array.isArray(rec.a && rec.a.picked) ? rec.a.picked : [];
      picked.forEach((p) => { dist[p] = (dist[p] || 0) + 1; });
      if (rec.ok === 1) dist._done = (dist._done || 0) + 1;
    },
    onNext: (st, R, { revealTask }) => {
      if (!R.sub.revealed) {
        const left = (+st.time || 15) * 1000 - (Date.now() - (R.sub.startAt || 0));
        if (left > 500) { revealTask(); return true; }
      }
      return false;
    },
    handleAnswer: ({ a, pl, R, H, S, key, book, prevA, now, elapsedSec, judge, stepLabel, fmtAns, pushRecord, bump }) => {
      const ok = judge();
      const alreadyOk = !!(prevA && prevA.ok === 1);
      const tries = (prevA ? prevA.tries : 0) + 1;
      const gain = ok === 1 && !alreadyOk ? 5 : 0;
      if (gain) H.score += gain;
      book[pl.id] = { a, ok: alreadyOk ? 1 : ok, t: alreadyOk ? prevA.t : now, tries, gain: (prevA ? prevA.gain || 0 : 0) + gain };
      if (ok === 1 && !alreadyOk && R === S && !pl.guest) {
        pushRecord({ t: now, kind: "class", pid: pl.id, seat: pl.seat || 0, name: pl.name, ip: pl.ip || "", key, label: stepLabel(), ansText: fmtAns(a), a, ok: 1, tries, gain, elapsedSec });
      }
      bump();
      return { ok: book[pl.id].ok, gain, picked: (a && a.picked) || [] };
    },
  });
}

module.exports = {
  registerTasks,
  initVars(settings) {
    return { culprit: pickCulprit((settings && settings.culpritMode) || "random") };
  },
  validateVars(vars, settings) {
    return { culprit: CULPRIT_LIST.includes(vars.culprit) ? vars.culprit : pickCulprit((settings && settings.culpritMode) || "random") };
  },
  onSettingsChange(prevSettings, nextSettings, S) {
    if (nextSettings.culpritMode !== undefined && nextSettings.culpritMode !== prevSettings.culpritMode) {
      S.vars.culprit = pickCulprit(nextSettings.culpritMode);
    }
  },
  handleLobby(pl, b, { pre, give, S, dms, net }) {
    if (b.act === "ip") {
      const ip = net.cleanIP(b.ip), kind = net.ipKind(ip, pl);
      pre.kind = kind; pre.tried = ip;
      if (kind === "match") {
        const first = !pre.ok; pre.ok = true;
        const r = { ok: 1, kind, ip, clue: give("XA") };
        if (first && !S.lobby.paused && dms[4]) {
          const text = dms[4]; r.autoDm = text;
          if (!pl.guest) {
            S.lobby.log.push({ id: ++S.lobby.seq, t: Date.now(), name: pl.name, ip: pl.ip, text });
            if (S.lobby.log.length > 300) S.lobby.log.shift();
          }
        }
        return r;
      }
      return { ok: 0, kind };
    }
    if (b.act === "base") {
      const a = b.ans || [];
      if (String(a[0]) === "10" && String(a[1]).toUpperCase() === "F" && String(a[2]) === "110") {
        pre.base = true;
        return { ok: 1, clue: give("XB") };
      }
      return { ok: 0 };
    }
    return {};
  },
  lobbyStats(players, S) {
    const pre = players.map((p) => p.pre || {});
    return {
      ipOk: pre.filter((x) => x.ok).length,
      baseOk: pre.filter((x) => x.base).length,
      dmN: S.lobby.log.length,
      paused: S.lobby.paused,
      todo: players.filter((p) => !(p.pre && p.pre.ok)).map((p) => ({
        name: p.name,
        seat: p.seat || (p.ip || "").split(".").pop(),
        kind: (p.pre && p.pre.kind) || "",
        tried: (p.pre && p.pre.tried) || "",
      })),
    };
  },
  handleTeacherAction(action, b, { S, st }) {
    if (action === "ep2" && st && st.t === "ending") {
      S.sub.ep2 = b.on !== undefined ? !!b.on : !S.sub.ep2;
      S.sub.ep2At = Date.now();
      return true;
    }
    return false;
  },
  extendPublicState(out, { step, players }) {
    if (step && step.t === "slide" && step.type === "compare") {
      const uniq = [...new Set(players.map((p) => p.ip).filter((ip) => ip && !ip.startsWith("127.")))];
      uniq.sort((a, b) => (+a.split(".")[3] || 0) - (+b.split(".")[3] || 0));
      out.roomIps = uniq.slice(0, 16);
    }
  },
};
