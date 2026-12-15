/* ===================== 前端插件注册表（剧集解耦核心） ===================== */
window.CourtReg = (function () {
  function makeMap() {
    const m = Object.create(null);
    return {
      register(key, val) { m[key] = val; return this; },
      get(key) { return m[key] || null; },
      has(key) { return !!m[key]; },
      all() { return Object.assign({}, m); },
    };
  }
  const sideKeepHooks = [];
  return {
    stageSlides: makeMap(),   // type -> (step, ctx) => { html, afterMount? }
    stageTasks: makeMap(),    // type -> { render(step, ctx), tickTimer?(step, ctx) }
    stageTeasers: makeMap(),  // action -> { sync(active, at, instant, ctx), reset(), isActive() }
    studentTasks: makeMap(),  // type -> (step, container, api) => void
    widgets: makeMap(),       // id -> { id, icon, title, tip, mount(el, api) }
    lobbyPacks: makeMap(),    // epId -> lobbyPlugin
    reviewPacks: makeMap(),   // epId -> reviewPlugin
    addSideKeepHook(fn) { sideKeepHooks.push(fn); },
    getSideKeepHooks() { return sideKeepHooks; },
  };
})();
