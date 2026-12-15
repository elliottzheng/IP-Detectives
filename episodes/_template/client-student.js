/* 第 2 话学生端与课前大厅插件模板 */
(function () {
  const Reg = window.CourtReg;
  if (!Reg) return;
  Reg.lobbyPacks.register("ep02", {
    storyHtml: `<div><p class="lb-paper">元旦彩排夜，投票系统突发异常——按一下，票数却暴涨 <b class="r">70</b>！见习侦探们，准备开庭！</p></div>`,
    hasTerm: false,
    hasConv: false,
  });
})();
