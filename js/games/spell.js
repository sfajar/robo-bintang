import { makeSpellRound, parseSpokenLetters, lettersMatch, spellMissionKinds } from '../logic.js';
import { canListen, listenOnce, report, ERROR_TEXT } from '../listen.js';
import { BTN_COLORS } from './math.js';
import { line, speech, joinSpeech, spellOut, clipKey } from '../voice-lines.js';

export function start(root, app, session) {
  let alive = true;
  let current = null; // ronde yang sedang berjalan
  let listening = null; // { stop } saat mikrofon sedang mendengar
  let n = 0;
  // satu misi: 3 eja penuh + 1 "huruf depannya apa?" + 1 "huruf apa yang hilang?"
  const kinds = spellMissionKinds();

  function stopListening() {
    listening?.stop();
    listening = null;
  }

  function round() {
    if (!alive) return;
    stopListening();
    const r = makeSpellRound(Math.random, session.level, kinds[n % kinds.length]);
    n += 1;
    if (r.kind !== 'full') { choiceRound(r); return; }
    let pos = 0;
    let misses = 0; // salah pada huruf yang sedang dicari
    let slipped = false; // pernah salah sentuh di kata ini -> tanpa bintang
    let finished = false;
    root.innerHTML = '';

    const game = document.createElement('div');
    // kata 6 huruf atau 7 ubin: kotak & ubin lebih kecil supaya tetap satu baris di HP
    game.className = 'game' + (r.word.length >= 6 || r.tiles.length >= 7 ? ' long' : '');

    const pic = document.createElement('button');
    pic.className = 'picture-big';
    pic.textContent = r.emoji;
    pic.setAttribute('aria-label', 'Dengar kata');
    pic.addEventListener('click', () => {
      app.sfx.tap();
      app.instruct(joinSpeech(line(clipKey.word(r.word)), spellOut(r.word)), [tiles, micBtn]);
    });

    const slots = document.createElement('div');
    slots.className = 'slots';
    const slotEls = [...r.word].map(() => {
      const s = document.createElement('div');
      s.className = 'slot';
      slots.appendChild(s);
      return s;
    });

    const tiles = document.createElement('div');
    tiles.className = 'tiles';
    const tileEls = r.tiles.map((letter, i) => {
      const t = document.createElement('button');
      t.className = 'tile';
      const [bg, shade] = BTN_COLORS[i % BTN_COLORS.length];
      t.style.setProperty('--bg', bg);
      t.style.setProperty('--shade', shade);
      t.textContent = letter;
      t.addEventListener('click', () => {
        if (finished) return;
        stopListening();
        if (letter === r.word[pos]) accept(t); else miss(t);
      });
      tiles.appendChild(t);
      return t;
    });
    const tileFor = (L) => tileEls.find((x) => !x.classList.contains('used') && x.textContent === L);

    // ---- mikrofon ----
    const controls = document.createElement('div');
    controls.className = 'spell-controls';
    controls.appendChild(tiles);
    let micBtn = null;
    let heardEl = null;
    if (canListen) {
      micBtn = document.createElement('button');
      micBtn.className = 'mic-btn';
      micBtn.innerHTML = '🎤';
      micBtn.setAttribute('aria-label', 'Tekan lalu sebut hurufnya');
      micBtn.addEventListener('click', () => {
        if (listening) { stopListening(); return; }
        listen();
      });
      heardEl = document.createElement('div');
      heardEl.className = 'heard';
      controls.appendChild(micBtn);
    }

    function markNext() {
      slotEls.forEach((s, i) => s.classList.toggle('next', i === pos));
      tileEls.forEach((t) => t.classList.remove('hint-pulse'));
    }

    /** Huruf benar. Mengembalikan Promise yang selesai saat Robo selesai bicara. */
    function accept(t) {
      app.sfx.pop();
      const letter = r.word[pos];
      t?.classList.add('used');
      slotEls[pos].textContent = letter;
      slotEls[pos].classList.add('filled');
      pos += 1;
      misses = 0;
      markNext();
      if (pos < r.word.length) return app.say(line(clipKey.letter(letter)), { rate: 0.9 });
      finished = true;
      return finishWord();
    }

    async function finishWord() {
      stopListening();
      app.confetti(...center(slots));
      await app.say(joinSpeech(spellOut(r.word), line(clipKey.word(r.word))), { rate: 0.85 });
      await app.celebrate(pic, null, !slipped);
      if (await session.done(!slipped)) setTimeout(round, 300);
    }

    /**
     * Huruf salah. Sentuhan salah: Robo langsung menyebut huruf yang dicari dan kata ini tidak
     * lagi dapat bintang. Salah dengar mikrofon tidak mengurangi bintang.
     * Salah kedua pada huruf yang sama: huruf yang benar berkedip.
     */
    function miss(el, heardLetter = null) {
      misses += 1;
      const at = pos;
      const L = r.word[at];
      const find = speech(`Cari huruf ${L}`, 'spell_find', clipKey.letter(L));
      let p;
      if (heardLetter) {
        app.sfx.bad();
        p = app.say(speech(`Robo dengar ${heardLetter}. Coba lagi ya!`, 'spell_heard', clipKey.letter(heardLetter), 'spell_try'));
        // lewati petunjuk bila anak sudah menemukan hurufnya sementara Robo masih bicara
        if (misses >= 2) p = p.then(() => (pos === at && !finished ? app.say(find) : null));
      } else {
        slipped = true;
        app.oops(el, false);
        p = app.say(find);
      }
      if (misses >= 2) tileFor(L)?.classList.add('hint-pulse');
      app.holdUntil(tiles, p);
      return p;
    }

    const wordIn = (alt) => alt.toLowerCase().split(/[^\p{L}]+/u).includes(r.word.toLowerCase());

    /** Hasil pengenal suara (beberapa tebakan). Mengembalikan Promise ucapan Robo, atau null. */
    function heard(alts) {
      if (finished) return null;
      if (alts.some(wordIn)) {
        showHeard(r.word);
        let p = null;
        while (pos < r.word.length && !finished) p = accept(tileFor(r.word[pos]));
        return p;
      }
      // pilih tebakan yang paling banyak cocok dengan huruf-huruf berikutnya
      const parsed = alts.map(parseSpokenLetters);
      const score = (ls) => {
        let k = 0;
        while (k < ls.length && pos + k < r.word.length && lettersMatch(ls[k], r.word[pos + k])) k++;
        return k;
      };
      let letters = parsed.find((ls) => ls.length) || [];
      for (const ls of parsed) if (score(ls) > score(letters)) letters = ls;
      if (!letters.length) {
        showHeard(alts[0] || '…');
        return app.say(line('spell_not_heard'));
      }
      const shown = [];
      let p = null;
      for (const L of letters) {
        if (finished) break;
        if (lettersMatch(L, r.word[pos])) {
          shown.push(r.word[pos]);
          p = accept(tileFor(r.word[pos]));
        } else {
          shown.push(L);
          p = miss(null, L);
          break;
        }
      }
      showHeard(shown.join(' '));
      return p;
    }

    function showHeard(text, isError = false) {
      if (!heardEl) return;
      heardEl.textContent = isError ? text : `Robo dengar: “${text}”`;
      heardEl.classList.toggle('error', isError);
      heardEl.classList.remove('flash');
      void heardEl.offsetWidth;
      heardEl.classList.add('flash');
    }

    /** Tekan lalu bicara: dengarkan satu ucapan. Kalau ada yang terdengar, dengarkan lagi otomatis. */
    async function listen() {
      if (finished || !alive || current !== api) return;
      app.stopSpeech();
      app.sfx.tap();
      micBtn.classList.add('on');
      if (heardEl) { heardEl.classList.remove('error'); heardEl.textContent = 'Robo mendengarkan… 👂'; }

      const h = listenOnce((alts) => {
        // berhenti lebih awal begitu huruf yang benar terdengar
        return alts.some((a) => wordIn(a) || lettersMatch(parseSpokenLetters(a)[0], r.word[pos]));
      });
      listening = h;
      const { alts, error } = await h.done;
      if (listening === h) listening = null;
      micBtn?.classList.remove('on');
      if (!alive || current !== api) return;
      report('dengar', { kata: r.word, harap: r.word[pos], tebakan: alts, error });

      if (alts.length) {
        const p = heard(alts);
        if (p) await p;
        // dengarkan huruf berikutnya tanpa perlu menekan lagi (beri jeda agar suara Robo tidak ikut terdengar)
        if (!finished && alive && current === api) setTimeout(listen, 350);
        return;
      }
      if (!error || error === 'no-speech' || error === 'aborted') {
        if (error === 'no-speech') showHeard(ERROR_TEXT['no-speech'], true);
        else if (heardEl) heardEl.textContent = '';
        if (error === 'no-speech') app.say(line('spell_no_speech'));
        return;
      }
      showHeard(ERROR_TEXT[error] || `Mikrofon error: ${error}`, true);
      app.say(line('spell_mic_broken'));
    }

    const api = { heard, listen };
    current = api;

    game.append(pic, slots, controls);
    if (heardEl) game.appendChild(heardEl);
    root.appendChild(game);
    markNext();

    const intro = canListen
      ? joinSpeech(line(`this_${r.word}`), line('spell_how'))
      : joinSpeech(line('spell_what'), line(`this_${r.word}`), line('spell_how_tap'));
    // huruf & mikrofon redup sampai Robo selesai menjelaskan (juga saat diulang)
    app.instruct(intro, [tiles, micBtn]);
  }

  /**
   * Soal pilih huruf: "Huruf depannya apa?" (blank = 0) atau "Huruf apa yang hilang?".
   * Hanya disentuh (tanpa mikrofon). Salah pertama: Robo membantu, salah kedua: huruf benar berkedip.
   */
  function choiceRound(r) {
    current = null; // mikrofon tidak dipakai di soal ini
    const L = r.word[r.blank];
    let misses = 0;
    let busy = false; // Robo sedang membantu
    let finished = false;
    root.innerHTML = '';

    const game = document.createElement('div');
    game.className = 'game' + (r.word.length >= 6 ? ' long' : '');
    const live = () => alive && game.isConnected && !finished;

    const pic = document.createElement('button');
    pic.className = 'picture-big';
    pic.textContent = r.emoji;
    pic.setAttribute('aria-label', 'Dengar lagi');

    const slots = document.createElement('div');
    slots.className = 'slots';
    const slotEls = [...r.word].map((ch, i) => {
      const s = document.createElement('div');
      if (i === r.blank) {
        s.className = 'slot next blank';
        s.textContent = '?';
      } else {
        s.className = 'slot filled shown';
        s.textContent = ch;
      }
      slots.appendChild(s);
      return s;
    });

    const tiles = document.createElement('div');
    tiles.className = 'tiles choice-tiles';
    const tileEls = r.choices.map((letter, i) => {
      const t = document.createElement('button');
      t.className = 'tile';
      const [bg, shade] = BTN_COLORS[(i + n) % BTN_COLORS.length];
      t.style.setProperty('--bg', bg);
      t.style.setProperty('--shade', shade);
      t.textContent = letter;
      t.addEventListener('click', () => choose(t, letter));
      tiles.appendChild(t);
      return t;
    });
    const rightTile = tileEls.find((t) => t.textContent === L);
    const find = speech(`Cari huruf ${L}`, 'spell_find', clipKey.letter(L));

    async function choose(t, letter) {
      if (finished || busy) return;
      if (letter === L) {
        finished = true;
        rightTile.classList.remove('hint-pulse');
        t.classList.add('used');
        app.sfx.pop();
        const slot = slotEls[r.blank];
        slot.textContent = L;
        slot.classList.remove('next', 'blank');
        slot.classList.add('filled');
        app.confetti(...center(slots));
        await app.say(joinSpeech(spellOut(r.word), line(clipKey.word(r.word))), { rate: 0.85 });
        const star = misses === 0; // bintang hanya untuk benar pada percobaan pertama
        await app.celebrate(pic, null, star);
        if (await session.done(star)) setTimeout(round, 300);
        return;
      }
      misses += 1;
      app.oops(t, false);
      if (misses >= 2) {
        rightTile.classList.add('hint-pulse');
        app.holdUntil(tiles, app.say(find));
        return;
      }
      // salah pertama: Robo membantu
      busy = true;
      const run = (async () => {
        if (r.kind === 'first') {
          await app.say(line(clipKey.hint(r.word))); // "Apel dimulai dengan huruf a."
          return;
        }
        // Robo mengeja seluruh kata sambil menyorot kotaknya, lalu "Cari huruf L"
        for (let i = 0; i < slotEls.length && live(); i++) {
          slotEls[i].classList.add('glow');
          await app.say(line(clipKey.letter(r.word[i])), { rate: 0.9 });
          slotEls[i].classList.remove('glow');
        }
        if (live()) await app.say(find);
      })();
      await app.holdUntil(tiles, run, 30000);
      busy = false;
    }

    const intro = joinSpeech(line(`this_${r.word}`), line(r.kind === 'first' ? 'first_ask' : 'missing_ask'));
    pic.addEventListener('click', () => {
      if (busy || finished) return;
      app.sfx.tap();
      app.instruct(intro, tiles);
    });

    game.append(pic, slots, tiles);
    root.appendChild(game);
    app.instruct(intro, tiles);
  }

  round();
  if (/[?&]debug/.test(location.search)) window.__rbHear = (alts) => current?.heard([].concat(alts));
  if (!canListen) report('mic-tidak-tersedia', { secure: window.isSecureContext });

  return () => {
    alive = false;
    current = null;
    stopListening();
  };
}

function center(el) {
  const b = el.getBoundingClientRect();
  return [b.left + b.width / 2, b.top + b.height / 2];
}
