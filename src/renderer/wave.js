'use strict';
// Music-reactive homepage background per final concept image:
// circular spectrum ring (hero) + aurora ribbons left->right + black ocean
// waves with neon rims on all four edges. Driven by a real AnalyserNode;
// falls back to a gentle idle animation when music is paused/blocked.
(function () {
  const canvas = document.getElementById('wave-canvas');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, raf = 0, t = 0, lastFrame = 0;
  let analyser = null, freq = null, level = 0, bass = 0;
  let intensity = 1, shakeOn = true, running = false;
  const stars = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.4 + 0.3, p: Math.random() * 6.28 }));

  function resize() {
    const dpr = Math.min(1.25, window.devicePixelRatio || 1);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);

  function sample() {
    if (analyser && freq) {
      analyser.getByteFrequencyData(freq);
      let sum = 0, b = 0;
      for (let i = 0; i < freq.length; i++) { sum += freq[i]; if (i < 12) b += freq[i]; }
      const target = sum / freq.length / 255;
      level += (target - level) * 0.25;
      bass += (b / 12 / 255 - bass) * 0.35;
    } else {
      level += ((0.16 + 0.08 * Math.sin(t * 0.7)) - level) * 0.03;
      bass += ((0.2 + 0.12 * Math.sin(t * 1.3)) - bass) * 0.03;
    }
  }
  const bin = i => freq ? freq[Math.min(freq.length - 1, Math.floor(i))] / 255 : 0.25 + 0.2 * Math.sin(t * 2 + i * 0.35);

  function aurora() {
    const bands = [
      { y: 0.52, amp: 46, hue: [168, 85, 247], w: 90, sp: 0.55 },
      { y: 0.56, amp: 60, hue: [236, 72, 153], w: 70, sp: 0.75 },
      { y: 0.60, amp: 38, hue: [34, 211, 238], w: 46, sp: 0.95 },
      { y: 0.47, amp: 30, hue: [99, 102, 241], w: 60, sp: 0.4 },
    ];
    for (const b of bands) {
      const grad = ctx.createLinearGradient(0, H * b.y - b.w, 0, H * b.y + b.w);
      const a = 0.10 + level * 0.35 * intensity;
      grad.addColorStop(0, `rgba(${b.hue},0)`);
      grad.addColorStop(0.5, `rgba(${b.hue},${a})`);
      grad.addColorStop(1, `rgba(${b.hue},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 14) {
        const p = x / W;
        const env = Math.sin(p * Math.PI);
        const y = H * b.y + Math.sin(p * 6.5 - t * b.sp * 2 + b.y * 20) * b.amp * env * (0.5 + bass * 1.3 * intensity)
          + Math.sin(p * 13 - t * b.sp * 3.4) * 12 * env;
        x === 0 ? ctx.moveTo(x, y - b.w / 2) : ctx.lineTo(x, y - b.w / 2);
      }
      for (let x = W; x >= 0; x -= 14) {
        const p = x / W, env = Math.sin(p * Math.PI);
        const y = H * b.y + Math.sin(p * 6.5 - t * b.sp * 2 + b.y * 20) * b.amp * env * (0.5 + bass * 1.3 * intensity)
          + Math.sin(p * 13 - t * b.sp * 3.4) * 12 * env;
        ctx.lineTo(x, y + b.w / 2);
      }
      ctx.closePath(); ctx.fill();
      // bright crest line
      ctx.strokeStyle = `rgba(${b.hue},${0.25 + level * 0.6})`;
      ctx.lineWidth = 1.6; ctx.beginPath();
      for (let x = 0; x <= W; x += 10) {
        const p = x / W, env = Math.sin(p * Math.PI);
        const y = H * b.y + Math.sin(p * 6.5 - t * b.sp * 2 + b.y * 20) * b.amp * env * (0.5 + bass * 1.3 * intensity)
          + Math.sin(p * 13 - t * b.sp * 3.4) * 12 * env;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  function edgeWaves() {
    // black ocean layers along bottom + sides with neon rims
    const layers = [
      { base: 0.985, amp: 54, col: 'rgba(10,6,24,0.92)', rim: [168, 85, 247], sp: 0.6, ph: 0 },
      { base: 1.0, amp: 76, col: 'rgba(5,3,14,0.96)', rim: [34, 211, 238], sp: 0.85, ph: 2.1 },
      { base: 1.015, amp: 44, col: 'rgba(2,2,8,1)', rim: [236, 72, 153], sp: 1.15, ph: 4.2 },
    ];
    for (const L of layers) {
      const crest = x => {
        const p = x / W;
        const corner = Math.pow(Math.abs(p - 0.5) * 2, 2.2); // taller at corners
        return H * L.base - (14 + corner * L.amp * (0.6 + bass * 1.5 * intensity)
          + Math.sin(p * 7 - t * L.sp * 2 + L.ph) * 16 * (0.4 + level)
          + Math.sin(p * 15 - t * L.sp * 3.1 + L.ph) * 7);
      };
      ctx.fillStyle = L.col; ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 12) ctx.lineTo(x, crest(x));
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = `rgba(${L.rim},${0.35 + level * 0.55})`; ctx.lineWidth = 2;
      ctx.shadowColor = `rgba(${L.rim},0.9)`; ctx.shadowBlur = 12 + bass * 22;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 12) { const y = crest(x); x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y); }
      ctx.stroke(); ctx.shadowBlur = 0;
    }
    // side + top rims (thin flowing lines)
    for (const side of [0, 1]) {
      for (let k = 0; k < 3; k++) {
        const hue = [[168, 85, 247], [34, 211, 238], [236, 72, 153]][k];
        ctx.strokeStyle = `rgba(${hue},${0.16 + level * 0.4})`; ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let y = 0; y <= H; y += 14) {
          const p = y / H;
          const off = 8 + k * 16 + Math.sin(p * 6 - t * (0.8 + k * 0.3) + k * 2) * (16 + bass * 34 * intensity) * Math.sin(p * Math.PI);
          const x = side ? W - off : off;
          y === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    ctx.strokeStyle = `rgba(168,85,247,${0.14 + level * 0.35})`; ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 14) {
      const p = x / W;
      const y = 6 + Math.sin(p * 6 - t * 1.4) * (10 + bass * 22 * intensity) * Math.sin(p * Math.PI);
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  function ring() {
    const cx = W / 2, cy = H * 0.46;
    const R = Math.min(W, H) * 0.335;
    const bars = 140;
    for (let i = 0; i < bars; i++) {
      const ang = (i / bars) * Math.PI * 2 - Math.PI / 2;
      const v = bin(Math.pow(i / bars, 1.4) * 190 + 2);
      const len = 10 + v * 120 * intensity + bass * 26;
      const hue = 185 + (i / bars) * 150; // cyan -> purple -> pink
      ctx.strokeStyle = `hsla(${hue},95%,${58 + v * 22}%,${0.55 + v * 0.45})`;
      ctx.lineWidth = 2.4;
      ctx.shadowColor = `hsla(${hue},95%,65%,0.9)`;
      ctx.shadowBlur = 3 + v * 8;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * R, cy + Math.sin(ang) * R);
      ctx.lineTo(cx + Math.cos(ang) * (R + len), cy + Math.sin(ang) * (R + len));
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    // inner glow disc
    const g = ctx.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 1.05);
    g.addColorStop(0, `rgba(88,28,135,${0.10 + level * 0.16})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, R * 1.05, 0, 6.29); ctx.fill();
  }

  function frame(now) {
    if (!running) return;
    // Cap at ~30fps: full-rate canvas + shadowBlur starves tab switching
    // and sidebar animation on low-end / software-rendered machines.
    if (now && now - lastFrame < 33) { raf = requestAnimationFrame(frame); return; }
    lastFrame = now || performance.now();
    t += 0.033;
    sample();
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#030308'; ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (shakeOn && bass > 0.72) {
      const s = (bass - 0.72) * 14 * intensity;
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }
    for (const s of stars) {
      ctx.fillStyle = `rgba(200,190,255,${0.25 + 0.5 * Math.abs(Math.sin(t * 1.5 + s.p))})`;
      ctx.beginPath(); ctx.arc(s.x * W, s.y * H, s.r, 0, 6.29); ctx.fill();
    }
    aurora();
    edgeWaves();
    ring();
    ctx.restore();
    raf = requestAnimationFrame(frame);
  }

  window.AhyooWave = {
    start() { if (!running) { running = true; resize(); frame(); } },
    stop() { running = false; cancelAnimationFrame(raf); },
    setAnalyser(a) { analyser = a; freq = a ? new Uint8Array(a.frequencyBinCount) : null; },
    setOptions(o) { if (o.intensity != null) intensity = o.intensity; if (o.shake != null) shakeOn = o.shake; },
    level: () => level,
  };
})();
