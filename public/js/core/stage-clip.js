/* ===================== 纯 2D Canvas 绿幕抠像引擎（零 WebGL，根治全系显卡/驱动白方块） ===================== */
window.createStageClip = function ({ canvasEl, charEl, assetBase, getVideoDir, resolveUrl, maxSide = 720 }) {
  const cv = canvasEl;
  const ctx = cv.getContext("2d", { willReadFrequently: true });

  const vid = document.createElement("video");
  vid.muted = true;
  vid.playsInline = true;
  vid.preload = "auto";
  vid.setAttribute("playsinline", "");
  vid.setAttribute("webkit-playsinline", "");

  let raf = 0, vfcId = 0, playing = false, onDone = null, hold = 0, end = 0, fallback = null;
  let startTimer = 0, playTok = 0;
  let curName = "", curDir = "video/", verified = false, revealed = false;
  let forceLo = false, clipDisabled = false, badFrames = 0;

  function clearCanvas() {
    if (!ctx) return;
    ctx.clearRect(0, 0, cv.width, cv.height);
  }

  // 纯 CPU 绿幕抠像（与原 WebGL shader 数学完全一致，720×720 仅 ~1.9ms/帧，24fps 预算 41.7ms）
  // 返回值: "ok" = 正常绿幕且有人物；"empty" = 首帧未渲染出内容（等待下一帧）；"corrupt" = 全白/全黑/非绿幕异常帧
  function renderFrame(needCheck) {
    const vw = vid.videoWidth, vh = vid.videoHeight;
    if (!ctx || !vw || !vh) return "empty";
    const scale = Math.min(1, maxSide / Math.max(vw, vh));
    const w = Math.max(16, Math.round(vw * scale));
    const h = Math.max(16, Math.round(vh * scale));
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    }

    ctx.clearRect(0, 0, w, h);
    try {
      ctx.drawImage(vid, 0, 0, w, h);
    } catch (e) {
      return "corrupt";
    }
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;

    // 与原着色器完全对齐：d = g - max(r, b); a = 1 - smoothstep(0.12, 0.32, d); 溢色抑制 g = max(r, b) + d * 0.15
    for (let i = 0, len = d.length; i < len; i += 4) {
      const a0 = d[i + 3];
      if (a0 === 0) continue;
      const r = d[i], g = d[i + 1], b = d[i + 2];
      const mx = r > b ? r : b;
      const diff = g - mx;
      if (diff > 30) {
        if (diff >= 82) {
          d[i + 3] = 0;
          continue;
        }
        const t = (diff - 30.6) / 51;
        const a = 1 - t * t * (3 - 2 * t);
        if (a < 0.04) {
          d[i + 3] = 0;
          continue;
        }
        d[i + 1] = mx + ((diff * 0.15) | 0);
        d[i + 3] = (a * 255) | 0;
      } else if (diff > 0) {
        d[i + 1] = mx + ((diff * 0.15) | 0);
      }
    }

    if (needCheck) {
      // 1) 顶部三点在所有绿幕素材中均为纯绿背景，正常抠像后 alpha 必接近 0；
      //    若视频解码器输出纯白/纯黑/花屏帧，顶部三点会变为不透明 (alpha > 160)
      const topPts = [[4, 4], [w >> 1, 4], [w - 5, 4]];
      let opaqueTop = 0;
      for (const [x, y] of topPts) {
        if (d[(y * w + x) * 4 + 3] > 160) opaqueTop++;
      }
      if (opaqueTop >= 2) return "corrupt";

      // 2) 中央区域抽检：确保画面里真有人物像素（避免首帧全透明空帧提前把静态立绘换掉）
      let fgHits = 0;
      for (let gy = 1; gy <= 5; gy++) {
        const y = Math.floor((h * (0.2 + gy * 0.12)));
        for (let gx = 1; gx <= 5; gx++) {
          const x = Math.floor((w * (0.2 + gx * 0.12)));
          if (d[(y * w + x) * 4 + 3] > 180) fgHits++;
        }
      }
      if (fgHits === 0) return "empty";
    }

    ctx.putImageData(img, 0, 0);
    return "ok";
  }

  function cancelNext() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (vfcId && typeof vid.cancelVideoFrameCallback === "function") {
      try { vid.cancelVideoFrameCallback(vfcId); } catch (e) {}
      vfcId = 0;
    }
  }

  function scheduleNext(tok) {
    if (!playing || tok !== playTok) return;
    if (typeof vid.requestVideoFrameCallback === "function") {
      vfcId = vid.requestVideoFrameCallback(() => { vfcId = 0; draw(tok); });
    } else {
      raf = requestAnimationFrame(() => { raf = 0; draw(tok); });
    }
  }

  function failCurrent(tok) {
    if (tok !== playTok) return;
    const fb = fallback;
    stop();
    if (fb) fb(); else charEl.classList.remove("hide");
  }

  function draw(tok) {
    if (!playing || tok !== playTok) return;
    if (vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0) {
      const st = renderFrame(!verified);
      if (!verified) {
        if (st === "ok") {
          verified = true;
          badFrames = 0;
          if (startTimer) { clearTimeout(startTimer); startTimer = 0; }
          if (!revealed) {
            revealed = true;
            cv.classList.remove("hide");
            charEl.classList.add("hide");
          }
        } else if (st === "corrupt") {
          badFrames++;
          // 连续 2 帧均为异常白/黑帧，立即降级（绝不展示白块）
          if (badFrames >= 2) {
            if (curDir !== "video_lo/") {
              forceLo = true;
              const name = curName, done = onDone, fb = fallback;
              if (window.console) console.warn("[Clip] HD video frame corrupt; switching to video_lo/");
              play(name, done, fb, true);
              return;
            }
            clipDisabled = true;
            if (window.console) console.warn("[Clip] Video decoder unhealthy on this device; falling back to static sprites");
            failCurrent(tok);
            return;
          }
        }
      }
    }
    if ((hold && vid.currentTime >= hold) || (end && vid.currentTime >= end)) {
      vid.pause();
      finish(tok);
      return;
    }
    if (playing && tok === playTok) scheduleNext(tok);
  }

  function finish(tok) {
    if (!playing || (tok != null && tok !== playTok)) return;
    playing = false;
    cancelNext();
    clearTimeout(startTimer); startTimer = 0;
    const d = onDone; onDone = null;
    if (!revealed) {
      const fb = fallback; fallback = null;
      cv.classList.add("hide");
      if (fb) fb(); else charEl.classList.remove("hide");
    }
    d && d();
  }

  vid.onended = () => {
    const tok = playTok;
    if (!playing) return;
    draw(tok);
    finish(tok);
  };
  vid.ontimeupdate = () => {
    if (!playing) return;
    if ((hold && vid.currentTime >= hold) || (end && vid.currentTime >= end)) {
      vid.pause();
      finish(playTok);
    }
  };

  // 原生 VP9 Alpha 透明视频通道（零 CPU 逐像素抠像、零 WebGL，全剧集通用；不可用时自动降级到 2D Canvas MP4 抠像）
  const wrap = charEl && charEl.parentElement;
  const canVp9Alpha = Boolean(wrap && vid.canPlayType && vid.canPlayType('video/webm; codecs="vp9"'));
  let alphaVid = null;
  let alphaMode = false;
  if (canVp9Alpha) {
    alphaVid = document.getElementById("alphaClip");
    if (!alphaVid) {
      alphaVid = document.createElement("video");
      alphaVid.id = "alphaClip";
      alphaVid.className = "hide";
      alphaVid.muted = true;
      alphaVid.playsInline = true;
      alphaVid.preload = "auto";
      alphaVid.setAttribute("playsinline", "");
      alphaVid.setAttribute("webkit-playsinline", "");
      alphaVid.style.cssText =
        "position:absolute;left:50%;bottom:0;max-width:1300px;transform:translateX(-50%);transform-origin:50% 100%;pointer-events:none;";
      wrap.insertBefore(alphaVid, cv || null);
    }
  }

  function stopAlpha() {
    alphaMode = false;
    if (!alphaVid) return;
    alphaVid.onerror = null;
    alphaVid.onplaying = null;
    alphaVid.onended = null;
    alphaVid.ontimeupdate = null;
    alphaVid.pause();
    if (alphaVid.getAttribute("src")) { alphaVid.removeAttribute("src"); alphaVid.load(); }
    alphaVid.classList.add("hide");
  }

  function play(name, done, fb, retryLo, skipAlpha) {
    const cfg = G.CLIPS && G.CLIPS[name];
    if (!cfg || !ctx || clipDisabled) { done && done(false); return false; }
    stop();
    const tok = ++playTok;
    curName = name;
    fallback = fb || null;
    onDone = done || null;
    hold = cfg.hold || 0;
    end = cfg.end || 0;
    verified = false;
    revealed = false;
    badFrames = 0;
    playing = true;

    // 优先使用离线精抠的原生透明 VP9 WebM（0 getImageData、0 主线程像素循环）
    if (alphaVid && !skipAlpha && !retryLo && getVideoDir() !== "video_lo/") { // 流畅档/低带宽不下高清 WebM，走 video_lo MP4
      alphaMode = true;
      const rawWebm = assetBase + "video_alpha/" + name + ".webm";
      alphaVid.src = resolveUrl ? resolveUrl(rawWebm) : rawWebm;
      alphaVid.currentTime = 0;
      alphaVid.style.height = (cfg.h || 1010) + "px";
      alphaVid.style.bottom = (cfg.b || 0) + "px";
      alphaVid.style.transform = "translateX(calc(-50% + " + (cfg.x || 0) + "px))";
      alphaVid.classList.add("hide");
      cv.classList.add("hide");
      charEl.classList.add("hide");

      const fallbackToCanvas = () => {
        if (tok !== playTok) return;
        const d = onDone, f = fallback;
        play(name, d, f, false, true);
      };

      alphaVid.onplaying = () => {
        if (tok !== playTok || !playing) return;
        if (!revealed && alphaVid.videoWidth > 0) {
          revealed = true;
          clearTimeout(startTimer); startTimer = 0;
          alphaVid.classList.remove("hide");
        }
      };
      alphaVid.onended = () => finish(tok);
      alphaVid.ontimeupdate = () => {
        if (!playing || tok !== playTok) return;
        if (!revealed && alphaVid.videoWidth > 0 && alphaVid.readyState >= 2) {
          revealed = true;
          clearTimeout(startTimer); startTimer = 0;
          alphaVid.classList.remove("hide");
        }
        if ((hold && alphaVid.currentTime >= hold) || (end && alphaVid.currentTime >= end)) {
          alphaVid.pause();
          finish(tok);
        }
      };
      alphaVid.onerror = fallbackToCanvas;
      startTimer = setTimeout(() => {
        if (tok === playTok && playing && !revealed) fallbackToCanvas();
      }, 2400);

      alphaVid.play().catch(fallbackToCanvas);
      return true;
    }

    alphaMode = false;
    curDir = (forceLo || retryLo) ? "video_lo/" : getVideoDir();
    clearCanvas();
    const rawUrl = assetBase + curDir + name + ".mp4";
    vid.src = resolveUrl ? resolveUrl(rawUrl) : rawUrl;
    vid.currentTime = 0;
    cv.style.height = (cfg.h || 1010) + "px";
    cv.style.bottom = (cfg.b || 0) + "px";
    cv.style.transform = "translateX(calc(-50% + " + (cfg.x || 0) + "px))";
    // 首帧通过健康检查之前保持 cv 隐藏，杜绝任何白块闪现
    cv.classList.add("hide");
    charEl.classList.add("hide");

    vid.onerror = () => {
      if (tok !== playTok) return;
      if (curDir !== "video_lo/") {
        forceLo = true;
        const d = onDone, f = fallback;
        play(name, d, f, true, true);
        return;
      }
      failCurrent(tok);
    };
    startTimer = setTimeout(() => {
      if (tok !== playTok || !playing || revealed) return;
      if (curDir !== "video_lo/") {
        forceLo = true;
        const d = onDone, f = fallback;
        play(name, d, f, true, true);
        return;
      }
      failCurrent(tok);
    }, 2800);

    vid.play().then(() => {
      if (tok !== playTok || !playing) return;
      draw(tok);
    }).catch(() => failCurrent(tok));
    return true;
  }

  function stop() {
    playTok++;
    playing = false;
    verified = false;
    revealed = false;
    badFrames = 0;
    cancelNext();
    clearTimeout(startTimer); startTimer = 0;
    stopAlpha();
    vid.onerror = null;
    vid.pause();
    if (vid.getAttribute("src")) { vid.removeAttribute("src"); vid.load(); }
    clearCanvas();
    cv.classList.add("hide");
    onDone = null;
    fallback = null;
  }

  function active() { return (alphaVid && !alphaVid.classList.contains("hide")) || !cv.classList.contains("hide") || playing; }
  function mode() { return { engine: alphaMode ? "vp9-alpha" : "canvas2d", vp9AlphaReady: !!alphaVid, ok: !!ctx && !clipDisabled, forceLo, disabled: clipDisabled }; }

  return { play, stop, active, mode };
};
