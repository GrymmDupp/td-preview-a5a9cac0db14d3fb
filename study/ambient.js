// The study's living ambience: dust in the moonbeam, weather on the glass, the raven, and a soundscape.
// Every sound here is SYNTHESIZED in the browser with the Web Audio API (noise, filters, envelopes): no recordings,
// so there is nothing to license. Sound stays off until the traveler turns it on. Motion honors prefers-reduced-motion
// and the app's own Reduce motion switch, and everything pauses while the page is hidden.
export const reduced = () => document.documentElement.classList.contains('rm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
try { if (localStorage.getItem('td-rm') === '1') document.documentElement.classList.add('rm'); } catch { /* ignore */ }

/* ---------------------------------------------------------------- dust motes (one canvas over the stage) */
let dust = null;
export function startDust(canvas) {
  const ctx = canvas.getContext('2d'); let W = 0, H = 0, raf = 0, beam = null;
  const N = matchMedia('(max-width: 700px)').matches ? 46 : 80;
  const motes = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7, vx: (Math.random() - 0.5) * 0.00006, vy: (Math.random() - 0.3) * 0.00005, ph: Math.random() * 6.28 }));
  const size = () => { const r = canvas.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); W = r.width; H = r.height; canvas.width = W * d; canvas.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
  addEventListener('resize', size); size();
  // beam: polygon in viewport px (from the window down into the room), or null for a sparse even drift
  const inBeam = (x, y) => { if (!beam) return 0.35; const [a, b, c, d] = beam; const t = Math.max(0, Math.min(1, (y - a[1]) / ((d[1] - a[1]) || 1))); const l = a[0] + (d[0] - a[0]) * t, r = b[0] + (c[0] - b[0]) * t; return x > l && x < r ? 1 : 0.12; };
  let last = performance.now();
  const tick = (now) => {
    raf = requestAnimationFrame(tick); const dt = Math.min(50, now - last); last = now;
    ctx.clearRect(0, 0, W, H);
    if (beam) { const [a, b, c, d] = beam; const g = ctx.createLinearGradient(0, a[1], 0, d[1]); g.addColorStop(0, 'rgba(190,205,255,.10)'); g.addColorStop(1, 'rgba(190,205,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill(); }
    for (const m of motes) {
      m.ph += dt * 0.0006; m.x += (m.vx + Math.sin(m.ph) * 0.00002) * dt; m.y += (m.vy + Math.cos(m.ph * 0.7) * 0.000015) * dt;
      if (m.x < -0.02) m.x = 1.02; if (m.x > 1.02) m.x = -0.02; if (m.y < -0.02) m.y = 1.02; if (m.y > 1.02) m.y = -0.02;
      const px = m.x * W, py = m.y * H, lit = inBeam(px, py), tw = 0.55 + 0.45 * Math.sin(m.ph * 3);
      const a = 0.5 * lit * tw * m.z; if (a < 0.02) continue;
      ctx.fillStyle = `rgba(255,240,215,${a.toFixed(3)})`; ctx.beginPath(); ctx.arc(px, py, 0.6 + m.z * 1.3, 0, 6.283); ctx.fill();
    }
  };
  const run = () => { if (!raf && !reduced() && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; ctx.clearRect(0, 0, W, H); };
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : run()));
  dust = { setBeam: (b) => { beam = b; }, run, stop, size };
  run(); return dust;
}

/* ---------------------------------------------------------------- weather at the window */
// Real local weather only when location was already granted to the app (never prompts), else the season.
const WX = 'td-wx-study';
export async function weather() {
  let pick = 'auto'; try { pick = localStorage.getItem('td-study-wx') || 'auto'; } catch { /* */ }
  if (pick !== 'auto') return { kind: pick, src: 'chosen' };
  try {
    const c = JSON.parse(localStorage.getItem(WX) || 'null');
    if (c && Date.now() - c.t < 30 * 60e3) return c;
    if (navigator.permissions?.query && navigator.geolocation) {
      const st = await navigator.permissions.query({ name: 'geolocation' });
      if (st.state === 'granted') {
        const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { maximumAge: 30 * 60e3, timeout: 6000, enableHighAccuracy: false }));
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${pos.coords.latitude.toFixed(2)}&longitude=${pos.coords.longitude.toFixed(2)}&current=weather_code,wind_speed_10m`);
        if (r.ok) { const cur = (await r.json()).current || {}, w = cur.weather_code;
          const kind = [71, 73, 75, 77, 85, 86].includes(w) ? 'snow' : [45, 48].includes(w) ? 'fog' : [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(w) ? 'rain' : 'clear';
          const out = { t: Date.now(), kind, storm: [95, 96, 99].includes(w), wind: (cur.wind_speed_10m || 0) > 25, src: 'local' }; localStorage.setItem(WX, JSON.stringify(out)); return out; }
      }
    }
  } catch { /* fall back to the season */ }
  const m = new Date().getMonth();
  return { kind: m === 11 || m <= 1 ? 'snow' : m === 9 || m === 10 ? 'fog' : m >= 2 && m <= 4 ? 'rain' : 'clear', src: 'season' };
}
// A small canvas that draws rain streaks or snowflakes; mount it inside the window's glass area.
export function weatherCanvas(el, kind) {
  el.innerHTML = ''; if (kind === 'clear') return null;
  if (kind === 'fog') { el.innerHTML = '<i class="fog a"></i><i class="fog b"></i>'; return null; }
  const cv = document.createElement('canvas'); el.appendChild(cv); const ctx = cv.getContext('2d');
  let W = 0, H = 0, raf = 0; const size = () => { const r = el.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); cv.width = W; cv.height = H; };
  const P = Array.from({ length: kind === 'snow' ? 70 : 90 }, () => ({ x: Math.random(), y: Math.random(), v: 0.4 + Math.random() * 0.6, s: Math.random() }));
  const beads = Array.from({ length: kind === 'rain' ? 10 : 0 }, () => ({ x: Math.random(), y: Math.random() * 0.6, v: 0.00002 + Math.random() * 0.00006 }));
  let last = performance.now();
  const tick = (now) => {
    raf = requestAnimationFrame(tick); const dt = Math.min(50, now - last); last = now; if (!W) size();
    ctx.clearRect(0, 0, W, H);
    if (kind === 'rain') {
      ctx.strokeStyle = 'rgba(200,215,240,.32)'; ctx.lineWidth = 1; ctx.beginPath();
      for (const p of P) { p.y += p.v * dt * 0.0016; p.x -= dt * 0.00012; if (p.y > 1) { p.y = -0.1; p.x = Math.random() * 1.1; } const x = p.x * W, y = p.y * H; ctx.moveTo(x, y); ctx.lineTo(x - 2, y + 10 + p.s * 10); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(220,230,255,.35)';
      for (const b of beads) { b.y += b.v * dt; if (b.y > 1) { b.y = 0; b.x = Math.random(); } ctx.beginPath(); ctx.ellipse(b.x * W, b.y * H, 1.6, 2.4, 0, 0, 6.283); ctx.fill(); }
    } else {
      ctx.fillStyle = 'rgba(240,244,255,.8)';
      for (const p of P) { p.y += p.v * dt * 0.00012; p.x += Math.sin(now * 0.001 + p.s * 9) * 0.0002; if (p.y > 1) { p.y = -0.05; p.x = Math.random(); } ctx.globalAlpha = 0.35 + p.s * 0.55; ctx.beginPath(); ctx.arc(p.x * W, p.y * H, 0.8 + p.s * 1.8, 0, 6.283); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
  };
  const run = () => { if (!raf && !reduced() && !document.hidden) { size(); last = performance.now(); raf = requestAnimationFrame(tick); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else run(); });
  addEventListener('resize', size); run();
  if (reduced()) { size(); tick(performance.now()); cancelAnimationFrame(raf); raf = 0; }
  return { stop: () => { cancelAnimationFrame(raf); raf = 0; } };
}

/* ---------------------------------------------------------------- the raven (SVG, idles on its own) */
export function ravenSvg() {
  return `<svg viewBox="0 0 120 130" aria-hidden="true" xmlns="http://www.w3.org/2000/svg"><defs>
  <linearGradient id="rvb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a2d3a"/><stop offset=".45" stop-color="#0b0b10"/><stop offset="1" stop-color="#050507"/></linearGradient>
  <linearGradient id="rvs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#4a4f78" stop-opacity="0"/><stop offset=".5" stop-color="#5a6aa0" stop-opacity=".45"/><stop offset="1" stop-color="#4a4f78" stop-opacity="0"/></linearGradient></defs>
  <g class="rv-perch"><path d="M8 118h104" stroke="#2a1a10" stroke-width="7" stroke-linecap="round"/><path d="M60 118v12" stroke="#2a1a10" stroke-width="6"/></g>
  <g class="rv-all">
   <path class="rv-tail" d="M40 96l-26 22 8 2 24-16z" fill="#08080b"/>
   <path class="rv-body" d="M38 100c-6-22 2-44 22-52 16-6 30 2 32 16 2 16-8 34-26 40-10 3-22 2-28-4z" fill="url(#rvb)"/>
   <path class="rv-wing" d="M44 70c10-10 30-12 40 0 6 8 2 22-10 30-12 8-30 8-36 0z" fill="#0d0e14" stroke="url(#rvs)" stroke-width="2"/>
   <path d="M52 74c8-2 18 0 26 6M50 82c8-2 18 0 24 6" stroke="#23263a" stroke-width="1.4" fill="none"/>
   <g class="rv-legs"><path d="M58 104v14M68 104v14" stroke="#1a1a1a" stroke-width="2.4"/><path d="M54 118h8M64 118h8" stroke="#1a1a1a" stroke-width="2.4" stroke-linecap="round"/></g>
   <g class="rv-head"><path d="M74 50c0-14 10-22 22-20 8 2 12 8 12 14l12 6-12 3c-2 8-10 12-20 10-8-1-14-6-14-13z" fill="url(#rvb)"/>
    <path d="M106 44l14 6-14 3z" fill="#16161c"/><path d="M98 32c4 2 8 6 8 12" stroke="url(#rvs)" stroke-width="2" fill="none"/>
    <g class="rv-eye"><circle cx="96" cy="42" r="2.6" fill="#0a0a0a"/><circle cx="96.8" cy="41.2" r=".9" fill="#d8dcff"/></g>
    <path class="rv-lid" d="M93 42h6" stroke="#15161d" stroke-width="5.4" stroke-linecap="round" opacity="0"/></g>
  </g></svg>`;
}
export function animateRaven(el, sfx) {
  if (!el || el.dataset.live) return; el.dataset.live = '1';
  const act = (cls, ms) => { el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); };
  const loop = () => {
    if (!el.isConnected) return;
    if (!document.hidden && !reduced()) {
      const r = Math.random();
      if (r < 0.35) act('rv-tilt', 1400); else if (r < 0.6) act('rv-blink', 260); else if (r < 0.75) act('rv-shuffle', 900); else if (r < 0.85) act('rv-look', 1800);
      else if (r < 0.9 && sfx) { act('rv-caw', 700); sfx.caw(); }
    }
    setTimeout(loop, 1800 + Math.random() * 3800);
  };
  setTimeout(loop, 1200);
  el.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); act('rv-hop', 700); setTimeout(() => act('rv-tilt', 1400), 500); if (sfx) sfx.caw(); });
}

/* ---------------------------------------------------------------- soundscape (Web Audio, synthesized) */
let A = null;
export const sound = {
  on: false,
  mix: Object.assign({ fire: 0.6, rain: 0.5, wind: 0.35, clock: 0.35, thunder: 1 }, (() => { try { return JSON.parse(localStorage.getItem('td-study-mix') || '{}'); } catch { return {}; } })()),
  near: { fire: 0.4, clock: 0.4 },
  wx: 'clear',
  async start() {
    if (!A) A = build(); if (A.ctx.state !== 'running') await A.ctx.resume();
    this.on = true; this.apply();
  },
  stop() { this.on = false; if (A) this.apply(); },
  setMix(k, v) { this.mix[k] = v; try { localStorage.setItem('td-study-mix', JSON.stringify(this.mix)); } catch { /* */ } if (A) this.apply(); },
  setNear(n) { this.near = Object.assign({ fire: 0.4, clock: 0.4 }, n); if (A) this.apply(); },
  setWeather(k) { this.wx = k; if (A) this.apply(); },
  apply() {
    const t = A.ctx.currentTime, on = this.on ? 1 : 0, m = this.mix, w = this.wx;
    A.master.gain.setTargetAtTime(on * 0.9, t, 0.4);
    A.fire.gain.setTargetAtTime(m.fire * this.near.fire * 0.55, t, 0.6);
    A.rain.gain.setTargetAtTime((w === 'rain' ? 1 : w === 'snow' ? 0 : 0.08) * m.rain * 0.22, t, 1);
    A.wind.gain.setTargetAtTime((w === 'snow' || w === 'fog' ? 1 : 0.45) * m.wind * 0.16, t, 1);
    A.clockLvl = m.clock * this.near.clock;
    A.thunderOk = w === 'rain' && m.thunder > 0;
  },
  step() { if (!A || !this.on) return; footstep(); },
  creak() { if (!A || !this.on) return; creak(); },
  caw() { if (!A || !this.on) return; caw(); },
  chime() { if (!A || !this.on) return; chime(); },
  duck(v) { if (A) A.bed.gain.setTargetAtTime(v, A.ctx.currentTime, 0.5); },
  get ctx() { return A && A.ctx; },
};
function noiseBuf(ctx, sec, brown) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w; }
  return b;
}
function loopSrc(ctx, buf) { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; }
function build() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
  const bed = ctx.createGain(); bed.gain.value = 1; bed.connect(master);
  const white = noiseBuf(ctx, 3), brown = noiseBuf(ctx, 4, true);
  // fire: brown-noise roar + random crackles
  const fire = ctx.createGain(); fire.gain.value = 0; fire.connect(bed);
  const roar = loopSrc(ctx, brown), rlp = ctx.createBiquadFilter(); rlp.type = 'lowpass'; rlp.frequency.value = 520; roar.connect(rlp); rlp.connect(fire);
  const crackle = () => { const n = ctx.createBufferSource(); n.buffer = white; const g = ctx.createGain(), hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 1800 + Math.random() * 3500; hp.Q.value = 1.4;
    const t = ctx.currentTime, a = 0.25 + Math.random() * 0.7; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.02 + Math.random() * 0.06);
    n.connect(hp); hp.connect(g); g.connect(fire); n.start(t, Math.random() * 2); n.stop(t + 0.12); setTimeout(crackle, 40 + Math.random() * (Math.random() < 0.2 ? 900 : 260)); };
  crackle();
  // rain: band-limited noise
  const rain = ctx.createGain(); rain.gain.value = 0; rain.connect(bed);
  const rs = loopSrc(ctx, white), rbp = ctx.createBiquadFilter(); rbp.type = 'bandpass'; rbp.frequency.value = 2400; rbp.Q.value = 0.5; const rlp2 = ctx.createBiquadFilter(); rlp2.type = 'lowpass'; rlp2.frequency.value = 6000; rs.connect(rbp); rbp.connect(rlp2); rlp2.connect(rain);
  // wind: noise through a slowly wandering bandpass
  const wind = ctx.createGain(); wind.gain.value = 0; wind.connect(bed);
  const ws = loopSrc(ctx, brown), wbp = ctx.createBiquadFilter(); wbp.type = 'bandpass'; wbp.Q.value = 3; wbp.frequency.value = 420; ws.connect(wbp); wbp.connect(wind);
  const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 260; lfo.connect(lg); lg.connect(wbp.frequency); lfo.start();
  const S = { ctx, master, bed, fire, rain, wind, white, brown, clockLvl: 0.14, thunderOk: false };
  // clock: tick-tock every second
  let tock = false;
  setInterval(() => { if (!sound.on || S.clockLvl <= 0.01 || document.hidden) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.type = 'triangle'; o.frequency.value = tock ? 1650 : 2100; tock = !tock;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18 * S.clockLvl, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); o.connect(g); g.connect(bed); o.start(t); o.stop(t + 0.06); }, 1000);
  // thunder: rare, only while it rains
  const thunder = () => { if (sound.on && S.thunderOk && !document.hidden) { const n = ctx.createBufferSource(); n.buffer = brown; const lp = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime; lp.type = 'lowpass'; lp.frequency.value = 160;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9 * sound.mix.thunder, t + 0.4); g.gain.exponentialRampToValueAtTime(0.001, t + 6); n.connect(lp); lp.connect(g); g.connect(bed); n.start(t); n.stop(t + 6.2);
    const fl = document.getElementById('st-flare'); if (fl && !reduced()) { fl.classList.remove('bolt'); void fl.offsetWidth; fl.classList.add('bolt'); } }
    setTimeout(thunder, 25000 + Math.random() * 50000); };
  setTimeout(thunder, 15000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.suspend(); else if (sound.on) ctx.resume(); });
  return S;
}
function burst(freq, q, dur, lvl, when = 0, type = 'bandpass', brown = false) {
  const ctx = A.ctx, n = ctx.createBufferSource(); n.buffer = brown ? A.brown : A.white; const f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + when;
  f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(lvl, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f); f.connect(g); g.connect(A.master); n.start(t, Math.random()); n.stop(t + dur + 0.05);
}
function footstep() { [0, 0.42, 0.86].forEach((w) => { burst(120, 1.2, 0.18, 0.7, w, 'lowpass', true); burst(900, 2, 0.05, 0.08, w + 0.01); }); if (Math.random() < 0.5) creak(0.5); }
function creak(when = 0) { const ctx = A.ctx, o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + when; o.type = 'sawtooth';
  o.frequency.setValueAtTime(70 + Math.random() * 30, t); o.frequency.linearRampToValueAtTime(110 + Math.random() * 60, t + 0.35); o.frequency.linearRampToValueAtTime(80, t + 0.6);
  f.type = 'bandpass'; f.frequency.value = 650; f.Q.value = 6; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.08); g.gain.linearRampToValueAtTime(0.0001, t + 0.62);
  o.connect(f); f.connect(g); g.connect(A.master); o.start(t); o.stop(t + 0.65); }
function caw() { const ctx = A.ctx; [0, 0.32].forEach((w, i) => { if (i && Math.random() < 0.4) return; const o = ctx.createOscillator(), n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + w;
  o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(330, t + 0.22); n.buffer = A.white; const ng = ctx.createGain(); ng.gain.value = 0.35;
  f.type = 'bandpass'; f.frequency.value = 1150; f.Q.value = 2.5; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
  o.connect(f); n.connect(ng); ng.connect(f); f.connect(g); g.connect(A.master); o.start(t); n.start(t); o.stop(t + 0.3); n.stop(t + 0.3); }); }
function chime() { const ctx = A.ctx; [784, 1175, 1568].forEach((fq, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.09; o.type = 'sine'; o.frequency.value = fq;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6); o.connect(g); g.connect(A.master); o.start(t); o.stop(t + 1.7); }); }
