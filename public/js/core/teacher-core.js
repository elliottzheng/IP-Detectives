/* ===================== 老师端公共逻辑（PC控制台 / 手机巡堂 / 大屏控制条共用） ===================== */
window.TeacherCore = (function () {
  function stepLabel(s, script) {
    if (!s) return "开场待机（等待开庭）";
    const C = G.CHARS || {};
    const taskNames = (G.EP && G.EP.meta && G.EP.meta.taskLabels) || {};
    switch (s.t) {
      case "say": return `${(C[s.who] && C[s.who].name) || s.who}：${G.plain(s.text)}`;
      case "testimony": return `${s.cross ? "【质证】「" : "【证言】「"}${s.title}」${s.tutorial ? "（教学关）" : ""}`;
      case "task": return "【任务】" + (s.type === "quiz" ? "快问 " + G.plain(s.q || "") : (taskNames[s.type] || s.act || s.type)) + (s.ip ? " " + s.ip : "");
      case "evidence": return `【证物】${s.id} ${((script && script.evidence && script.evidence[s.id]) || {}).name || ""}`;
      case "slide": return s.type === "trackdemo" ? `【自动演示】追踪台 ${s.ip || ""}` : `【讲解】${s.type}`;
      case "bubble": return "【喊话】" + ({ objection: "异议！", takethat: "看招！", holdit: "等一下！" }[s.type] || s.type);
      case "caption": return "【字幕】" + s.text;
      case "title": return "【片头】";
      case "video": return "【视频】开场";
      case "wall": return "【互动】侦探接入墙";
      case "dmlog": return "【彩蛋】课前弹幕服务器日志";
      case "verdict": return "【判决】无罪";
      case "rank": return "【结算】成就荣誉榜";
      case "ending": return "【片尾】结案动画 + 开放训练营";
      case "danmaku": return "【弹幕】";
      case "bigdanmaku": return "【弹幕】紧急弹幕";
      case "badge": return "【激活】侦探证";
      case "offline": return "【线下互动】" + (s.title || "");
      default: return s.text ? G.plain(s.text) : s.t;
    }
  }

  function stepNotes(script, pos) {
    if (!script || pos < 0) return [];
    const B = ScriptParser.BLOCKING;
    const out = [];
    for (let i = pos - 1; i >= 0 && (!B.has(script.steps[i].t) || script.steps[i].attach); i--) {
      if (script.steps[i].t === "note") out.unshift(script.steps[i].text);
    }
    for (let i = pos + 1; i < script.steps.length && (!B.has(script.steps[i].t) || script.steps[i].attach); i++) {
      if (script.steps[i].t === "note") out.push(script.steps[i].text);
    }
    const st = script.steps[pos];
    if (st && st.t === "offline") out.unshift("问全班：" + st.q + (st.tip ? " → " + st.tip : ""));
    return out;
  }

  function nextBlockingLabel(script, pos, appState) {
    if (!script) return "";
    for (let i = pos + 1; i < script.steps.length; i++) {
      const s = script.steps[i];
      if (ScriptParser.isBlocking(s, appState)) return stepLabel(s, script);
    }
    return "已是最后一步";
  }

  function tocItems(script, appState) {
    if (!script) return [];
    const out = [];
    script.steps.forEach((s, i) => {
      if (!ScriptParser.stepVisible(s, appState)) return;
      if (s.t === "chapter" || s.t === "testimony" || s.t === "task" || s.t === "offline" || (s.t === "slide" && s.type === "trackdemo") || s.t === "ending") {
        out.push([s, i]);
      }
    });
    return out;
  }

  function mobileTipPresets(st) {
    const presets = (G.EP && G.EP.meta && G.EP.meta.mobileTipPresets) || {};
    const list = [];
    if (st) {
      const key = st.t === "task" ? st.type : st.t;
      if (Array.isArray(presets[key])) list.push(...presets[key]);
    }
    list.push("拿不准就点「查看法宝 / 证物册」，查资料不扣分！");
    list.push("还有最后 15 秒，还没提交的同学抓紧提交！");
    list.push("请大家先停下手头操作，抬头看大屏！");
    return list;
  }

  return { stepLabel, stepNotes, nextBlockingLabel, tocItems, mobileTipPresets };
})();
