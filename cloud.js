/* La nuvola di luce di Uriel (la stessa dell'Uriel nell'app Claude).
   Segue lo stato del palco: ascolta, pensa, parla, dorme. */
(() => {
  const cv = document.getElementById("face"), stage = document.getElementById("stage");
  if (!cv || !cv.getContext) return;
  const cx = cv.getContext("2d");
  let W = 0, H = 0, dpr = 1;
  const fit = () => { dpr = Math.min(2, window.devicePixelRatio || 1); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; };
  try { new ResizeObserver(fit).observe(cv); } catch (e) { addEventListener("resize", fit); }
  fit();
  const blobs = Array.from({ length: 11 }, (_, i) => ({ a: .13 + Math.random() * .22, b: .11 + Math.random() * .2, p: Math.random() * 6.28, q: Math.random() * 6.28, r: .2 + Math.random() * .13, h: i % 3 }));
  const motes = Array.from({ length: 40 }, () => ({ ang: Math.random() * 6.28, d: .15 + Math.random() * .3, s: .05 + Math.random() * .15, z: Math.random() * 6.28 }));
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const target = {
    idle: { spread: .12, size: 1, glow: .5, warm: 0, speed: .35 },
    sleep: { spread: .1, size: .95, glow: .3, warm: 0, speed: .25 },
    listen: { spread: .2, size: 1.12, glow: .8, warm: 0, speed: .7 },
    think: { spread: .07, size: .9, glow: .7, warm: .15, speed: 1.6 },
    speak: { spread: .16, size: 1.08, glow: .85, warm: .6, speed: .9 }
  };
  const lvl = { spread: .13, size: 1, glow: .55, warm: 0 };
  let tim = 0, last = performance.now();
  const mode = () => { const c = stage ? stage.classList : null; if (!c) return "idle";
    return c.contains("speaking") ? "speak" : c.contains("thinking") ? "think" : c.contains("listening") ? "listen" : c.contains("sleeping") ? "sleep" : "idle"; };
  const cols = [[233, 231, 255], [185, 180, 255], [160, 205, 255]];
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    const m0 = mode(), g = target[m0]; tim += dt * (reduce ? .1 : g.speed);
    for (const k of ["spread", "size", "glow", "warm"]) lvl[k] += (g[k] - lvl[k]) * Math.min(1, dt * 3);
    let pulse = 0;
    if (m0 === "speak") pulse = .5 + .5 * Math.sin(now / 170) * Math.sin(now / 410 + 1);
    if (m0 === "listen") pulse = .25 + .25 * Math.sin(now / 500);
    cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H); cx.globalCompositeOperation = "lighter";
    const m = Math.min(W, H), c = W / 2, e = H / 2;
    blobs.forEach((o, i) => {
      const x = c + Math.sin(tim * o.a * 6 + o.p) * m * lvl.spread * (1 + pulse * .3), y = e + Math.cos(tim * o.b * 6 + o.q) * m * lvl.spread * .8 * (1 + pulse * .3);
      const r = m * o.r * lvl.size * (1 + pulse * .18 * Math.sin(i + now / 300));
      let [R, G, B] = cols[o.h];
      if (lvl.warm > 0 && i % 4 === 0) { R = R + (255 - R) * lvl.warm; G = G + (154 - G) * lvl.warm; B = B + (127 - B) * lvl.warm; }
      const gr = cx.createRadialGradient(x, y, 0, x, y, r), al = .16 * lvl.glow + .05 * pulse;
      gr.addColorStop(0, `rgba(${R | 0},${G | 0},${B | 0},${al})`); gr.addColorStop(.5, `rgba(${R | 0},${G | 0},${B | 0},${al * .45})`); gr.addColorStop(1, "rgba(0,0,0,0)");
      cx.fillStyle = gr; cx.beginPath(); cx.arc(x, y, r, 0, 6.2832); cx.fill();
    });
    const core = cx.createRadialGradient(c, e, 0, c, e, m * .16 * (1 + pulse * .15));
    core.addColorStop(0, `rgba(255,255,255,${.18 + .25 * lvl.glow * .5 + pulse * .12})`); core.addColorStop(1, "rgba(0,0,0,0)");
    cx.fillStyle = core; cx.beginPath(); cx.arc(c, e, m * .2, 0, 6.2832); cx.fill();
    motes.forEach(p => { p.ang += dt * p.s * (m0 === "think" ? 3 : 1); const d = m * p.d * (1 + pulse * .15); const x = c + Math.cos(p.ang) * d, y = e + Math.sin(p.ang) * d * .8; const a = .25 + .25 * Math.sin(now / 600 + p.z); cx.fillStyle = `rgba(230,228,255,${a * lvl.glow})`; cx.beginPath(); cx.arc(x, y, 1.2, 0, 6.2832); cx.fill(); });
    cx.globalCompositeOperation = "source-over"; requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
