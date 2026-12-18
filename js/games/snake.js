// Ular Tangga melawan Robo. Giliran anak: jawab satu soal Berhitung dulu, baru dadu bisa dikocok.
// Giliran Robo: Robo mengocok sendiri. Yang sampai (atau melewati) kotak terakhir menang.
import { makeSnakeBoard, snakeCell, snakeMove, makeMathQuestion, randInt, SNAKE_SIZE, SNAKE_COLS } from '../logic.js';
import { line } from '../voice-lines.js';
import { showMathQuestion } from './math-question.js';

const ROWS = SNAKE_SIZE / SNAKE_COLS;
const TOKENS = { kid: '🚀', robo: '🤖' };
const SNAKE_COLORS = [['#ff6b9d', '#a61e4d'], ['#69db7c', '#2b8a3e'], ['#ffa94d', '#d9480f']];
// titik dadu di kisi 3×3 (0 = kiri atas, 8 = kanan bawah)
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const SVG_NS = 'http://www.w3.org/2000/svg';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const svg = (tag, attrs) => {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Pusat kotak n dalam satuan kotak (x ke kanan, y ke bawah). */
function center(n) {
  const { row, col } = snakeCell(n);
  return { x: col + 0.5, y: ROWS - 1 - row + 0.5 };
}

export function start(root, app, session) {
  let alive = true;
  let n = 0; // nomor soal (warna tombol bergeser)
  let diceReady = false;
  const board = makeSnakeBoard();
  const pos = { kid: 1, robo: 1 };
  const live = () => alive && wrap.isConnected;
  root.innerHTML = '';

  const wrap = el('div', 'snake-root');
  const boardView = el('div', 'snake-wrap');
  const qView = el('div', 'snake-q');
  qView.hidden = true;

  // ---------- papan ----------
  const boardEl = el('div', 'snake-board');
  for (let k = 1; k <= SNAKE_SIZE; k++) {
    const { row, col } = snakeCell(k);
    const sq = el('div', 'sq' + ((row + col) % 2 ? ' alt' : '') + (k === 1 ? ' start' : '') + (k === SNAKE_SIZE ? ' finish' : ''));
    sq.style.gridRow = String(ROWS - row);
    sq.style.gridColumn = String(col + 1);
    sq.append(el('span', 'sq-num', String(k)));
    if (k === SNAKE_SIZE) sq.append(el('span', 'sq-goal', '🌟'));
    boardEl.appendChild(sq);
  }
  const art = svg('svg', { class: 'snake-art', viewBox: `0 0 ${SNAKE_COLS} ${ROWS}`, 'aria-hidden': 'true' });
  for (const [from, to] of board.ladders) art.appendChild(drawLadder(center(from), center(to)));
  board.snakes.forEach(([from, to], i) => art.appendChild(drawSnake(center(from), center(to), SNAKE_COLORS[i % SNAKE_COLORS.length])));
  boardEl.appendChild(art);
  const tokenEls = {};
  for (const who of ['robo', 'kid']) {
    const t = el('div', `token ${who}`, TOKENS[who]);
    t.setAttribute('aria-label', who === 'kid' ? 'bidakmu' : 'bidak Robo');
    tokenEls[who] = t;
    boardEl.appendChild(t);
  }

  // ---------- giliran & dadu ----------
  const side = el('div', 'snake-side');
  const players = el('div', 'snake-players');
  const chips = { kid: el('span', 'chip kid', TOKENS.kid), robo: el('span', 'chip robo', TOKENS.robo) };
  players.append(chips.kid, chips.robo);
  const dice = el('button', 'dice locked');
  dice.setAttribute('aria-label', 'Dadu');
  const pipEls = Array.from({ length: 9 }, () => dice.appendChild(el('span', 'pip')));
  showFace(1);
  dice.addEventListener('click', () => {
    if (!diceReady || !live()) {
      if (live()) app.oops(dice, false); // belum giliranmu / soal belum dijawab
      return;
    }
    diceReady = false;
    dice.classList.remove('ready');
    app.sfx.tap();
    takeTurn('kid');
  });
  side.append(players, dice);

  boardView.append(boardEl, side);
  wrap.append(boardView, qView);
  root.appendChild(wrap);
  placeTokens();

  // ---------- gambar ----------
  function drawLadder(a, b) {
    const g = svg('g', { class: 'ladder' });
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const px = (-dy / len) * 0.16, py = (dx / len) * 0.16; // setengah lebar tangga
    for (const s of [1, -1]) {
      g.appendChild(svg('line', { x1: a.x + px * s, y1: a.y + py * s, x2: b.x + px * s, y2: b.y + py * s, class: 'rail' }));
    }
    const rungs = Math.max(2, Math.round(len / 0.38));
    for (let k = 1; k < rungs; k++) {
      const t = k / rungs;
      const x = a.x + dx * t, y = a.y + dy * t;
      g.appendChild(svg('line', { x1: x + px, y1: y + py, x2: x - px, y2: y - py, class: 'rung' }));
    }
    return g;
  }

  function drawSnake(head, tail, [light, dark]) {
    const g = svg('g', { class: 'snake' });
    const dx = tail.x - head.x, dy = tail.y - head.y;
    const len = Math.hypot(dx, dy);
    const px = (-dy / len) * 0.5, py = (dx / len) * 0.5; // liukan badan
    const d = `M ${head.x} ${head.y} C ${head.x + dx / 3 + px} ${head.y + dy / 3 + py} `
      + `${head.x + (2 * dx) / 3 - px} ${head.y + (2 * dy) / 3 - py} ${tail.x} ${tail.y}`;
    g.appendChild(svg('path', { d, stroke: dark, 'stroke-width': 0.26, class: 'body' }));
    g.appendChild(svg('path', { d, stroke: light, 'stroke-width': 0.17, class: 'body' }));
    g.appendChild(svg('circle', { cx: head.x, cy: head.y, r: 0.21, fill: light, stroke: dark, 'stroke-width': 0.05 }));
    for (const s of [-1, 1]) {
      const ex = head.x + s * 0.08, ey = head.y - 0.05;
      g.appendChild(svg('circle', { cx: ex, cy: ey, r: 0.055, fill: '#fff' }));
      g.appendChild(svg('circle', { cx: ex, cy: ey + 0.01, r: 0.028, fill: '#1a1145' }));
    }
    return g;
  }

  /** Letakkan bidak; dua bidak di kotak yang sama bergeser ke kiri & kanan supaya keduanya terlihat. */
  function placeTokens() {
    const same = pos.kid === pos.robo;
    for (const who of ['kid', 'robo']) {
      const { x, y } = center(pos[who]);
      const shift = same ? (who === 'kid' ? -0.2 : 0.2) : 0;
      tokenEls[who].style.left = ((x + shift) / SNAKE_COLS) * 100 + '%';
      tokenEls[who].style.top = (y / ROWS) * 100 + '%';
    }
  }

  function showFace(face) {
    pipEls.forEach((p, i) => p.classList.toggle('on', PIPS[face].includes(i)));
  }

  async function rollDice() {
    dice.classList.add('rolling');
    for (let k = 0; k < 8; k++) {
      showFace(randInt(1, 6));
      await sleep(85);
    }
    const face = randInt(1, 6);
    showFace(face);
    dice.classList.remove('rolling');
    app.sfx.pop();
    await sleep(350);
    return face;
  }

  function setTurn(who) {
    chips.kid.classList.toggle('on', who === 'kid');
    chips.robo.classList.toggle('on', who === 'robo');
  }

  // ---------- alur permainan ----------
  /** Satu lemparan untuk `who`: kocok, melangkah satu-satu, lalu tangga/ular. */
  async function takeTurn(who) {
    const face = await rollDice();
    if (!live()) return;
    const mv = snakeMove(board, pos[who], face);
    for (let k = 0; k < mv.steps.length; k++) {
      if (!live()) return;
      pos[who] = mv.steps[k];
      placeTokens();
      app.sfx.step();
      // langkah anak dihitung Robo ("satu, dua, tiga"); langkah Robo cepat saja
      await (who === 'kid' ? Promise.all([app.say(line(`num_${k + 1}`), { rate: 1 }), sleep(380)]) : sleep(330));
    }
    if (!live()) return;
    if (mv.jump) {
      const up = mv.jump.kind === 'ladder';
      const talk = app.say(line(up ? 'snake_ladder' : 'snake_snake'));
      await sleep(250);
      tokenEls[who].classList.add('jump');
      pos[who] = mv.end;
      placeTokens();
      if (up) app.sfx.good(); else app.sfx.bonk();
      await Promise.all([talk, sleep(900)]);
      tokenEls[who].classList.remove('jump');
      if (!live()) return;
    }
    if (mv.won) {
      setTurn(null);
      if (who === 'kid') app.confetti();
      await sleep(700);
      if (live()) session.finish({ won: who === 'kid' });
      return;
    }
    if (who === 'kid') roboTurn();
    else kidTurn();
  }

  async function roboTurn() {
    setTurn('robo');
    await Promise.all([app.say(line('snake_robo_turn')), sleep(500)]);
    if (live()) takeTurn('robo');
  }

  /** Giliran anak: soal Berhitung menggantikan papan; setelah benar, papan kembali dan dadu menyala. */
  async function kidTurn(first = false) {
    setTurn('kid');
    if (!first) await app.say(line('snake_your_turn'));
    if (!live()) return;
    n += 1;
    const q = makeMathQuestion(session.level);
    boardView.hidden = true;
    qView.hidden = false;
    showMathQuestion(qView, app, q, {
      n,
      selfCount: true, // anak menghitung sendiri; angka langsung muncul
      isAlive: live,
      onDone: (star) => {
        if (!live()) return;
        session.record(star);
        qView.hidden = true;
        qView.innerHTML = '';
        boardView.hidden = false;
        dice.classList.remove('locked');
        dice.classList.add('ready');
        diceReady = true;
        app.instruct(line('snake_roll'));
      },
    });
  }

  (async () => {
    setTurn('kid');
    await app.instruct(line('snake_how'));
    if (live()) kidTurn(true);
  })();

  return () => { alive = false; };
}
