import { makeMathQuestion, mathMissionKinds } from '../logic.js';
import { showMathQuestion, BTN_COLORS } from './math-question.js';

export { BTN_COLORS };

export function start(root, app, session) {
  let alive = true;
  let n = 0;
  // satu misi: 3 soal jenis utama level + 2 soal selingan (lebih banyak / kotak / angka hilang)
  const kinds = mathMissionKinds(session.level);

  function round() {
    if (!alive) return;
    const q = makeMathQuestion(session.level, Math.random, kinds[n % kinds.length]);
    n += 1;
    showMathQuestion(root, app, q, {
      n,
      isAlive: () => alive,
      onDone: async (star) => { if (await session.done(star)) setTimeout(round, 300); },
    });
  }

  round();
  return () => { alive = false; };
}
