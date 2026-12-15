/* 零依赖本地离线 QR Code（ISO/IEC 18004 Byte Mode, ECL L, Version 1~6, 最多 134 字节） */
window.QR = (function () {
  const EXP = new Uint8Array(512), LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);
  function rsGen(deg) {
    let g = [1];
    for (let i = 0; i < deg; i++) {
      const ng = new Array(g.length + 1).fill(0);
      for (let j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= mul(g[j], EXP[i]); }
      g = ng;
    }
    return g;
  }
  function rsEnc(data, ecLen) {
    const gen = rsGen(ecLen), out = data.concat(new Array(ecLen).fill(0));
    for (let i = 0; i < data.length; i++) {
      const coef = out[i];
      if (!coef) continue;
      for (let j = 1; j < gen.length; j++) out[i + j] ^= mul(gen[j], coef);
    }
    return out.slice(data.length);
  }
  // Version 1~6, ECL L: [totalDataBytes, ecBytesPerBlock, blocks, alignPositions]
  const VER = [
    null,
    [19, 7, 1, []],
    [34, 10, 1, [6, 18]],
    [55, 15, 1, [6, 22]],
    [80, 20, 1, [6, 26]],
    [108, 26, 1, [6, 30]],
    [136, 18, 2, [6, 34]],
  ];
  // 预计算 ECL=L (01) + mask 0..7 的 15-bit format info（已异或 0x5412）
  const FMT_L = [0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976];
  const MASKS = [
    (r, c) => (r + c) % 2 === 0,
    (r, c) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];
  function utf8(s) { return Array.from(new TextEncoder().encode(String(s || ""))); }
  function encode(text) {
    const bytes = utf8(text);
    let v = 1;
    while (v < VER.length && bytes.length + 2 > VER[v][0]) v++;
    if (v >= VER.length) return null;
    const [dataCap, ecPer, blocks, aligns] = VER[v];
    // Bit stream: 0100 (byte mode) + 8-bit length + data + terminator + pad
    const bits = [];
    const push = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
    push(4, 4); push(bytes.length, 8);
    bytes.forEach((b) => push(b, 8));
    for (let i = 0; i < 4 && bits.length < dataCap * 8; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    const dc = [];
    for (let i = 0; i < bits.length; i += 8) { let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; dc.push(b); }
    for (let i = 0; dc.length < dataCap; i++) dc.push(i % 2 ? 0x11 : 0xec);
    const blkSize = dataCap / blocks, dBlks = [], eBlks = [];
    for (let i = 0; i < blocks; i++) { const d = dc.slice(i * blkSize, (i + 1) * blkSize); dBlks.push(d); eBlks.push(rsEnc(d, ecPer)); }
    const code = [];
    for (let i = 0; i < blkSize; i++) for (let b = 0; b < blocks; b++) code.push(dBlks[b][i]);
    for (let i = 0; i < ecPer; i++) for (let b = 0; b < blocks; b++) code.push(eBlks[b][i]);
    const size = v * 4 + 17;
    const mat = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const func = Array.from({ length: size }, () => new Uint8Array(size));
    const setF = (r, c, val) => { if (r >= 0 && r < size && c >= 0 && c < size) { mat[r][c] = val; func[r][c] = 1; } };
    const finder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark = inside && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setF(r0 + r, c0 + c, dark ? 1 : 0);
      }
    };
    finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
    for (let i = 8; i < size - 8; i++) { setF(6, i, i % 2 ? 0 : 1); setF(i, 6, i % 2 ? 0 : 1); }
    for (const r of aligns) for (const c of aligns) {
      if (func[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) for (let dc2 = -2; dc2 <= 2; dc2++)
        setF(r + dr, c + dc2, Math.max(Math.abs(dr), Math.abs(dc2)) !== 1 ? 1 : 0);
    }
    // Format placeholders + dark module
    for (let i = 0; i < 9; i++) { if (!func[8][i]) setF(8, i, 0); if (!func[i][8]) setF(i, 8, 0); }
    for (let i = 0; i < 8; i++) { setF(8, size - 1 - i, 0); setF(size - 1 - i, 8, 0); }
    setF(size - 8, 8, 1);
    // Data placement
    let bi = 0;
    const totalBits = code.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      const up = ((right + 1) & 2) === 0;
      for (let step = 0; step < size; step++) {
        const r = up ? size - 1 - step : step;
        for (let k = 0; k < 2; k++) {
          const c = right - k;
          if (func[r][c]) continue;
          const bit = bi < totalBits ? (code[bi >> 3] >> (7 - (bi & 7))) & 1 : 0;
          bi++; mat[r][c] = bit;
        }
      }
    }
    const applyFormat = (g, m) => {
      const f = FMT_L[m];
      const pos1 = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
      for (let i = 0; i < 15; i++) {
        const bit = (f >> (14 - i)) & 1;
        g[pos1[i][0]][pos1[i][1]] = bit;
        if (i < 7) g[size - 1 - i][8] = bit;
        else g[8][size - 15 + i] = bit;
      }
    };
    const penalty = (g) => {
      let sc = 0;
      for (let r = 0; r < size; r++) {
        let run = 1;
        for (let c = 1; c < size; c++) { if (g[r][c] === g[r][c - 1]) run++; else { if (run >= 5) sc += run - 2; run = 1; } }
        if (run >= 5) sc += run - 2;
      }
      for (let c = 0; c < size; c++) {
        let run = 1;
        for (let r = 1; r < size; r++) { if (g[r][c] === g[r - 1][c]) run++; else { if (run >= 5) sc += run - 2; run = 1; } }
        if (run >= 5) sc += run - 2;
      }
      for (let r = 0; r < size - 1; r++) for (let c = 0; c < size - 1; c++) {
        const s = g[r][c] + g[r][c + 1] + g[r + 1][c] + g[r + 1][c + 1];
        if (s === 0 || s === 4) sc += 3;
      }
      return sc;
    };
    let best = null, bestPen = 1e9;
    for (let m = 0; m < 8; m++) {
      const g = mat.map((row, r) => row.map((val, c) => (func[r][c] ? val : val ^ (MASKS[m](r, c) ? 1 : 0))));
      applyFormat(g, m);
      const p = penalty(g);
      if (p < bestPen) { bestPen = p; best = g; }
    }
    return best;
  }
  function svg(text, px = 180) {
    const g = encode(text);
    if (!g) return "";
    const n = g.length, pad = 2, vb = n + pad * 2;
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (g[r][c]) d += `M${c + pad},${r + pad}h1v1h-1z`;
    return `<svg class="qr-svg" width="${px}" height="${px}" viewBox="0 0 ${vb} ${vb}" shape-rendering="crispEdges"><rect width="${vb}" height="${vb}" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
  }
  return { encode, svg };
})();
