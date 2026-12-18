import { makeMatchRound, MATCH_LEVELS } from '../logic.js';
import { BTN_COLORS } from './math.js';
import { line, speech, joinSpeech, clipKey } from '../voice-lines.js';

export function start(root, app, session) {
  let alive = true;
  let teardown = () => {};

  function round() {
    if (!alive) return;
    teardown();
    // cases: kolom kanan berisi huruf kecil (bukan gambar); similar: huruf dari satu kelompok mirip
    const { n, lower, similar, cases } = MATCH_LEVELS[session.level];
    // hurufnya berbeda dari papan terakhir, juga antar misi
    const r = makeMatchRound(Math.random, n, undefined, { similar: similar ? (lower ? 'lower' : 'upper') : null });
    let selLetter = null, selPic = null, matched = 0;
    let slipped = false; // pernah salah pasang di papan ini -> tanpa bintang
    const wrongByPic = new Map(); // gambar -> berapa kali salah dipasangkan
    const pairsDone = [];
    root.innerHTML = '';

    const game = document.createElement('div');
    game.className = 'game';
    const board = document.createElement('div');
    board.className = 'match-board';
    const left = document.createElement('div');
    left.className = 'match-col';
    const right = document.createElement('div');
    right.className = 'match-col';
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('match-lines');

    const letterEls = r.letters.map((L, i) => {
      const b = document.createElement('button');
      b.className = 'letter-block';
      const [bg, shade] = BTN_COLORS[i % BTN_COLORS.length];
      b.style.setProperty('--bg', bg);
      b.style.setProperty('--shade', shade);
      b.textContent = lower ? L.toLowerCase() : L;
      b.dataset.letter = L;
      b.addEventListener('click', () => {
        app.sfx.tap();
        letterEls.forEach((x) => x.classList.remove('selected'));
        b.classList.add('selected');
        selLetter = b;
        app.say(line(clipKey.letter(L)), { rate: 0.9 });
        check();
      });
      left.appendChild(b);
      return b;
    });

    const picEls = r.pictures.map((p, i) => {
      const b = document.createElement('button');
      if (cases) {
        b.className = 'letter-block';
        const [bg, shade] = BTN_COLORS[(i + 2) % BTN_COLORS.length];
        b.style.setProperty('--bg', bg);
        b.style.setProperty('--shade', shade);
        b.textContent = p.letter.toLowerCase();
        b.setAttribute('aria-label', `huruf kecil ${p.letter.toLowerCase()}`);
      } else {
        b.className = 'pic-card';
        b.textContent = p.emoji;
        b.setAttribute('aria-label', p.word);
      }
      b.dataset.letter = p.letter;
      b.addEventListener('click', () => {
        app.sfx.tap();
        picEls.forEach((x) => x.classList.remove('selected'));
        b.classList.add('selected');
        selPic = b;
        app.say(cases ? line(clipKey.letter(p.letter)) : line(clipKey.word(p.word)), cases ? { rate: 0.9 } : undefined);
        check();
      });
      right.appendChild(b);
      return b;
    });

    async function check() {
      if (!selLetter || !selPic) return;
      const a = selLetter, b = selPic;
      selLetter = selPic = null;
      a.classList.remove('selected');
      b.classList.remove('selected');
      if (a.dataset.letter === b.dataset.letter) {
        a.classList.add('done');
        a.classList.remove('hint-pulse');
        b.classList.add('done');
        pairsDone.push([a, b]);
        drawLines();
        matched += 1;
        const item = r.pairs.find((p) => p.letter === a.dataset.letter);
        const pair = cases
          ? speech(`${item.letter} dan ${item.letter.toLowerCase()}!`, clipKey.letter(item.letter))
          : speech(`${item.letter}, ${item.word.toLowerCase()}!`, clipKey.letter(item.letter), clipKey.word(item.word));
        if (matched === n) {
          // satu papan = satu soal: bintang hanya bila semua pasangan benar tanpa salah
          await app.celebrate(b, joinSpeech(pair, line('match_all')), !slipped);
          if (await session.done(!slipped)) setTimeout(round, 300);
        } else {
          await app.cheer(b, pair);
        }
      } else {
        // salah: Robo menyebut bunyi awal gambarnya (atau, untuk huruf kecil, huruf yang dicari);
        // kartu kanan tetap terpilih, tinggal cari hurufnya
        slipped = true;
        app.oops(a, false);
        const item = r.pairs.find((p) => p.letter === b.dataset.letter);
        const count = (wrongByPic.get(b) || 0) + 1;
        wrongByPic.set(b, count);
        selPic = b;
        b.classList.add('selected');
        if (count >= 2) letterEls.find((x) => x.dataset.letter === item.letter)?.classList.add('hint-pulse');
        const hint = cases
          ? speech(`Cari huruf ${item.letter}`, 'spell_find', clipKey.letter(item.letter))
          : line(clipKey.hint(item.word));
        app.holdUntil(board, app.say(hint));
      }
    }

    function drawLines() {
      const box = board.getBoundingClientRect();
      svg.innerHTML = '';
      for (const [a, b] of pairsDone) {
        const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', ra.right - box.left);
        line.setAttribute('y1', ra.top + ra.height / 2 - box.top);
        line.setAttribute('x2', rb.left - box.left);
        line.setAttribute('y2', rb.top + rb.height / 2 - box.top);
        svg.appendChild(line);
      }
    }

    board.append(svg, left, right);
    game.appendChild(board);
    root.appendChild(game);

    addEventListener('resize', drawLines);
    teardown = () => removeEventListener('resize', drawLines);
    app.instruct(line(cases ? 'match_case_how' : 'match_how'), board);
  }

  round();
  return () => { alive = false; teardown(); };
}
