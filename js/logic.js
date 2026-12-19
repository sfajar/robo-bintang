// Logika murni (tanpa DOM) — mudah diuji dengan `node --test tests/`.

export function randInt(min, max, rnd = Math.random) {
  return min + Math.floor(rnd() * (max - min + 1));
}

export function shuffle(arr, rnd = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const pick = (arr, rnd = Math.random) => arr[Math.floor(rnd() * arr.length)];

// ---------- Kocokan (soal tidak berulang) ----------
/**
 * Seperti setumpuk kartu: setiap isi keluar sekali per putaran, lalu dikocok ulang.
 * Kartu pertama putaran baru tidak pernah sama dengan kartu terakhir putaran sebelumnya.
 */
export function makeDeck(items, rnd = Math.random) {
  let queue = [];
  let last;
  return {
    draw(r = rnd) {
      if (!queue.length) {
        queue = shuffle(items, r);
        if (queue.length > 1 && queue[0] === last) {
          const j = 1 + Math.floor(r() * (queue.length - 1));
          [queue[0], queue[j]] = [queue[j], queue[0]];
        }
      }
      last = queue.shift();
      return last;
    },
  };
}

// Kocokan disimpan selama halaman terbuka, satu per nama (permainan:level:jenis).
const decks = new Map();
export function getDeck(name, items, rnd = Math.random) {
  if (!decks.has(name)) decks.set(name, makeDeck(items, rnd));
  return decks.get(name);
}

// ---------- Berhitung ----------
export const MATH_ITEMS = [
  { emoji: '🚀', name: 'roket' },
  { emoji: '🤖', name: 'robot' },
  { emoji: '⭐', name: 'bintang' },
  { emoji: '🧸', name: 'beruang' },
  { emoji: '🚗', name: 'mobil' },
  { emoji: '🪐', name: 'planet' },
  { emoji: '🎈', name: 'balon' },
  { emoji: '🍎', name: 'apel' },
  { emoji: '🚂', name: 'kereta' },
  { emoji: '✈️', name: 'pesawat' },
  { emoji: '⚽', name: 'bola' },
  { emoji: '🐱', name: 'kucing' },
  { emoji: '🐟', name: 'ikan' },
  { emoji: '🍌', name: 'pisang' },
  { emoji: '🍩', name: 'donat' },
  { emoji: '🦆', name: 'bebek' },
];

// Level berhitung (indeks 0 = level 1)
export const MATH_LEVELS = [
  { kind: 'count', max: 5, label: 'Hitung sampai 5' },
  { kind: 'count', max: 10, label: 'Hitung sampai 10' },
  { kind: '+', max: 5, label: 'Tambah sampai 5' },
  { kind: '+', max: 7, label: 'Tambah sampai 7' },
  { kind: '+', max: 10, label: 'Tambah sampai 10' },
  { kind: '-', max: 5, label: 'Kurang sampai 5' },
  { kind: '-', max: 7, label: 'Kurang sampai 7' },
  { kind: '-', max: 10, label: 'Kurang sampai 10' },
  { kind: 'mix', max: 7, label: 'Tambah & kurang sampai 7' },
  { kind: 'mix', max: 10, label: 'Tambah & kurang sampai 10' },
];

const clampLevel = (level, list) => Math.max(0, Math.min(level, list.length - 1));

// Soal selingan: "mana lebih banyak", "masukkan N ke kotak", "angka yang hilang"
export const MATH_EXTRA_KINDS = ['more', 'make', 'seq'];

const range = (from, to) => Array.from({ length: Math.max(0, to - from + 1) }, (_, k) => from + k);

/** Semua soal yang mungkin untuk satu jenis dengan batas angka `max`. */
export function mathParams(kind, max) {
  const M = Math.max(max, 5); // soal selingan memakai batas level, paling sedikit 5
  switch (kind) {
    case 'count': return range(1, max).map((a) => ({ op: 'count', a, b: 0 }));
    case '+': return range(1, max - 1).flatMap((a) => range(1, max - a).map((b) => ({ op: '+', a, b })));
    case '-': return range(2, max).flatMap((a) => range(1, a - 1).map((b) => ({ op: '-', a, b })));
    case 'mix': return [...mathParams('+', max), ...mathParams('-', max)];
    case 'more': return range(1, M).flatMap((a) => range(1, M).filter((b) => b !== a).map((b) => ({ op: 'more', a, b })));
    case 'make': return range(1, Math.min(M, 6)).map((a) => ({ op: 'make', a, b: 0 }));
    case 'seq': return range(1, M - 3).flatMap((start) => [1, 2, 3].map((missing) => ({ op: 'seq', start, missing })));
    default: throw new Error('jenis soal tidak dikenal: ' + kind);
  }
}

/** 3 angka pilihan: jawaban + angka di dekatnya, semuanya 1..10. */
function nearChoices(answer, rnd) {
  const choices = new Set([answer]);
  for (const d of shuffle([-2, -1, 1, 2, 3, -3], rnd)) {
    if (choices.size === 3) break;
    const c = answer + d;
    if (c >= 1 && c <= 10) choices.add(c);
  }
  return shuffle([...choices], rnd);
}

/** Jenis soal satu misi: 3 soal jenis utama level + 2 soal selingan yang berbeda, diacak. */
export function mathMissionKinds(level = 0, rnd = Math.random) {
  const main = MATH_LEVELS[clampLevel(level, MATH_LEVELS)].kind;
  const extras = getDeck('math:extras', MATH_EXTRA_KINDS);
  return shuffle([main, main, main, extras.draw(rnd), extras.draw(rnd)], rnd);
}

export function makeMathQuestion(level = 0, rnd = Math.random, kind = null) {
  const lv = clampLevel(level, MATH_LEVELS);
  const cfg = MATH_LEVELS[lv];
  kind = kind || cfg.kind;
  const p = getDeck(`math:${lv}:${kind}`, mathParams(kind, cfg.max)).draw(rnd);
  const item = getDeck('math:items', MATH_ITEMS).draw(rnd);
  if (p.op === 'more') return { op: 'more', a: p.a, b: p.b, answer: p.a > p.b ? 0 : 1, item };
  if (p.op === 'make') return { op: 'make', a: p.a, b: 0, answer: p.a, pile: Math.min(p.a + 3, 9), item };
  if (p.op === 'seq') {
    const cards = range(p.start, p.start + 3);
    const answer = cards[p.missing];
    return { op: 'seq', start: p.start, missing: p.missing, cards, answer, choices: nearChoices(answer, rnd), item };
  }
  const answer = p.op === 'count' ? p.a : p.op === '+' ? p.a + p.b : p.a - p.b;
  return { a: p.a, b: p.b, op: p.op, answer, choices: nearChoices(answer, rnd), item };
}

// ---------- Mengeja ----------
export const SPELL_WORDS = [
  // 3 huruf
  { word: 'BUS', emoji: '🚌' },
  { word: 'KUE', emoji: '🍰' },
  { word: 'API', emoji: '🔥' },
  { word: 'TAS', emoji: '👜' },
  { word: 'MIE', emoji: '🍜' },
  { word: 'JAM', emoji: '⏰' },
  { word: 'TEH', emoji: '🍵' },
  { word: 'HIU', emoji: '🦈' },
  { word: 'PIR', emoji: '🍐' },
  { word: 'BEL', emoji: '🔔' },
  { word: 'UBI', emoji: '🍠' },
  { word: 'SUP', emoji: '🍲' },
  { word: 'AIR', emoji: '💧' },
  // 4 huruf
  { word: 'BOLA', emoji: '⚽' },
  { word: 'APEL', emoji: '🍎' },
  { word: 'IKAN', emoji: '🐟' },
  { word: 'KUDA', emoji: '🐴' },
  { word: 'SUSU', emoji: '🥛' },
  { word: 'TOPI', emoji: '🎩' },
  { word: 'BUKU', emoji: '📚' },
  { word: 'SAPI', emoji: '🐄' },
  { word: 'ROTI', emoji: '🍞' },
  { word: 'KAKI', emoji: '🦶' },
  { word: 'TRUK', emoji: '🚚' },
  { word: 'KADO', emoji: '🎁' },
  { word: 'AWAN', emoji: '☁️' },
  { word: 'DAUN', emoji: '🍃' },
  { word: 'BAJU', emoji: '👕' },
  { word: 'GIGI', emoji: '🦷' },
  { word: 'KEJU', emoji: '🧀' },
  { word: 'MADU', emoji: '🍯' },
  { word: 'NASI', emoji: '🍚' },
  { word: 'LABU', emoji: '🎃' },
  // 5 huruf
  { word: 'ROBOT', emoji: '🤖' },
  { word: 'BULAN', emoji: '🌙' },
  { word: 'ROKET', emoji: '🚀' },
  { word: 'MOBIL', emoji: '🚗' },
  { word: 'JERUK', emoji: '🍊' },
  { word: 'NANAS', emoji: '🍍' },
  { word: 'BEBEK', emoji: '🦆' },
  { word: 'KAPAL', emoji: '🚢' },
  { word: 'PIZZA', emoji: '🍕' },
  { word: 'BALON', emoji: '🎈' },
  { word: 'LAMPU', emoji: '💡' },
  { word: 'GAJAH', emoji: '🐘' },
  { word: 'LEBAH', emoji: '🐝' },
  { word: 'SEMUT', emoji: '🐜' },
  { word: 'SIPUT', emoji: '🐌' },
  { word: 'KATAK', emoji: '🐸' },
  { word: 'SINGA', emoji: '🦁' },
  { word: 'PANDA', emoji: '🐼' },
  { word: 'TELUR', emoji: '🥚' },
  { word: 'TOMAT', emoji: '🍅' },
  { word: 'DONAT', emoji: '🍩' },
  { word: 'TAKSI', emoji: '🚕' },
  { word: 'POHON', emoji: '🌳' },
  { word: 'RUMAH', emoji: '🏠' },
  // 6 huruf
  { word: 'KUCING', emoji: '🐱' },
  { word: 'PISANG', emoji: '🍌' },
  { word: 'WORTEL', emoji: '🥕' },
  { word: 'SEPEDA', emoji: '🚲' },
  { word: 'KERETA', emoji: '🚂' },
  { word: 'GURITA', emoji: '🐙' },
  { word: 'PAYUNG', emoji: '☂️' },
  { word: 'MANGGA', emoji: '🥭' },
  { word: 'JAGUNG', emoji: '🌽' },
  { word: 'KELAPA', emoji: '🥥' },
];

// extra = jumlah huruf pengecoh (huruf yang tidak ada di kata) di antara ubin
export const SPELL_LEVELS = [
  { len: 3, extra: 0, label: '3 huruf' },
  { len: 3, extra: 1, label: '3 huruf + 1 pengecoh' },
  { len: 4, extra: 0, label: '4 huruf' },
  { len: 4, extra: 1, label: '4 huruf + 1 pengecoh' },
  { len: 5, extra: 0, label: '5 huruf' },
  { len: 5, extra: 1, label: '5 huruf + 1 pengecoh' },
  { len: 4, extra: 2, label: '4 huruf + 2 pengecoh' },
  { len: 5, extra: 2, label: '5 huruf + 2 pengecoh' },
  { len: 6, extra: 0, label: '6 huruf' },
  { len: 6, extra: 1, label: '6 huruf + 1 pengecoh' },
];

const DISTRACTORS = [...'ABDEIKLMNOPRSTU'];

/** Jenis soal satu misi Mengeja: 3 eja penuh, 1 huruf depan, 1 huruf hilang (diacak). */
/**
 * Bungkus `fn` (yang mengembalikan Promise): selama panggilan sebelumnya belum selesai,
 * panggilan baru diabaikan (mis. pengingat Robo tidak diulang dari awal selagi masih bicara).
 */
export function oneAtATime(fn) {
  let running = false;
  return (...args) => {
    if (running) return null;
    running = true;
    let p;
    try { p = Promise.resolve(fn(...args)); } catch (e) { p = Promise.reject(e); }
    return p.finally(() => { running = false; });
  };
}

export function spellMissionKinds(rnd = Math.random) {
  return shuffle(['full', 'full', 'full', 'first', 'missing'], rnd);
}

/**
 * kind 'full' = susun seluruh kata. 'first' = tebak huruf depan, 'missing' = tebak huruf yang hilang
 * (bukan huruf pertama): kotak ke-`blank` kosong, anak memilih dari 3 huruf.
 * Kata diambil dari kocokan per panjang kata, jadi tidak berulang sebelum kata lain keluar.
 */
export function makeSpellRound(rnd = Math.random, level = 0, kind = 'full') {
  const cfg = SPELL_LEVELS[clampLevel(level, SPELL_LEVELS)];
  const pool = SPELL_WORDS.filter((w) => w.word.length === cfg.len);
  const w = getDeck(`spell:${cfg.len}`, pool).draw(rnd);
  const others = shuffle(DISTRACTORS.filter((c) => !w.word.includes(c)), rnd);
  if (kind === 'first' || kind === 'missing') {
    const blank = kind === 'first' ? 0 : randInt(1, w.word.length - 1, rnd);
    const choices = shuffle([w.word[blank], ...others.slice(0, 2)], rnd);
    return { kind, word: w.word, emoji: w.emoji, blank, choices };
  }
  const extras = others.slice(0, cfg.extra);
  let tiles = shuffle([...w.word, ...extras], rnd);
  // hindari huruf acak yang kebetulan sudah urut
  if (tiles.join('').startsWith(w.word)) tiles = [...tiles.slice(1), tiles[0]];
  return { kind: 'full', word: w.word, emoji: w.emoji, tiles };
}

// ---------- Cocokkan huruf ----------
export const MATCH_ITEMS = [
  { letter: 'A', word: 'AYAM', emoji: '🐔' },
  { letter: 'B', word: 'BOLA', emoji: '⚽' },
  { letter: 'C', word: 'CICAK', emoji: '🦎' },
  { letter: 'D', word: 'DOMBA', emoji: '🐑' },
  { letter: 'E', word: 'ES KRIM', emoji: '🍦' },
  { letter: 'G', word: 'GAJAH', emoji: '🐘' },
  { letter: 'H', word: 'HARIMAU', emoji: '🐯' },
  { letter: 'I', word: 'IKAN', emoji: '🐟' },
  { letter: 'J', word: 'JERUK', emoji: '🍊' },
  { letter: 'K', word: 'KUCING', emoji: '🐱' },
  { letter: 'L', word: 'LAMPU', emoji: '💡' },
  { letter: 'M', word: 'MOBIL', emoji: '🚗' },
  { letter: 'N', word: 'NANAS', emoji: '🍍' },
  { letter: 'P', word: 'PISANG', emoji: '🍌' },
  { letter: 'R', word: 'ROBOT', emoji: '🤖' },
  { letter: 'S', word: 'SAPI', emoji: '🐄' },
  { letter: 'T', word: 'TOPI', emoji: '🎩' },
  { letter: 'U', word: 'ULAR', emoji: '🐍' },
  { letter: 'W', word: 'WORTEL', emoji: '🥕' },
  { letter: 'Z', word: 'ZEBRA', emoji: '🦓' },
];

/** Semua benda per huruf depan, dari kata Cocokkan dan Mengeja (tanpa kata ganda). */
export const LETTER_WORDS = (() => {
  const out = {};
  const seen = new Set();
  for (const { word, emoji } of [...MATCH_ITEMS, ...SPELL_WORDS]) {
    if (seen.has(word)) continue;
    seen.add(word);
    out[word[0]] = out[word[0]] || [];
    out[word[0]].push({ letter: word[0], word, emoji });
  }
  return out;
})();

// Kelompok huruf yang bentuknya mirip (level "mirip"). Disimpan kapital; 'lower' = mirip bila
// ditulis kecil (b d p h, m n u w, ...). Setiap huruf harus punya benda di LETTER_WORDS.
export const SIMILAR_GROUPS = {
  upper: [['B', 'D', 'P', 'R'], ['M', 'N', 'W', 'H'], ['I', 'J', 'L', 'T']],
  lower: [['B', 'D', 'P', 'H'], ['M', 'N', 'U', 'W'], ['I', 'J', 'L', 'T'], ['A', 'C', 'E', 'G']],
};

// Huruf papan terakhir, disimpan selama halaman terbuka (juga antar misi).
let lastMatchLetters = [];

/**
 * Satu papan Cocokkan: n huruf berbeda, sebisa mungkin bukan huruf papan sebelumnya (`prevLetters`,
 * bawaannya papan terakhir yang dibuat). Benda untuk setiap huruf bergiliran (kocokan per huruf).
 * `similar: 'upper' | 'lower'`: semua huruf dari satu kelompok huruf mirip; kelompoknya bergiliran,
 * jadi dua papan berturut-turut tidak memakai kelompok yang sama.
 */
export function makeMatchRound(rnd = Math.random, n = 3, prevLetters = lastMatchLetters, { similar = null } = {}) {
  let letters;
  if (similar) {
    const groups = SIMILAR_GROUPS[similar];
    const g = getDeck(`match:similar:${similar}`, groups.map((_, i) => i)).draw(rnd);
    letters = shuffle(groups[g], rnd).slice(0, n);
  } else {
    const all = Object.keys(LETTER_WORDS);
    const fresh = shuffle(all.filter((x) => !prevLetters.includes(x)), rnd);
    letters = (fresh.length >= n ? fresh : [...fresh, ...shuffle(prevLetters, rnd)]).slice(0, n);
  }
  const pairs = letters.map((x) => getDeck(`match:${x}`, LETTER_WORDS[x]).draw(rnd));
  lastMatchLetters = letters;
  return {
    pairs,
    letters: shuffle(pairs.map((p) => p.letter), rnd),
    pictures: shuffle(pairs, rnd),
  };
}

// ---------- Labirin ----------
const DIRS = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
const OPP = { n: 's', s: 'n', e: 'w', w: 'e' };

// Recursive backtracker (iteratif). Setiap sel punya dinding n/e/s/w (true = ada dinding).
export function generateMaze(w, h, rnd = Math.random) {
  const cells = Array.from({ length: h }, () =>
    Array.from({ length: w }, () => ({ n: true, e: true, s: true, w: true })));
  const visited = Array.from({ length: h }, () => Array(w).fill(false));
  const stack = [[0, 0]];
  visited[0][0] = true;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = Object.keys(DIRS).filter((d) => {
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      return nx >= 0 && ny >= 0 && nx < w && ny < h && !visited[ny][nx];
    });
    if (!options.length) { stack.pop(); continue; }
    const d = pick(options, rnd);
    const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
    cells[y][x][d] = false;
    cells[ny][nx][OPP[d]] = false;
    visited[ny][nx] = true;
    stack.push([nx, ny]);
  }
  return { w, h, cells };
}

export function canMove(maze, x, y, dir) {
  const c = maze.cells[y]?.[x];
  if (!c || c[dir]) return false;
  const nx = x + DIRS[dir][0], ny = y + DIRS[dir][1];
  return nx >= 0 && ny >= 0 && nx < maze.w && ny < maze.h;
}

export const DIR_DELTA = DIRS;

/** Jarak (jumlah langkah) dari [sx, sy] ke setiap petak: dist[y][x]. */
function mazeDistances(maze, [sx, sy]) {
  const dist = Array.from({ length: maze.h }, () => Array(maze.w).fill(-1));
  dist[sy][sx] = 0;
  const queue = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.shift();
    for (const d of Object.keys(DIRS)) {
      if (!canMove(maze, x, y, d)) continue;
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (dist[ny][nx] < 0) { dist[ny][nx] = dist[y][x] + 1; queue.push([nx, ny]); }
    }
  }
  return dist;
}

/**
 * Rencana satu labirin: Robo mulai di salah satu sudut (acak), tujuan = petak terjauh dari titik mulai,
 * `gemCount` permata di petak acak yang minimal 2 langkah dari titik mulai dan bukan tujuan.
 */
export function planMaze(maze, gemCount, rnd = Math.random) {
  const corners = [[0, 0], [maze.w - 1, 0], [0, maze.h - 1], [maze.w - 1, maze.h - 1]];
  const start = pick(corners, rnd);
  const dist = mazeDistances(maze, start);
  const cells = dist.flatMap((row, y) => row.map((d, x) => ({ x, y, d })));
  const far = Math.max(...cells.map((c) => c.d));
  const g = pick(cells.filter((c) => c.d === far), rnd);
  const goal = [g.x, g.y];
  const gems = shuffle(cells.filter((c) => c.d >= 2 && !(c.x === g.x && c.y === g.y)), rnd)
    .slice(0, gemCount)
    .map((c) => [c.x, c.y]);
  return { start, goal, gems };
}

// ---------- Mengeja dengan suara ----------
// Cara huruf diucapkan (dan sering dituliskan oleh pengenal suara bahasa Indonesia).
export const LETTER_SOUNDS = {
  A: ['a', 'ah', 'aa'],
  B: ['b', 'be', 'beh', 'bé'],
  C: ['c', 'ce', 'ceh', 'che', 'cé'],
  D: ['d', 'de', 'deh', 'dé'],
  E: ['e', 'eh', 'é'],
  F: ['f', 'ef', 'eff', 'ep'],
  G: ['g', 'ge', 'geh', 'gé'],
  H: ['h', 'ha', 'hah'],
  I: ['i', 'ih', 'ii'],
  J: ['j', 'je', 'jeh', 'jé'],
  K: ['k', 'ka', 'kah', 'kaa'],
  L: ['l', 'el', 'ell', 'elle', 'èl'],
  M: ['m', 'em', 'emm'],
  N: ['n', 'en', 'enn'],
  O: ['o', 'oh', 'oo'],
  P: ['p', 'pe', 'peh', 'pé'],
  Q: ['q', 'ki', 'kiu', 'kyu'],
  R: ['r', 'er', 'err'],
  S: ['s', 'es', 'ess'],
  T: ['t', 'te', 'teh', 'té'],
  U: ['u', 'uh', 'uu'],
  V: ['v', 've', 'veh', 'fe'],
  W: ['w', 'we', 'weh', 'wé'],
  X: ['x', 'eks', 'ex'],
  Y: ['y', 'ye', 'yeh', 'yé'],
  Z: ['z', 'zet', 'zed', 'set'],
};

const SOUND_TO_LETTER = new Map(
  Object.entries(LETTER_SOUNDS).flatMap(([L, sounds]) => sounds.map((s) => [s, L])),
);

/** "A P e-l" -> ['A','P','E','L']. Kata yang bukan nama huruf diabaikan. */
export function parseSpokenLetters(transcript) {
  return String(transcript)
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .map((tok) => SOUND_TO_LETTER.get(tok))
    .filter(Boolean);
}

// ---------- Robo mengucapkan huruf ----------
// Nama huruf versi Indonesia untuk mesin suara. Huruf kapital mentah ("A") sering dibaca
// "huruf besar A" atau dengan lafal Inggris, jadi kita kirim ejaan bunyinya.
export const LETTER_SPEAK = {
  A: 'a', B: 'be', C: 'ce', D: 'de', E: 'e', F: 'ef', G: 'ge', H: 'ha', I: 'i',
  J: 'je', K: 'ka', L: 'el', M: 'em', N: 'en', O: 'o', P: 'pe', Q: 'ki', R: 'er',
  S: 'es', T: 'te', U: 'u', V: 'fe', W: 'we', X: 'eks', Y: 'ye', Z: 'zet',
};

/** Ganti huruf kapital yang berdiri sendiri dengan nama hurufnya: "Cari huruf L" -> "Cari huruf el". */
export function spokenLetters(text) {
  return String(text).replace(/(^|[^\p{L}])([A-Z])(?![\p{L}])/gu, (_, pre, L) => pre + LETTER_SPEAK[L]);
}

// Pengenal suara sering tertukar antara huruf yang bunyinya berima (be/pe/de/te, em/en, ef/fe).
// Untuk anak 5 tahun kita anggap benar.
const SOUND_ALIKE = [['B', 'P'], ['D', 'T'], ['M', 'N'], ['F', 'V']];
export function lettersMatch(heard, expected) {
  if (heard === expected) return true;
  return SOUND_ALIKE.some((g) => g.includes(heard) && g.includes(expected));
}

// ---------- Level ----------
// gems = jumlah permata yang harus diambil sebelum tujuan terbuka
export const MAZE_LEVELS = [[4, 1], [5, 1], [5, 2], [6, 2], [6, 3], [7, 2], [7, 3], [8, 3], [9, 3], [10, 3]]
  .map(([size, gems]) => ({ size, gems, label: `${size} × ${size}` }));

// similar = huruf dari satu kelompok yang bentuknya mirip; cases = huruf besar dicocokkan dengan huruf kecil
export const MATCH_LEVELS = [
  { n: 3, lower: false, label: '3 huruf besar' },
  { n: 4, lower: false, label: '4 huruf besar' },
  { n: 3, lower: true, label: '3 huruf kecil' },
  { n: 4, lower: true, label: '4 huruf kecil' },
  { n: 3, lower: false, similar: true, label: '3 huruf besar mirip' },
  { n: 4, lower: false, similar: true, label: '4 huruf besar mirip' },
  { n: 3, lower: true, similar: true, label: '3 huruf kecil mirip' },
  { n: 4, lower: true, similar: true, label: '4 huruf kecil mirip' },
  { n: 3, lower: false, cases: true, label: 'Besar & kecil, 3 pasang' },
  { n: 4, lower: false, cases: true, label: 'Besar & kecil, 4 pasang' },
];

// mission = jumlah soal dalam satu misi
// ---------- Ular tangga ----------
// Papan 30 kotak, 6 kolom × 5 baris, nomor zig-zag mulai kiri bawah. Soal sebelum dadu = soal Berhitung.
export const SNAKE_SIZE = 30;
export const SNAKE_COLS = 6;
export const SNAKE_LEVELS = MATH_LEVELS.map(({ kind, max, label }) => ({ kind, max, label }));

/** Letak kotak n (1..size): row 0 = baris bawah; baris genap ke kanan, baris ganjil ke kiri. */
export function snakeCell(n, cols = SNAKE_COLS) {
  const row = Math.floor((n - 1) / cols);
  const k = (n - 1) % cols;
  return { row, col: row % 2 === 0 ? k : cols - 1 - k };
}

/**
 * Papan acak: `ladders` tangga dan `snakes` ular. Ujungnya di kotak 2..size-1, tidak ada dua ujung
 * di kotak yang sama (jadi tidak berantai). Tangga naik >= 1 baris dan <= 15 kotak;
 * ular turun >= 1 baris dan <= 12 kotak, supaya tidak terlalu menyedihkan.
 */
export function makeSnakeBoard(rnd = Math.random, { size = SNAKE_SIZE, cols = SNAKE_COLS, ladders = 3, snakes = 3 } = {}) {
  const rowOf = (n) => Math.floor((n - 1) / cols);
  for (let attempt = 0; attempt < 100; attempt++) {
    const used = new Set();
    const pickJump = (up) => {
      for (let t = 0; t < 200; t++) {
        const a = randInt(2, size - 1, rnd);
        const b = randInt(2, size - 1, rnd);
        const [from, to] = up ? [Math.min(a, b), Math.max(a, b)] : [Math.max(a, b), Math.min(a, b)];
        if (rowOf(from) === rowOf(to) || Math.abs(to - from) > (up ? 15 : 12)) continue;
        if (used.has(from) || used.has(to)) continue;
        used.add(from);
        used.add(to);
        return [from, to];
      }
      return null;
    };
    const L = Array.from({ length: ladders }, () => pickJump(true));
    const S = Array.from({ length: snakes }, () => pickJump(false));
    if ([...L, ...S].some((j) => j === null)) continue; // jarang: ulangi dari awal
    return { size, ladders: L, snakes: S, jumps: Object.fromEntries([...L, ...S]) };
  }
  // sumber acak macet: papan tetap yang sah, supaya permainan tidak pernah tergantung
  const L = [[3, 12], [8, 19], [14, 26]];
  const S = [[17, 6], [23, 13], [28, 20]];
  return { size, ladders: L, snakes: S, jumps: Object.fromEntries([...L, ...S]) };
}

/**
 * Satu lemparan dari kotak `pos`. Bidak melangkah satu-satu (steps), lalu tangga/ular di kotak tujuan.
 * Melewati kotak terakhir = menang, berhenti di kotak terakhir (tidak harus pas).
 */
export function snakeMove(board, pos, roll) {
  const won = pos + roll >= board.size;
  const landed = Math.min(pos + roll, board.size);
  const to = board.jumps[landed];
  const jump = to === undefined ? null : { kind: to > landed ? 'ladder' : 'snake', to };
  return { steps: range(pos + 1, landed), landed, jump, end: jump ? to : landed, won };
}

export const GAME_LEVELS = {
  math: { mission: 5, levels: MATH_LEVELS },
  spell: { mission: 5, levels: SPELL_LEVELS },
  maze: { mission: 3, levels: MAZE_LEVELS },
  match: { mission: 5, levels: MATCH_LEVELS },
  snake: { mission: 0, levels: SNAKE_LEVELS }, // 0 = panjang bebas, sampai ada yang finis
};

// ---------- Kemajuan lama (sebelum 10 level) ----------
// Level terbuka lama -> level baru sesudah isi terakhir yang sudah lulus.
// Mis. Berhitung lama level 5 terbuka = sudah lulus "Kurang sampai 5" (level baru 6) -> buka level 7.
const UNLOCK_V1_TO_V2 = {
  math: [1, 2, 4, 6, 7],
  spell: [1, 2, 4, 5, 6],
  maze: [1, 2, 4, 6, 8, 9],
  match: [1, 2, 3, 4],
};

/** { math: 5, ... } tersimpan versi lama -> versi 10 level. Nilai bukan angka dibuang. */
export function migrateUnlocked(map) {
  const out = {};
  for (const [id, v] of Object.entries(map || {})) {
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const table = UNLOCK_V1_TO_V2[id];
    if (!table) { out[id] = v; continue; }
    out[id] = table[Math.max(1, Math.min(Math.floor(v), table.length)) - 1];
  }
  return out;
}

// ---------- Misi ----------
/**
 * Hasil satu misi. Lulus bila paling banyak satu soal tanpa bintang.
 * level = indeks level (0 = level 1), levelCount = jumlah level permainan itu.
 */
export function missionOutcome(stars, length, level, levelCount) {
  const passed = stars >= length - 1;
  const leveledUp = passed && level + 1 < levelCount;
  return {
    passed,
    nextLevel: leveledUp ? level + 1 : level,
    leveledUp,
    champion: passed && level === levelCount - 1,
  };
}

/**
 * Langkah "hitung sama-sama" setelah jawaban salah. Kelompok 0 = q.a benda, kelompok 1 = q.b benda.
 * count: sorot satu benda dan sebut n. take: coret benda-benda itu ("Kita ambil n").
 * read: sorot kartu angka ke-index dan sebut n (soal "angka yang hilang").
 */
export function mathHelpSteps(q) {
  const count = (group, len) => Array.from({ length: len }, (_, k) => ({ kind: 'count', group, index: k, n: k + 1 }));
  if (q.op === '+') {
    return [...count(0, q.a), ...count(1, q.b).map((s) => ({ ...s, n: s.n + q.a }))];
  }
  if (q.op === '-') {
    const indices = Array.from({ length: q.b }, (_, k) => q.a - q.b + k);
    return [...count(0, q.a), { kind: 'take', group: 0, indices, n: q.b }, ...count(0, q.a - q.b)];
  }
  if (q.op === 'more') return [...count(0, q.a), ...count(1, q.b)];
  if (q.op === 'seq') return q.cards.map((n, index) => ({ kind: 'read', index, n }));
  return count(0, q.a);
}

/** Selesai saat `promise` selesai (berhasil atau gagal) atau setelah `ms`, mana yang lebih dulu. */
export function settleWithin(promise, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    Promise.resolve(promise).then(
      () => { clearTimeout(timer); resolve(); },
      () => { clearTimeout(timer); resolve(); },
    );
  });
}

// ---------- Server laptop atau hosting? ----------
/** true kalau halaman dibuka dari server di laptop/jaringan rumah (serve-https.py), bukan hosting publik. */
export function isLocalServer(hostname) {
  const h = String(hostname || '').toLowerCase();
  if (h === 'localhost' || h === '[::1]' || h.endsWith('.local')) return true;
  const m = h.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

// ---------- Batas main: 15 menit bermain, lalu istirahat 1 jam ----------
// Disimpan di perangkat sebagai { used, restUntil, lastPlay } (milidetik).
// used = lama bermain sejak istirahat terakhir; restUntil = istirahat selesai (0 = tidak istirahat).
export const PLAY_LIMIT_MS = 15 * 60_000;
export const REST_MS = 60 * 60_000;
export const LAST_MISSION_MS = 2 * 60_000; // sisa waktu ini atau kurang: misi baru = misi terakhir
export const GRACE_MS = 5 * 60_000; // misi yang belum selesai boleh berjalan selama ini setelah waktu habis

const positive = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

export const freshPlay = (now) => ({ used: 0, restUntil: 0, lastPlay: now });
export const startRest = (now) => ({ used: 0, restUntil: now + REST_MS, lastPlay: now });
export const isResting = (s, now) => s.restUntil > now;
/** 0 = istirahat baru mulai, 1 = selesai (untuk bulan yang terisi). */
export const restProgress = (s, now) => Math.min(1, Math.max(0, 1 - (s.restUntil - now) / REST_MS));
export const timeUp = (s) => s.used >= PLAY_LIMIT_MS;
export const mustRestNow = (s) => s.used >= PLAY_LIMIT_MS + GRACE_MS;
export const lastMission = (s) => !timeUp(s) && PLAY_LIMIT_MS - s.used <= LAST_MISSION_MS;

/**
 * Baca waktu main tersimpan. Data rusak dianggap kosong; jam yang dimundurkan tidak bisa
 * membuat istirahat lebih dari 1 jam. Istirahat yang sudah lewat, atau tidak bermain
 * 1 jam atau lebih, memberi 15 menit baru.
 */
export function loadPlayClock(raw, now) {
  const o = raw && typeof raw === 'object' ? raw : {};
  const lastPlay = Math.min(positive(o.lastPlay), now);
  const restUntil = Math.min(positive(o.restUntil), now + REST_MS);
  if (restUntil > now) return { used: 0, restUntil, lastPlay };
  if (restUntil || now - lastPlay >= REST_MS) return freshPlay(now);
  return { used: Math.min(positive(o.used), PLAY_LIMIT_MS + GRACE_MS), restUntil: 0, lastPlay };
}

/** Tambah `ms` waktu bermain (halaman terlihat). Jeda 1 jam atau lebih dihitung istirahat. */
export function addPlay(s, ms, now) {
  const base = now - s.lastPlay >= REST_MS ? 0 : s.used;
  return { used: Math.min(base + Math.max(0, ms), PLAY_LIMIT_MS + GRACE_MS), restUntil: s.restUntil, lastPlay: now };
}

/** Soal untuk orang tua: dua bilangan 12–49 yang dijumlahkan dengan simpanan (mis. 27 + 48). */
export function makeParentQuestion(rnd = Math.random) {
  const ones = 2 + Math.floor(rnd() * 8); // 2..9
  const lo = Math.max(2, 10 - ones); // satuan kedua: jumlah satuan >= 10
  const a = (1 + Math.floor(rnd() * 4)) * 10 + ones;
  const b = (1 + Math.floor(rnd() * 4)) * 10 + lo + Math.floor(rnd() * (10 - lo));
  return { a, b, answer: a + b };
}
