// 第 2 话服务端插件模板（按需注册本话专属任务与自定义状态逻辑）
module.exports = {
  registerTasks(registry, { net }) {
    // 示例：注册一个自定义任务插件
    // registry.register({
    //   type: "my_task",
    //   label: (st) => "我的交互任务",
    //   judge: (st, a) => (a.ok ? 1 : 0),
    //   formatAns: (st, a) => String(a.val || ""),
    // });
  },
  initVars(settings) {
    return {};
  },
};
