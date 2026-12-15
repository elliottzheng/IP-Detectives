/* ===================== 大屏音频引擎与多窗口声音互斥 ===================== */
window.createStageAudio = function ({ assetBase, bgmDir, getSettings, isPreview, isMuted, isViewer, isSoundPv }) {
  let AC, bgm = null, bgmName = null, voice = null;
  let yielded = false;
  let ducked = false;
  let lastLevel = -1;
  const tracks = new Set();

  const set = () => (getSettings && getSettings()) || { voice: "all", bgm: true, sfx: true, volVoice: 0.9, volBgm: 0.4, volSfx: 0.8 };
  const num = (v, d) => { const n = +v; return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : d; };
  const silent = () => isPreview() || isMuted() || yielded;
  const vVoice = () => (silent() ? 0 : num(set().volVoice, 0.9));
  const vBgm = () => (silent() ? 0 : num(set().volBgm, 0.4));
  const vSfx = () => (silent() ? 0 : num(set().volSfx, 0.8));
  const bgmOn = () => set().bgm !== false && num(set().volBgm, 0.4) > 0;
  const sfxOn = () => set().sfx !== false && num(set().volSfx, 0.8) > 0;
  function ac() { return AC || (AC = new (window.AudioContext || window.webkitAudioContext)()); }

  function tone(f, d, type = "square", v = 0.05) {
    if (silent() || !sfxOn()) return;
    const c = ac(), o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(v * vSfx(), c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + d);
    o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + d);
  }

  const SFX = {
    gavel: "gavel.mp3", gavel2: "gavel2.mp3", crowd: "crowd.mp3", impact: "impact.mp3",
    boom: "impact_boom.mp3", whoosh: "whoosh.mp3", applause: "applause.mp3",
    sting: "sting.mp3", suspense: "suspense_sting.mp3", glass: "glass.mp3",
    slam: "desk_slam.ogg", item: "evidence_get.ogg", wrong: "wrong.ogg",
    click: "click.ogg", glitch: "glitch.ogg", popup: "popup.ogg", knock: "wood_knock.ogg",
  };

  function fade(a, to, ms, done) {
    const tok = (a._fadeTok = (a._fadeTok || 0) + 1);
    const from = a.volume, t0 = performance.now();
    (function f() {
      if (a._fadeTok !== tok) return;
      const k = Math.min(1, (performance.now() - t0) / Math.max(1, ms));
      a.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) setTimeout(f, 30); else done && done();
    })();
  }

  function sfx(name, v = 1) {
    if (silent() || !sfxOn()) return;
    const f = SFX[name] || name + ".mp3";
    const a = new Audio(assetBase + "sfx/" + f);
    a.volume = Math.min(1, vSfx() * v);
    a.play().catch(() => {});
    if (name === "crowd") setTimeout(() => fade(a, 0, 800), 2200);
    return a;
  }

  const bgmLevel = () => vBgm() * (ducked ? 1 / 3 : 1);
  function stopTracks(except, ms) {
    tracks.forEach((t) => {
      if (t === except) return;
      tracks.delete(t);
      fade(t, 0, ms, () => { t.pause(); t.removeAttribute("src"); t.load(); });
    });
  }

  function hush() {
    tracks.forEach((t) => { t._fadeTok = (t._fadeTok || 0) + 1; t.pause(); t.removeAttribute("src"); t.load(); });
    tracks.clear(); bgm = null; bgmName = null;
  }

  function music(name) {
    if (name === bgmName && (bgm || !name)) return;
    stopTracks(null, 700);
    bgm = null; bgmName = name;
    if (!name || silent() || !bgmOn()) return;
    const a = new Audio(assetBase + bgmDir + name + ".mp3");
    a.loop = true; a.volume = 0; a.play().catch(() => {});
    tracks.add(a); fade(a, bgmLevel(), 900); bgm = a;
  }

  function refreshBgm() {
    if ((!bgmOn() || isMuted() || yielded) && bgm) { bgm = null; stopTracks(null, 300); lastLevel = -1; return; }
    if (bgmOn() && !isMuted() && !yielded && !bgm && bgmName) { const n = bgmName; bgmName = null; music(n); return; }
    if (bgm && Math.abs(bgmLevel() - lastLevel) > 0.001) fade(bgm, bgmLevel(), 300);
    lastLevel = bgmLevel();
  }

  function duck(on) {
    if (ducked === on) return;
    ducked = on; lastLevel = bgmLevel();
    if (bgm) fade(bgm, bgmLevel(), on ? 250 : 600);
  }

  function speak(id, shout) {
    stopVoice();
    const mode = set().voice;
    if (silent() || mode === "off" || (mode === "shout" && !shout) || !id) return false;
    voice = new Audio(assetBase + "voice/" + id + ".mp3?v=126");
    voice.volume = Math.min(1, vVoice());
    voice.onended = () => duck(false);
    duck(true);
    voice.play().catch(() => duck(false));
    return true;
  }

  function stopVoice() { if (voice) { voice.pause(); voice = null; duck(false); } }
  const blip = (who) => tone({ yan: 330, judge: 300, ma: 360, qian: 900, su: 860, chen: 760 }[who] || 600, 0.035);

  function restart() {
    if (yielded) return;
    if (bgm) { if (bgm.paused) bgm.play().catch(() => {}); return; }
    if (bgmName) { const n = bgmName; bgmName = null; music(n); }
  }

  function setYield(on) {
    if (yielded === on) return;
    yielded = on;
    if (on) { stopVoice(); bgm = null; stopTracks(null, 300); }
    else refreshBgm();
  }

  // 同机多窗口只让一个窗口出声
  const soundy = !isPreview() && !isViewer();
  let solo = { claim() {} };
  if (soundy && window.BroadcastChannel) {
    const me = Math.random().toString(36).slice(2), ch = new BroadcastChannel("ipc-audio");
    const isStage = !isSoundPv();
    let lastStage = 0;
    ch.onmessage = (e) => {
      const d = e.data || {};
      if (d.from === me) return;
      if (d.type === "claim" && (d.stage || !isStage)) setYield(true);
      if (d.type === "alive" && d.stage) { lastStage = Date.now(); if (!isStage) setYield(true); }
    };
    if (isStage) setInterval(() => !yielded && ch.postMessage({ type: "alive", from: me, stage: true }), 2000);
    else setInterval(() => { if (yielded && Date.now() - lastStage > 6000) setYield(false); }, 2000);
    solo = {
      claim() {
        if (isStage || Date.now() - lastStage > 6000) {
          setYield(false);
          ch.postMessage({ type: "claim", from: me, stage: isStage });
        }
      },
    };
  }

  return {
    sfx, music, hush, speak, stopVoice, blip, tone, refreshBgm, restart, setYield, ac, solo,
    get yielded() { return yielded; },
    get tracks() { return [...tracks].filter((t) => !t.paused).length; },
    get name() { return bgmName; },
    get el() { return bgm; },
    get voice() { return voice; },
  };
};
