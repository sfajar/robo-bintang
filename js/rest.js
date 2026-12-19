// Layar istirahat (batas main 15 menit): Robo tidur, bulan perlahan terisi selama istirahat
// berjalan (anak belum bisa membaca jam), dan kunci kecil untuk orang tua.
import { isResting, restProgress, makeParentQuestion } from './logic.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

/** "14.35" (jam setempat), untuk orang tua. */
const clockText = (ms) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`;
};

/**
 * Tampilkan layar istirahat di `stage`.
 * getState() = waktu main terbaru; onOver() saat istirahat selesai;
 * onUnlock() saat orang tua menjawab soal kunci dengan benar.
 * @returns {() => void} cleanup
 */
export function showRest(stage, app, { getState, onOver, onUnlock }) {
  let alive = true;
  const box = el('div', 'rest');
  const zzz = el('div', 'rest-zzz', '💤');
  const moon = el('div', 'rest-moon');
  moon.append(el('div', 'rest-moon-fill'), el('div', 'rest-moon-face', '😴'));
  const note = el('p', 'rest-note');
  const key = el('button', 'rest-key', '🔑');
  key.setAttribute('aria-label', 'Untuk orang tua');
  box.append(zzz, moon, note, key);
  stage.appendChild(box);

  function update() {
    if (!alive) return;
    const s = getState();
    const now = Date.now();
    if (!isResting(s, now)) {
      stop();
      onOver();
      return;
    }
    moon.style.setProperty('--p', restProgress(s, now).toFixed(3));
    note.textContent = `Main lagi pukul ${clockText(s.restUntil)}`;
  }
  const timer = setInterval(update, 5000);
  update();

  // ---------- kunci orang tua: soal penjumlahan dua digit ----------
  let panel = null;
  key.addEventListener('click', () => {
    if (panel || !alive) return;
    app.sfx.tap();
    let q = makeParentQuestion();
    let typed = '';
    panel = el('div', 'parent-panel');
    const card = el('div', 'parent-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Untuk orang tua');
    const title = el('p', 'parent-title', 'Untuk orang tua: jawab untuk main 15 menit lagi');
    const ask = el('div', 'parent-ask');
    const pad = el('div', 'parent-pad');
    const render = () => { ask.textContent = `${q.a} + ${q.b} = ${typed || '?'}`; };
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK']) {
      const b = el('button', k === 'OK' ? 'ok' : k === '⌫' ? 'del' : '', k);
      if (k === '⌫') b.setAttribute('aria-label', 'Hapus');
      b.addEventListener('click', () => {
        if (k === '⌫') typed = typed.slice(0, -1);
        else if (k !== 'OK') { if (typed.length < 3) typed += k; }
        else if (Number(typed) === q.answer && typed !== '') {
          app.sfx.good();
          close();
          onUnlock();
          return;
        } else {
          app.oops(ask, false);
          typed = '';
          q = makeParentQuestion();
        }
        app.sfx.tap();
        render();
      });
      pad.appendChild(b);
    }
    const x = el('button', 'parent-close', '✕');
    x.setAttribute('aria-label', 'Tutup');
    x.addEventListener('click', () => { app.sfx.tap(); close(); });
    card.append(x, title, ask, pad);
    panel.appendChild(card);
    box.appendChild(panel);
    render();
  });
  function close() {
    panel?.remove();
    panel = null;
  }

  function stop() {
    alive = false;
    clearInterval(timer);
  }
  return () => { stop(); close(); };
}
