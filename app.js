/* Photo Booth — iPad web app (no build step, no dependencies). */
'use strict';

const APP_VERSION = '1.1.1';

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
  mode_single: true,
  mode_strip: true,
  mode_grid: true,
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
    const req = indexedDB.open(NS + 'photobooth', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('photos', { keyPath: 'id' });
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  }));
  const tx = async (mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction('photos', mode);
      const r = fn(t.objectStore('photos'));
      t.oncomplete = () => res(r && r.result);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    put: (rec) => tx('readwrite', (s) => s.put(rec)),
    all: () => tx('readonly', (s) => s.getAll()),
    count: () => tx('readonly', (s) => s.count()),
    del: (id) => tx('readwrite', (s) => s.delete(id)),
    clear: () => tx('readwrite', (s) => s.clear()),
  };
})();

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
    show('screen-start');
  } catch (err) {
    const msg = err && err.name === 'NotAllowedError'
      ? 'Camera permission was denied. On iPad: Settings → Safari → Camera → Allow, then tap Try again.'
      : `Could not start the camera (${err && err.name ? err.name : err}).`;
    cameraError(msg);
  }
}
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
const MAX_FRAME_W = 1600;

function grabFrame() {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) throw new Error('Camera not ready');
  const scale = Math.min(1, MAX_FRAME_W / vw);
  const c = document.createElement('canvas');
  c.width = Math.round(vw * scale); c.height = Math.round(vh * scale);
  const ctx = c.getContext('2d');
  if (settings.mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
  ctx.drawImage(video, 0, 0, c.width, c.height);
  return c;
}

async function countdown(seconds, label) {
  $('#shot-counter').textContent = label || '';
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
  try {
    const shots = mode === 'single' ? 1 : mode === 'grid' ? 4 : clamp(+settings.stripShots, 2, 4);
    const frames = [];
    for (let i = 0; i < shots; i++) {
      const label = shots > 1 ? `Photo ${i + 1} of ${shots}` : '';
      await countdown(i === 0 ? clamp(+settings.countdown, 1, 10) : Math.min(3, +settings.countdown || 3), label);
      flash();
      frames.push(grabFrame());
      if (i < shots - 1) await sleep(700);
    }
    show('screen-processing');
    await sleep(50);
    const canvas = await compose(frames, mode);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
    const rec = { id: Date.now(), created: new Date().toISOString(), mode, blob };
    await db.put(rec);
    showReview(rec);
  } catch (err) {
    console.error(err);
    alert('Something went wrong taking the photo. Please try again.');
    show('screen-start');
  } finally {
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

async function compose(frames, mode) {
  const theme = THEMES[settings.theme] || THEMES.classic;
  const fw = frames[0].width, fh = frames[0].height;
  let cols = 1, rows = 1;
  if (mode === 'strip') rows = frames.length;
  if (mode === 'grid') { cols = 2; rows = 2; }
  const pad = Math.round(fw * (theme.border ? 0.065 : 0.04));
  const W = cols * fw + (cols + 1) * pad;
  const footerH = Math.round(W * (mode === 'strip' ? 0.34 : 0.15));
  const H = rows * fh + (rows + 1) * pad + footerH;

  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = settings.frameColor; ctx.fillRect(0, 0, W, H);

  const rects = frames.map((f, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    return { x: pad + col * (fw + pad), y: pad + row * (fh + pad), w: fw, h: fh };
  });
  const fy = H - footerH;
  // Keep the footer text area clear of decorations.
  decorateBorder(ctx, W, H, [...rects, { x: pad * 0.4, y: fy + footerH * 0.04, w: W - pad * 0.8, h: footerH * 0.86 }], theme, pad);
  frames.forEach((f, i) => ctx.drawImage(f, rects[i].x, rects[i].y, fw, fh));

  // Footer: logo or theme icons, then event name + subtitle.
  const textColor = settings.textColor || (isDark(settings.frameColor) ? '#ffffff' : '#111111');
  const family = FONTS[theme.font] || FONTS.system;
  let textLeft = pad, textRight = W - pad;
  let titleTop = fy + footerH * 0.16, titleMax = footerH * 0.34;
  const icons = !logoImg && theme.icons ? theme.icons : null;

  if (mode === 'strip') {
    // Narrow strip: put the logo or icons on their own row above the text.
    if (logoImg || icons) { titleTop = fy + footerH * 0.42; titleMax = footerH * 0.2; }
    if (logoImg) {
      const lh = footerH * 0.3, lw = Math.min(lh * (logoImg.width / logoImg.height), W * 0.7);
      ctx.drawImage(logoImg, (W - lw) / 2, fy + footerH * 0.06, lw, lw * (logoImg.height / logoImg.width));
    } else if (icons) {
      ctx.font = `${Math.round(footerH * 0.24)}px ${EMOJI_FONT}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillText(icons.join('  '), W / 2, fy + footerH * 0.06);
    }
  } else if (logoImg) {
    const lh = footerH * 0.62;
    const lw = Math.min(lh * (logoImg.width / logoImg.height), W * 0.3);
    const lhAdj = lw * (logoImg.height / logoImg.width);
    ctx.drawImage(logoImg, pad, fy + (footerH - lhAdj) / 2 - pad / 4, lw, lhAdj);
    textLeft = pad + lw + pad; textRight = W - pad - lw - pad;
  } else if (icons) {
    const s = Math.round(footerH * 0.55);
    ctx.font = `${s}px ${EMOJI_FONT}`; ctx.textBaseline = 'middle';
    const midY = fy + footerH * 0.45;
    ctx.textAlign = 'left'; ctx.fillText(icons[0], pad, midY);
    ctx.textAlign = 'right'; ctx.fillText(icons[1] || icons[0], W - pad, midY);
    textLeft = pad + s * 1.3; textRight = W - pad - s * 1.3;
  }

  const maxTextW = textRight - textLeft;
  const cx = W / 2;
  ctx.fillStyle = textColor; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const titleSize = fitFont(ctx, settings.eventName, theme.titleWeight || 800, Math.round(titleMax), maxTextW, family);
  ctx.fillText(settings.eventName, cx, titleTop);
  if (settings.subtitle) {
    ctx.globalAlpha = 0.8;
    fitFont(ctx, settings.subtitle, 500, Math.round(titleSize * 0.55), maxTextW, family);
    ctx.fillText(settings.subtitle, cx, titleTop + titleSize * 1.2);
    ctx.globalAlpha = 1;
  }
  return c;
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
  show('screen-start');
}

function fileName(rec) {
  const slug = (settings.eventName || 'photobooth').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `${slug || 'photobooth'}-${rec.id}.jpg`;
}

async function shareRecords(recs) {
  const files = recs.map((r) => new File([r.blob], fileName(r), { type: 'image/jpeg' }));
  if (navigator.canShare && navigator.canShare({ files })) {
    try { await navigator.share({ files, title: settings.eventName }); }
    catch (e) { if (e.name !== 'AbortError') alert('Sharing failed: ' + e.message); }
    return;
  }
  // Fallback: download each file.
  for (const f of files) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f); a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    await sleep(300);
  }
}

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
  $('#photo-count').textContent = await db.count();
  $('#app-version').textContent = 'v' + APP_VERSION + (NS ? ' (TEST COPY)' : '');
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

$('#btn-export-all').addEventListener('click', async () => {
  const recs = await db.all();
  if (!recs.length) return alert('No photos yet.');
  await shareRecords(recs);
});
$('#btn-delete-all').addEventListener('click', async () => {
  const n = await db.count();
  if (!n) return;
  if (!confirm(`Permanently delete all ${n} photos from this iPad?`)) return;
  if (!confirm('Are you sure? This cannot be undone. Export first if you need them.')) return;
  await db.clear();
  $('#photo-count').textContent = 0;
});

// Gallery
let galleryUrls = [];
$('#btn-open-gallery').addEventListener('click', async () => {
  galleryUrls.forEach(URL.revokeObjectURL); galleryUrls = [];
  const grid = $('#gallery-grid'); grid.innerHTML = '';
  const recs = (await db.all()).sort((a, b) => b.id - a.id);
  if (!recs.length) grid.innerHTML = '<p>No photos yet.</p>';
  for (const r of recs) {
    const u = URL.createObjectURL(r.blob); galleryUrls.push(u);
    const img = document.createElement('img');
    img.src = u; img.loading = 'lazy'; img.title = new Date(r.created).toLocaleString();
    img.addEventListener('click', () => shareRecords([r]));
    grid.appendChild(img);
  }
  $('#dlg-gallery').showModal();
});
$('#btn-close-gallery').addEventListener('click', () => $('#dlg-gallery').close());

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
  $$('#mode-buttons [data-mode]').forEach((b) => { b.hidden = !settings['mode_' + b.dataset.mode]; });
  const stripLabel = $('#mode-buttons [data-mode="strip"] span:last-child');
  if (stripLabel) stripLabel.textContent = `Photo Strip (${clamp(+settings.stripShots, 2, 4)})`;
  loadLogo();
}

// ---------- Wire up ----------
$('#btn-settings').addEventListener('click', openOperator);
if (NS) { const b = $('#test-badge'); b.textContent = 'TEST COPY · v' + APP_VERSION; b.hidden = false; }
$$('#mode-buttons [data-mode]').forEach((b) => b.addEventListener('click', () => runSession(b.dataset.mode)));
$('#btn-share').addEventListener('click', async () => { clearTimeout(idleTimer); await shareRecords([reviewRec]); resetIdle(); });
$('#btn-retake').addEventListener('click', () => { clearTimeout(idleTimer); runSession(currentMode); });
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
