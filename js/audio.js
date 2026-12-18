// Suara: Robo berbicara (rekaman audio/robo, cadangan Web Speech) + efek bunyi (WebAudio).
import { spokenLetters } from './logic.js';

let ctx = null;
let speechId = 0;
let voice = null;
const listeners = { start: [], end: [] };

// Pilih suara Indonesia yang paling alami. Suara "Premium/Enhanced/Siri" (Apple) dan
// "Google Bahasa Indonesia" (Chrome) jauh lebih manusiawi daripada suara standar.
export function voiceScore(v) {
  if (!v.lang || !v.lang.toLowerCase().replace('_', '-').startsWith('id')) return -1;
  const n = v.name.toLowerCase();
  let s = 1;
  if (/premium/.test(n)) s += 50;
  if (/enhanced|neural|natural|siri/.test(n)) s += 40;
  if (/google/.test(n)) s += 30;
  if (/female|wanita|gadis|damayanti/.test(n)) s += 2;
  return s;
}

function pickVoice() {
  if (!('speechSynthesis' in window)) return;
  const ranked = speechSynthesis.getVoices()
    .map((v) => [voiceScore(v), v])
    .filter(([sc]) => sc > 0)
    .sort((x, y) => y[0] - x[0]);
  voice = ranked.length ? ranked[0][1] : null;
}

const voiceWatchers = [];
const voiceInfo = () => ({ hasIndonesian: Boolean(voice), natural: voice ? voiceScore(voice) >= 30 : false, name: voice?.name });
/** Dipanggil setiap daftar suara berubah: fn({hasIndonesian, natural, name}). */
export function onVoiceCheck(fn) { voiceWatchers.push(fn); fn(voiceInfo()); }
function refreshVoices() {
  pickVoice();
  voiceWatchers.forEach((f) => f(voiceInfo()));
}
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.onvoiceschanged = refreshVoices;
}

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

/** Daftarkan pendengar 'start'/'end' ucapan Robo. Mengembalikan fungsi untuk melepasnya. */
export function onSpeech(type, fn) {
  listeners[type].push(fn);
  return () => { listeners[type] = listeners[type].filter((f) => f !== fn); };
}

// ---------- Rekaman suara Robo (audio/robo/*.mp3) ----------
// Byte mp3 disimpan semua (kecil); hasil decode hanya untuk yang baru dipakai (besar di memori).
const CLIP_DIR = 'audio/robo/';
const clipBytes = new Map(); // kunci -> Promise<ArrayBuffer|null>
const decoded = new Map(); // kunci -> AudioBuffer (maks DECODED_MAX, yang terlama dibuang)
const DECODED_MAX = 60;

function fetchClip(key) {
  if (!clipBytes.has(key)) {
    clipBytes.set(key, fetch(CLIP_DIR + key + '.mp3')
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null));
  }
  return clipBytes.get(key);
}

async function loadClip(key) {
  if (decoded.has(key)) return decoded.get(key);
  const bytes = await fetchClip(key);
  if (!bytes || !ctx) return null;
  try {
    // slice: decodeAudioData "menghabiskan" buffer yang diberikan
    const buf = await new Promise((res, rej) => ctx.decodeAudioData(bytes.slice(0), res, rej));
    decoded.set(key, buf);
    if (decoded.size > DECODED_MAX) decoded.delete(decoded.keys().next().value);
    return buf;
  } catch {
    return null;
  }
}

/** Unduh rekaman lebih dulu supaya nanti langsung terdengar. */
export function preloadVoice(keys) {
  let i = 0;
  const next = () => (i < keys.length ? fetchClip(keys[i++]).then(next) : null);
  for (let k = 0; k < 3; k++) next();
}

/** Apakah rekaman suara bisa dimuat (mis. tidak bisa bila halaman dibuka langsung dari file). */
export async function voiceClipsAvailable(probeKey) {
  return Boolean(await fetchClip(probeKey));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Putar rekaman berurutan. true = selesai/dihentikan, false = gagal (pakai suara cadangan). */
async function playClips(keys, gap, me) {
  const bufs = await Promise.all(keys.map(loadClip));
  if (me.cancelled) return true;
  if (bufs.some((b) => !b)) return false;
  if (ctx.state !== 'running') await Promise.race([ctx.resume().catch(() => {}), sleep(400)]);
  if (me.cancelled) return true;
  if (ctx.state !== 'running') return false;
  let t = ctx.currentTime + 0.03;
  me.sources = bufs.map((buf) => {
    const s = ctx.createBufferSource();
    s.buffer = buf;
    s.connect(ctx.destination);
    s.start(t);
    t += buf.duration + gap;
    return s;
  });
  const totalMs = (t - gap - ctx.currentTime) * 1000;
  return new Promise((res) => {
    const timer = setTimeout(() => res(true), totalMs + 1000); // cadangan bila onended tidak datang
    me.sources[me.sources.length - 1].onended = () => { clearTimeout(timer); res(true); };
  });
}

// ---------- Suara cadangan: Web Speech (bila rekaman tidak ada) ----------
function speakTTS(text, rate, pitch, done) {
  if (!('speechSynthesis' in window)) { setTimeout(done, 1200 + text.length * 40); return; }
  const u = new SpeechSynthesisUtterance(spokenLetters(text).replace(/[^\p{L}\p{N}\s,.!?'-]/gu, ''));
  u.lang = 'id-ID';
  if (voice) u.voice = voice;
  u.rate = rate;
  u.pitch = pitch;
  // cadangan jika onend tidak terpanggil (beberapa browser)
  const fallback = setTimeout(done, 1500 + text.length * 110);
  u.onend = u.onerror = () => { clearTimeout(fallback); done(); };
  speechSynthesis.speak(u);
}

let active = null; // ucapan yang sedang berjalan

/** Hentikan Robo bicara (rekaman maupun suara cadangan). */
export function stopSpeech() {
  active?.cancel();
  active = null;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

/**
 * Robo mengucapkan sesuatu. `what` = teks biasa, atau ucapan { text, clips, gap }
 * dari voice-lines.js (rekaman diputar; teks tampil di gelembung).
 * Mengembalikan Promise yang selesai saat ucapan berakhir.
 */
export function say(what, { rate = 0.95, pitch = 1.08 } = {}) {
  const sp = typeof what === 'string' ? { text: what, clips: null } : what;
  stopSpeech();
  const id = ++speechId;
  const started = Date.now();
  let minMs = 0;
  return new Promise((resolve) => {
    listeners.start.forEach((f) => f(sp.text));
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      if (active === me) active = null;
      const wait = Math.max(0, minMs - (Date.now() - started));
      setTimeout(() => {
        if (id === speechId) listeners.end.forEach((f) => f());
        resolve();
      }, wait);
    };
    const me = {
      cancelled: false,
      sources: [],
      cancel() {
        this.cancelled = true;
        this.sources.forEach((s) => { try { s.stop(); } catch { /* sudah berhenti */ } });
        done();
      },
    };
    active = me;
    const tts = () => {
      // Jeda minimum agar anak sempat melihat hasil walau suara gagal/terlalu cepat.
      minMs = 500 + sp.text.length * 45;
      speakTTS(sp.text, rate, pitch, done);
    };
    if (sp.clips && ctx) {
      playClips(sp.clips, sp.gap ?? 0.12, me).then((ok) => {
        if (me.cancelled) return;
        if (ok) done(); else tts();
      });
    } else {
      tts();
    }
  });
}

function tone(freq, dur, { type = 'sine', vol = 0.18, when = 0, slide = 0 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  tap() { tone(660, 0.08, { type: 'triangle', vol: 0.12 }); },
  pop() { tone(500, 0.12, { type: 'sine', slide: 2.2, vol: 0.15 }); },
  good() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', when: i * 0.08 }));
  },
  bad() {
    tone(300, 0.15, { type: 'square', vol: 0.06, slide: 0.7 });
    tone(220, 0.2, { type: 'square', vol: 0.06, when: 0.12, slide: 0.7 });
  },
  bonk() { tone(160, 0.12, { type: 'triangle', vol: 0.15, slide: 0.6 }); },
  step() { tone(880, 0.05, { type: 'sine', vol: 0.06 }); },
  robot() {
    [0, 1, 2].forEach((i) => tone(400 + Math.random() * 600, 0.06, { type: 'square', vol: 0.04, when: i * 0.07 }));
  },
  win() {
    const notes = [523, 659, 784, 659, 784, 1047, 1319];
    notes.forEach((f, i) => tone(f, 0.22, { type: 'triangle', when: i * 0.11, vol: 0.16 }));
    notes.forEach((f, i) => tone(f / 2, 0.22, { type: 'sine', when: i * 0.11, vol: 0.08 }));
  },
};
