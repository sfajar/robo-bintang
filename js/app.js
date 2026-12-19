import { say, sfx, unlockAudio, onSpeech, onVoiceCheck, stopSpeech, preloadVoice, voiceClipsAvailable } from './audio.js';
import {
  pick, GAME_LEVELS, missionOutcome, settleWithin, migrateUnlocked,
  loadPlayClock, addPlay, timeUp, mustRestNow, lastMission, startRest, freshPlay, isResting,
} from './logic.js';
import { line, joinSpeech, VOICE_LINES } from './voice-lines.js';
import * as math from './games/math.js';
import * as spell from './games/spell.js';
import * as maze from './games/maze.js';
import * as match from './games/match.js';
import * as snake from './games/snake.js';
import { showRest } from './rest.js';

const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const fx = $('#fx');
const bubble = $('#bubble');
const robo = $('#robo');
const homeBtn = $('#homeBtn');
const starCountEl = $('#starCount');

// ---------- Robo (SVG) ----------
export const ROBO_SVG = `
<svg viewBox="0 0 120 140" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="rb" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#e9f6ff"/><stop offset="1" stop-color="#9fd8ff"/>
    </linearGradient>
    <linearGradient id="rbb" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#7fd0ff"/><stop offset="1" stop-color="#3a9be0"/>
    </linearGradient>
  </defs>
  <line x1="60" y1="8" x2="60" y2="26" stroke="#c9d6ff" stroke-width="5" stroke-linecap="round"/>
  <circle class="robo-antenna-light" cx="60" cy="8" r="8" fill="#ffd23f"/>
  <rect x="14" y="24" width="92" height="70" rx="26" fill="url(#rb)" stroke="#5b3cc4" stroke-width="4"/>
  <rect x="4" y="46" width="12" height="24" rx="6" fill="#ff6fb5"/>
  <rect x="104" y="46" width="12" height="24" rx="6" fill="#ff6fb5"/>
  <rect x="26" y="38" width="68" height="40" rx="18" fill="#2b1b78"/>
  <circle class="robo-eye" cx="45" cy="56" r="9" fill="#3ee6b0"/><circle class="robo-eye-shine" cx="48" cy="53" r="3" fill="#fff"/>
  <circle class="robo-eye" cx="75" cy="56" r="9" fill="#3ee6b0"/><circle class="robo-eye-shine" cx="78" cy="53" r="3" fill="#fff"/>
  <path class="robo-mouth" d="M50 68 Q60 76 70 68" stroke="#3ee6b0" stroke-width="4" fill="none" stroke-linecap="round"/>
  <circle cx="32" cy="72" r="4" fill="#ff6fb5" opacity=".7"/><circle cx="88" cy="72" r="4" fill="#ff6fb5" opacity=".7"/>
  <rect x="34" y="96" width="52" height="34" rx="12" fill="url(#rbb)" stroke="#5b3cc4" stroke-width="4"/>
  <circle cx="60" cy="113" r="7" fill="#ffd23f"/>
  <rect x="20" y="100" width="14" height="8" rx="4" fill="#9fd8ff"/>
  <rect x="86" y="100" width="14" height="8" rx="4" fill="#9fd8ff"/>
</svg>`;

$('#roboBody').innerHTML = ROBO_SVG;
$('.start-robo').innerHTML = ROBO_SVG;

// ---------- Langit berbintang ----------
function buildSky() {
  const sky = $('#sky');
  const n = Math.round(Math.min(140, (innerWidth * innerHeight) / 9000));
  for (let i = 0; i < n; i++) {
    const s = document.createElement('div');
    const big = Math.random() < 0.12;
    s.className = 'twinkle' + (big ? ' big' : '');
    if (big) {
      s.textContent = pick(['✦', '✧', '⋆']);
      s.style.color = pick(['#ffd23f', '#ffffff', '#b48cff', '#4cc9ff']);
      s.style.setProperty('--size', 12 + Math.random() * 14 + 'px');
    } else {
      const size = 1 + Math.random() * 2.5;
      s.style.width = s.style.height = size + 'px';
    }
    s.style.left = Math.random() * 100 + '%';
    s.style.top = Math.random() * 90 + '%';
    s.style.setProperty('--d', 2 + Math.random() * 3 + 's');
    s.style.setProperty('--delay', -Math.random() * 4 + 's');
    sky.appendChild(s);
  }
  setInterval(() => {
    const m = document.createElement('div');
    m.className = 'shooting';
    m.style.left = 50 + Math.random() * 50 + '%';
    m.style.top = Math.random() * 35 + '%';
    sky.appendChild(m);
    setTimeout(() => m.remove(), 1500);
  }, 5000);
}
buildSky();

// ---------- Robo bicara ----------
let bubbleTimer;
onSpeech('start', (text) => {
  clearTimeout(bubbleTimer);
  bubble.textContent = text;
  bubble.classList.add('show');
  robo.classList.add('talking');
});
onSpeech('end', () => {
  robo.classList.remove('talking');
  bubbleTimer = setTimeout(() => bubble.classList.remove('show'), 1800);
});

let lastPrompt = null;
let lastHold = null; // tombol yang diredupkan saat soal terakhir dibacakan
let roboBusy = 0; // > 0: Robo sedang membacakan soal/membantu/mengumumkan hasil

/**
 * Ucapkan instruksi utama (bisa diulang dengan menyentuh Robo). holdEls = tombol jawaban
 * yang redup selama instruksi dibacakan, juga setiap kali diulang.
 */
function instruct(speech, holdEls = null) {
  lastPrompt = speech;
  lastHold = holdEls;
  const p = say(speech);
  if (holdEls) holdUntil(holdEls, p);
  return p;
}
$('#roboBody').addEventListener('pointerdown', () => {
  sfx.robot();
  // Robo sedang bicara soal/membantu: jangan dipotong (dan jangan membuka tombol lebih awal)
  if (roboBusy) return;
  instruct(lastPrompt || line('menu'), lastHold);
});

// ---------- Bintang ----------
let stars = Number(localStorage.getItem('rb-stars') || 0);
starCountEl.textContent = stars;

function addStar(fromEl) {
  const target = $('#stars').getBoundingClientRect();
  const r = fromEl ? fromEl.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  const s = document.createElement('div');
  s.className = 'fly-star';
  s.textContent = '⭐';
  s.style.left = r.left + r.width / 2 - 24 + 'px';
  s.style.top = r.top + r.height / 2 - 24 + 'px';
  fx.appendChild(s);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    s.style.left = target.left + 4 + 'px';
    s.style.top = target.top - 6 + 'px';
    s.style.transform = 'scale(.6) rotate(360deg)';
  }));
  setTimeout(() => {
    s.remove();
    stars += 1;
    localStorage.setItem('rb-stars', stars);
    starCountEl.textContent = stars;
    const box = $('#stars');
    box.classList.remove('bump');
    void box.offsetWidth;
    box.classList.add('bump');
    sfx.pop();
  }, 820);
}

const PRAISE = ['praise_1', 'praise_2', 'praise_3', 'praise_4', 'praise_5', 'praise_6', 'praise_7'];
const RETRY = ['retry_1', 'retry_2', 'retry_3', 'retry_4'];
const HELPED = ['helped_1', 'helped_2', 'helped_3'];

function confetti(x = innerWidth / 2, y = innerHeight / 2, count = 26) {
  const bits = ['⭐', '✨', '🌟', '💫', '🚀', '🪐', '🎈', '🤖'];
  for (let i = 0; i < count; i++) {
    const c = document.createElement('div');
    c.className = 'confetti';
    c.textContent = pick(bits);
    const ang = Math.random() * Math.PI * 2;
    const dist = 120 + Math.random() * 260;
    c.style.left = x + 'px';
    c.style.top = y + 'px';
    c.style.setProperty('--x', Math.cos(ang) * dist + 'px');
    c.style.setProperty('--y', Math.sin(ang) * dist + 120 + 'px');
    c.style.setProperty('--r', (Math.random() - 0.5) * 720 + 'deg');
    c.style.setProperty('--s', 20 + Math.random() * 26 + 'px');
    c.style.setProperty('--t', 1.2 + Math.random() * 0.8 + 's');
    fx.appendChild(c);
    setTimeout(() => c.remove(), 2200);
  }
}

function centerOf(el) {
  if (!el) return [innerWidth / 2, innerHeight / 2];
  const r = el.getBoundingClientRect();
  return [r.left + r.width / 2, r.top + r.height / 2];
}

/**
 * Soal selesai dengan benar. star = benar pada percobaan pertama: bintang terbang + pujian.
 * Tanpa star (sudah dibantu Robo): tetap dipuji, confetti kecil, tanpa bintang.
 */
async function celebrate(el, extraSpeech = null, star = true) {
  sfx.good();
  confetti(...centerOf(el), star ? 26 : 10);
  if (star) addStar(el);
  await say(joinSpeech(line(pick(star ? PRAISE : HELPED)), extraSpeech));
}

/** Benar di tengah soal (mis. satu pasangan cocok): pujian tanpa bintang. */
async function cheer(el, extraSpeech = null) {
  sfx.good();
  confetti(...centerOf(el), 10);
  await say(joinSpeech(line(pick(PRAISE)), extraSpeech));
}

/** Selama `promise` berjalan (paling lama maxMs), sentuhan Robo tidak memotong ucapannya. */
function busyWhile(promise, maxMs) {
  roboBusy += 1;
  return settleWithin(promise, maxMs).then(() => { roboBusy -= 1; });
}

// Berapa "tahanan" yang sedang aktif per elemen (bisa bertumpuk).
const holds = new WeakMap();
/**
 * Redupkan tombol jawaban selama `promise` berjalan (biasanya Robo bicara), supaya anak
 * mendengar dulu. Paling lama maxMs, supaya tidak terkunci bila suara gagal diputar.
 */
function holdUntil(els, promise, maxMs = 10000) {
  const list = [].concat(els).filter(Boolean);
  for (const e of list) {
    holds.set(e, (holds.get(e) || 0) + 1);
    e.classList.add('waiting');
  }
  return busyWhile(promise, maxMs).then(() => {
    for (const e of list) {
      const n = (holds.get(e) || 1) - 1;
      holds.set(e, n);
      if (n <= 0) e.classList.remove('waiting');
    }
  });
}

/** Selesai satu ronde besar / naik level. */
async function bigWin(speech = line('praise_7'), banner = null) {
  sfx.win();
  const b = document.createElement('div');
  b.className = 'banner';
  b.textContent = banner || pick(['HORE! 🎉', 'HEBAT! 🚀', 'JUARA! 🏆', 'KEREN! 🌟']);
  fx.appendChild(b);
  confetti(innerWidth / 2, innerHeight * 0.4, 50);
  setTimeout(() => b.remove(), 1700);
  await say(speech);
}

/** Jawaban salah: goyang (+ "coba lagi" bila speak), tanpa hukuman. */
function oops(el, speak = true) {
  sfx.bad();
  if (el) {
    el.classList.remove('wobble');
    void el.offsetWidth;
    el.classList.add('wobble');
  }
  return speak ? say(line(pick(RETRY))) : Promise.resolve();
}

// ---------- Navigasi ----------
const GAMES = [
  { id: 'math', mod: math, icon: '🧮', label: 'Berhitung', bg: 'linear-gradient(160deg,#ffb86b,#ff7b39)', shade: '#c4521b' },
  { id: 'spell', mod: spell, icon: '🍎', label: 'Mengeja', bg: 'linear-gradient(160deg,#ff9ad1,#ff4fa3)', shade: '#b8236e' },
  { id: 'maze', mod: maze, icon: '🌀', label: 'Labirin', bg: 'linear-gradient(160deg,#7fe0ff,#2fa8f0)', shade: '#1a6fae' },
  { id: 'match', mod: match, icon: '🧩', label: 'Cocokkan', bg: 'linear-gradient(160deg,#8ef5cf,#21c995)', shade: '#11865f' },
  { id: 'snake', mod: snake, icon: '🐍', label: 'Ular Tangga', bg: 'linear-gradient(160deg,#c9a8ff,#8a5cf0)', shade: '#5a32b8' },
];

// ---------- Level ----------
// rb-unlocked: { math: 2, ... } = level tertinggi yang sudah terbuka (mulai dari 1)
// rb-levels-v '2' = sudah memakai 10 level; kemajuan dari versi lama dipindahkan sekali.
const unlockedMap = (() => {
  let m = JSON.parse(localStorage.getItem('rb-unlocked') || '{}');
  if (localStorage.getItem('rb-levels-v') !== '2') {
    m = migrateUnlocked(m);
    localStorage.setItem('rb-unlocked', JSON.stringify(m));
    localStorage.setItem('rb-levels-v', '2');
  }
  return m;
})();
const unlockedOf = (id) => unlockedMap[id] || 1;
function unlock(id, levelNumber) {
  unlockedMap[id] = Math.max(unlockedOf(id), levelNumber);
  localStorage.setItem('rb-unlocked', JSON.stringify(unlockedMap));
}

const titleEl = $('#title');
function showTitle() {
  titleEl.className = '';
  titleEl.textContent = 'Robo Bintang';
}

let cleanup = null;
let session = null; // misi yang sedang dimainkan
let screen = 'start'; // start | menu | picker | play | end | rest
let endTalking = false; // layar hasil: Robo masih mengumumkan bintang
let stageGen = 0; // bertambah setiap layar diganti

/**
 * Satu misi di satu level: beberapa soal, masing-masing mengisi satu ruas bahan bakar roket
 * (emas = bintang, biru = dibantu Robo). Setelah soal terakhir, tampil layar hasil misi.
 */
function makeSession(g, level) {
  const { mission, levels } = GAME_LEVELS[g.id];
  const results = []; // true = bintang, false = dibantu

  function render(bump = false) {
    titleEl.className = 'level-title';
    if (!mission) { // panjang bebas (ular tangga): tanpa bahan bakar
      titleEl.innerHTML = `<span class="lv-badge">${g.icon} Level ${level + 1}</span>`;
      return;
    }
    const segs = Array.from({ length: mission }, (_, i) => {
      const r = results[i];
      const cls = r === undefined ? '' : r ? ' star' : ' helped';
      return `<span class="seg${cls}${bump && i === results.length - 1 ? ' pop' : ''}"></span>`;
    }).join('');
    titleEl.innerHTML = `<span class="lv-badge">${g.icon} Level ${level + 1}</span>`
      + `<span class="fuel">${segs}<span class="fuel-rocket">🚀</span></span>`;
  }
  render();

  const self = {
    get level() { return level; },
    get config() { return levels[level]; },
    /**
     * Panggil saat satu soal selesai. star = benar pada percobaan pertama.
     * Mengembalikan true bila misi masih ada soal berikutnya.
     */
    async done(star) {
      if (session !== self) return false; // anak sudah pindah layar
      results.push(Boolean(star));
      render(true);
      if (results.length < mission) return true;
      endMission(g, level, results.filter(Boolean).length);
      return false;
    },
    /** Misi panjang bebas: catat satu soal (star = benar pada percobaan pertama). */
    record(star) {
      if (session !== self) return;
      results.push(Boolean(star));
    },
    /** Misi panjang bebas selesai; won = anak menang (ular tangga). */
    finish({ won = null } = {}) {
      if (session !== self) return;
      endMission(g, level, results.filter(Boolean).length, { total: results.length, won });
    },
  };
  return self;
}

/** Layar hasil misi: roket meluncur, bintang misi ini, naik level bila lulus. */
function endMission(g, level, stars, { total = GAME_LEVELS[g.id].mission, won = null } = {}) {
  const { levels } = GAME_LEVELS[g.id];
  const out = missionOutcome(stars, total, level, levels.length);
  clearStage();
  screen = 'end';
  endTalking = true;
  lastPrompt = line('mission_next'); // menyentuh Robo di layar ini tidak membacakan soal lama
  homeBtn.hidden = false;
  if (out.leveledUp) unlock(g.id, out.nextLevel + 1);
  titleEl.className = 'level-title';
  titleEl.innerHTML = `<span class="lv-badge">${g.icon} Level ${out.nextLevel + 1}</span>`;

  const box = document.createElement('div');
  box.className = 'mission-end';
  const rocket = document.createElement('div');
  rocket.className = 'mission-rocket';
  rocket.textContent = won === true ? '🏆' : '🚀';
  const row = document.createElement('div');
  row.className = 'mission-stars' + (total > 6 ? ' many' : '');
  for (let i = 0; i < total; i++) {
    const s = document.createElement('span');
    s.className = i < stars ? 'on' : 'off';
    s.textContent = i < stars ? '⭐' : '☆';
    s.style.setProperty('--i', 0.6 + i * (total > 6 ? 0.1 : 0.18) + 's');
    row.appendChild(s);
  }
  const buttons = document.createElement('div');
  buttons.className = 'mission-buttons';
  const again = document.createElement('button');
  again.className = 'mission-btn again';
  again.innerHTML = '<span>🚀</span> Misi lagi';
  again.setAttribute('aria-label', 'Misi lagi');
  again.addEventListener('click', () => { sfx.tap(); startLevel(g, out.nextLevel); });
  const back = document.createElement('button');
  back.className = 'mission-btn back';
  back.innerHTML = '<span>🏠</span> Pilih permainan';
  back.setAttribute('aria-label', 'Pilih permainan');
  back.addEventListener('click', () => { sfx.tap(); home(); });
  buttons.append(again, back);
  box.append(rocket, row, buttons);
  stage.appendChild(box);

  // ular tangga: siapa yang menang; permainan lain: berapa bintang
  const result = won === null ? line(`mission_stars_${stars}`) : line(won ? 'snake_win' : 'snake_robo_win');
  const talk = out.passed
    ? bigWin(
      joinSpeech(result, out.leveledUp ? line(`levelup_${out.nextLevel + 1}`) : line('all_done')),
      out.leveledUp ? `NAIK LEVEL ${out.nextLevel + 1}! 🚀` : 'JUARA! 🏆',
    )
    : say(joinSpeech(result, line(won === null ? 'mission_again' : 'snake_again')));
  busyWhile(talk, 20000); // pengumuman bintang & naik level tidak terpotong sentuhan Robo
  talk.then(() => {
    endTalking = false;
    if (!box.isConnected) return;
    // waktu main habis selama misi ini: setelah pengumuman, istirahat (bukan menu)
    if (timeUp(play)) goRest(true);
    else instruct(line('mission_next'));
  });
}

function clearStage() {
  if (cleanup) { cleanup(); cleanup = null; }
  stageGen += 1;
  robo.classList.remove('sleeping');
  session = null;
  lastHold = null;
  stopSpeech();
  stage.innerHTML = '';
}

function home(speak = true) {
  if (restGate()) return;
  clearStage();
  screen = 'menu';
  showTitle();
  homeBtn.hidden = true;
  const menu = document.createElement('div');
  menu.className = 'menu';
  GAMES.forEach((g, i) => {
    const b = document.createElement('button');
    b.className = 'menu-card';
    b.style.setProperty('--bg', g.bg);
    b.style.setProperty('--shade', g.shade);
    b.style.setProperty('--i', i * 0.08 + 's');
    b.innerHTML = `<span class="card-level">Level ${unlockedOf(g.id)}</span><span class="icon">${g.icon}</span><span>${g.label}</span>`;
    b.addEventListener('click', () => { sfx.tap(); openPicker(g); });
    menu.appendChild(b);
  });
  stage.appendChild(menu);
  if (speak) instruct(line('menu'));
}

const PLANET_COLORS = [
  ['#ffd23f', '#f59f00'], ['#ff9ad1', '#e64980'], ['#7fe0ff', '#1c7ed6'],
  ['#8ef5cf', '#0ca678'], ['#c9a8ff', '#7048e8'], ['#ffb86b', '#e8590c'],
  ['#ff8787', '#e03131'], ['#c0eb75', '#66a80f'], ['#91a7ff', '#4263eb'], ['#ffe066', '#f08c00'],
];

/** Layar pilih level: setiap level adalah planet. */
function openPicker(g) {
  if (restGate()) return;
  clearStage();
  screen = 'picker';
  homeBtn.hidden = false;
  titleEl.className = '';
  titleEl.textContent = g.label;
  const { levels } = GAME_LEVELS[g.id];
  const open = unlockedOf(g.id);

  const wrap = document.createElement('div');
  wrap.className = 'picker';
  levels.forEach((lv, i) => {
    const n = i + 1;
    const locked = n > open;
    const b = document.createElement('button');
    b.className = 'planet-btn' + (locked ? ' locked' : '') + (n === open ? ' current' : '');
    const [c1, c2] = PLANET_COLORS[i % PLANET_COLORS.length];
    b.style.setProperty('--c1', c1);
    b.style.setProperty('--c2', c2);
    b.style.setProperty('--i', i * 0.07 + 's');
    b.innerHTML = `<span class="orb">${locked ? '🔒' : n}${n === open ? '<span class="here">🤖</span>' : ''}</span><span class="lv-label">${lv.label}</span>`;
    b.setAttribute('aria-label', `Level ${n}${locked ? ', terkunci' : ''}`);
    b.addEventListener('click', () => {
      if (locked) {
        oops(b);
        say(line('locked'));
        return;
      }
      sfx.tap();
      startLevel(g, i);
    });
    wrap.appendChild(b);
  });
  stage.appendChild(wrap);
  instruct(line(open === 1 ? 'pick_first' : 'pick_more'));
}

async function startLevel(g, levelIndex) {
  if (restGate()) return;
  clearStage();
  screen = 'play';
  homeBtn.hidden = false;
  if (lastMission(play)) {
    // sisa waktu 2 menit atau kurang: anak diberi tahu ini misi terakhir sebelum istirahat
    const gen = stageGen;
    const note = document.createElement('div');
    note.className = 'last-mission';
    note.innerHTML = '<span class="lm-moon">🌙</span><span class="lm-text">Misi terakhir</span>';
    stage.appendChild(note);
    await busyWhile(say(line('rest_last')), 8000);
    if (gen !== stageGen) return; // anak sudah pindah layar
    note.remove();
  }
  session = makeSession(g, levelIndex);
  cleanup = g.mod.start(stage, api, session) || null;
}

homeBtn.addEventListener('click', () => { sfx.tap(); home(); });

// ---------- Batas main: 15 menit, lalu istirahat 1 jam ----------
const readPlay = () => { try { return JSON.parse(localStorage.getItem('rb-play')); } catch { return null; } };
let play = loadPlayClock(readPlay(), Date.now());
const savePlay = () => localStorage.setItem('rb-play', JSON.stringify(play));
let started = false; // tombol ▶ sudah ditekan

/** Waktunya istirahat? Tampilkan layar istirahat dan kembalikan true. */
function restGate() {
  if (isResting(play, Date.now())) { goRest(false); return true; }
  if (timeUp(play)) { goRest(true); return true; }
  return false;
}

/** Layar istirahat. fresh = istirahat baru dimulai sekarang (bukan halaman dibuka lagi saat istirahat). */
function goRest(fresh) {
  if (fresh) { play = startRest(Date.now()); savePlay(); }
  clearStage();
  screen = 'rest';
  homeBtn.hidden = true;
  titleEl.className = '';
  titleEl.textContent = 'Istirahat';
  robo.classList.add('sleeping');
  const wake = () => { play = freshPlay(Date.now()); savePlay(); };
  cleanup = showRest(stage, api, {
    getState: () => play,
    onOver: () => {
      wake();
      home(false);
      instruct(line('rest_over')).then(() => { if (screen === 'menu') lastPrompt = line('menu'); });
    },
    onUnlock: () => { wake(); home(); },
  });
  instruct(line(fresh ? 'rest_time' : 'rest_still')).then(() => { if (screen === 'rest') lastPrompt = line('rest_still'); });
}

// Hitung waktu bermain tiap detik, hanya saat halaman terlihat (HP dikunci / pindah aplikasi = berhenti).
let lastTick = performance.now();
document.addEventListener('visibilitychange', () => { lastTick = performance.now(); });
setInterval(() => {
  const t = performance.now();
  const dt = Math.min(t - lastTick, 5000);
  lastTick = t;
  if (!started || screen === 'rest' || document.visibilityState !== 'visible') return;
  play = addPlay(play, dt, Date.now());
  savePlay();
  // waktu habis: di menu / pilih level / layar hasil (setelah pengumuman) langsung istirahat;
  // di tengah misi, misi boleh selesai, tapi paling lama 5 menit lagi
  const idle = screen === 'menu' || screen === 'picker' || (screen === 'end' && !endTalking);
  if (mustRestNow(play) || (timeUp(play) && idle)) goRest(true);
}, 1000);

export const api = { say, instruct, stopSpeech, sfx, celebrate, cheer, holdUntil, bigWin, oops, confetti, addStar, home };

// ---------- Mulai ----------
// Pesan untuk orang tua tentang suara Robo.
const voiceNote = document.createElement('p');
voiceNote.className = 'voice-note';
voiceNote.hidden = true;
$('#startScreen').appendChild(voiceNote);
// Robo memakai rekaman suara; pesan di bawah hanya perlu bila rekaman tidak bisa dimuat
// (mis. halaman dibuka langsung dari file) sehingga dipakai suara bawaan perangkat.
// Beri waktu browser memuat daftar suara sebelum memutuskan.
setTimeout(async () => {
  if (await voiceClipsAvailable('hello')) return;
  onVoiceCheck(({ hasIndonesian, natural }) => {
    if (!hasIndonesian) {
      voiceNote.innerHTML = 'Untuk orang tua: suara <b>Bahasa Indonesia</b> belum terpasang di perangkat ini, jadi Robo akan berlogat Inggris. Lihat README untuk cara memasangnya.';
      voiceNote.hidden = false;
    } else if (!natural) {
      voiceNote.innerHTML = 'Tips untuk orang tua: suara Robo bisa lebih alami. Unduh suara Indonesia versi <b>Premium/Enhanced</b> (lihat README).';
      voiceNote.hidden = false;
    } else {
      voiceNote.hidden = true;
    }
  });
}, 1200);

$('#startBtn').addEventListener('click', () => {
  unlockAudio();
  sfx.win();
  $('#startScreen').classList.add('hide');
  started = true;
  lastTick = performance.now();
  // dibuka lagi saat masih istirahat (atau waktu sudah habis): langsung layar istirahat
  if (!restGate()) {
    home(false);
    say(line('hello')).then(() => { lastPrompt = line('menu'); });
  }
  // unduh rekaman yang sering dipakai (pujian, huruf, angka) supaya langsung terdengar
  preloadVoice(Object.keys(VOICE_LINES).filter((k) => /^(praise|retry|helped|help_|take_|need_|more_|seq_|first_ask|missing_ask|maze_locked|maze_open|letter|num|menu|pick)/.test(k)));
});
