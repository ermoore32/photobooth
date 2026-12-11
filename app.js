/* Photo Booth — iPad web app (no build step, no dependencies). */
'use strict';

const APP_VERSION = '1.9.0';

// ---------- Themes ----------
// Picking a theme in Settings fills in its colours; everything stays editable.
const FONTS = {
  system: '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  rounded: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", -apple-system, sans-serif',
};
const THEMES = {
  classic: {
    name: 'Classic', accent: '#e4572e', frameColor: '#ffffff', textColor: '#111111', font: 'system',
    fx: null, border: null, icons: null, hint: 'Tap a button, then strike a pose!',
    title: 'Photo Booth',
  },
  christmas: {
    name: 'Christmas', accent: '#1f7a3a', frameColor: '#a4161a', textColor: '#ffffff', font: 'serif', titleWeight: 700,
    fx: 'snow', border: 'snow', icons: ['🎄', '🎁'], hint: 'Say “Merry Christmas!”',
    title: 'Merry Christmas!',
  },
  birthday: {
    name: 'Birthday', accent: '#ff3e8a', frameColor: '#fff0f6', textColor: '#c2185b', font: 'rounded',
    fx: 'confetti', border: 'confetti', icons: ['🎈', '🎂'], hint: 'Say “Happy Birthday!”',
    confetti: ['#ff3e8a', '#ffb703', '#3a86ff', '#8338ec', '#06d6a0'],
    title: 'Happy Birthday!',
  },
  christmasBirthday: {
    name: 'Christmas Birthday', accent: '#d62839', frameColor: '#0f5132', textColor: '#f2c14e', font: 'serif', titleWeight: 700,
    fx: 'snowConfetti', border: 'snowConfetti', icons: ['🎄', '🎂'], hint: 'Say “Merry Birthday!”',
    confetti: ['#d62839', '#f2c14e', '#ffffff', '#e76f51'],
    title: 'Merry Christmas & Happy Birthday!',
  },
};

// ---------- Settings ----------
const DEFAULTS = {
  eventName: 'Photo Booth',
  subtitle: new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }),
  theme: 'classic',
  paper: '4x6',
  accent: '#e4572e',
  frameColor: '#ffffff',
  textColor: '#111111',
  countdown: 3,
  stripShots: 3,
  idleSeconds: 45,
  pin: '',
  facing: 'user',
  mirror: true,
  sound: true,
  mode_single: false,
  mode_strip: true,
  mode_grid: false,
  logo: null, // data URL
};
// The /preview/ test copy keeps its own settings and photos, separate from the live booth.
const NS = location.pathname.includes('/preview/') ? 'preview.' : '';
const SETTINGS_KEY = NS + 'photobooth.settings.v1';

function loadSettings() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; }
  catch { return { ...DEFAULTS }; }
}
function saveSettings() { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
let settings = loadSettings();
// One-time switch (v1.6): devices still showing all three modes, as the old default did, move to strip only.
if (!settings.stripDefaultApplied) {
  if (settings.mode_single && settings.mode_strip && settings.mode_grid) { settings.mode_single = false; settings.mode_grid = false; }
  settings.stripDefaultApplied = true;
  saveSettings();
}

// ---------- Tiny helpers ----------
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function show(id) {
  $$('.screen').forEach((el) => el.classList.toggle('active', el.id === id));
  fx.run(id === 'screen-start');
}

// ---------- Start-screen effects (falling snow / confetti) ----------
const fx = (() => {
  const canvas = $('#fx'); const ctx = canvas.getContext('2d');
  let parts = [], kind = null, raf = 0, last = 0, colors = [];
  const resize = () => { const d = Math.min(2, devicePixelRatio || 1); canvas.width = innerWidth * d; canvas.height = innerHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
  addEventListener('resize', resize); resize();
  const spawn = (top) => {
    const snow = kind === 'snow' || (kind === 'snowConfetti' && Math.random() < 0.6);
    return {
      snow, x: Math.random() * innerWidth, y: top ? -20 : Math.random() * innerHeight,
      r: snow ? 1.5 + Math.random() * 3.5 : 5 + Math.random() * 6,
      vy: snow ? 25 + Math.random() * 45 : 60 + Math.random() * 80,
      sway: Math.random() * Math.PI * 2, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 6,
      color: colors[Math.floor(Math.random() * colors.length)] || '#fff',
    };
  };
  const tick = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (const p of parts) {
      p.y += p.vy * dt; p.sway += dt; p.x += Math.sin(p.sway) * (p.snow ? 0.4 : 0.8); p.rot += p.vr * dt;
      if (p.y > innerHeight + 20) Object.assign(p, spawn(true));
      if (p.snow) { ctx.globalAlpha = 0.85; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
      else { ctx.globalAlpha = 0.95; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.color; ctx.fillRect(-p.r / 2, -p.r / 5, p.r, p.r / 2.5); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(tick);
  };
  return {
    set(theme) {
      kind = theme.fx; colors = theme.confetti || [];
      const n = kind ? Math.round((innerWidth * innerHeight) / 9000) : 0;
      parts = Array.from({ length: Math.min(n, 160) }, () => spawn(false));
    },
    run(on) {
      cancelAnimationFrame(raf); ctx.clearRect(0, 0, innerWidth, innerHeight);
      canvas.style.display = on && kind ? 'block' : 'none';
      if (on && kind && !matchMedia('(prefers-reduced-motion: reduce)').matches) { last = performance.now(); raf = requestAnimationFrame(tick); }
    },
  };
})();

// ---------- Photo storage (IndexedDB) ----------
const db = (() => {
  let dbp;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    // v2 adds a 'thumbs' store so the gallery never has to load every full-size photo.
    const req = indexedDB.open(NS + 'photobooth', 2);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('photos')) d.createObjectStore('photos', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('thumbs')) d.createObjectStore('thumbs', { keyPath: 'id' });
    };
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error || new Error('Could not open photo storage'));
  }));
  // Run fn(transaction) and resolve with whatever request it returns, once the transaction commits.
  const tx = async (stores, mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(stores, mode);
      const r = fn(t);
      const fail = (e) => rej((e && e.target && e.target.error) || t.error || new Error('Photo storage failed (' + (e ? e.type : 'unknown') + ')'));
      t.oncomplete = () => res(r && r.result);
      t.onerror = fail;
      t.onabort = fail;
    });
  };
  // Records store raw bytes (Safari has bugs storing Blobs). Older records may still hold a Blob.
  const toRec = (r) => r && (r.blob ? r : { ...r, blob: new Blob([r.data], { type: r.type || 'image/jpeg' }) });
  const toBytes = async (blob) => ({ type: blob.type || 'image/jpeg', data: await blob.arrayBuffer() });
  return {
    put: async (rec, thumb) => {
      const full = await toBytes(rec.blob);
      const small = thumb ? await toBytes(thumb) : null;
      return tx(['photos', 'thumbs'], 'readwrite', (t) => {
        if (small) t.objectStore('thumbs').put({ id: rec.id, created: rec.created, ...small });
        return t.objectStore('photos').put({ id: rec.id, created: rec.created, mode: rec.mode, ...full });
      });
    },
    putThumb: async (id, created, thumb) => {
      const small = await toBytes(thumb);
      return tx('thumbs', 'readwrite', (t) => t.objectStore('thumbs').put({ id, created, ...small }));
    },
    get: async (id) => toRec(await tx('photos', 'readonly', (t) => t.objectStore('photos').get(id))),
    ids: () => tx('photos', 'readonly', (t) => t.objectStore('photos').getAllKeys()),
    thumbs: async () => (await tx('thumbs', 'readonly', (t) => t.objectStore('thumbs').getAll())).map(toRec),
    count: () => tx('photos', 'readonly', (t) => t.objectStore('photos').count()),
    clear: () => tx(['photos', 'thumbs'], 'readwrite', (t) => { t.objectStore('thumbs').clear(); return t.objectStore('photos').clear(); }),
  };
})();

// Ask Safari not to clear our storage under pressure (granted to Home Screen apps).
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

async function makeThumb(source) {
  const scale = 360 / Math.max(source.width, source.height);
  const [c, ctx] = newCanvas(source.width * scale, source.height * scale);
  ctx.drawImage(source, 0, 0, c.width, c.height);
  try { return await canvasToBlob(c, 0.75); } finally { releaseCanvas(c); }
}

// ---------- Camera ----------
const video = $('#preview');
let stream = null;

async function startCamera() {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  if (!navigator.mediaDevices?.getUserMedia) {
    return cameraError('This browser cannot access the camera. Open the page in Safari over https://.');
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: settings.facing, width: { ideal: 1920 }, height: { ideal: 1440 } },
    });
    video.srcObject = stream;
    await video.play().catch(() => {});
    watchTrack(stream);
    if ($('#screen-error').classList.contains('active')) show('screen-start');
  } catch (err) {
    const msg = err && err.name === 'NotAllowedError'
      ? 'Camera permission was denied. On iPad: Settings → Safari → Camera → Allow, then tap Try again.'
      : `Could not start the camera (${err && err.name ? err.name : err}).`;
    cameraError(msg);
  }
}
// iOS can pause or cut off the camera when a popup, the photo picker or another app takes over.
// These checks bring the live preview back on their own.
let cameraRestarting = false;
async function restartCamera() {
  if (cameraRestarting) return;
  cameraRestarting = true;
  try { await startCamera(); } finally { cameraRestarting = false; }
}
function watchTrack(st) {
  const track = st.getVideoTracks()[0];
  if (!track) return;
  track.addEventListener('ended', () => { if (stream === st) restartCamera(); });
  track.addEventListener('mute', () => setTimeout(() => { if (stream === st && track.muted) restartCamera(); }, 1500));
}
async function ensureCamera() {
  const track = stream && stream.getVideoTracks()[0];
  if (!track || track.readyState !== 'live') return restartCamera();
  if (video.srcObject !== stream) video.srcObject = stream;
  if (video.paused || video.readyState < 2) await video.play().catch(() => {});
}
// Every 2s: if the picture has stopped moving, nudge it; if it stays frozen, restart the camera.
let lastFrameTime = -1, frozenChecks = 0;
setInterval(() => {
  if (document.visibilityState !== 'visible' || $('#screen-error').classList.contains('active')) return;
  const t = video.currentTime;
  frozenChecks = (t === lastFrameTime) ? frozenChecks + 1 : 0;
  lastFrameTime = t;
  if (frozenChecks === 1) ensureCamera();
  else if (frozenChecks >= 3 && !busy) { frozenChecks = 0; restartCamera(); }
}, 2000);

function cameraError(msg) {
  $('#error-text').textContent = msg;
  show('screen-error');
}

// Keep the screen awake while the booth is running.
let wakeLock = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock.request('screen'); }
  catch { /* not fatal */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { keepAwake(); if (!stream || !stream.active) startCamera(); }
});

// ---------- Sound ----------
let audioCtx = null;
function unlockAudio() {
  if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* ignore */ } }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}
function beep(freq = 880, dur = 0.08, vol = 0.15) {
  if (!settings.sound || !audioCtx) return;
  const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
  o.frequency.value = freq; g.gain.value = vol;
  o.connect(g); g.connect(audioCtx.destination);
  o.start(); g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur); o.stop(audioCtx.currentTime + dur);
}
function shutterSound() {
  if (!settings.sound || !audioCtx) return;
  const len = audioCtx.sampleRate * 0.12;
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = audioCtx.createBufferSource(); const g = audioCtx.createGain();
  g.gain.value = 0.5; src.buffer = buf; src.connect(g); g.connect(audioCtx.destination); src.start();
}

// ---------- Capture ----------
const MAX_FRAME_SIDE = 1600;

// Safari caps total canvas memory; it returns a null context when the cap is hit.
function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error(`Canvas ${c.width}x${c.height} unavailable (device memory limit)`);
  return [c, ctx];
}
// Safari keeps canvas memory until garbage collection; shrinking to 0 frees it right away.
function releaseCanvas(c) { if (c) { c.width = 0; c.height = 0; } }

function canvasToBlob(c, quality = 0.9) {
  return new Promise((resolve, reject) => {
    c.toBlob((b) => {
      if (b) return resolve(b);
      try { // Fallback for when toBlob gives nothing back.
        const bin = atob(c.toDataURL('image/jpeg', quality).split(',')[1]);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        resolve(new Blob([bytes], { type: 'image/jpeg' }));
      } catch (e) { reject(new Error('Could not encode photo: ' + e.message)); }
    }, 'image/jpeg', quality);
  });
}

function grabFrame() {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) throw new Error('Camera not ready');
  const scale = Math.min(1, MAX_FRAME_SIDE / Math.max(vw, vh));
  const [c, ctx] = newCanvas(vw * scale, vh * scale);
  if (settings.mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(video, 0, 0, c.width, c.height);
  return c;
}

async function countdown(seconds, label) {
  $('#shot-counter').textContent = label || '';
  updateCropGuide(currentMode);
  const num = $('#countdown-number');
  show('screen-countdown');
  for (let n = seconds; n >= 1; n--) {
    num.textContent = n;
    num.classList.remove('pop'); void num.offsetWidth; num.classList.add('pop');
    beep(n === 1 ? 1320 : 880);
    await sleep(1000);
  }
  num.textContent = '';
}

function flash() {
  const f = $('#flash');
  f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  shutterSound();
}

let busy = false;
let currentMode = 'single';

async function runSession(mode) {
  if (busy) return;
  busy = true; currentMode = mode;
  unlockAudio();
  const frames = [];
  let canvas = null;
  try {
    await ensureCamera();
    const shots = shotsFor(mode);
    for (let i = 0; i < shots; i++) {
      const label = shots > 1 ? `Photo ${i + 1} of ${shots}` : '';
      await countdown(i === 0 ? clamp(+settings.countdown, 1, 10) : Math.min(3, +settings.countdown || 3), label);
      flash();
      frames.push(grabFrame());
      if (i < shots - 1) await sleep(700);
    }
    show('screen-processing');
    await sleep(50);
    canvas = await compose(frames, mode);
    const blob = await canvasToBlob(canvas);
    const rec = { id: Date.now(), created: new Date().toISOString(), mode, blob };
    let thumb = null;
    try { thumb = await makeThumb(canvas); } catch (e) { console.error(e); }
    try { await db.put(rec, thumb); }
    catch (e) {
      console.error(e);
      localStorage.setItem(NS + 'photobooth.lastError', `${new Date().toLocaleString()} · v${APP_VERSION} · save to gallery failed · ${e && e.name ? e.name + ': ' : ''}${e && e.message ? e.message : e}`);
    }
    showReview(rec);
  } catch (err) {
    console.error(err);
    const detail = `${err && err.name ? err.name + ': ' : ''}${err && err.message ? err.message : err}`;
    localStorage.setItem(NS + 'photobooth.lastError', `${new Date().toLocaleString()} · v${APP_VERSION} · ${mode} · ${settings.paper} · ${detail}`);
    alert(`Something went wrong taking the photo. Please try again.\n\nDetails: ${detail}`);
    show('screen-start');
  } finally {
    frames.forEach(releaseCanvas);
    releaseCanvas(canvas);
    busy = false;
  }
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));

// ---------- Composition ----------
let logoImg = null;
function loadLogo() {
  logoImg = null;
  if (!settings.logo) return Promise.resolve();
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => { logoImg = img; res(); };
    img.onerror = () => res();
    img.src = settings.logo;
  });
}

function isDark(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) < 140;
}

function fitFont(ctx, text, weight, maxPx, maxWidth, family = FONTS.system) {
  let size = maxPx;
  do { ctx.font = `${weight} ${size}px ${family}`; size -= 2; } while (size > 10 && ctx.measureText(text).width > maxWidth);
  return size + 2;
}

const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

function drawSnowflake(ctx, x, y, r, color) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(Math.random() * Math.PI);
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, r * 0.14); ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, r);
    ctx.moveTo(0, r * 0.55); ctx.lineTo(r * 0.22, r * 0.75);
    ctx.moveTo(0, r * 0.55); ctx.lineTo(-r * 0.22, r * 0.75);
    ctx.stroke();
  }
  ctx.restore();
}

function drawConfettiPiece(ctx, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(Math.random() * Math.PI);
  ctx.fillStyle = color;
  if (Math.random() < 0.4) { ctx.beginPath(); ctx.arc(0, 0, s * 0.4, 0, Math.PI * 2); ctx.fill(); }
  else ctx.fillRect(-s / 2, -s * 0.2, s, s * 0.4);
  ctx.restore();
}

// Sprinkle snow / confetti in the frame margins (never over faces).
function decorateBorder(ctx, W, H, rects, theme, pad) {
  if (!theme.border) return;
  const inPhoto = (x, y, m) => rects.some((r) => x > r.x - m && x < r.x + r.w + m && y > r.y - m && y < r.y + r.h + m);
  const count = Math.round((2 * (W + H)) / (pad * 0.9));
  let placed = 0, tries = 0;
  while (placed < count && tries < count * 40) {
    tries++;
    const x = Math.random() * W, y = Math.random() * H;
    const size = pad * (0.25 + Math.random() * 0.3);
    if (inPhoto(x, y, size * 0.6)) continue;
    const kind = theme.border === 'snowConfetti' ? (Math.random() < 0.5 ? 'snow' : 'confetti') : theme.border;
    if (kind === 'snow') drawSnowflake(ctx, x, y, size, theme.snowColor || 'rgba(255,255,255,.85)');
    else drawConfettiPiece(ctx, x, y, size, theme.confetti[Math.floor(Math.random() * theme.confetti.length)]);
    placed++;
  }
}

// ---------- Print layouts ----------
// Paper sizes in inches (long side, short side). Output is rendered at 300 dpi in the paper's exact shape,
// so printers never stretch it. Photos are cropped from the centre to fill their boxes (never squished).
const DPI = 300;
const PAPERS = { original: null, '4x6': [6, 4], '5x7': [7, 5] };
const MIN_MARGIN = 0.06; // inches
const STRIP_GUTTER = 0.15; // inches of white between the two strips, for cutting

function shotsFor(mode) {
  return mode === 'single' ? 1 : mode === 'grid' ? 4 : clamp(+settings.stripShots, 2, 4);
}

// Returns { sheetW, sheetH, cardW, cardH, copies:[{x,y}], gutter, pad, deco, cells:[{x,y,w,h}], footer, badge }
function planLayout(mode, n, fw, fh, theme) {
  const aspect = fw / fh;
  const paper = PAPERS[settings.paper];

  if (!paper) {
    // Original: canvas grows to fit full, uncropped camera frames.
    const cols = mode === 'grid' ? 2 : 1, rows = mode === 'grid' ? 2 : mode === 'strip' ? n : 1;
    const pad = Math.round(fw * (theme.border ? 0.065 : 0.04));
    const W = cols * fw + (cols + 1) * pad;
    const footerH = Math.round(W * (mode === 'strip' ? 0.34 : 0.15));
    const H = rows * fh + (rows + 1) * pad + footerH;
    const cells = Array.from({ length: n }, (_, i) => ({ x: pad + (i % cols) * (fw + pad), y: pad + Math.floor(i / cols) * (fh + pad), w: fw, h: fh }));
    return { sheetW: W, sheetH: H, cardW: W, cardH: H, copies: [{ x: 0, y: 0 }], pad, deco: pad, cells, footer: { x: 0, y: H - footerH, w: W, h: footerH } };
  }

  const L = Math.round(paper[0] * DPI), S = Math.round(paper[1] * DPI);
  const pad = Math.round(MIN_MARGIN * DPI);

  if (mode === 'strip') {
    // Portrait sheet, two identical strips side by side with a white cutting gap between them.
    const gutter = Math.round(STRIP_GUTTER * DPI);
    const cardW = Math.floor((S - gutter) / 2), cardH = L;
    const cellW = cardW - 2 * pad;
    const minFooter = Math.round(0.7 * DPI);
    const cellH = Math.floor(Math.min(cellW / aspect, (cardH - minFooter - (n + 1) * pad) / n));
    const cells = Array.from({ length: n }, (_, i) => ({ x: pad, y: pad + i * (cellH + pad), w: cellW, h: cellH }));
    const fy = pad + n * (cellH + pad);
    return {
      sheetW: S, sheetH: L, cardW, cardH, copies: [{ x: 0, y: 0 }, { x: S - cardW, y: 0 }], gutter: { x: cardW, w: S - 2 * cardW },
      pad, deco: Math.round(cardW * 0.06), cells, footer: { x: 0, y: fy, w: cardW, h: cardH - fy },
    };
  }

  if (mode === 'grid') {
    // Landscape sheet, 2x2 photos edge to edge, title on a badge in the centre.
    const cellW = Math.floor((L - 3 * pad) / 2), cellH = Math.floor((S - 3 * pad) / 2);
    const cells = Array.from({ length: 4 }, (_, i) => ({ x: pad + (i % 2) * (cellW + pad), y: pad + Math.floor(i / 2) * (cellH + pad), w: cellW, h: cellH }));
    const bw = Math.round(L * 0.44), bh = Math.round(S * 0.17);
    return {
      sheetW: L, sheetH: S, cardW: L, cardH: S, copies: [{ x: 0, y: 0 }], pad, deco: 0, cells,
      badge: { x: (L - bw) / 2, y: (S - bh) / 2, w: bw, h: bh },
    };
  }

  // Single: landscape sheet, one photo with a slim title band underneath.
  const footerH = Math.round(S * 0.11);
  const cell = { x: pad, y: pad, w: L - 2 * pad, h: S - pad - footerH };
  return {
    sheetW: L, sheetH: S, cardW: L, cardH: S, copies: [{ x: 0, y: 0 }], pad, deco: Math.round(S * 0.035),
    cells: [cell], footer: { x: 0, y: cell.y + cell.h, w: L, h: footerH },
  };
}

// Draw an image so it fills the box, cropping evenly from the edges (no stretching).
function drawCover(ctx, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height);
  const sw = Math.min(img.width, w / s), sh = Math.min(img.height, h / s);
  const sx = Math.max(0, (img.width - sw) / 2), sy = Math.max(0, (img.height - sh) / 2);
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

// Split a title into two balanced lines at the space nearest the middle.
function splitTitle(text) {
  const mid = text.length / 2;
  let best = -1;
  for (let i = 0; i < text.length; i++) if (text[i] === ' ' && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? [text] : [text.slice(0, best), text.slice(best + 1)];
}

// Event name (one or two lines, whichever reads larger) + subtitle, centred in the box.
function drawTitleBlock(ctx, box, theme, maxTitle) {
  const textColor = settings.textColor || (isDark(settings.frameColor) ? '#ffffff' : '#111111');
  const family = FONTS[theme.font] || FONTS.system;
  const weight = theme.titleWeight || 800;
  const sub = settings.subtitle;
  const blockH = (lines, t) => lines * t * 1.12 + (sub ? t * 0.08 + t * 0.55 : 0);
  // Largest title size that fits the box width and height for a given set of lines.
  const sizeFor = (lines) => {
    const widest = Math.min(...lines.map((l) => fitFont(ctx, l, weight, Math.round(maxTitle * (lines.length > 1 ? 1.15 : 1)), box.w, family)));
    let t = widest;
    while (t > 10 && blockH(lines.length, t) > box.h) t -= 2;
    return t;
  };
  let lines = [settings.eventName];
  let t = sizeFor(lines);
  const two = splitTitle(settings.eventName);
  if (two.length === 2) { const t2 = sizeFor(two); if (t2 > t * 1.15) { lines = two; t = t2; } }

  ctx.fillStyle = textColor; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  let y = box.y + (box.h - blockH(lines.length, t)) / 2;
  const cx = box.x + box.w / 2;
  ctx.font = `${weight} ${t}px ${family}`;
  for (const line of lines) { ctx.fillText(line, cx, y); y += t * 1.12; }
  if (sub) {
    ctx.globalAlpha = 0.8;
    fitFont(ctx, sub, 500, Math.round(t * 0.55), box.w, family);
    ctx.fillText(sub, cx, y + t * 0.08);
    ctx.globalAlpha = 1;
  }
}

// Footer: logo or theme icons, then event name + subtitle.
function drawFooter(ctx, f, theme, pad) {
  const icons = !logoImg && theme.icons ? theme.icons : null;
  const narrow = f.w / f.h < 3;
  if (narrow) {
    const textW = f.w * 0.86;
    const hasRow = !!(logoImg || icons);
    const rowH = hasRow ? Math.min(f.h * 0.22, f.w * 0.18) : 0;
    const gap = hasRow ? rowH * 0.25 : 0;
    const textH = Math.min(f.h * 0.56, f.w * 0.42);
    const top = f.y + (f.h - (rowH + gap + textH)) / 2;
    if (logoImg) {
      const lw = Math.min(rowH * (logoImg.width / logoImg.height), f.w * 0.7);
      const lh = lw * (logoImg.height / logoImg.width);
      ctx.drawImage(logoImg, f.x + (f.w - lw) / 2, top + (rowH - lh) / 2, lw, lh);
    } else if (icons) {
      ctx.font = `${Math.round(rowH * 0.85)}px ${EMOJI_FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(icons.join('  '), f.x + f.w / 2, top + rowH / 2);
    }
    drawTitleBlock(ctx, { x: f.x + (f.w - textW) / 2, y: top + rowH + gap, w: textW, h: textH }, theme, f.w * 0.1);
    return;
  }
  let left = f.x + pad, right = f.x + f.w - pad;
  if (logoImg) {
    const lh = f.h * 0.7;
    const lw = Math.min(lh * (logoImg.width / logoImg.height), f.w * 0.3);
    const lhAdj = lw * (logoImg.height / logoImg.width);
    ctx.drawImage(logoImg, left, f.y + (f.h - lhAdj) / 2, lw, lhAdj);
    left += lw + pad; right -= lw + pad;
  } else if (icons) {
    const s = Math.round(f.h * 0.6);
    ctx.font = `${s}px ${EMOJI_FONT}`; ctx.textBaseline = 'middle';
    const midY = f.y + f.h / 2;
    ctx.textAlign = 'left'; ctx.fillText(icons[0], left, midY);
    ctx.textAlign = 'right'; ctx.fillText(icons[1] || icons[0], right, midY);
    left += s * 1.3; right -= s * 1.3;
  }
  drawTitleBlock(ctx, { x: left, y: f.y + f.h * 0.08, w: right - left, h: f.h * 0.84 }, theme, f.h * 0.42);
}

// Centre badge used by the 4-photo grid on paper.
function drawBadge(ctx, b, theme) {
  const r = b.h / 2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = b.h * 0.15;
  ctx.fillStyle = settings.frameColor;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(b.x, b.y, b.w, b.h, r);
  else { ctx.arc(b.x + r, b.y + r, r, Math.PI / 2, Math.PI * 1.5); ctx.arc(b.x + b.w - r, b.y + r, r, -Math.PI / 2, Math.PI / 2); ctx.closePath(); }
  ctx.fill();
  ctx.restore();
  const icons = !logoImg && theme.icons ? theme.icons : null;
  let left = b.x + r * 0.6, right = b.x + b.w - r * 0.6;
  if (icons) {
    const s = Math.round(b.h * 0.5);
    ctx.font = `${s}px ${EMOJI_FONT}`; ctx.textBaseline = 'middle';
    ctx.textAlign = 'left'; ctx.fillText(icons[0], left, b.y + b.h / 2);
    ctx.textAlign = 'right'; ctx.fillText(icons[1] || icons[0], right, b.y + b.h / 2);
    left += s * 1.2; right -= s * 1.2;
  } else if (logoImg) {
    const lh = b.h * 0.6, lw = Math.min(lh * (logoImg.width / logoImg.height), b.w * 0.25);
    ctx.drawImage(logoImg, left, b.y + (b.h - lw * (logoImg.height / logoImg.width)) / 2, lw, lw * (logoImg.height / logoImg.width));
    left += lw + r * 0.3;
  }
  drawTitleBlock(ctx, { x: left, y: b.y + b.h * 0.1, w: right - left, h: b.h * 0.8 }, theme, b.h * 0.38);
}

function renderCard(frames, lay, theme) {
  const [c, ctx] = newCanvas(lay.cardW, lay.cardH);
  ctx.fillStyle = settings.frameColor; ctx.fillRect(0, 0, c.width, c.height);
  if (lay.deco) {
    const f = lay.footer;
    const keepClear = f ? [{ x: f.x + lay.pad * 0.4, y: f.y + f.h * 0.04, w: f.w - lay.pad * 0.8, h: f.h * 0.9 }] : [];
    decorateBorder(ctx, c.width, c.height, [...lay.cells, ...keepClear], theme, lay.deco);
  }
  frames.forEach((fr, i) => { const r = lay.cells[i]; drawCover(ctx, fr, r.x, r.y, r.w, r.h); });
  if (lay.footer) drawFooter(ctx, lay.footer, theme, lay.pad);
  if (lay.badge) drawBadge(ctx, lay.badge, theme);
  return c;
}

async function compose(frames, mode) {
  const theme = THEMES[settings.theme] || THEMES.classic;
  const lay = planLayout(mode, frames.length, frames[0].width, frames[0].height, theme);
  const card = renderCard(frames, lay, theme);
  if (lay.copies.length === 1 && lay.sheetW === lay.cardW && lay.sheetH === lay.cardH) return card;
  const [sheet, ctx] = newCanvas(lay.sheetW, lay.sheetH);
  ctx.fillStyle = lay.gutter ? '#ffffff' : settings.frameColor; ctx.fillRect(0, 0, sheet.width, sheet.height);
  lay.copies.forEach((p) => ctx.drawImage(card, p.x, p.y));
  releaseCanvas(card);
  return sheet;
}

// Show guests what will actually be printed: shade the parts of the camera view that get cropped.
function updateCropGuide(mode) {
  const g = $('#crop-guide');
  const vw = video.videoWidth, vh = video.videoHeight;
  g.hidden = true;
  if (!vw || !vh) return;
  const theme = THEMES[settings.theme] || THEMES.classic;
  const cell = planLayout(mode, shotsFor(mode), vw, vh, theme).cells[0];
  const target = cell.w / cell.h, src = vw / vh;
  if (Math.abs(target - src) / src < 0.03) return;
  const sw = innerWidth, sh = innerHeight;
  const s = Math.max(sw / vw, sh / vh);
  const ox = (sw - vw * s) / 2, oy = (sh - vh * s) / 2;
  let rx = 0, ry = 0, rw = vw, rh = vh;
  if (target > src) { rh = vw / target; ry = (vh - rh) / 2; } else { rw = vh * target; rx = (vw - rw) / 2; }
  Object.assign(g.style, { left: `${ox + rx * s}px`, top: `${oy + ry * s}px`, width: `${rw * s}px`, height: `${rh * s}px` });
  g.hidden = false;
}

// ---------- Review / share ----------
let reviewRec = null;
let reviewUrl = null;
let idleTimer = null;

function showReview(rec) {
  reviewRec = rec;
  if (reviewUrl) URL.revokeObjectURL(reviewUrl);
  reviewUrl = URL.createObjectURL(rec.blob);
  $('#review-img').src = reviewUrl;
  show('screen-review');
  resetIdle();
}

function resetIdle() {
  clearTimeout(idleTimer);
  const secs = clamp(+settings.idleSeconds, 10, 300);
  const bar = $('#idle-progress');
  bar.style.transition = 'none'; bar.style.transform = 'scaleX(1)';
  void bar.offsetWidth;
  bar.style.transition = `transform ${secs}s linear`; bar.style.transform = 'scaleX(0)';
  idleTimer = setTimeout(finishReview, secs * 1000);
}

function finishReview() {
  clearTimeout(idleTimer);
  closeViewer(false);
  show('screen-start');
}

// ---------- Full-screen viewer ----------
// Opens the finished photo edge to edge. The "return to start" timer pauses while it's open.
const viewer = $('#viewer');
function openViewer() {
  if (!reviewUrl) return;
  clearTimeout(idleTimer);
  $('#viewer-img').src = reviewUrl;
  setZoom(false);
  viewer.hidden = false;
}
function closeViewer(restartTimer = true) {
  if (viewer.hidden) return;
  viewer.hidden = true;
  if (restartTimer && $('#screen-review').classList.contains('active')) resetIdle();
}
function setZoom(on) {
  viewer.classList.toggle('zoomed', on);
  $('#btn-viewer-zoom').textContent = on ? '🔍 Fit to screen' : '🔍 Zoom in';
  const sc = $('#viewer-scroll');
  if (on) requestAnimationFrame(() => { // Start zoomed in on the middle of the photo.
    sc.scrollLeft = (sc.scrollWidth - sc.clientWidth) / 2;
    sc.scrollTop = (sc.scrollHeight - sc.clientHeight) / 2;
  });
}
$('#review-img').addEventListener('click', openViewer);
$('#btn-fullscreen').addEventListener('click', openViewer);
$('#viewer-img').addEventListener('click', () => setZoom(!viewer.classList.contains('zoomed')));
$('#btn-viewer-zoom').addEventListener('click', () => setZoom(!viewer.classList.contains('zoomed')));
$('#btn-viewer-close').addEventListener('click', () => closeViewer());
$('#btn-viewer-share').addEventListener('click', async () => { if (await shareRecords([reviewRec])) showPrintReminder(); });

function fileName(rec) {
  const slug = (settings.eventName || 'photobooth').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${slug || 'photobooth'}-${rec.id}.jpg`;
}

async function shareRecords(recs) {
  const files = recs.map((r) => new File([r.blob], fileName(r), { type: 'image/jpeg' }));
  if (navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files, title: settings.eventName }); return true; }
    catch (e) { if (e.name !== 'AbortError') alert('Sharing failed: ' + e.message); }
    return false;
  }
  // Fallback: download each file.
  for (const f of files) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    await sleep(300);
  }
  return true;
}

// After a guest shares (which may have been Print), remind everyone not to close the booth:
// iOS cancels a print job that's still sending if Safari is closed.
let reminderTimer = null;
function showPrintReminder() {
  const el = $('#print-reminder');
  el.hidden = false;
  clearTimeout(reminderTimer);
  reminderTimer = setTimeout(() => { el.hidden = true; }, 30000);
}
$('#print-reminder').addEventListener('click', () => { $('#print-reminder').hidden = true; });

// ---------- Operator access ----------
let holdTimer = null;
const hotspot = $('#hotspot');
hotspot.addEventListener('pointerdown', () => { holdTimer = setTimeout(openOperator, 2000); });
['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => hotspot.addEventListener(ev, () => clearTimeout(holdTimer)));

function openOperator() {
  if (busy) return;
  if (!settings.pin) return openSettings();
  const dlg = $('#dlg-pin');
  $('#pin-input').value = '';
  dlg.showModal();
  dlg.onclose = () => {
    if (dlg.returnValue === 'ok') {
      if ($('#pin-input').value === settings.pin) openSettings();
      else alert('Incorrect PIN');
    }
  };
}

async function openSettings() {
  clearTimeout(idleTimer);
  const form = $('#settings-form');
  for (const el of form.elements) {
    if (!el.name || !(el.name in settings)) continue;
    if (el.type === 'checkbox') el.checked = !!settings[el.name];
    else el.value = settings[el.name];
  }
  resetExport();
  updatePhotoCount();
  $('#app-version').textContent = 'v' + APP_VERSION + (NS ? ' (TEST COPY)' : '');
  const lastErr = localStorage.getItem(NS + 'photobooth.lastError');
  $('#last-error').textContent = lastErr ? 'Last error: ' + lastErr : '';
  const dlg = $('#dlg-settings');
  dlg.showModal();
  dlg.onclose = () => {
    if (dlg.returnValue !== 'save') return;
    for (const el of form.elements) {
      if (!el.name || !(el.name in settings)) continue;
      if (el.type === 'checkbox') settings[el.name] = el.checked;
      else if (el.type === 'number') settings[el.name] = Number(el.value);
      else settings[el.name] = el.value;
    }
    if (!settings.mode_single && !settings.mode_strip && !settings.mode_grid) settings.mode_single = true;
    const facingChanged = video.dataset.facing !== settings.facing;
    saveSettings(); applySettings();
    if (facingChanged) startCamera();
  };
}

// Theme picker: choosing a theme fills in its colours (you can still tweak them before saving).
(() => {
  const form = $('#settings-form');
  const sel = form.elements.theme;
  sel.innerHTML = Object.entries(THEMES).map(([k, t]) => `<option value="${k}">${t.name}</option>`).join('');
  sel.addEventListener('change', () => {
    const t = THEMES[sel.value];
    form.elements.accent.value = t.accent; form.elements.frameColor.value = t.frameColor; form.elements.textColor.value = t.textColor;
  });
  $('#btn-suggest-title').addEventListener('click', () => { form.elements.eventName.value = THEMES[sel.value].title; });
})();

$('#logo-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  // Downscale so it fits comfortably in localStorage.
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const s = Math.min(1, 600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  settings.logo = c.toDataURL('image/png');
  saveSettings(); applySettings();
  alert('Logo saved.');
});
$('#btn-clear-logo').addEventListener('click', () => { settings.logo = null; saveSettings(); applySettings(); $('#logo-input').value = ''; });

// Export in batches: the share sheet handles 20 photos at a time comfortably.
const EXPORT_BATCH = 20;
let exportQueue = null;
function resetExport() { exportQueue = null; $('#btn-export-all').textContent = 'Export all'; }
$('#btn-export-all').addEventListener('click', async () => {
  if (!exportQueue) exportQueue = { ids: (await db.ids()).sort((x, y) => x - y), pos: 0 };
  const { ids } = exportQueue;
  if (!ids.length) { resetExport(); return alert('No photos yet.'); }
  const batch = ids.slice(exportQueue.pos, exportQueue.pos + EXPORT_BATCH);
  const recs = [];
  for (const id of batch) { const r = await db.get(id); if (r) recs.push(r); }
  await shareRecords(recs);
  exportQueue.pos += batch.length;
  if (exportQueue.pos >= ids.length) {
    alert(`All ${ids.length} photos exported.`);
    resetExport();
  } else {
    const next = Math.min(exportQueue.pos + EXPORT_BATCH, ids.length);
    $('#btn-export-all').textContent = `Export next (${exportQueue.pos + 1}–${next} of ${ids.length})`;
  }
});
$('#btn-delete-all').addEventListener('click', async () => {
  const n = await db.count();
  if (!n) return;
  if (!confirm(`Permanently delete all ${n} photos from this device?`)) return;
  if (!confirm('Are you sure? This cannot be undone. Export first if you need them.')) return;
  await db.clear();
  resetExport();
  updatePhotoCount();
});

async function updatePhotoCount() {
  let text = String(await db.count());
  try {
    const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
    if (est && est.usage != null) text += ` · ${Math.round(est.usage / 1048576)} MB used`;
  } catch { /* estimate not available */ }
  $('#photo-count').textContent = text;
}

// Gallery: small thumbnails only; the full photo loads when tapped.
let galleryUrls = [];
$('#btn-open-gallery').addEventListener('click', async () => {
  galleryUrls.forEach(URL.revokeObjectURL); galleryUrls = [];
  const grid = $('#gallery-grid'); grid.innerHTML = '';
  const ids = (await db.ids()).sort((x, y) => y - x);
  const thumbs = new Map((await db.thumbs()).map((t) => [t.id, t]));
  if (!ids.length) grid.innerHTML = '<p>No photos yet.</p>';
  $('#dlg-gallery').showModal();
  for (const id of ids) {
    let t = thumbs.get(id);
    if (!t) { // Photo saved before thumbnails existed: make one now.
      try {
        const full = await db.get(id);
        const bmp = await createImageBitmap(full.blob);
        const blob = await makeThumb(bmp); bmp.close && bmp.close();
        await db.putThumb(id, full.created, blob);
        t = { id, created: full.created, blob };
      } catch (e) { console.error(e); continue; }
    }
    const u = URL.createObjectURL(t.blob); galleryUrls.push(u);
    const img = document.createElement('img');
    img.src = u; img.loading = 'lazy'; img.title = new Date(t.created).toLocaleString();
    img.addEventListener('click', async () => { const r = await db.get(id); if (r) shareRecords([r]); });
    grid.appendChild(img);
  }
});
$('#btn-close-gallery').addEventListener('click', () => $('#dlg-gallery').close());

// After any popup closes, make sure the live camera picture is still running.
['#dlg-settings', '#dlg-gallery', '#dlg-pin'].forEach((sel) => $(sel).addEventListener('close', () => ensureCamera()));

// ---------- Start buttons ----------
// One mode on: a single big "Tap to Start" button. Several: a labelled button per mode.
function renderModeButtons() {
  const n = clamp(+settings.stripShots, 2, 4);
  const modes = {
    single: { icon: '📸', label: 'Single Photo', what: '1 photo' },
    strip: { icon: '🎞️', label: `Photo Strip (${n})`, what: `${n}-photo strip` },
    grid: { icon: '🔲', label: '4-Photo Grid', what: '4-photo grid' },
  };
  const buttons = $$('#mode-buttons [data-mode]');
  const visible = buttons.filter((b) => settings['mode_' + b.dataset.mode]);
  const solo = visible.length === 1;
  $('#mode-buttons').classList.toggle('solo', solo);
  for (const b of buttons) {
    const m = modes[b.dataset.mode];
    b.hidden = !visible.includes(b);
    b.classList.toggle('primary', solo);
    b.innerHTML = solo
      ? `<span class="icon">📸</span><span>Tap to Start</span><span class="what">${m.what}</span>`
      : `<span class="icon">${m.icon}</span><span>${m.label}</span>`;
  }
}

// ---------- Apply settings to UI ----------
function applySettings() {
  const theme = THEMES[settings.theme] || THEMES.classic;
  document.documentElement.style.setProperty('--accent', settings.accent);
  document.documentElement.style.setProperty('--title-font', FONTS[theme.font] || FONTS.system);
  document.body.dataset.theme = settings.theme;
  $('#hint').textContent = theme.hint;
  fx.set(theme); fx.run($('#screen-start').classList.contains('active'));
  $('#brand-title').textContent = settings.eventName;
  $('#brand-subtitle').textContent = settings.subtitle;
  document.title = settings.eventName;
  const logo = $('#brand-logo');
  if (settings.logo) { logo.src = settings.logo; logo.hidden = false; } else { logo.hidden = true; logo.removeAttribute('src'); }
  video.classList.toggle('mirror', !!settings.mirror);
  video.dataset.facing = settings.facing;
  renderModeButtons();
  loadLogo();
}

// ---------- Wire up ----------
$('#btn-settings').addEventListener('click', openOperator);
if (NS) { const b = $('#test-badge'); b.textContent = 'TEST COPY · v' + APP_VERSION; b.hidden = false; }
$$('#mode-buttons [data-mode]').forEach((b) => b.addEventListener('click', () => runSession(b.dataset.mode)));
$('#btn-share').addEventListener('click', async () => { clearTimeout(idleTimer); if (await shareRecords([reviewRec])) showPrintReminder(); resetIdle(); });
$('#btn-retake').addEventListener('click', () => { clearTimeout(idleTimer); closeViewer(false); runSession(currentMode); });
$('#btn-done').addEventListener('click', finishReview);
$('#btn-retry-camera').addEventListener('click', startCamera);
$('#screen-review').addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) resetIdle(); });

// Block pinch-zoom / double-tap zoom on iPad.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('dblclick', (e) => e.preventDefault());

applySettings();
startCamera();
keepAwake();
document.addEventListener('pointerdown', keepAwake, { once: true });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// Exposed for automated tests.
window.__booth = { compose, settings: () => settings, version: APP_VERSION };
