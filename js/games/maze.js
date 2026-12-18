import { generateMaze, canMove, DIR_DELTA, getDeck, MAZE_LEVELS, planMaze, oneAtATime } from '../logic.js';
import { line, clipKey } from '../voice-lines.js';

export const GOALS = [
  { emoji: '⭐', name: 'bintang' },
  { emoji: '🚀', name: 'roket' },
  { emoji: '🌙', name: 'bulan' },
  { emoji: '🪐', name: 'planet' },
  { emoji: '🧸', name: 'beruang mainan' },
];

export function start(root, app, session) {
  let alive = true;
  let teardown = () => {};

  function round() {
    if (!alive) return;
    teardown();
    const { size, gems: gemCount } = MAZE_LEVELS[session.level];
    const m = generateMaze(size, size);
    // titik mulai di sudut acak, tujuan di petak terjauh, permata harus diambil dulu
    const plan = planMaze(m, gemCount);
    const goal = getDeck('maze:goals', GOALS).draw(); // tujuan bergiliran, tidak sama berturut-turut
    let [x, y] = plan.start;
    const [gx, gy] = plan.goal;
    let done = false, cell = 40;
    // "Ambil semua permatanya dulu ya!" tidak diulang dari awal selagi masih diucapkan
    const remindLocked = oneAtATime(() => app.say(line('maze_locked')));
    root.innerHTML = '';

    const game = document.createElement('div');
    game.className = 'game maze-wrap';

    const board = document.createElement('div');
    board.className = 'maze';
    const cellEls = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const w = m.cells[r][c];
        const d = document.createElement('div');
        d.className = 'cell' + (w.n ? ' wn' : '') + (w.e ? ' we' : '') + (w.s ? ' ws' : '') + (w.w ? ' ww' : '');
        board.appendChild(d);
        cellEls.push(d);
      }
    }
    const goalEl = document.createElement('div');
    goalEl.className = 'goal locked';
    const goalPic = document.createElement('span');
    goalPic.className = 'goal-pic';
    goalPic.textContent = goal.emoji;
    const goalLock = document.createElement('span');
    goalLock.className = 'goal-lock';
    goalLock.textContent = '🔒';
    goalEl.append(goalPic, goalLock); // abu-abu hanya mengenai gambarnya; gemboknya tetap berwarna
    const hero = document.createElement('div');
    hero.className = 'hero';
    hero.textContent = '🤖';
    const gems = new Map(); // "x,y" -> elemen permata yang belum diambil
    for (const [px, py] of plan.gems) {
      const g = document.createElement('div');
      g.className = 'gem';
      g.textContent = '💎';
      g.dataset.x = px;
      g.dataset.y = py;
      gems.set(`${px},${py}`, g);
      board.appendChild(g);
    }
    board.append(goalEl, hero);

    const counter = document.createElement('div');
    counter.className = 'gem-count';
    const showCount = () => {
      counter.textContent = `💎 ${gemCount - gems.size}/${gemCount}`;
    };
    showCount();

    const pad = document.createElement('div');
    pad.className = 'pad';
    [['up', '⬆️', 'n'], ['left', '⬅️', 'w'], ['down', '⬇️', 's'], ['right', '➡️', 'e']].forEach(([cls, ico, dir]) => {
      const b = document.createElement('button');
      b.className = cls;
      b.textContent = ico;
      b.setAttribute('aria-label', cls);
      b.addEventListener('click', () => move(dir));
      pad.appendChild(b);
    });

    const side = document.createElement('div');
    side.className = 'maze-side';
    side.append(counter, pad);
    game.append(board, side);
    root.appendChild(game);

    function layout() {
      const landscape = innerWidth > innerHeight * 1.1;
      game.classList.toggle('row', landscape);
      root.classList.toggle('stage-wide', landscape);
      const cs = getComputedStyle(root);
      const innerW = root.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const innerH = root.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const padW = landscape ? 270 : 0;
      const padH = landscape ? 0 : 185;
      const avail = Math.min(innerW - padW, innerH - padH, 640) - 20; // 20 = padding + bingkai papan
      cell = Math.max(20, Math.floor(avail / size)); // Robo digerakkan dengan geser/tombol, jadi kotak kecil tetap bisa dimainkan
      board.style.gridTemplateColumns = `repeat(${size}, ${cell}px)`;
      board.style.gridTemplateRows = `repeat(${size}, ${cell}px)`;
      const fs = Math.floor(cell * 0.68) + 'px';
      for (const el of [hero, goalEl, ...gems.values()]) {
        el.style.width = el.style.height = cell + 'px';
        el.style.fontSize = fs;
      }
      goalEl.style.left = 6 + gx * cell + 'px';
      goalEl.style.top = 6 + gy * cell + 'px';
      for (const g of gems.values()) {
        g.style.left = 6 + Number(g.dataset.x) * cell + 'px';
        g.style.top = 6 + Number(g.dataset.y) * cell + 'px';
      }
      place();
    }
    function place() {
      hero.style.left = 6 + x * cell + 'px';
      hero.style.top = 6 + y * cell + 'px';
    }

    function bonk() {
      app.sfx.bonk();
      hero.classList.remove('bonk');
      void hero.offsetWidth;
      hero.classList.add('bonk');
    }

    async function move(dir) {
      if (done) return;
      if (!canMove(m, x, y, dir)) { bonk(); return; }
      const nx = x + DIR_DELTA[dir][0], ny = y + DIR_DELTA[dir][1];
      // tujuan terkunci sampai semua permata terambil (tujuan selalu jalan buntu, jadi tidak menghalangi)
      if (nx === gx && ny === gy && gems.size) {
        bonk();
        remindLocked(); // diabaikan selagi Robo masih mengucapkannya
        return;
      }
      cellEls[y * size + x].classList.add('trail');
      x = nx;
      y = ny;
      app.sfx.step();
      place();
      const gem = gems.get(`${x},${y}`);
      if (gem) {
        gems.delete(`${x},${y}`);
        gem.classList.add('taken');
        setTimeout(() => gem.remove(), 400);
        app.sfx.pop();
        showCount();
        counter.classList.remove('bump');
        void counter.offsetWidth;
        counter.classList.add('bump');
        if (!gems.size) {
          goalEl.classList.remove('locked');
          counter.classList.add('full');
          app.instruct(line('maze_open')); // menyentuh Robo sekarang mengulang "ke tujuan", bukan "ambil permata"
        }
      }
      if (x === gx && y === gy) {
        done = true;
        await app.celebrate(goalEl, line(clipKey.mazeDone(goal.name)));
        if (await session.done(true)) setTimeout(round, 400);
      }
    }

    // geser / seret di papan
    let origin = null;
    board.addEventListener('pointerdown', (e) => {
      origin = [e.clientX, e.clientY];
      board.setPointerCapture(e.pointerId);
    });
    board.addEventListener('pointermove', (e) => {
      if (!origin) return;
      const dx = e.clientX - origin[0], dy = e.clientY - origin[1];
      const th = Math.max(18, cell * 0.55);
      if (Math.abs(dx) < th && Math.abs(dy) < th) return;
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : (dy > 0 ? 's' : 'n');
      move(dir);
      origin = [e.clientX, e.clientY];
    });
    const end = () => { origin = null; };
    board.addEventListener('pointerup', end);
    board.addEventListener('pointercancel', end);

    const onKey = (e) => {
      const dir = { ArrowUp: 'n', ArrowDown: 's', ArrowLeft: 'w', ArrowRight: 'e' }[e.key];
      if (dir) { e.preventDefault(); move(dir); }
    };
    addEventListener('keydown', onKey);
    addEventListener('resize', layout);
    teardown = () => {
      root.classList.remove('stage-wide');
      removeEventListener('keydown', onKey);
      removeEventListener('resize', layout);
    };

    layout();
    app.instruct(line(`maze_gems_${gemCount}`, clipKey.mazeGo(goal.name)));
  }

  round();
  return () => { alive = false; teardown(); };
}
