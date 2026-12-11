/* ТазаАуа — барлық беттерге ортақ код */

// Telegram-боттың сілтемесі. Ботты іске қосқан соң осында жазыңыз,
// мысалы: "https://t.me/taza_aua_kz_bot"
const BOT_URL = "";

const CITIES = [
  { name: "Алматы", lat: 43.238, lon: 76.889, mountains: true },
  { name: "Астана", lat: 51.169, lon: 71.449 },
  { name: "Шымкент", lat: 42.341, lon: 69.590, mountains: true },
  { name: "Қарағанды", lat: 49.806, lon: 73.085 },
  { name: "Теміртау", lat: 50.054, lon: 72.964 },
  { name: "Өскемен", lat: 49.948, lon: 82.628, mountains: true },
  { name: "Павлодар", lat: 52.287, lon: 76.967 },
  { name: "Семей", lat: 50.411, lon: 80.227 },
  { name: "Ақтөбе", lat: 50.283, lon: 57.167 },
  { name: "Атырау", lat: 47.094, lon: 51.924 },
  { name: "Қостанай", lat: 53.214, lon: 63.624 },
  { name: "Тараз", lat: 42.900, lon: 71.367, mountains: true },
];

// US EPA 2024 PM2.5 шкаласы (мкг/м³)
const LEVELS = [
  { max: 9,        key: "good",      label: "Жақсы",                    color: "#8cc79e" },
  { max: 35.4,     key: "moderate",  label: "Орташа",                   color: "#e6c46e" },
  { max: 55.4,     key: "sensitive", label: "Сезімтал топтарға зиянды", color: "#e59a5c" },
  { max: 125.4,    key: "unhealthy", label: "Зиянды",                   color: "#e0675d" },
  { max: 225.4,    key: "very",      label: "Өте зиянды",               color: "#b285d1" },
  { max: Infinity, key: "hazard",    label: "Қауіпті",                  color: "#b8435a" },
];
const WHO_DAILY = 15;

const $ = (id) => document.getElementById(id);
function levelOf(pm) { return LEVELS.find((l) => pm <= l.max); }
function levelIdx(pm) { return LEVELS.findIndex((l) => pm <= l.max); }
function fmt(n) { return n == null ? "—" : Math.round(n * 10) / 10; }
function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }

// localStorage болмаса (жеке режим т.б.), жадта сақтаймыз
const memStore = {};
function store(key, val) {
  if (val === undefined) {
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) return JSON.parse(raw);
    } catch (e) { /* storage unavailable */ }
    return key in memStore ? memStore[key] : null;
  }
  memStore[key] = val;
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* memory only */ }
}

function setLevelColor(pm) {
  document.documentElement.style.setProperty("--lvl", levelOf(pm).color);
}

// Таңдалған қала: URL (?city=3) → сақталған → Алматы
function getCityIdx() {
  const q = new URLSearchParams(location.search).get("city");
  if (q !== null && CITIES[+q]) return +q;
  const saved = store("taza-city");
  return Number.isInteger(saved) && CITIES[saved] ? saved : 0;
}
function setCityIdx(i) { store("taza-city", i); }

function citySelect(el, idx, onChange) {
  el.innerHTML = CITIES.map((c, i) => `<option value="${i}">${c.name}</option>`).join("");
  el.value = idx;
  el.addEventListener("change", (e) => { setCityIdx(+e.target.value); onChange(+e.target.value); });
}

// ---------- Белгішелер (жұқа сызықты) ----------
const ICONS = {
  wind: '<path d="M3 8h11a3 3 0 1 0-3-3"/><path d="M3 12h16a3 3 0 1 1-3 3"/><path d="M3 16h8"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14M15 6v14"/>',
  pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  heart: '<path d="M20.8 8.6a5 5 0 0 0-8.8-3.2A5 5 0 0 0 3.2 8.6c0 5.2 8.8 10.4 8.8 10.4s8.8-5.2 8.8-10.4z"/><path d="M3.6 12h4l2-3 3 6 2-3h5.8"/>',
  mask: '<path d="M4 9c3-1 5-2 8-2s5 1 8 2v4c0 3-4 6-8 6s-8-3-8-6z"/><path d="M2 10h2M20 10h2M8 12h8M9 15h6"/>',
  purifier: '<rect x="6" y="3" width="12" height="18" rx="2"/><circle cx="12" cy="10" r="3"/><path d="M9 17h6"/>',
  window: '<rect x="4" y="4" width="16" height="16" rx="1"/><path d="M12 4v16M4 12h16"/>',
  run: '<circle cx="14" cy="4.5" r="1.8"/><path d="M7 21l3-6 3 2v4M10 15l1.2-5 3.8 3 3-1M8 9.5l3-2.5"/>',
  road: '<path d="M8 3 4 21M16 3l4 18M12 5v2M12 11v2M12 17v2"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  users: '<path d="M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1"/><circle cx="9" cy="7" r="4"/><path d="M22 20v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 5-6"/>',
  send: '<path d="M22 3 2 11l7 3 3 7 3-6z"/><path d="M9 14 22 3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  factory: '<path d="M2 21V10l6 4v-4l6 4V4h5v17z"/><path d="M6 18h2M11 18h2M16 18h1"/>',
  flame: '<path d="M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-3 3-5 5-5 8 0 4 3 7 7 7z"/>',
  car: '<path d="m5 15 1.5-4.5A2 2 0 0 1 8.4 9h7.2a2 2 0 0 1 1.9 1.5L19 15"/><rect x="3" y="15" width="18" height="4" rx="1"/><path d="M7 19v2M17 19v2"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>',
  mountain: '<path d="m2 20 7-12 4 6 3-4 6 10z"/><path d="m7.5 10.5 1.5 1 1.5-1"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15"/><path d="m5 19 8-8"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  bus: '<rect x="4" y="3" width="16" height="15" rx="2"/><path d="M4 11h16M8 18v3M16 18v3M8 14.5h.01M16 14.5h.01"/>',
  tree: '<path d="M12 22v-6"/><path d="M12 2 6 10h3l-4 6h14l-4-6h3z"/>',
  gov: '<path d="M3 21h18M5 21V10M9.5 21V10M14.5 21V10M19 21V10M2 10l10-6 10 6z"/>',
  school: '<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5M22 9v6"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 13h18"/>',
  rocket: '<path d="M12 15 9 12a22 22 0 0 1 9-9c2 0 3 1 3 3a22 22 0 0 1-9 9z"/><path d="M9 12H4s.6-3 2-4c1.6-1 5 0 5 0M12 15v5s3-.6 4-2c1-1.6 0-5 0-5"/>',
};
/* Логотип: алтын медальон — күн, «А» шыңы, жел толқыны, қошқар мүйіз */
function logoSVG(opts) {
  const o = Object.assign({ text: false, compact: false, uid: "lg" }, opts);
  const u = o.uid;
  const s = o.text ? 0.8 : o.compact ? 1.22 : 1.06;
  const cy = o.text ? 103 : o.compact ? 107 : 103;
  const ink = "#120d0a";
  const ring = o.text
    ? `<path id="${u}-tp" d="M100 100m-79 0a79 79 0 1 1 158 0a79 79 0 1 1-158 0" fill="none"/>
       <text font-family="Cormorant Garamond, Georgia, serif" font-size="12.5" font-weight="600" letter-spacing="3" fill="url(#${u}-r)">
         <textPath href="#${u}-tp" textLength="490" lengthAdjust="spacing">ТАЗААУА ✦ ТАЗА АУА — ТАЗА БОЛАШАҚ ✦ ҚАЗАҚСТАН ✦</textPath>
       </text>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" role="img" aria-label="ТазаАуа логотипі">
  <defs>
    <linearGradient id="${u}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7e5bf"/><stop offset=".5" stop-color="#d9b27a"/><stop offset="1" stop-color="#a37744"/></linearGradient>
    <linearGradient id="${u}-r" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3dcae"/><stop offset=".5" stop-color="#c9a472"/><stop offset="1" stop-color="#8f6a3d"/></linearGradient>
    <radialGradient id="${u}-b" cx=".5" cy=".36" r=".72"><stop offset="0" stop-color="#2e231a"/><stop offset=".7" stop-color="#120d0a"/><stop offset="1" stop-color="#0a0806"/></radialGradient>
    <radialGradient id="${u}-s" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff0d2"/><stop offset="1" stop-color="#dcb47b"/></radialGradient>
  </defs>
  <circle cx="100" cy="100" r="98" fill="url(#${u}-b)"/>
  <circle cx="100" cy="100" r="95.5" fill="none" stroke="url(#${u}-r)" stroke-width="3"/>
  ${o.compact ? "" : `<circle cx="100" cy="100" r="91.5" fill="none" stroke="url(#${u}-r)" stroke-width="2.4" stroke-dasharray="0.9 8.68" opacity=".85"/>
  <circle cx="100" cy="100" r="${o.text ? 70 : 87.5}" fill="none" stroke="url(#${u}-r)" stroke-width="1" opacity=".65"/>`}
  ${ring}
  <g transform="translate(100 ${cy}) scale(${s}) translate(-100 -100)">
    <circle cx="100" cy="62" r="27" fill="none" stroke="url(#${u}-r)" stroke-width="1.3" opacity=".55"/>
    <circle cx="100" cy="62" r="19" fill="url(#${u}-s)"/>
    <path d="M100 42 152 126H48z" fill="url(#${u}-g)" stroke="${ink}" stroke-width="5" stroke-linejoin="round" paint-order="stroke"/>
    <path d="M100 42 152 126h-48l8-30z" fill="#7a5630" opacity=".42"/>
    <path d="m84 68 8 7 8-9 8 9 8-7" fill="none" stroke="${ink}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M36 106c22-13 42 9 64-3s42-13 64 3" fill="none" stroke="${ink}" stroke-width="9" stroke-linecap="round"/>
    <path d="M36 106c22-13 42 9 64-3s42-13 64 3" fill="none" stroke="url(#${u}-r)" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M100 146H78c-12 0-18-8-14-15 3-5 11-4 10 2M100 146h22c12 0 18-8 14-15-3-5-11-4-10 2" fill="none" stroke="url(#${u}-r)" stroke-width="4.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="m100 140 6 6-6 6-6-6z" fill="url(#${u}-g)"/>
  </g>
</svg>`;
}

function icon(name, cls) {
  return `<svg class="i ${cls || ""}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ""}</svg>`;
}
function fillIcons(root) {
  (root || document).querySelectorAll("[data-icon]").forEach((el) => {
    el.innerHTML = icon(el.dataset.icon) + el.innerHTML;
    el.removeAttribute("data-icon");
  });
}

// ---------- Пейзаж: таулар, қала, түтін тұманы ----------
let sceneUid = 0;
function rng(seed) {
  let s = (seed * 9301 + 49297) >>> 0 || 1;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}
function mixHex(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("");
}
function ridgePath(r, w, h, base, amp, rough, n) {
  const pts = new Array(n + 1).fill(0);
  pts[0] = r() * 2 - 1; pts[n] = r() * 2 - 1;
  let step = n, a = 1;
  while (step > 1) {
    const half = step / 2;
    for (let i = half; i < n; i += step) pts[i] = (pts[i - half] + pts[i + half]) / 2 + (r() * 2 - 1) * a;
    a *= rough; step = half;
  }
  let d = `M0 ${h} `;
  pts.forEach((v, i) => { d += `L${((i * w) / n).toFixed(1)} ${(base - v * amp).toFixed(1)} `; });
  return d + `L${w} ${h} Z`;
}

/**
 * Түтінді пейзаж. pm — PM2.5 (тұман қоюлығы осыған байланысты).
 * opts: { seed, city: true/false, mountains: true/false, sun: 0..1 (күннің x орны) }
 */
function sceneSVG(pm, opts) {
  opts = opts || {};
  const id = "s" + (++sceneUid);
  const r = rng(opts.seed || 7);
  const W = 1600, H = 900;
  const lv = levelOf(pm);
  const hz = Math.max(0.1, Math.min(0.88, 0.12 + pm / 95));
  const haze = mixHex("#c2ab8d", lv.color, 0.28);
  const sunX = (opts.sun != null ? opts.sun : 0.7) * W;
  const mountains = opts.mountains !== false;
  let s = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="${id}sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0f0b09"/><stop offset=".45" stop-color="#2b1e16"/>
      <stop offset=".72" stop-color="${mixHex("#7a5436", haze, hz * 0.6)}"/><stop offset="1" stop-color="${mixHex("#a07650", haze, hz * 0.7)}"/>
    </linearGradient>
    <radialGradient id="${id}glow" cx="${sunX}" cy="470" r="620" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#f6d3a0" stop-opacity="${(0.75 - hz * 0.35).toFixed(2)}"/><stop offset=".35" stop-color="#d89b62" stop-opacity="${(0.32 - hz * 0.12).toFixed(2)}"/><stop offset="1" stop-color="#d89b62" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id}snow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#d8c2a4"/><stop offset=".28" stop-color="#8a6a4e"/><stop offset="1" stop-color="#5b4130"/>
    </linearGradient>
    <linearGradient id="${id}haze" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${haze}" stop-opacity="0"/><stop offset="1" stop-color="${haze}" stop-opacity="${(hz * 0.85).toFixed(2)}"/>
    </linearGradient>
    <filter id="${id}smog" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.0018 0.006" numOctaves="3" seed="${Math.floor(r() * 100)}"/>
      <feColorMatrix values="0 0 0 0 ${(parseInt(haze.slice(1, 3), 16) / 255).toFixed(2)} 0 0 0 0 ${(parseInt(haze.slice(3, 5), 16) / 255).toFixed(2)} 0 0 0 0 ${(parseInt(haze.slice(5, 7), 16) / 255).toFixed(2)} 1.6 0 0 0 -0.55"/>
    </filter>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#${id}sky)"/>
  <rect width="${W}" height="${H}" fill="url(#${id}glow)"/>
  <circle cx="${sunX}" cy="455" r="44" fill="#f8e2bd" opacity="${(0.9 - hz * 0.75).toFixed(2)}"/>`;

  const layers = mountains
    ? [[470, 190, "url(#" + id + "snow)", 0.55], [575, 150, "#3f2d22", 0.52], [670, 110, "#2a1e17", 0.5], [770, 70, "#18120e", 0.45]]
    : [[650, 40, "#4a3628", 0.5], [700, 34, "#2e2219", 0.5], [760, 26, "#1a130f", 0.45]];
  layers.forEach(([base, amp, fill, rough], k) => {
    s += `<path d="${ridgePath(r, W, H, base, amp, rough, 64)}" fill="${fill}"/>`;
    if (k < layers.length - 1) {
      s += `<rect y="${base - amp - 60}" width="${W}" height="${H - base + amp + 60}" fill="url(#${id}haze)" opacity="${(0.55 - k * 0.12).toFixed(2)}"/>`;
    }
  });

  if (opts.city !== false) {
    let x = -10;
    let b = "", win = "";
    const ground = H - 20;
    while (x < W) {
      const bw = 22 + r() * 46;
      const tall = r() < 0.12;
      const bh = (tall ? 150 : 40) + r() * (tall ? 120 : 80);
      b += `<rect x="${x.toFixed(1)}" y="${(ground - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${(bh + 20).toFixed(1)}"/>`;
      for (let wy = ground - bh + 10; wy < ground - 6; wy += 11) {
        for (let wx = x + 5; wx < x + bw - 6; wx += 8) {
          if (r() < 0.16) win += `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="3" height="4.5"/>`;
        }
      }
      x += bw + 2 + r() * 6;
    }
    s += `<g fill="#0c0907">${b}</g><g fill="#f2c27a" opacity=".55">${win}</g>`;
    // Мұржалар мен түтін бағандары
    for (let c = 0; c < 3; c++) {
      const cx = 200 + r() * 1200;
      s += `<rect x="${cx}" y="${ground - 230}" width="14" height="230" fill="#0c0907"/>`;
      s += `<path d="M${cx + 7} ${ground - 232} C ${cx - 40} ${ground - 330}, ${cx + 120} ${ground - 380}, ${cx + 260} ${ground - 470}" stroke="${haze}" stroke-width="${40 + hz * 60}" stroke-linecap="round" fill="none" opacity="${(hz * 0.35).toFixed(2)}" style="filter:blur(18px)"/>`;
    }
  }
  s += `<rect width="${W}" height="${H}" filter="url(#${id}smog)" opacity="${(hz * 0.9).toFixed(2)}"/>
  <rect y="${H * 0.55}" width="${W}" height="${H * 0.45}" fill="url(#${id}haze)" opacity="${(hz * 0.6).toFixed(2)}"/>
  </svg>`;
  return s;
}

function mountScene(el, pm, opts) {
  if (!el) return;
  el.innerHTML = sceneSVG(pm, opts);
  el.dataset.pm = pm;
  if (el._atmos) el.appendChild(el._atmos.canvas);
}

// ---------- Түтін көздерінің текстуралары ----------
function textureSVG(kind, seed) {
  const id = "t" + (++sceneUid);
  const P = {
    coal:    { base: "#1d1612", col: [0.62, 0.56, 0.5], f: "0.006 0.018", a: "1.5 0 0 0 -0.45", glow: "#b86a3a" },
    tpp:     { base: "#2a231e", col: [0.86, 0.82, 0.76], f: "0.012 0.005", a: "1.7 0 0 0 -0.6", glow: null },
    car:     { base: "#16171a", col: [0.48, 0.52, 0.58], f: "0.0025 0.07", a: "1.6 0 0 0 -0.55", glow: "#c9a472" },
    burn:    { base: "#1c0f09", col: [0.55, 0.47, 0.42], f: "0.01 0.02", a: "1.6 0 0 0 -0.5", glow: "#e07a3a" },
    factory: { base: "#2b1b13", col: [0.66, 0.4, 0.24], f: "0.045 0.03", a: "1.2 0 0 0 -0.25", glow: null },
  }[kind];
  let extra = "";
  if (kind === "tpp") extra = `<g fill="#0e0a08"><rect x="60" y="250" width="26" height="150"/><rect x="120" y="210" width="22" height="190"/><rect x="190" y="270" width="30" height="130"/></g>`;
  if (kind === "car") extra = `<g fill="#f0c88a" opacity=".8"><circle cx="70" cy="330" r="4"/><circle cx="96" cy="330" r="4"/><circle cx="200" cy="350" r="3"/><circle cx="220" cy="350" r="3"/></g>`;
  return `<svg viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <filter id="${id}" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="${P.f}" numOctaves="4" seed="${seed || 3}"/>
        <feColorMatrix values="0 0 0 0 ${P.col[0]} 0 0 0 0 ${P.col[1]} 0 0 0 0 ${P.col[2]} ${P.a}"/>
      </filter>
      <radialGradient id="${id}g" cx="50%" cy="100%" r="70%"><stop offset="0" stop-color="${P.glow || P.base}" stop-opacity=".75"/><stop offset="1" stop-color="${P.glow || P.base}" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="300" height="400" fill="${P.base}"/>
    ${P.glow ? `<rect width="300" height="400" fill="url(#${id}g)"/>` : ""}
    <rect width="300" height="400" filter="url(#${id})"/>
    ${extra}
  </svg>`;
}

// ---------- Ауа деректері (Open-Meteo, CAMS) ----------
const AIR_TTL = 10 * 60 * 1000;
let airMem = null;

async function loadAir(force) {
  if (!force && airMem && Date.now() - airMem.at < AIR_TTL) return airMem.data;
  if (!force) {
    try {
      const c = JSON.parse(sessionStorage.getItem("taza-air"));
      if (c && Date.now() - c.at < AIR_TTL) { airMem = c; return c.data; }
    } catch (e) { /* no cache */ }
  }
  const url = "https://air-quality-api.open-meteo.com/v1/air-quality"
    + `?latitude=${CITIES.map((c) => c.lat).join(",")}`
    + `&longitude=${CITIES.map((c) => c.lon).join(",")}`
    + "&current=pm2_5,pm10,nitrogen_dioxide,us_aqi"
    + "&hourly=pm2_5&forecast_days=3&timezone=auto";
  const res = await fetch(url);
  if (!res.ok) throw new Error("HTTP " + res.status);
  const json = await res.json();
  const data = Array.isArray(json) ? json : [json];
  airMem = { at: Date.now(), data };
  try { sessionStorage.setItem("taza-air", JSON.stringify(airMem)); } catch (e) { /* ignore */ }
  return data;
}

function airError(e) {
  return `<p class="err">Деректерді жүктеу мүмкін болмады (${esc(e.message)}). Интернетті тексеріп, бетті жаңартыңыз.</p>`;
}

function currentIndex(d) {
  const t = d.current.time.slice(0, 13) + ":00";
  const i = d.hourly.time.indexOf(t);
  return i < 0 ? 0 : i;
}

function dayLabel(t, base) {
  const day = t.slice(0, 10);
  if (day === base) return "бүгін";
  const b = new Date(base + "T00:00:00Z");
  b.setUTCDate(b.getUTCDate() + 1);
  return day === b.toISOString().slice(0, 10) ? "ертең" : "бүрсігүні";
}

function bestAndWorst(d) {
  const start = currentIndex(d);
  const pm = d.hourly.pm2_5, t = d.hourly.time;
  const end = Math.min(pm.length, start + 36);
  let best = null, worst = null;
  for (let i = start; i < end - 1; i++) {
    if (pm[i] == null || pm[i + 1] == null) continue;
    const h = +t[i].slice(11, 13);
    const avg = (pm[i] + pm[i + 1]) / 2;
    if (h >= 7 && h <= 20 && (best === null || avg < best.avg)) best = { i, avg };
    if (worst === null || pm[i] > worst.v) worst = { i, v: pm[i] };
  }
  return { best, worst };
}

function bestLabel(d) {
  const { best } = bestAndWorst(d);
  if (!best) return "—";
  if (best.i === currentIndex(d)) return "қазір";
  const t = d.hourly.time[best.i];
  const day = dayLabel(t, d.current.time.slice(0, 10));
  return (day === "бүгін" ? "" : day + " ") + t.slice(11, 16);
}

function whoText(pm) {
  const times = pm / WHO_DAILY;
  return times > 1
    ? `ДДСҰ нормасынан <em>${times.toFixed(1)} есе</em> жоғары`
    : `ДДСҰ нормасы <em>шегінде</em>`;
}

function countUp(el, to) {
  const from = parseFloat(el.textContent) || 0;
  const t0 = performance.now();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function step(now) {
    const k = reduce ? 1 : Math.min(1, (now - t0) / 1000);
    const e = 1 - Math.pow(1 - k, 3);
    el.textContent = Math.round(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function rankingHTML(data, selIdx, limit, asLinks) {
  const rows = data.map((d, i) => ({ i, pm: d.current.pm2_5 })).sort((a, b) => b.pm - a.pm).slice(0, limit || data.length);
  const max = Math.max(...data.map((d) => d.current.pm2_5), 1);
  return rows.map((r, n) => {
    const lv = levelOf(r.pm);
    const tag = asLinks ? "a" : "button";
    const extra = asLinks ? `href="monitor.html?city=${r.i}"` : `type="button" data-i="${r.i}"`;
    return `<${tag} ${extra} class="rank-row ${r.i === selIdx ? "sel" : ""}" title="${lv.label}">
      <span class="n">${String(n + 1).padStart(2, "0")}</span>
      <span><span class="name">${CITIES[r.i].name}</span>
        <span class="track"><span class="fill" style="width:${(r.pm / max) * 100}%;background:${lv.color}"></span></span></span>
      <span class="v" style="color:${lv.color}">${fmt(r.pm)}</span>
    </${tag}>`;
  }).join("");
}

// ---------- Навигация, футер, анимация ----------
const PAGES = [
  ["index.html", "Басты бет"],
  ["monitor.html", "Монитор"],
  ["map.html", "Карта"],
  ["solutions.html", "Шешімдер"],
  ["health.html", "Денсаулық"],
  ["report.html", "Хабарлау"],
  ["about.html", "Жоба туралы"],
];

function renderChrome() {
  const here = document.body.dataset.page;
  const nav = $("nav");
  if (nav) {
    nav.className = "nav";
    nav.innerHTML = `
      <div class="wrap nav-in">
        <a class="logo" href="index.html" aria-label="ТазаАуа, басты бет"><span class="logo-mark" aria-hidden="true">${logoSVG({ compact: true, uid: "nl" })}</span><span class="logo-txt"><b>ТазаАуа</b><small>Таза ауа · Қазақстан</small></span></a>
        <nav class="links" aria-label="Негізгі мәзір">
          ${PAGES.map(([href, label]) => `<a href="${href}" class="${href === here ? "active" : ""}">${label}</a>`).join("")}
        </nav>
        <div class="nav-cta">
          <a class="btn btn-gold btn-sm" href="monitor.html">Ауаны тексеру ${icon("arrow")}</a>
          <button class="burger" type="button" aria-label="Мәзір" aria-expanded="false">
            <svg class="i" viewBox="0 0 24 24"><path d="M4 8h16M4 16h16"/></svg>
          </button>
        </div>
      </div>`;
    const burger = nav.querySelector(".burger");
    burger.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      burger.setAttribute("aria-expanded", open);
    });
    const onScroll = () => nav.classList.toggle("scrolled", window.scrollY > 30);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }
  const foot = $("foot");
  if (foot) {
    foot.className = "site";
    foot.innerHTML = `
      <div class="wrap">
        <div class="foot-cta">
          <div class="foot-brand">
            <div class="seal" aria-hidden="true">${logoSVG({ text: true, uid: "fs" })}</div>
            <h3>Таза ауаны<br><em>бірге құрайық.</em></h3>
          </div>
          <div>
            <p>Ауаны тексеріңіз, түтін көзін белгілеңіз, жақындарыңызға айтыңыз. Әр әрекет маңызды.</p>
            <a class="btn btn-gold" href="report.html">Түтін туралы хабарлау ${icon("arrow")}</a>
          </div>
          <div class="meta">
            <div>${icon("wind")}<span>Деректер: Open-Meteo Air Quality API, Copernicus CAMS моделі, сағат сайын жаңарады</span></div>
            <div>${icon("shield")}<span>PM2.5 деңгейлері US EPA (2024) шкаласы бойынша. ДДСҰ ұсынысы: тәулігіне ${WHO_DAILY} мкг/м³</span></div>
            <div>${icon("send")}<span>${BOT_URL ? `<a href="${BOT_URL}" target="_blank" rel="noopener">Telegram-бот</a>: таңғы шолу мен ескертулер` : "Telegram-бот жақында іске қосылады"}</span></div>
          </div>
        </div>
        <div class="foot-bottom">
          <a class="logo" href="index.html"><span class="logo-mark" aria-hidden="true">${logoSVG({ compact: true, uid: "fl" })}</span><span class="logo-txt"><b>ТазаАуа</b><small>Таза ауа · Қазақстан</small></span></a>
          <nav class="foot-links" aria-label="Футер мәзірі">${PAGES.map(([href, label]) => `<a href="${href}">${label}</a>`).join("")}</nav>
          <span class="foot-tag">Таза ауа — таза болашақ</span>
        </div>
        <p class="foot-note">Кеңестер жалпы сипатта және дәрігердің кеңесін алмастырмайды. Деректер модельдің болжамы, жердегі датчиктің өлшемі емес.</p>
      </div>`;
  }
  // Ішкі беттердің бас бөлігіне пейзаж қосу
  document.querySelectorAll(".page-head").forEach((head, k) => {
    if (head.querySelector(".scene")) return;
    const sc = document.createElement("div");
    sc.className = "scene shade";
    sc.setAttribute("aria-hidden", "true");
    sc.dataset.pm = +head.dataset.pm || 40;
    sc.innerHTML = sceneSVG(+head.dataset.pm || 40, {
      seed: +head.dataset.seed || 11 + k,
      city: head.dataset.city !== "false",
      sun: head.dataset.sun ? +head.dataset.sun : 0.78,
    });
    head.prepend(sc);
  });
  fillIcons();
}

function botButton(el, cls) {
  if (!el) return;
  if (BOT_URL) {
    el.outerHTML = `<a class="${cls}" href="${BOT_URL}" target="_blank" rel="noopener">Telegram-ботты ашу ${icon("arrow")}</a>`;
  } else {
    el.outerHTML = `<span class="${cls}" style="opacity:.65;cursor:default">Бот жақында іске қосылады</span>`;
  }
}

function initReveal() {
  const els = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window)) { els.forEach((e) => e.classList.add("in")); return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
  }, { threshold: 0.12 });
  els.forEach((e) => io.observe(e));
}

renderChrome();
document.addEventListener("DOMContentLoaded", initReveal);
if (document.readyState !== "loading") initReveal();
