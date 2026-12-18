// Mendengarkan anak menyebut huruf (Web Speech API: SpeechRecognition).
// Mode "tekan lalu bicara": satu kali dengar = satu ucapan. Lebih stabil di Safari & Chrome
// daripada mendengarkan terus-menerus.
// Catatan: suara dikirim ke layanan pengenal suara milik browser (Google/Apple),
// dan hanya berjalan di halaman aman (https atau localhost).

import { isLocalServer } from './logic.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export const canListen = Boolean(SR) && window.isSecureContext;

/** Penjelasan error untuk orang tua (ditampilkan di layar). */
export const ERROR_TEXT = {
  'not-allowed': 'Izin mikrofon ditolak. Izinkan mikrofon untuk situs ini di pengaturan browser.',
  'service-not-allowed': 'Pengenal suara mati. Di Mac/iPhone: aktifkan Siri atau Dikte di Pengaturan, lalu muat ulang.',
  'language-not-supported': 'Browser ini belum bisa mendengar Bahasa Indonesia. Coba pakai Google Chrome.',
  network: 'Pengenal suara butuh internet. Periksa koneksi Wi-Fi.',
  'audio-capture': 'Mikrofon tidak ditemukan atau sedang dipakai aplikasi lain.',
  'no-speech': 'Tidak terdengar suara. Dekatkan ke mikrofon dan bicara lebih keras.',
  aborted: 'Mendengar dihentikan.',
  'bad-grammar': 'Pengenal suara bermasalah.',
  unsupported: 'Browser ini tidak punya pengenal suara. Pakai Google Chrome atau Safari.',
  insecure: 'Mikrofon hanya bisa dipakai di alamat https atau localhost.',
};

/** Laporkan kejadian ke terminal server (hanya serve-https.py yang mencatatnya). */
export function report(event, data = {}) {
  // di hosting publik tidak ada yang mencatat: jangan kirim apa-apa
  if (!isLocalServer(location.hostname)) return;
  try {
    fetch('/__log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event, ...data, ua: navigator.userAgent }),
      keepalive: true,
    }).catch(() => {});
  } catch { /* abaikan */ }
}

/**
 * Dengarkan satu ucapan.
 * @param {(alts:string[], isFinal:boolean)=>boolean} [onHeard] dipanggil tiap ada tebakan;
 *        kembalikan true untuk berhenti lebih awal (jawaban sudah ditemukan).
 * @returns {{done: Promise<{alts:string[], error:string|null}>, stop: ()=>void}}
 */
export function listenOnce(onHeard = () => false, { timeoutMs = 7000 } = {}) {
  if (!SR) return { done: Promise.resolve({ alts: [], error: 'unsupported' }), stop() {} };
  if (!window.isSecureContext) return { done: Promise.resolve({ alts: [], error: 'insecure' }), stop() {} };

  const rec = new SR();
  rec.lang = 'id-ID';
  rec.continuous = false;
  rec.interimResults = true;
  rec.maxAlternatives = 5;

  let lastAlts = [];
  let error = null;
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    try { rec.stop(); } catch { /* sudah berhenti */ }
  };

  const done = new Promise((resolve) => {
    const timer = setTimeout(stop, timeoutMs);
    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const alts = [];
        for (let j = 0; j < r.length; j++) alts.push(r[j].transcript);
        lastAlts = alts;
        if (onHeard(alts, r.isFinal)) stop();
      }
    };
    rec.onerror = (e) => { error = e.error || 'unknown'; };
    rec.onend = () => {
      clearTimeout(timer);
      resolve({ alts: lastAlts, error: lastAlts.length ? null : error });
    };
    try {
      rec.start();
    } catch (err) {
      clearTimeout(timer);
      resolve({ alts: [], error: String(err?.name || err) });
    }
  });

  return { done, stop };
}
