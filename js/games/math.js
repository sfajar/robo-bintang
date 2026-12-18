import { makeMathQuestion, mathHelpSteps, mathMissionKinds } from '../logic.js';
import { line, mathSpeech } from '../voice-lines.js';

export const BTN_COLORS = [
  ['linear-gradient(160deg,#ffb86b,#ff7b39)', '#c4521b'],
  ['linear-gradient(160deg,#ff9ad1,#ff4fa3)', '#b8236e'],
  ['linear-gradient(160deg,#7fe0ff,#2fa8f0)', '#1a6fae'],
  ['linear-gradient(160deg,#c9a8ff,#8a5cf0)', '#5a32b8'],
  ['linear-gradient(160deg,#8ef5cf,#21c995)', '#11865f'],
];

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

export function start(root, app, session) {
  let alive = true;
  let n = 0;
  // satu misi: 3 soal jenis utama level + 2 soal selingan (lebih banyak / kotak / angka hilang)
  const kinds = mathMissionKinds(session.level);

  function round() {
    if (!alive) return;
    const q = makeMathQuestion(session.level, Math.random, kinds[n % kinds.length]);
    let locked = false; // jawaban benar sudah dipilih
    let busy = false; // Robo sedang membantu
    let misses = 0;
    let counted = 0;
    n += 1;
    root.innerHTML = '';

    const game = el('div', 'game');
    const groups = []; // kelompok benda yang bisa dihitung Robo (indeks = step.group)
    const cards = []; // kartu angka (soal angka hilang)
    let answerArea; // bagian yang diredupkan selama Robo bicara
    let rightEl; // jawaban benar (berkedip pada salah kedua)
    let choicesEl = null;
    const speech = mathSpeech(q);
    const live = () => alive && game.isConnected && !locked;

    const makeItem = (tag = 'button') => {
      const it = el(tag, 'item', q.item.emoji);
      it.setAttribute('aria-label', q.item.name);
      return it;
    };

    // ---------- tombol angka (hitung, tambah, kurang, angka hilang) ----------
    function makeChoices() {
      choicesEl = el('div', 'choices');
      const buttons = q.choices.map((num, i) => {
        const b = el('button', 'num-btn', num);
        const [bg, shade] = BTN_COLORS[(i + n) % BTN_COLORS.length];
        b.style.setProperty('--bg', bg);
        b.style.setProperty('--shade', shade);
        b.addEventListener('click', () => {
          if (locked || busy) return;
          if (num === q.answer) {
            b.classList.add('right');
            if (q.op === 'seq') {
              cards[q.missing].textContent = String(q.answer);
              cards[q.missing].classList.add('found');
            } else {
              sum.lastChild.textContent = String(q.answer);
            }
            finish(b, line(`answer_${q.answer}`));
          } else {
            wrong(b);
          }
        });
        choicesEl.appendChild(b);
        return b;
      });
      rightEl = buttons[q.choices.indexOf(q.answer)];
      answerArea = choicesEl;
      return choicesEl;
    }

    // ---------- soal hitung / tambah / kurang ----------
    const sum = el('div', 'math-sum panel');
    const makeGroup = (count) => {
      const g = el('div', 'group');
      for (let i = 0; i < count; i++) {
        const it = makeItem();
        it.addEventListener('pointerdown', () => {
          if (busy || locked) return;
          if (it.classList.contains('counted')) { showUncounted(); return; }
          counted += 1;
          it.classList.add('counted');
          app.sfx.step();
          // rekaman angka sampai 10; lebih dari itu pakai suara cadangan
          app.say(counted <= 10 ? line(`num_${counted}`) : String(counted), { rate: 1 });
          // level menghitung: angka baru muncul setelah semua benda disentuh
          if (q.op === 'count' && counted === q.a) choicesEl.classList.remove('hidden');
        });
        g.appendChild(it);
      }
      groups.push(g);
      return g;
    };

    /** Level menghitung: benda yang belum disentuh berkedip, supaya anak tidak buntu. */
    function showUncounted() {
      if (q.op !== 'count' || !choicesEl.classList.contains('hidden')) return;
      const left = groups.flatMap((g) => [...g.children]).filter((it) => !it.classList.contains('counted'));
      app.sfx.tap();
      left.forEach((it) => it.classList.add('hint-pulse'));
      setTimeout(() => left.forEach((it) => it.classList.remove('hint-pulse')), 2000);
    }

    // ---------- soal "mana yang lebih banyak?" ----------
    function buildMore() {
      const row = el('div', 'more-row');
      const panels = [q.a, q.b].map((count, idx) => {
        const p = el('button', 'more-group panel');
        p.setAttribute('aria-label', `kelompok ${idx + 1}`);
        const g = el('div', 'group');
        for (let i = 0; i < count; i++) g.appendChild(makeItem('span')); // gambar saja; yang disentuh kelompoknya
        groups.push(g);
        p.appendChild(g);
        p.addEventListener('click', () => {
          if (locked || busy) return;
          if (idx === q.answer) { p.classList.add('right'); finish(p, line('more_this')); } else wrong(p);
        });
        row.appendChild(p);
        return p;
      });
      rightEl = panels[q.answer];
      answerArea = row;
      return row;
    }

    // ---------- soal "masukkan N ke kotak" ----------
    let pile, box, check;
    function buildMake() {
      const row = el('div', 'make-row');
      pile = el('div', 'make-pile group');
      box = el('div', 'make-box group');
      box.setAttribute('aria-label', 'kotak');
      const boxWrap = el('div', 'make-box-wrap');
      boxWrap.append(el('div', 'make-box-label', '📦'), box);
      for (let i = 0; i < q.pile; i++) {
        const it = makeItem();
        it.addEventListener('pointerdown', () => {
          if (busy || locked) return;
          if (it.parentElement === pile) {
            box.appendChild(it);
            app.sfx.step();
            const k = box.children.length;
            app.say(k <= 10 ? line(`num_${k}`) : String(k), { rate: 1 });
          } else {
            pile.appendChild(it);
            app.sfx.tap();
          }
        });
        pile.appendChild(it);
      }
      check = el('button', 'check-btn', '✓');
      check.setAttribute('aria-label', 'Selesai');
      check.addEventListener('click', () => {
        if (locked || busy) return;
        if (box.children.length === q.a) { check.classList.add('right'); finish(box, line(`num_${q.a}`)); } else wrong(check);
      });
      row.append(pile, el('div', 'make-arrow', '➡️'), boxWrap);
      const wrap = el('div', 'make-area');
      wrap.append(row, check);
      groups.push(box);
      rightEl = check;
      answerArea = wrap;
      return wrap;
    }

    // ---------- soal "angka berapa yang hilang?" ----------
    function buildSeq() {
      const row = el('div', 'seq-cards panel');
      q.cards.forEach((num, i) => {
        const c = el('div', 'seq-card', i === q.missing ? '?' : String(num));
        if (i === q.missing) c.classList.add('gap');
        cards.push(c);
        row.appendChild(c);
      });
      return row;
    }

    // ---------- benar / salah ----------
    async function finish(target, extra) {
      locked = true;
      rightEl.classList.remove('hint-pulse');
      const star = misses === 0; // bintang hanya untuk benar pada percobaan pertama
      await app.celebrate(target, extra, star);
      if (await session.done(star)) setTimeout(round, 300);
    }

    function wrong(target) {
      misses += 1;
      app.oops(target, false);
      if (misses === 1) help();
      else secondHint();
    }

    /** Salah kedua: jawaban benar berkedip (soal kotak: Robo membetulkan isi kotak). */
    async function secondHint() {
      if (q.op === 'make' || q.op === 'more') {
        // kotak / kelompok yang benar tetap terang supaya kelihatan; sentuhan ditahan lewat `busy`
        if (q.op === 'make') {
          while (box.children.length > q.a) pile.appendChild(box.lastChild);
          while (box.children.length < q.a) box.appendChild(pile.firstChild);
        }
        rightEl.classList.add('hint-pulse');
        busy = true;
        game.classList.add('helping');
        const sp = line(q.op === 'make' ? `need_${q.a}` : 'more_this');
        await app.holdUntil(q.op === 'make' ? [pile, check] : [], app.say(sp));
        busy = false;
        game.classList.remove('helping');
        return;
      }
      rightEl.classList.add('hint-pulse');
      app.holdUntil(answerArea, app.say(line(q.op === 'more' ? 'more_this' : `answer_${q.answer}`)));
    }

    /** Salah pertama: Robo menghitung/membaca bersama sambil menyorot, lalu anak mencoba lagi. */
    async function help() {
      busy = true;
      game.classList.add('helping');
      if (choicesEl) choicesEl.classList.remove('hidden');
      const glowSay = async (target, n) => {
        target.classList.add('glow');
        app.sfx.step();
        await app.say(line(`num_${n}`), { rate: 1 });
        target.classList.remove('glow');
      };
      const emptyBox = q.op === 'make' && box.children.length === 0;
      const run = (async () => {
        if (emptyBox) {
          // kotak masih kosong: tidak ada yang bisa dihitung, jadi Robo mengulang perintahnya sambil menunjuk tumpukan
          pile.classList.add('glow');
          await app.say(mathSpeech(q));
          pile.classList.remove('glow');
          return;
        }
        await app.say(line('help_count'));
        if (q.op === 'make') {
          const inBox = [...box.children];
          for (let k = 0; k < inBox.length && live(); k++) await glowSay(inBox[k], k + 1);
          if (live()) await app.say(line(`need_${q.a}`));
          return;
        }
        for (const step of mathHelpSteps(q)) {
          if (!live()) return;
          if (step.kind === 'read') {
            await glowSay(cards[step.index], step.n);
          } else if (step.kind === 'count') {
            const it = groups[step.group].children[step.index];
            await glowSay(it, step.n);
            it.classList.add('counted');
          } else {
            const items = groups[step.group].children;
            step.indices.forEach((k) => items[k].classList.add('taken'));
            app.sfx.pop();
            await app.say(line(`take_${step.n}`));
          }
        }
        if (live()) await app.say(line(q.op === 'more' ? 'more_pick' : 'help_pick'));
      })();
      // yang sedang dihitung Robo tetap terang; sisanya redup. Sentuhan ditahan lewat `busy`.
      const dim = q.op === 'more' ? [] : q.op === 'make' ? (emptyBox ? [check] : [pile, check]) : answerArea;
      // satu ucapan bisa gagal; seluruh hitungan tetap selesai, jadi batasnya lebih longgar
      await app.holdUntil(dim, run, 60000);
      busy = false;
      game.classList.remove('helping');
    }

    // ---------- susun layar ----------
    if (q.op === 'more') {
      game.append(buildMore());
    } else if (q.op === 'make') {
      game.append(buildMake());
    } else if (q.op === 'seq') {
      game.append(buildSeq(), makeChoices());
    } else {
      if (q.op === 'count') {
        sum.append(makeGroup(q.a), opEl('='), opEl('?'));
      } else {
        // pengurangan: gambar sama persis dengan penjumlahan, hanya tandanya yang berbeda
        sum.append(makeGroup(q.a), opEl(q.op === '+' ? '+' : '−'), makeGroup(q.b), opEl('='), opEl('?'));
      }
      game.append(sum, makeChoices());
      if (q.op === 'count') choicesEl.classList.add('hidden');
    }

    const replay = el('button', 'speaker', '🔊');
    replay.setAttribute('aria-label', 'Dengar lagi');
    replay.addEventListener('click', () => {
      if (busy) return;
      app.instruct(speech, answerArea);
      if (choicesEl) showUncounted();
    });

    game.append(replay);
    // banyak benda dalam satu kelompok: gambar lebih kecil supaya tetap muat di HP
    if (['+', '-', 'more'].includes(q.op) && Math.max(q.a, q.b) > 6) game.classList.add('many');
    // menghitung lebih dari 6: benda disentuh satu-satu, jadi ukurannya tetap; kelompoknya dibuat lebar
    if (q.op === 'count' && q.a > 6) game.classList.add('count-many');
    root.appendChild(game);
    app.instruct(speech, answerArea);
  }

  function opEl(t) {
    return el('div', 'op', t);
  }

  round();
  return () => { alive = false; };
}
