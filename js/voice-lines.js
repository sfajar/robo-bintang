// Semua kalimat Robo yang direkam (suara neural Microsoft lewat tools/make_voice.py).
// Kunci = nama file di audio/robo/<kunci>.mp3. Kalimat panjang dirakit dari beberapa rekaman.
import { SPELL_WORDS, MATCH_ITEMS, MATH_ITEMS, LETTER_SPEAK, LETTER_WORDS } from './logic.js';

const NUM_WORDS = ['satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh'];
const numWord = (n) => NUM_WORDS[n - 1];
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const slug = (w) => w.replace(/\s+/g, '_');

export const VOICE_LINES = {
  // ---- umum ----
  hello: 'Halo! Aku Robo, robot dari bintang. Ayo belajar sambil main! Mau main apa?',
  menu: 'Mau main apa? Pilih satu ya!',
  pick_first: 'Pilih planet nomor satu ya!',
  pick_more: 'Pilih planetnya! Robo menunggu di planet yang paling baru.',
  locked: 'Planet ini masih terkunci. Selesaikan planet sebelumnya dulu ya!',
  all_done: 'Wah, semua level sudah selesai! Kamu juara!',
  praise_1: 'Hebat!',
  praise_2: 'Pintar sekali!',
  praise_3: 'Keren!',
  praise_4: 'Mantap!',
  praise_5: 'Kamu juara!',
  praise_6: 'Luar biasa!',
  praise_7: 'Hore!',
  retry_1: 'Hampir! Coba lagi ya.',
  retry_2: 'Ayo coba lagi!',
  retry_3: 'Belum tepat, coba lagi ya!',
  retry_4: 'Tidak apa-apa, coba lagi!',

  // ---- mengeja ----
  spell_what: 'Ini gambar apa?',
  spell_how: 'Tekan mikrofon lalu sebut hurufnya, atau sentuh hurufnya!',
  spell_how_tap: 'Ayo susun hurufnya!',
  spell_heard: 'Robo dengar',
  spell_try: 'Coba lagi ya!',
  spell_find: 'Cari huruf',
  spell_not_heard: 'Hmm, Robo belum dengar hurufnya. Coba lagi ya!',
  spell_no_speech: 'Robo belum dengar. Tekan mikrofon, lalu sebut hurufnya ya!',
  spell_mic_broken: 'Mikrofonnya belum bisa dipakai. Sentuh hurufnya saja ya!',

  first_ask: 'Huruf depannya apa?',
  missing_ask: 'Huruf apa yang hilang?',

  // ---- berhitung: soal selingan ----
  more_ask: 'Mana yang lebih banyak? Sentuh kelompoknya!',
  more_pick: 'Sekarang pilih yang lebih banyak!',
  more_this: 'Yang ini lebih banyak!',
  seq_ask: 'Angka berapa yang hilang?',
  seq_gap: 'Berapa?',

  // ---- labirin: permata ----
  maze_locked: 'Ambil semua permatanya dulu ya!',
  maze_open: 'Permatanya lengkap! Sekarang ke tujuan!',

  // ---- cocokkan ----
  match_how: 'Sentuh huruf, lalu sentuh gambar yang namanya dimulai dengan huruf itu!',
  match_all: 'Semua sudah cocok!',
  match_case_how: 'Sentuh huruf besar, lalu sentuh huruf kecil yang sama!',

  // ---- bantuan setelah salah ----
  help_count: 'Yuk, kita hitung sama-sama!',
  help_pick: 'Sekarang pilih angkanya!',
  helped_1: 'Nah, betul!',
  helped_2: 'Iya, itu dia!',
  helped_3: 'Betul! Lain kali pasti bisa sendiri.',

  // ---- misi ----
  mission_stars_0: 'Misi selesai! Yuk, coba lagi supaya dapat bintang.',
  mission_again: 'Ayo main lagi! Kalau dapat empat bintang, kamu naik level.',
  mission_next: 'Mau misi lagi, atau pilih permainan lain?',
  // ular tangga
  snake_how: 'Jawab soalnya dulu. Kalau benar, kamu boleh mengocok dadu!',
  snake_roll: 'Sekarang sentuh dadunya!',
  snake_ladder: 'Wah, tangga! Naik!',
  snake_snake: 'Yah, ada ular! Turun dulu. Tidak apa-apa!',
  snake_robo_turn: 'Sekarang giliran Robo!',
  snake_your_turn: 'Giliranmu! Jawab soalnya ya.',
  snake_win: 'Hore! Kamu sampai duluan! Kamu menang!',
  snake_robo_win: 'Robo sampai duluan. Seru sekali! Kamu tetap hebat!',
  snake_again: 'Ayo main lagi! Jawab soalnya dengan teliti supaya naik level.',
  // batas main 15 menit, lalu istirahat 1 jam
  rest_last: 'Ini misi terakhir dulu ya! Setelah ini, kita istirahat.',
  rest_time: 'Waktunya istirahat! Matamu dan badanmu perlu istirahat. Ayo main lagi nanti ya!',
  rest_still: 'Robo masih tidur. Kita istirahat dulu ya. Nanti kita main lagi!',
  rest_over: 'Istirahat selesai! Ayo main lagi!',
};

// Yang tampil di gelembung bicara bila berbeda dari yang diucapkan (angka & huruf).
const SHOW = {};

// angka 1..10 dan "Jawabannya lima."
NUM_WORDS.forEach((w, i) => {
  VOICE_LINES[`num_${i + 1}`] = cap(w) + '.';
  SHOW[`num_${i + 1}`] = String(i + 1);
  VOICE_LINES[`answer_${i + 1}`] = `Jawabannya ${w}.`;
  SHOW[`answer_${i + 1}`] = `Jawabannya ${i + 1}.`;
});
// berhitung: dua kalimat utuh per soal, supaya intonasinya alami
for (const { name } of MATH_ITEMS) {
  VOICE_LINES[`count_${name}`] = `Ada berapa ${name}? Yuk, sentuh dan hitung satu-satu!`;
  // Ular Tangga: angka langsung muncul, anak menghitung sendiri tanpa menyentuh
  VOICE_LINES[`count_self_${name}`] = `Ada berapa ${name}? Coba hitung sendiri, lalu pilih angkanya!`;
  for (let n = 1; n <= 10; n++) {
    VOICE_LINES[`has_${name}_${n}`] = `Ada ${numWord(n)} ${name},`;
    SHOW[`has_${name}_${n}`] = `Ada ${n} ${name},`;
    if (n < 10) {
      VOICE_LINES[`plus_${name}_${n}`] = `ditambah ${numWord(n)} ${name}. Jadi semuanya ada berapa?`;
      SHOW[`plus_${name}_${n}`] = `ditambah ${n} ${name}. Jadi semuanya ada berapa?`;
      VOICE_LINES[`minus_${name}_${n}`] = `dikurangi ${numWord(n)} ${name}. Sisanya berapa?`;
      SHOW[`minus_${name}_${n}`] = `dikurangi ${n} ${name}. Sisanya berapa?`;
    }
  }
}
// "Masukkan tiga roket ke kotak, lalu tekan centang!" dan "Kita perlu tiga." (soal kotak, 1..6)
for (const { name } of MATH_ITEMS) {
  for (let n = 1; n <= 6; n++) {
    VOICE_LINES[`put_${name}_${n}`] = `Masukkan ${numWord(n)} ${name} ke kotak, lalu tekan centang!`;
    SHOW[`put_${name}_${n}`] = `Masukkan ${n} ${name} ke kotak, lalu tekan centang!`;
  }
}
for (let n = 1; n <= 6; n++) {
  VOICE_LINES[`need_${n}`] = `Kita perlu ${numWord(n)}.`;
  SHOW[`need_${n}`] = `Kita perlu ${n}.`;
}
SHOW.seq_gap = '?';
// "Ambil dua permata dulu." (labirin)
for (let n = 1; n <= 3; n++) {
  VOICE_LINES[`maze_gems_${n}`] = `Ambil ${numWord(n)} permata dulu.`;
  SHOW[`maze_gems_${n}`] = `Ambil ${n} permata dulu.`;
}
// "Kita ambil dua." (bantuan pengurangan) dan "Misi selesai! Kamu dapat empat bintang."
NUM_WORDS.slice(0, 9).forEach((w, i) => {
  VOICE_LINES[`take_${i + 1}`] = `Kita ambil ${w}.`;
  SHOW[`take_${i + 1}`] = `Kita ambil ${i + 1}.`;
});
NUM_WORDS.slice(0, 5).forEach((w, i) => {
  VOICE_LINES[`mission_stars_${i + 1}`] = `Misi selesai! Kamu dapat ${w} bintang.`;
  SHOW[`mission_stars_${i + 1}`] = `Misi selesai! Kamu dapat ${i + 1} bintang.`;
});
// naik level 2..10
NUM_WORDS.slice(1, 10).forEach((w, i) => {
  VOICE_LINES[`levelup_${i + 2}`] = `Hore! Kamu naik ke level ${w}!`;
  SHOW[`levelup_${i + 2}`] = `Hore! Kamu naik ke level ${i + 2}!`;
});
// Ejaan untuk perekaman. Suara Ardi membaca "be", "je", "we", "ye" seperti kata Inggris
// ("bi", "ji", "wi", "yi"), apa pun aksennya (bé/bè/bê), dan "E." / "O." bergeser seperti "ei" / "ou".
// Dengan h di belakang, vokalnya vokal Indonesia — diukur dari rekamannya (2026-12-17).
const RECORDED_LETTER = { ...LETTER_SPEAK, B: 'beh', E: 'eh', J: 'jeh', O: 'oh', W: 'weh', Y: 'yeh' };

// nama huruf (a, be, ce, ...) — gelembung menampilkan hurufnya saja
for (const [L, s] of Object.entries(RECORDED_LETTER)) {
  VOICE_LINES[`letter_${L}`] = cap(s) + '.';
  SHOW[`letter_${L}`] = L;
}
// kata-kata (untuk ejaan & cocokkan) dan "Ini apel."
const words = new Set([...SPELL_WORDS.map((w) => w.word), ...MATCH_ITEMS.map((m) => m.word)]);
for (const w of words) VOICE_LINES[`word_${slug(w)}`] = cap(w.toLowerCase()) + '!';
for (const { word } of SPELL_WORDS) VOICE_LINES[`this_${word}`] = `Ini ${word.toLowerCase()}.`;
// petunjuk: "Ayam dimulai dengan huruf a." (semua benda dari semua huruf)
for (const { word, letter } of Object.values(LETTER_WORDS).flat()) {
  const start = `${cap(word.toLowerCase())} dimulai dengan huruf`;
  VOICE_LINES[`hint_${slug(word)}`] = `${start} ${RECORDED_LETTER[letter]}.`;
  SHOW[`hint_${slug(word)}`] = `${start} ${letter}.`;
}
// labirin
export const MAZE_GOAL_NAMES = ['bintang', 'roket', 'bulan', 'planet', 'beruang mainan'];
for (const g of MAZE_GOAL_NAMES) {
  VOICE_LINES[`maze_go_${slug(g)}`] = `Bantu Robo ke ${g}! Geser jarimu, atau tekan tombol panah.`;
  VOICE_LINES[`maze_done_${slug(g)}`] = `Robo sampai di ${g}!`;
}

// ---------- merakit ucapan ----------
// Ucapan = { text, clips }: text tampil di gelembung, clips = rekaman yang diputar berurutan.

/** Ucapan dari satu atau beberapa rekaman; teksnya digabung otomatis. */
export function line(...keys) {
  for (const k of keys) if (!(k in VOICE_LINES)) throw new Error(`Rekaman tidak ada: ${k}`);
  return { text: keys.map((k) => SHOW[k] ?? VOICE_LINES[k]).join(' '), clips: keys };
}

/** Ucapan dengan teks gelembung sendiri: speech('Cari huruf B', 'spell_find', 'letter_B'). */
export const speech = (text, ...keys) => ({ text, clips: keys });

/** Gabungkan beberapa ucapan (atau teks biasa) menjadi satu; nilai kosong/false dilewati. */
export function joinSpeech(...parts) {
  const ps = parts.filter(Boolean).map((p) => (typeof p === 'string' ? { text: p, clips: null } : p));
  const clips = ps.every((p) => p.clips) ? ps.flatMap((p) => p.clips) : null;
  const gaps = ps.map((p) => p.gap).filter((g) => g != null);
  return { text: ps.map((p) => p.text).join(' '), clips, gap: gaps.length ? Math.max(...gaps) : undefined };
}

export const clipKey = {
  letter: (L) => `letter_${L}`,
  word: (w) => `word_${slug(w)}`,
  mazeGo: (g) => `maze_go_${slug(g)}`,
  mazeDone: (g) => `maze_done_${slug(g)}`,
  hint: (w) => `hint_${slug(w)}`,
};

/** Kata dieja huruf demi huruf: "B, O, L, A" (jeda antarhuruf sedikit lebih panjang). */
export const spellOut = (word) => ({ text: [...word].join(', ') + '.', clips: [...word].map(clipKey.letter), gap: 0.22 });

/**
 * Kalimat soal berhitung untuk satu pertanyaan dari makeMathQuestion.
 * selfCount: anak menghitung sendiri tanpa menyentuh benda (Ular Tangga).
 */
export function mathSpeech(q, { selfCount = false } = {}) {
  const name = q.item.name;
  if (q.op === 'count') return line(selfCount ? `count_self_${name}` : `count_${name}`);
  if (q.op === 'more') return line('more_ask');
  if (q.op === 'make') return line(`put_${name}_${q.a}`);
  if (q.op === 'seq') {
    // "Angka berapa yang hilang? Satu. Dua. Berapa? Empat."
    const shown = q.cards.map((n, i) => (i === q.missing ? '?' : String(n)));
    const clips = q.cards.map((n, i) => (i === q.missing ? 'seq_gap' : `num_${n}`));
    return { text: `Angka berapa yang hilang? ${shown.join(', ')}`, clips: ['seq_ask', ...clips], gap: 0.25 };
  }
  return line(`has_${name}_${q.a}`, `${q.op === '+' ? 'plus' : 'minus'}_${name}_${q.b}`);
}
