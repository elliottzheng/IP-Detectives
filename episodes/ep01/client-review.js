/* ===================== 第 1 话 · 侦探训练营内容包（题库 / 工具间 / 知识卡 / 卷宗回放） ===================== */
(function () {
  const Reg = window.CourtReg;
  if (!Reg) return;

  const LS = localStorage;
  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const uniq = (arr, n, make) => { const s = new Set(arr); let g = 0; while (s.size < n && g++ < 200) s.add(make()); return [...s].slice(0, n); };
  const ipPriv = () => pick([() => `10.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(1, 254)}`, () => `172.${rnd(16, 31)}.${rnd(0, 255)}.${rnd(1, 254)}`, () => `192.168.${rnd(0, 255)}.${rnd(1, 254)}`])();
  const ipPub = () => pick([() => `${pick([8, 36, 58, 61, 101, 114, 120, 183, 202, 211, 221])}.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(1, 254)}`, () => `172.${pick([15, 32, 40, 64])}.${rnd(0, 255)}.${rnd(1, 254)}`, () => `192.${pick([167, 169, 170])}.${rnd(0, 255)}.${rnd(1, 254)}`, () => `11.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(1, 254)}`])();
  const NAMES = ["小林", "阿杰", "小宇", "子涵", "浩宇", "思琪", "一鸣", "欣怡"];
  const hx = () => rnd(0, 65535).toString(16).toUpperCase().padStart(4, "0");
  const v6strip = (g) => g.map((x) => x.replace(/^0+(?=.)/, ""));
  function v6short(g) {
    const h = v6strip(g); let bs = -1, bl = 0;
    for (let k = 0; k < 8;) { if (h[k] === "0") { let e = k; while (e < 8 && h[e] === "0") e++; if (e - k > bl && e - k >= 2) { bs = k; bl = e - k; } k = e; } else k++; }
    return bs < 0 ? h.join(":") : h.slice(0, bs).join(":") + "::" + h.slice(bs + bl).join(":");
  }

  function mountIpCheck(B, inId, outId) {
    const $ = (id) => document.getElementById(id);
    B.innerHTML = `<p class="lab-tip" style="font-size:14px">输入任意一个 IPv4 地址，鉴定它的合法性、类别、网络号与公私属性。</p>
      <input class="big mono" id="${inId}" placeholder="例如 172.20.8.15" value="${G.esc(LS.getItem(G.lsKey("lab_ip")) || "203.0.113.57")}"><div id="${outId}"></div>`;
    const run = () => {
      const s = G.cleanIP($(inId).value); LS.setItem(G.lsKey("lab_ip"), s);
      const seg = s.split(".");
      if (seg.length !== 4 || seg.some((x) => !/^\d{1,3}$/.test(x))) return ($(outId).innerHTML = `<div class="msg bad">不是合法的 IPv4 格式：必须是 <b>4 段</b>数字，用“.”隔开。</div>`);
      const bad = seg.findIndex((x) => +x > 255);
      if (bad >= 0) return ($(outId).innerHTML = `<div class="msg bad">第 ${bad + 1} 段是 <b>${seg[bad]}</b>，超过了 255——<b>地址不合法</b>！</div>`);
      const n = seg.map(Number), f = n[0];
      const cls = f === 0 ? null : f < 127 ? ["A", 8] : f === 127 ? null : f < 192 ? ["B", 16] : f < 224 ? ["C", 24] : null;
      const priv = G.isPrivate(s);
      const netBits = cls ? cls[1] : 0;
      const binHtml = n.map((x, k) => G.bin8(x).split("").map((b, j) => `<i class="${k * 8 + j < netBits ? "net" : "host"}">${b}</i>`).join("")).join("<em>.</em>");
      $(outId).innerHTML = `<div class="ipbin mono">${binHtml}</div>
        <div class="ipfacts">
          <div><span>合法吗</span><b class="g">合法</b>（4 段，每段 0~255）</div>
          <div><span>类别</span>${cls ? `<b class="y">${cls[0]} 类</b>（首段 ${f} = ${G.bin8(f)}）` : f === 127 ? "<b>127 开头：本机回送地址</b>" : "<b>特殊用途地址</b>"}</div>
          ${cls ? `<div><span>网络号</span><b class="b mono">${n.slice(0, cls[1] / 8).join(".")}</b>（前 ${cls[1]} 位）</div><div><span>主机号</span><b class="r mono">${n.slice(cls[1] / 8).join(".")}</b></div>` : ""}
          <div><span>公 / 私</span>${priv ? `<b class="b">私有地址</b>（内部网可重复，出门要转换）` : f === 127 || !cls ? "—" : `<b class="g">公用地址</b>（互联网全网唯一）`}</div>
        </div>`;
    };
    $(inId).oninput = run; run();
  }

  const DICT_EXTRA = {
    IPV6: {
      id: "IPV6", icon: "pen", name: "《IPv6 简写规则》",
      html: `<div class="ev-lines">
        <div class="ev-ln"><b>长度组数</b><span>共 <b>128 位</b>，冒号十六进制（0~9、A~F），分成 <b>8 组</b></span></div>
        <div class="ev-ln"><b>去开头 0</b><span>每组<b class="r">开头</b>的 0 可以去掉，但<b class="r">末尾的 0 绝对不能去</b>（0800 → 800）</span></div>
        <div class="ev-ln"><b>合并 ::</b><span>连续全是 0 的组可以写成 <b class="y">::</b>，但一个地址里<b class="r">只能用一次</b></span></div>
      </div>`,
    },
  };

  const GEN_L1 = [
    () => {
      const ok = `${rnd(1, 223)}.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(1, 254)}`;
      const bad = shuffle([`${rnd(1, 223)}.${rnd(256, 299)}.${rnd(0, 255)}.${rnd(1, 254)}`, `${rnd(1, 223)}.${rnd(0, 255)}.${rnd(0, 255)}`, `${rnd(1, 223)}.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(1, 254)}.${rnd(1, 9)}`, `${rnd(1, 223)}.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(300, 999)}`, `${rnd(1, 99)}.${rnd(0, 255)}.A${rnd(1, 9)}.${rnd(1, 254)}`]).slice(0, 3);
      return { tier: 1, dict: "E1", q: "门卫大叔抄下了 4 个“IP 地址”，只有一个是<b>合法</b>的。是哪一个？", o: [ok, ...bad], a: 0, mono: 1,
        h1: "先数段数（必须是 4 段），再检查每段是不是 0~255 的纯数字。", h2: "排除带字母、3 段/5 段和某段超过 255 的选项。",
        steps: ["合法 IPv4 必须正好有 4 段，用“.”隔开。", "每一段都是 0~255 的十进制整数，不能出现字母或超过 255。", `逐个排除后，只有 <b class="mono">${ok}</b> 完全符合。`] };
    },
    () => {
      const v = rnd(17, 254), b = G.bin8(v), on = [128, 64, 32, 16, 8, 4, 2, 1].filter((w, i) => b[i] === "1");
      const o = uniq([v], 4, () => Math.max(1, Math.min(255, v + pick([-64, -32, -16, -8, -2, 1, 2, 8, 16, 32]))));
      return { tier: 1, dict: "E1", q: `8 位二进制 <span class="mono">${b}</span>，代表十进制几？`, o: o.map(String), a: 0,
        h1: "把 8 个位权（128、64、32、16、8、4、2、1）对上去，是 1 的位加起来。", h2: `需要相加的位权是：${on.slice(0, -1).join(" + ")}${on.length > 1 ? " + ?" : ""}`,
        steps: [`写出位权：128、64、32、16、8、4、2、1。`, `把二进制为 1 的对应位权相加：${on.join(" + ")}。`, `计算结果 = <b>${v}</b>。`] };
    },
    () => {
      const v = rnd(9, 250), o = uniq([G.bin8(v)], 4, () => G.bin8(v ^ (1 << rnd(0, 7))));
      const on = [128, 64, 32, 16, 8, 4, 2, 1].filter((w) => v & w);
      return { tier: 1, dict: "E1", q: `把 <b>${v}</b> 写成 8 位二进制，应该是？`, o, a: 0, mono: 1,
        h1: "可以打开右上角【进制转换器】验证，或者从 128 往下减。", h2: `${v} 可以拆成 ${on.slice(0, 2).join(" + ")} + …`,
        steps: [`把 ${v} 拆成位权之和：${on.join(" + ")}。`, `用到的位写 1，其余位写 0。`, `得到 8 位二进制 <b class="mono">${G.bin8(v)}</b>。`] };
    },
    () => ({ tier: 1, dict: "E2", q: "下面哪个地址只能在学校、家庭等<b>内部网</b>里用（私有地址）？", o: [ipPriv(), ipPub(), ipPub(), ipPub()], a: 0, mono: 1,
      h1: "点右上角【查法宝】核对三段私有号段。", h2: "私有地址开头只能是 10.、172.16~31. 或 192.168.，注意 172.32 和 192.169 不是。",
      steps: ["回忆三段私有号段：10.x.x.x、172.16~31.x.x、192.168.x.x。", "核对四个选项的首段和第二段范围。", "选出落在私有号段里的那一个。"] }),
    () => ({ tier: 1, dict: "E2", q: "下面哪个是可以在互联网上直接使用的<b>公用地址</b>？", o: [ipPub(), ipPriv(), ipPriv(), ipPriv()], a: 0, mono: 1,
      h1: "先排除三段私有号段，剩下的就是公用地址。", h2: "10.x、172.16~31.x、192.168.x 都是私有地址，看哪一个不在其中。",
      steps: ["检查每个选项是否属于 10.x、172.16~31.x、192.168.x。", "排除 3 个私有地址。", "剩下的就是全网唯一的公用地址。"] }),
    () => {
      const n3 = `10.${rnd(100, 200)}.${rnd(1, 40)}`, me = `${n3}.${rnd(2, 99)}`, gw = `${n3}.254`;
      return { tier: 1, dict: "E1", q: `运行 ipconfig 后看到：<br><span class="mono">IPv4 地址 . . : ${me}<br>子网掩码 . . : 255.255.255.0<br>默认网关 . . : ${gw}</span><br>这台电脑自己的 IP 地址是？`, o: [me, "255.255.255.0", gw, "127.0.0.1"], a: 0, mono: 1,
        h1: "找写着“IPv4 地址”的那一行，不要看子网掩码或默认网关。", h2: "255.255.255.0 是子网掩码，.254 通常是网关。",
        steps: ["定位 ipconfig 输出中的“IPv4 地址”一行。", "排除子网掩码（255.255.255.0）和默认网关。", `确认本机 IP 是 <b class="mono">${me}</b>。`] };
    },
    () => {
      const t = pick([
        ["IPv6 地址一共分成几组？", ["8 组", "4 组", "6 组", "16 组"], "IPV6", "想想冒号十六进制的完整地址有几段。", "IPv6 共 128 位，每组 16 位。", ["IPv6 总长 128 位。", "每组 16 位（4 个十六进制数字）。", "128 ÷ 16 = <b>8 组</b>。"]],
        ["IPv4 地址一共多少位二进制？", ["32 位", "8 位", "64 位", "128 位"], "E1", "点分十进制有 4 段，每段是几位？", "4 段 × 每段 8 位 = ?", ["IPv4 分成 4 段。", "每段是 8 位二进制。", "4 × 8 = <b>32 位</b>。"]],
      ]);
      return { tier: 1, dict: t[2], q: t[0], o: t[1], a: 0, h1: t[3], h2: t[4], steps: t[5] };
    },
    () => {
      const v = rnd(256, 320), nm = pick(NAMES);
      return { tier: 1, dict: "E1", q: `${nm}想把自家电脑设成 <span class="mono">192.168.1.${v}</span>，结果设不上。原因是？`, o: [`每一段最大只能是 255，${v} 超出范围`, "192.168 开头的地址只能学校用", "家里的电脑不能有 IP 地址", "最后一段必须是偶数"], a: 0,
        h1: "看看最后一段的数字有没有超过每段上限。", h2: "8 位二进制全是 1 时最大是 255。",
        steps: ["IPv4 每一段是 8 位二进制数。", "8 位全是 1（11111111）等于 255。", `${v} 大于 255，因此地址不合法。`] };
    },
  ];

  const GEN_L2 = [
    () => {
      const c = pick(["A", "B", "C"]), a = c === "A" ? rnd(1, 126) : c === "B" ? rnd(128, 191) : rnd(192, 223), ip = `${a}.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(1, 254)}`;
      const pre = c === "A" ? "0" : c === "B" ? "10" : "110";
      return { tier: 2, dict: "E8", q: `地址 <span class="mono">${ip}</span> 属于哪一类？`, o: ["A 类", "B 类", "C 类", "看不出来"], a: "ABC".indexOf(c), fixed: 1,
        h1: "先用右上角【进制转换器】把首段转成二进制，看开头几位。", h2: `首段 ${a} = ${G.bin8(a)}，它的开头是？`,
        steps: [`将首段 ${a} 转成 8 位二进制：<b class="mono">${G.bin8(a)}</b>。`, `二进制开头是 <b class="mono">${pre}</b>，对照分类表属于 <b>${c} 类</b>。`, `${c} 类网络号是前 ${c === "A" ? "8 位（第 1 段）" : c === "B" ? "16 位（前 2 段）" : "24 位（前 3 段）"}。`] };
    },
    () => {
      const c = pick(["A", "B", "C"]), a = c === "A" ? rnd(1, 126) : c === "B" ? rnd(128, 191) : rnd(192, 223), p = [a, rnd(0, 255), rnd(0, 255), rnd(1, 254)], n = { A: 1, B: 2, C: 3 }[c];
      return { tier: 2, dict: "E8", q: `${c} 类地址 <span class="mono">${p.join(".")}</span> 的<b>网络号</b>是？`, o: [1, 2, 3, 4].map((k) => p.slice(0, k).join(".")), a: n - 1, mono: 1,
        h1: "查 E8：A/B/C 类网络号分别是 8 / 16 / 24 位，各占几段？", h2: `${c} 类网络号占 ${n * 8} 位，也就是前 ${n} 段。`,
        steps: [`先看类别：这是 <b>${c} 类</b>地址。`, `${c} 类网络号占 ${n * 8} 位，即前 <b>${n}</b> 段。`, `切出前 ${n} 段得网络号：<b class="mono">${p.slice(0, n).join(".")}</b>。`] };
    },
    () => {
      const same = Math.random() < 0.5, a = rnd(192, 223), b = rnd(0, 255), c = rnd(0, 220), c2 = same ? c : c + rnd(1, 30);
      const x = `${a}.${b}.${c}.${rnd(2, 120)}`, y = `${a}.${b}.${c2}.${rnd(121, 250)}`;
      return { tier: 2, dict: "E8", q: `两台电脑的地址是 <span class="mono">${x}</span> 和 <span class="mono">${y}</span>（都是 C 类），它们在<b>同一个网络</b>里吗？`, o: ["在同一个网络", "不在同一个网络", "只要地址不同，就一定不在", "无法判断"], a: same ? 0 : 1, fixed: 1,
        h1: "判断是否在同一网络，要比较两台设备的【网络号】相不相同。", h2: `C 类网络号是前 3 段：比较 ${a}.${b}.${c} 和 ${a}.${b}.${c2}。`,
        steps: ["C 类地址的网络号是前 24 位（前 3 段）。", `第一台网络号是 ${a}.${b}.${c}，第二台网络号是 ${a}.${b}.${c2}。`, same ? "网络号完全相同，所以在<b>同一个网络</b>（只是主机号不同）。" : "网络号不同，所以<b>不在同一个网络</b>。"] };
    },
    () => {
      const nm = pick(NAMES), pr = `192.168.${rnd(0, 9)}.${rnd(2, 200)}`, pu = `${pick([58, 61, 114, 120, 183])}.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(1, 254)}`;
      return { tier: 2, dict: "E2", q: `${nm}在家用手机（<span class="mono">${pr}</span>）给网站点了个赞。家里宽带的公用地址是 <span class="mono">${pu}</span>。网站服务器记下的来源地址是？`, o: [pu, pr, "127.0.0.1", "255.255.255.0"], a: 0, mono: 1,
        h1: "私有地址出门上网经过路由器时会发生什么？", h2: "路由器会把私有地址换成家里的公用地址。",
        steps: [`${pr} 是家庭内部私有地址。`, "数据包经过家用路由器出门时，会被转换成公用地址。", `外网服务器只能看到公用地址 <b class="mono">${pu}</b>。`] };
    },
    () => {
      const pr = ipPriv();
      return { tier: 2, dict: "E2", q: `学校选课系统的日志里，出现了一个来源地址 <span class="mono">${pr}</span>。发出这个请求的设备最可能在哪？`, o: ["和服务器在同一个学校内部网里", "在国外", "在某个同学家里", "日志一定写错了"], a: 0,
        h1: "先判断这个地址是公用地址还是私有地址。", h2: "外网设备经过路由器后地址会变成公用地址，什么情况下服务器能直接看到私有地址？",
        steps: [`${pr} 属于私有地址。`, "校外设备访问学校服务器时，私有地址会被转换成公用地址。", "服务器直接记下了私有地址，说明设备就在<b>同一个学校内部网</b>里。"] };
    },
    () => {
      const nm = pick(NAMES), ip = `10.${rnd(100, 200)}.${rnd(1, 30)}.${rnd(2, 99)}`;
      return { tier: 2, dict: "E3", q: `机房里，${nm}偷偷把自己电脑的 IP 改成了老师机的 <span class="mono">${ip}</span>。会发生什么？`, o: ["提示地址冲突，有设备没法正常上网", "两台电脑网速都翻倍", "两台电脑自动合并成一台", "什么都不会发生"], a: 0,
        h1: "回忆仿真实验二：在同一网络里把本机改成和教师机一样的 IP 会怎样？", h2: "同一网络中 IP 地址不可重复。",
        steps: ["两台电脑都在同一机房内部网中。", "同一网络里 IP 地址不可重复。", "系统会提示<b>地址冲突</b>，导致设备无法正常上网。"] };
    },
    () => {
      const ip = `192.168.${rnd(0, 5)}.${rnd(2, 99)}`, [p, q] = shuffle(NAMES);
      return { tier: 2, dict: "E2", q: `${p}家和${q}家各有一台电脑，地址都是 <span class="mono">${ip}</span>。这会冲突吗？`, o: ["不会，不同的内部网里私有地址可以重复", "会，全世界的地址都不能重复", "会，只要号码一样就冲突", "不会，因为它们是公用地址"], a: 0,
        h1: "先看这两台电脑是不是在“同一个”内部网里。", h2: "192.168 开头是私有地址，不同家庭的内部网互相独立。",
        steps: [`${ip} 是私有地址。`, "两台电脑分别在两个独立的家庭内部网里。", "不同内部网的私有地址<b>可以重复</b>，不会冲突。"] };
    },
    () => {
      const g = ["2001"]; for (let k = 1; k < 8; k++) g.push(hx());
      const z = rnd(2, 4); g[z] = g[z + 1] = "0000"; if (Math.random() < 0.5) g[z + 2] = "0000";
      const k2 = 1; g[k2] = "0" + g[k2].slice(1, 3).replace(/^0/, "D") + "0";
      const right = v6short(g), h = v6strip(g);
      const trail = right.replace(h[k2], h[k2].replace(/0+$/, ""));
      return { tier: 2, dict: "IPV6", q: `<span class="mono">${g.join(":")}</span> 最规范的简写是？`, o: [right, trail, h.join(":"), g.map((x) => (x === "0000" ? "0" : x)).join(":")], a: 0, mono: 1,
        h1: "记住两条规则：① 去每组开头的 0（末尾 0 不能去）；② 连续全 0 合并成 ::。", h2: `注意 ${g[k2]} 去掉开头 0 是 ${h[k2]}，末尾的 0 一定要留着！`,
        steps: [`第一步：去掉每组开头的 0（${g[k2]} → ${h[k2]}，保留末尾 0）。`, "第二步：把连续的 0000 组压缩成一个 ::。", `得到最短规范简写：<b class="mono">${right}</b>。`] };
    },
  ];

  const MINI_CASES = [
    {
      id: "MC1", title: "网课断网的小宇", witness: "邻班同学 · 小宇", dict: "E1",
      evs: ["E1", "E2", "E3"], answerLine: 2, answerEv: "E1",
      lines: [
        { text: "昨晚家里网课有点卡，我觉得是平板的 IP 号码太小了，排在后面抢不过别人！", press: "小宇：我平时都是 192.168.1.5，我想着把 5 改大一点，网速就能变快嘛！" },
        { text: "所以我手动把平板 IP 改成了 192.168.1.300，号码越大网速越快，结果平板直接不让我保存，肯定是平板坏了！", press: "小宇：300 多吉利啊！系统凭什么弹个“地址不合法”不让我存？" },
        { text: "我现在准备找爸爸换一台新平板上课呢！", press: "小宇：总不能是数字 300 有问题吧……" },
      ],
      h1: "看看小宇改成了什么数字，每一段 IP 最大能写到几？", h2: "第 2 句里的 300 超过了每段上限，翻一下 E1 确认每段范围。",
      steps: ["IPv4 每一段是 8 位二进制，范围只能是 0~255。", "小宇把最后一段写成了 300，超出上限导致地址不合法。", "不是平板坏了，出示 E1《IP地址说明书》即可拆穿。"],
    },
    {
      id: "MC2", title: "隔空撞号的误会", witness: "慌张的同学 · 小美", dict: "E2",
      evs: ["E1", "E2", "E3"], answerLine: 2, answerEv: "E2",
      lines: [
        { text: "昨天我和在北京的表哥视频聊天，顺手比了一下各自家里电脑的 IP 地址。", press: "小美：我们俩都是按课上教的，用 ipconfig 查出来的！" },
        { text: "吓死我了！我在厦门、他在北京，两台电脑居然都是 192.168.1.6——肯定是我家路由器被黑客远程连上了！", press: "小美：我听说 IP 地址不能重复呀，两台一样不就出大事了吗！" },
        { text: "我已经把我家的 Wi-Fi 密码改了三遍，可地址怎么还是 192.168.1.6 啊？", press: "小美：难道黑客赖着不走了？！" },
      ],
      h1: "先判断 192.168.1.6 是公用地址还是私有地址，再看两家是不是同一个内部网。", h2: "第 2 句把“不同内部网的私有地址”当成全网唯一了，查查 E2！",
      steps: ["192.168.1.6 属于家庭常用的私有地址号段。", "不同家庭的内部网互相独立，私有地址完全可以重复。", "并不是被入侵，出示 E2《公用地址与私有地址》消除误会。"],
    },
    {
      id: "MC3", title: "可疑的异地登录单", witness: "某小程序客服 · 阿明", dict: "E2",
      evs: ["E1", "E2", "E8"], answerLine: 2, answerEv: "E2",
      lines: [
        { text: "同学你好，你投诉账号被盗，我刚去查了我们公网服务器的后台记录。", press: "阿明：我们的服务器部署在互联网云端，全国用户都连它。" },
        { text: "公网服务器清清楚楚记下，昨天下午你手机从商场发来的公网来源地址是 10.12.34.56，说明就是你自己登的！", press: "阿明：系统日志白纸黑字写着 10.12.34.56，总不会有假吧？" },
        { text: "所以这笔扣费我们概不退款，请您理解！", press: "阿明：除非你能证明这条日志技术上就不可能！" },
      ],
      h1: "盯紧客服报出的地址 10.12.34.56，它是什么类型的地址？能出现在公网服务器日志里吗？", h2: "10.x.x.x 是私有地址！出门上网经过路由器会发生什么？查 E2。",
      steps: ["10.12.34.56 是 10 开头，属于私有地址。", "私有地址不能直接上互联网，出门会被路由器转换成公用地址。", "互联网公网服务器不可能记下 10.12.34.56，出示 E2 拆穿假日志。"],
    },
    {
      id: "MC4", title: "罢工的班级打印机", witness: "值日生 · 阿豪", dict: "E3",
      evs: ["E1", "E2", "E3"], answerLine: 2, answerEv: "E3",
      lines: [
        { text: "今天教室里新搬来一台电脑，我顺手帮老师把它的固定 IP 配置好了。", press: "阿豪：教室里那台网络打印机地址是 10.129.12.88，很好记！" },
        { text: "我就把新电脑也设成了 10.129.12.88——一台用来查资料，一台用来打印，井水不犯河水，肯定互不影响！", press: "阿豪：它们干的活又不一样，用同一个号码怎么会打架呢？" },
        { text: "可奇怪的是，刚才打印机突然罢工连不上了，肯定是墨盒没墨了吧！", press: "阿豪：我正打算去领新墨盒呢。" },
      ],
      h1: "新电脑和打印机都在同一间教室的内部网里，能不能用同一个 IP？", h2: "看第 2 句！同一网络里两台设备设成相同 IP 会发生什么？查 E3。",
      steps: ["新电脑和网络打印机连在同一个校园内部网中。", "同一网络里任何两台设备的 IP 都不可重复，不管用途是否相同。", "设成相同 IP 会引发地址冲突，出示 E3《仿真实验记录》。"],
    },
    {
      id: "MC5", title: "宽带维修工的误判", witness: "新手维修工 · 老周", dict: "E8",
      evs: ["E1", "E2", "E8"], answerLine: 2, answerEv: "E8",
      lines: [
        { text: "小同学，我帮你测了办公楼里两台设备：一台是 172.20.8.15，另一台是 172.20.9.15。", press: "老周：前面两段 172.20 一样，第三段一个是 8 一个是 9。" },
        { text: "172.20.8.15 是小型网络 C 类地址，网络号占前 3 段，所以这两台设备根本不在同一个网络里，得重新拉网线！", press: "老周：我觉得平时见的都是 C 类，这个肯定也是 C 类，前 3 段不一样就不通嘛！" },
        { text: "拉一根新网线要收 300 块材料费，我这就去拿工具箱！", press: "老周：你别急，除非你能算出 172 开头到底是哪一类！" },
      ],
      h1: "快打开右上角【进制转换器】输入 172，看看二进制开头是 0、10 还是 110！", h2: "172 = 10101100，开头两位是 10 → 查 E8 看是哪类、网络号占几段！",
      steps: ["用进制转换器算出 172 = 10101100，前两位是 10。", "查 E8：前两位 10 是 B 类地址，网络号是前 16 位（前 2 段 172.20）。", "两台设备网络号都是 172.20，在同一网络里！出示 E8 戳穿误判。"],
    },
    {
      id: "MC6", title: "智能门锁的 IPv6 绑定", witness: "物业小张", dict: "IPV6",
      evs: ["E1", "E8", "IPV6"], answerLine: 2, answerEv: "IPV6",
      lines: [
        { text: "业主您好，您家新装的智能门锁支持 IPv6，出厂完整地址是 2001:0DB8:0000:0000:0010:0000:0000:0050。", press: "小张：太长了，我帮您在手机 App 里简写了一下。" },
        { text: "最标准的简写是 2001:DB8::10::50，把两段连续全 0 都写成 :: 才最短，我没写错呀！", press: "小张：反正都是 0，遇到连续 0 全换成 :: 不就完了吗？" },
        { text: "App 一直提示“地址格式无效”，肯定是门锁主板出故障了！", press: "小张：难道 :: 不能用两次吗？" },
      ],
      h1: "检查第 2 句简写后的地址里有几个 “::”！查一下《IPv6 简写规则》。", h2: "如果一个地址里出现两次 ::，电脑还原时怎么知道每处省略了几组 0？",
      steps: ["IPv6 简写规则规定，连续全 0 压缩符号 :: 在一个地址中只能使用一次。", "写成 2001:DB8::10::50 会产生歧义，无法确定两处各省略了几组 0。", "出示《IPv6 简写规则》纠正物业的写法。"],
    },
  ];

  const labs = {
    bulb: {
      icon: "calc", name: "进制转换器",
      render(B) {
        B.innerHTML = `<div class="card"><p class="lab-tip">完整版进制转换器：点 <b>+1</b> 看三种进制怎么“逢几进一”，或输入 0~255、点二进制位格。</p><div id="cvx"></div><p class="small" id="cls"></p></div>`;
        const cls = (v) => { const c = v === 0 ? "" : v < 127 ? "A 类（开头 0）" : v === 127 ? "127 是本机回送地址" : v < 192 ? "B 类（开头 10）" : v < 224 ? "C 类（开头 110）" : "D/E 类（特殊用途）"; document.getElementById("cls").innerHTML = c ? `如果它是 IP 的第一段：<b class="y">${c}</b>` : ""; };
        Conv.mount(document.getElementById("cvx"), { value: 203, controls: true, prefix: true, onChange: cls }); cls(203);
      },
    },
    ip: {
      icon: "search", name: "IP 鉴定器",
      render(B) { B.innerHTML = `<div class="card" id="labIpCard"></div>`; mountIpCheck(document.getElementById("labIpCard"), "ipin", "ipout"); },
    },
    pp: {
      icon: "bolt", name: "公私快判",
      render(B) {
        const $ = (id) => document.getElementById(id);
        let t0 = 0, sc = 0, cur = null, timer = null;
        const gen = () => {
          const k = rnd(0, 5);
          if (k === 0) return { ip: `10.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(1, 254)}`, p: 1 };
          if (k === 1) return { ip: `172.${rnd(16, 31)}.${rnd(0, 255)}.${rnd(1, 254)}`, p: 1 };
          if (k === 2) return { ip: `192.168.${rnd(0, 255)}.${rnd(1, 254)}`, p: 1 };
          if (k === 3) return { ip: `172.${rnd(0, 1) ? rnd(1, 15) : rnd(32, 99)}.${rnd(0, 255)}.${rnd(1, 254)}`, p: 0 };
          if (k === 4) return { ip: `192.${rnd(0, 1) ? 169 : rnd(170, 200)}.${rnd(0, 255)}.${rnd(1, 254)}`, p: 0 };
          let a; do a = rnd(1, 223); while (a === 10 || a === 127 || a === 172 || a === 192);
          return { ip: `${a}.${rnd(0, 255)}.${rnd(0, 255)}.${rnd(1, 254)}`, p: 0 };
        };
        const bestKey = G.lsKey("pp_best");
        const best = () => +LS.getItem(bestKey) || 0;
        B.innerHTML = `<div class="card pp"><p class="lab-tip">30 秒内，判断出现的地址是<b class="b">私有</b>还是<b class="g">公用</b>。答错扣 1 分！<br><small>私有号段：10.x.x.x · 172.16~31.x.x · 192.168.x.x</small></p>
          <div class="pp-ip mono" id="ppip">准备好了吗？</div><div class="pp-row"><button class="btn blue" id="ppP" disabled>私有</button><button class="btn green" id="ppG" disabled>公用</button></div>
          <div class="pp-st"><span>得分 <b class="y" id="ppS">0</b></span><span>剩余 <b id="ppT">30</b> 秒</span><span>最好 <b id="ppB">${best()}</b></span></div><button class="btn red" id="ppGo">开始！</button></div>`;
        const next = () => { cur = gen(); $("ppip").textContent = cur.ip; $("ppip").className = "pp-ip mono"; };
        const ans = (p) => { if (!cur) return; const ok = p === cur.p; sc = Math.max(0, sc + (ok ? 1 : -1)); $("ppS").textContent = sc; $("ppip").className = "pp-ip mono " + (ok ? "ok" : "no"); setTimeout(next, ok ? 150 : 450); cur = null; };
        $("ppP").onclick = () => ans(1); $("ppG").onclick = () => ans(0);
        $("ppGo").onclick = () => {
          sc = 0; $("ppS").textContent = 0; t0 = Date.now(); $("ppGo").classList.add("hide"); $("ppP").disabled = $("ppG").disabled = false; next();
          clearInterval(timer); timer = setInterval(() => {
            const left = 30 - Math.floor((Date.now() - t0) / 1000); if (!$("ppT")) return clearInterval(timer);
            $("ppT").textContent = Math.max(0, left);
            if (left <= 0) { clearInterval(timer); cur = null; $("ppP").disabled = $("ppG").disabled = true; if (sc > best()) LS.setItem(bestKey, sc); $("ppB").textContent = best(); $("ppip").innerHTML = `时间到！得分 <b class="y">${sc}</b>`; $("ppGo").textContent = "再来一局"; $("ppGo").classList.remove("hide"); }
          }, 200);
        };
      },
    },
    v6: {
      icon: "pen", name: "IPv6 简写",
      render(B) {
        const $ = (id) => document.getElementById(id);
        const streakKey = G.lsKey("v6_streak");
        function v6gen() {
          const g = []; for (let k = 0; k < 8; k++) g.push(hx());
          const z = rnd(1, 6), len = rnd(2, 3); for (let k = z; k < Math.min(8, z + len); k++) g[k] = "0000";
          for (let k = 0; k < 8; k++) if (g[k] !== "0000" && Math.random() < 0.5) { const keep = rnd(1, 3); g[k] = "0".repeat(4 - keep) + g[k].slice(4 - keep); }
          g[0] = "2001"; return g;
        }
        function expand(s) {
          s = s.trim().toUpperCase(); if (!/^[0-9A-F:]+$/.test(s) || (s.match(/::/g) || []).length > 1) return null;
          let parts;
          if (s.includes("::")) { const [a, b] = s.split("::"); const A = a ? a.split(":") : [], Bp = b ? b.split(":") : []; const miss = 8 - A.length - Bp.length; if (miss < 1) return null; parts = [...A, ...Array(miss).fill("0"), ...Bp]; }
          else parts = s.split(":");
          if (parts.length !== 8 || parts.some((p) => !/^[0-9A-F]{1,4}$/.test(p))) return null;
          return parts.map((p) => p.padStart(4, "0"));
        }
        let g = v6gen(), tries = 0;
        const draw = () => {
          B.innerHTML = `<div class="card"><p class="lab-tip">把下面这个完整地址写成<b class="y">最短</b>的形式。<br><small>规则：① 每组开头的 0 可以去掉（末尾的 0 不能去）；② 连续全 0 的组用 :: 代替，只能用一次。</small></p>
            <div class="v6full mono">${g.join(":")}</div><input class="big mono" id="v6in" placeholder="在这里写简写" autocomplete="off">
            <button class="btn" id="v6ok">检查</button><div id="v6msg"></div><p class="small" style="text-align:center"><span class="lnk" id="v6new">换一题</span>　·　连续答对：<b class="y">${+LS.getItem(streakKey) || 0}</b></p></div>`;
          $("v6new").onclick = () => { g = v6gen(); tries = 0; draw(); };
          $("v6in").onkeydown = (e) => { if (e.key === "Enter") $("v6ok").onclick(); };
          $("v6ok").onclick = () => {
            const v = $("v6in").value.trim(), ex = expand(v), ans = v6short(g); tries++;
            const msg = (ok, t) => ($("v6msg").innerHTML = `<div class="msg ${ok ? "ok" : "bad"}">${t}</div>`);
            if (!ex) return msg(false, "格式不对：只能有 0~9、A~F 和冒号，“::” 只能出现一次。");
            if (ex.join(":") !== g.join(":")) { LS.setItem(streakKey, 0); return msg(false, `展开后和原地址<b>不一样</b>了——小心别把<b>末尾的 0</b> 去掉！${tries >= 2 ? `<br>参考答案：<b class="mono y">${ans}</b>` : ""}`); }
            if (v.replace(/\s/g, "").length > ans.length) return msg(false, `意思对了，但还能<b>更短</b>！${tries >= 2 ? `<br>最短写法：<b class="mono y">${ans}</b>` : ""}`);
            LS.setItem(streakKey, (+LS.getItem(streakKey) || 0) + 1);
            msg(true, `完美！<b class="mono">${ans}</b><br><button class="btn sm" id="v6next">下一题</button>`);
            $("v6next").onclick = () => { g = v6gen(); tries = 0; draw(); };
          };
        };
        draw();
      },
    },
  };

  Reg.reviewPacks.register("ep01", {
    dictExtra: DICT_EXTRA,
    genL1: GEN_L1,
    genL2: GEN_L2,
    miniCases: MINI_CASES,
    labs,
    drawerTools: [
      {
        id: "conv", icon: "calc", label: "进制转换器",
        title: `${G.ic("calc")} 进制转换器（简洁版）`,
        mount(B) {
          B.innerHTML = `<p class="small" style="margin:0 0 8px">输入 0~255 转成二进制，再自己对照分类表。随时可用，不扣分。</p><div id="rvConvIn"></div>`;
          const api = Conv.mount(document.getElementById("rvConvIn"), { mode: "simple", value: "" });
          setTimeout(() => api.focus && api.focus(), 50);
        },
      },
      {
        id: "ip", icon: "search", label: "IP 鉴定器",
        title: `${G.ic("search")} IP 鉴定器`,
        mount(B) { mountIpCheck(B, "rvIpIn", "rvIpOut"); },
      },
    ],
    extraCards: [
      ["IPv6 是什么", "128 位，约 3.4×10³⁸ 个地址；用冒号十六进制表示（0~9 与 A~F），分成 8 组。"],
      ["IPv6 简写两条规则", "① 每组开头的 0 可以去掉，末尾的 0 不能去；② 连续全 0 的组用“::”代替，一个地址只能用一次。"],
      ["网络安全小贴士", "不要把带有 IP 地址的 ipconfig 截图、账号信息随手发到群里——真凶就是这样利用陈鹿鸣的截图栽赃的。"],
    ],
    caseWhy: {
      T1: "IP 地址每段范围是 0~255，「260」不可能出现——证人在乱补。",
      T2: "192.168.1.23 是私有地址。被告在家上网，地址出门会被路由器换成公用地址，学校服务器不可能看到它——假弹幕来自学校内部！",
      T3: "203 = 11001011，开头 110 是 C 类，网络号有 24 位（203.0.113），只覆盖一个小社区，配合追踪台锁定了陈家宽带。",
      T4: "同一网络里 IP 不能重复，否则地址冲突、直播会中断。直播一直没断，说明 192.168.1.23 只有导播电脑一台。",
    },
    finaleHtml: `<div class="card"><div class="cr-h"><span class="cr-no">终局</span><b>IPv6 锁定真凶</b></div><p style="line-height:1.7">根据每节课设定的真凶，将假账号注册记录的 128 位完整 IPv6 地址按规则简写（去每组开头的 0、连续全 0 合并为 ::、<b>末尾的 0 不能去</b>），就能在三部手机中锁定唯一真凶！</p></div>`,
  });
})();
