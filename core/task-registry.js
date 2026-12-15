// 服务端任务插件注册表（内置通用 quiz 插件，剧集专属任务由 episodes/<ep>/server-plugin.js 注册）
class TaskRegistry {
  constructor() {
    this.map = new Map();
    // 内置通用快问快答插件：所有话数直接可用
    this.register({
      type: "quiz",
      label: (st) => "快问·" + String(st.q || "").replace(/<[^>]+>/g, "").slice(0, 18),
      isChoice: (st, R) => !R.solo,
      waitStart: (st, R) => !R.solo,
      judge: (st, a) => (+a.choice === +st.ans ? 1 : 0),
      formatAns: (st, a) => {
        const idx = +a.choice - 1, opts = String(st.opts || "").split("|");
        return ("ABCD"[idx] || String(a.choice || "")) + (opts[idx] ? "." + opts[idx].slice(0, 14) : "");
      },
      statKey: (st, rec) => rec.a.choice,
      whoKey: (st, rec) => String(rec.a.choice),
      revealPoints: () => ({ base: 10, bonus: [5, 3, 1] }),
    });
  }

  register(plugin) {
    if (!plugin || !plugin.type) throw new Error("Task plugin requires a type");
    this.map.set(plugin.type, plugin);
    return this;
  }

  get(type) {
    return this.map.get(type) || null;
  }

  has(type) {
    return this.map.has(type);
  }
}

module.exports = { TaskRegistry };
