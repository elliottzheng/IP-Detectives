/* ===================== 跨话可复用工具组件：进制转换器 ===================== */
window.Conv = (() => {
  const HEX = "0123456789ABCDEF";
  const ROWS = [
    { k: "cdec", name: "十进制", rule: "逢 10 进 1", sym: "0~9", w: [100, 10, 1], base: 10 },
    { k: "cbin", name: "二进制", rule: "逢 2 进 1", sym: "0、1", w: [128, 64, 32, 16, 8, 4, 2, 1], base: 2 },
    { k: "chex", name: "十六进制", rule: "逢 16 进 1", sym: "0~9、A~F", w: [16, 1], base: 16 },
  ];
  const digits = (v, r) => r.w.map((w) => Math.floor(v / w) % r.base);

  function mount(box, o = {}) {
    const simple = o.mode === "simple";
    let hasVal = o.value !== "" && o.value !== undefined && o.value !== null;
    let v = hasVal ? Math.max(0, Math.min(255, Math.floor(+o.value) || 0)) : 0;
    let carry = new Set();
    const ui = document.createElement("div");
    ui.className = "conv" + (o.compact ? " compact" : "") + (simple ? " simple" : "");
    box.innerHTML = "";
    box.appendChild(ui);
    if (simple) {
      ui.innerHTML = `<div class="cvs-top"><label class="cvs-in"><span>输入一个 0~255 的数</span><input type="text" maxlength="3" placeholder="如 203" value="${hasVal ? v : ""}" data-a="num" inputmode="numeric" autocomplete="off" class="cvs-pulse"></label></div>
        <div class="cvs-grid"><div class="cvs-bin" data-a="binbox"></div>
          <div class="cvs-tbl"><div class="cvs-th">A / B / C 分类对照表</div>
            <div class="cvs-tr"><b class="mono">开头 0</b><span>A 类 · 网络号 8 位（第 1 段）</span></div>
            <div class="cvs-tr"><b class="mono">开头 10</b><span>B 类 · 网络号 16 位（前 2 段）</span></div>
            <div class="cvs-tr"><b class="mono">开头 110</b><span>C 类 · 网络号 24 位（前 3 段）</span></div>
          </div></div>
        <details class="cvs-more"><summary>更多：十六进制与逢几进一演示</summary><div class="cvs-extra"><div class="cv-ctl" style="margin-bottom:8px"><button class="cv-btn plus" data-a="plus">+1</button><button class="cv-btn" data-a="zero">归零</button><input type="range" min="0" max="255" value="${v}" data-a="slider"></div><div class="cv-body"></div></div></details>`;
    } else {
      ui.innerHTML = (o.controls ? `<div class="cv-ctl"><button class="cv-btn plus" data-a="plus">+1</button><button class="cv-btn" data-a="zero">归零</button>
            <input type="range" min="0" max="255" value="${v}" data-a="slider"><label class="cv-in">十进制 <input type="text" maxlength="3" value="${v}" data-a="num" inputmode="numeric" autocomplete="off"></label></div>` : "") + `<div class="cv-body"></div>`;
    }
    const body = ui.querySelector(".cv-body"), binbox = ui.querySelector('[data-a="binbox"]'), slider = ui.querySelector('[data-a="slider"]'), num = ui.querySelector('[data-a="num"]');
    function draw() {
      if (slider && document.activeElement !== slider) slider.value = v;
      if (num && document.activeElement !== num) num.value = hasVal ? v : "";
      if (simple && binbox) {
        const r = ROWS[1], d = digits(v, r);
        binbox.innerHTML = `<div class="cvs-bh"><span>8 位二进制（点位格可切换 0 / 1）</span><b class="mono">${hasVal ? d.join("") : "等待输入…"}</b></div>
          <div class="cv-cells cvs-cells">${d.map((x, i) => `<div class="cv-c tap ${hasVal && x ? "on" : ""}" data-bit="${r.w[i]}"><span>${hasVal ? x : "-"}</span><small>${r.w[i]}</small></div>`).join("")}</div>`;
      }
      if (body) {
        body.innerHTML =
          ROWS.map((r) => {
            const d = digits(v, r);
            return `<div class="cv-row ${r.k}"><div class="cv-h"><b>${r.name}</b><small>${r.rule}<br>符号 ${r.sym}</small></div><div class="cv-cells">` +
              d.map((x, i) => `<div class="cv-c ${r.k === "cbin" ? "tap" : ""} ${x ? "on" : ""} ${!simple && o.prefix && r.k === "cbin" && i < 3 ? "pre" : ""} ${carry.has(r.k + i) ? "carry" : ""}" ${r.k === "cbin" ? `data-bit="${r.w[i]}"` : ""}><span>${r.k === "chex" ? HEX[x] : x}</span><small>${r.w[i]}</small></div>`).join("") +
              `</div></div>`;
          }).join("") +
          `<div class="cv-hex">十六进制速查：${"ABCDEF".split("").map((c, i) => `<span><b>${c}</b>=${10 + i}</span>`).join("")}</div>`;
      }
      carry.clear();
    }
    function set(n, fromPlus) {
      hasVal = true;
      n = Math.max(0, Math.min(255, Math.floor(+n) || 0));
      if (fromPlus) ROWS.forEach((r) => { const a = digits(v, r), b = digits(n, r); b.forEach((x, i) => { if (x < a[i]) carry.add(r.k + i); }); });
      v = n; if (num) num.classList.remove("cvs-pulse");
      draw(); o.onChange && o.onChange(v, true);
    }
    ui.addEventListener("click", (e) => {
      const b = e.target.closest("[data-bit]"); if (b) return set((hasVal ? v : 0) ^ +b.dataset.bit);
      const a = e.target.closest("[data-a]"); if (!a) return;
      if (a.dataset.a === "plus") set(v >= 255 ? 0 : v + 1, true);
      if (a.dataset.a === "zero") set(0);
    });
    ui.addEventListener("input", (e) => {
      const a = e.target.dataset.a; if (a !== "slider" && a !== "num") return;
      if (a === "num") {
        const t = e.target.value.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248)).replace(/\D/g, "").slice(0, 3);
        if (t !== e.target.value) e.target.value = t;
        if (t === "") { hasVal = false; v = 0; draw(); return; }
      }
      hasVal = true;
      v = Math.max(0, Math.min(255, Math.floor(+e.target.value) || 0));
      if (num) num.classList.remove("cvs-pulse");
      draw(); o.onChange && o.onChange(v, true);
    });
    if (num) {
      num.addEventListener("focus", () => setTimeout(() => num.select(), 0));
      num.addEventListener("mouseup", (e) => e.preventDefault());
      num.addEventListener("blur", () => { num.value = hasVal ? v : ""; });
    }
    draw();
    return { set: (n) => set(n), get: () => v, focus: () => num && num.focus() };
  }

  // 注册为学生端可按需挂载的顶栏道具（由 episode.json 的 toolbar 数组决定是否启用）
  if (window.CourtReg && window.CourtReg.widgets) {
    window.CourtReg.widgets.register("conv", {
      id: "conv",
      icon: "calc",
      label: "进制转换器",
      title: "进制转换器：输入 0~255，查二进制和十六进制",
      tip: "输入 0~255 转成二进制，再自己对照下方分类表判断类别。随便用，不扣分。",
      mount(container, { onValue }) {
        return mount(container, { mode: "simple", value: "", onChange: onValue });
      },
    });
  }

  return { mount, HEX };
})();
