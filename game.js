'use strict';

/* ═══════════════════════════════════════════
   CONSTANTS
   ═══════════════════════════════════════════ */
const WIN_COMBOS = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // cols
  [0, 4, 8], [2, 4, 6],             // diagonals
];

// Win-line SVG coordinates [x1%, y1%, x2%, y2%] as fraction of 300px viewBox
const WIN_LINE_COORDS = {
  '0,1,2': [  0, 50, 300,  50], // row 1
  '3,4,5': [  0,150, 300, 150], // row 2
  '6,7,8': [  0,250, 300, 250], // row 3
  '0,3,6': [ 50,  0,  50, 300], // col 1
  '1,4,7': [150,  0, 150, 300], // col 2
  '2,5,8': [250,  0, 250, 300], // col 3
  '0,4,8': [ 20, 20, 280, 280], // diag TL→BR
  '2,4,6': [280, 20,  20, 280], // diag TR→BL
};

const CPU_DELAY_MS = 600;

/* ═══════════════════════════════════════════
   STATE
   ═══════════════════════════════════════════ */
const state = {
  board: Array(9).fill(null),  // null | 'X' | 'O'
  currentPlayer: 'X',
  vsMode: 'human',             // 'human' | 'cpu'
  scores: { X: 0, O: 0, D: 0 },
  locked: false,               // prevent input during animations/cpu turn
  gameOver: false,
};

/* ═══════════════════════════════════════════
   DOM REFERENCES
   ═══════════════════════════════════════════ */
const $ = (id) => document.getElementById(id);

const dom = {
  app:         document.getElementById('app'),
  screenStart: $('screenStart'),
  screenGame:  $('screenGame'),
  screenResult:$('screenResult'),
  btnVsHuman:  $('btnVsHuman'),
  btnVsCpu:    $('btnVsCpu'),
  board:       $('board'),
  cells:       document.querySelectorAll('.cell'),
  winLine:     $('winLine'),
  winLineEl:   $('winLineEl'),
  scoreX:      $('scoreX'),
  scoreO:      $('scoreO'),
  ptsX:        $('ptsX'),
  ptsO:        $('ptsO'),
  ptsDraw:     $('ptsDraw'),
  nameX:       $('nameX'),
  nameO:       $('nameO'),
  turnLabel:   $('turnLabel'),
  turnPip:     $('turnPip'),
  turnBar:     document.querySelector('.turn-bar__fill'),
  turnIndicator: $('turnIndicator'),
  roundBtn:    $('btnNewRound'),
  menuBtn:     $('btnMenu'),
  resultSymbol:  $('resultSymbol'),
  resultHeadline:$('resultHeadline'),
  resultSub:     $('resultSub'),
  btnPlayAgain:  $('btnPlayAgain'),
  btnResultMenu: $('btnResultMenu'),
};

/* ═══════════════════════════════════════════
   SCREEN TRANSITIONS
   ═══════════════════════════════════════════ */
function showScreen(screenEl) {
  const active = document.querySelector('.screen.active');
  if (active && active !== screenEl) {
    active.classList.add('exit');
    setTimeout(() => {
      active.classList.remove('active', 'exit');
    }, 500);
  }
  setTimeout(() => {
    screenEl.classList.add('active');
  }, active ? 200 : 0);
}

/* ═══════════════════════════════════════════
   GAME INITIALISATION
   ═══════════════════════════════════════════ */
function startGame(mode) {
  state.vsMode = mode;
  state.board.fill(null);
  state.currentPlayer = 'X';
  state.locked = false;
  state.gameOver = false;
  state.scores = { X: 0, O: 0, D: 0 };

  // Set player names
  dom.nameX.textContent = 'Player X';
  dom.nameO.textContent = mode === 'cpu' ? 'Machine' : 'Player O';

  resetBoard();
  updateScoreUI();
  updateTurnUI();
  showScreen(dom.screenGame);
}

function newRound() {
  state.board.fill(null);
  state.currentPlayer = 'X';
  state.locked = false;
  state.gameOver = false;
  resetBoard();
  updateTurnUI();
}

function resetBoard() {
  // Clear all cells
  dom.cells.forEach((cell) => {
    cell.removeAttribute('data-mark');
    cell.classList.remove('winner');
    cell.setAttribute('aria-label', cell.getAttribute('aria-label').replace(/ X| O/, '').replace('Empty', 'Empty'));
    // restore clean aria label
    const index = +cell.dataset.index;
    const row = Math.floor(index / 3) + 1;
    const col = (index % 3) + 1;
    cell.setAttribute('aria-label', `Row ${row}, Column ${col}. Empty`);
  });

  // Reset win line
  dom.winLine.classList.remove('visible');
  dom.board.classList.remove('locked', 'thinking');
}

/* ═══════════════════════════════════════════
   CELL CLICK HANDLER
   ═══════════════════════════════════════════ */
dom.cells.forEach((cell) => {
  cell.addEventListener('click', () => handleCellClick(cell));
  cell.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleCellClick(cell);
    }
  });
});

function handleCellClick(cell) {
  const index = +cell.dataset.index;

  if (state.locked || state.gameOver) return;
  if (state.board[index] !== null) return;

  placeMarker(index, state.currentPlayer);
}

/* ═══════════════════════════════════════════
   PLACE MARKER
   ═══════════════════════════════════════════ */
function placeMarker(index, player) {
  state.board[index] = player;
  const cell = dom.cells[index];
  cell.setAttribute('data-mark', player);

  // Update aria label
  const row = Math.floor(index / 3) + 1;
  const col = (index % 3) + 1;
  cell.setAttribute('aria-label', `Row ${row}, Column ${col}. ${player}`);

  // Check win / draw
  const winCombo = getWinCombo();
  if (winCombo) {
    endRound('win', player, winCombo);
    return;
  }

  if (isDraw()) {
    endRound('draw', null, null);
    return;
  }

  // Switch player
  state.currentPlayer = player === 'X' ? 'O' : 'X';
  updateTurnUI();

  // CPU turn
  if (state.vsMode === 'cpu' && state.currentPlayer === 'O') {
    triggerCpuTurn();
  }
}

/* ═══════════════════════════════════════════
   WIN / DRAW DETECTION
   ═══════════════════════════════════════════ */
function getWinCombo() {
  return WIN_COMBOS.find(([a, b, c]) =>
    state.board[a] !== null &&
    state.board[a] === state.board[b] &&
    state.board[b] === state.board[c]
  ) || null;
}

function isDraw() {
  return state.board.every((cell) => cell !== null);
}

/* ═══════════════════════════════════════════
   END ROUND
   ═══════════════════════════════════════════ */
function endRound(outcome, winner, winCombo) {
  state.gameOver = true;
  state.locked = true;
  dom.board.classList.add('locked');

  if (outcome === 'win') {
    // Highlight winners
    winCombo.forEach((i) => dom.cells[i].classList.add('winner'));

    // Draw win line
    const key = winCombo.join(',');
    const [x1, y1, x2, y2] = WIN_LINE_COORDS[key];
    dom.winLineEl.setAttribute('x1', x1);
    dom.winLineEl.setAttribute('y1', y1);
    dom.winLineEl.setAttribute('x2', x2);
    dom.winLineEl.setAttribute('y2', y2);

    // Reset animation
    dom.winLineEl.style.animation = 'none';
    void dom.winLineEl.offsetWidth; // reflow
    dom.winLineEl.style.animation = '';
    dom.winLine.classList.add('visible');

    // Update score
    state.scores[winner]++;
    updateScoreUI(winner);

    // Show result after delay
    setTimeout(() => showResult('win', winner), 1400);

  } else {
    // Draw
    state.scores.D++;
    updateScoreUI('D');
    setTimeout(() => showResult('draw', null), 900);
  }
}

/* ═══════════════════════════════════════════
   RESULT SCREEN
   ═══════════════════════════════════════════ */
function showResult(outcome, winner) {
  if (outcome === 'win') {
    const isX = winner === 'X';
    const name = isX ? dom.nameX.textContent : dom.nameO.textContent;

    dom.resultSymbol.textContent = isX ? '✕' : '○';
    dom.resultSymbol.className = `result-symbol ${isX ? 'x-symbol' : 'o-symbol'}`;
    dom.resultHeadline.textContent = 'Victory';
    dom.resultSub.textContent = `${name} has claimed the duel`;
  } else {
    dom.resultSymbol.textContent = '◆  ◆  ◆';
    dom.resultSymbol.className = 'result-symbol draw-symbol';
    dom.resultHeadline.textContent = 'Stalemate';
    dom.resultSub.textContent = 'The duel ends in a draw';
  }

  showScreen(dom.screenResult);
}

/* ═══════════════════════════════════════════
   CPU AI — MINIMAX
   ═══════════════════════════════════════════ */
function triggerCpuTurn() {
  state.locked = true;
  dom.board.classList.add('thinking');
  dom.turnLabel.classList.add('thinking-dots');

  setTimeout(() => {
    dom.board.classList.remove('thinking');
    dom.turnLabel.classList.remove('thinking-dots');
    state.locked = false;

    const move = getBestMove();
    if (move !== -1) placeMarker(move, 'O');
  }, CPU_DELAY_MS);
}

function getBestMove() {
  // 1. Win if possible
  const win = findMove('O');
  if (win !== -1) return win;

  // 2. Block player from winning
  const block = findMove('X');
  if (block !== -1) return block;

  // 3. Take centre
  if (state.board[4] === null) return 4;

  // 4. Take a corner
  const corners = [0, 2, 6, 8].filter((i) => state.board[i] === null);
  if (corners.length) return corners[Math.floor(Math.random() * corners.length)];

  // 5. Take any available
  const available = state.board.map((v, i) => v === null ? i : -1).filter((i) => i !== -1);
  return available.length ? available[Math.floor(Math.random() * available.length)] : -1;
}

function findMove(player) {
  for (const [a, b, c] of WIN_COMBOS) {
    const line = [state.board[a], state.board[b], state.board[c]];
    const count = line.filter((v) => v === player).length;
    const empty = [a, b, c][line.indexOf(null)];
    if (count === 2 && line.includes(null)) return empty;
  }
  return -1;
}

/* ═══════════════════════════════════════════
   UI UPDATES
   ═══════════════════════════════════════════ */
function updateTurnUI() {
  const isX = state.currentPlayer === 'X';
  const name = isX ? dom.nameX.textContent : dom.nameO.textContent;

  dom.turnLabel.textContent = `${name}'s Turn`;
  dom.turnIndicator.className = `turn-indicator ${isX ? 'turn-x' : 'turn-o'}`;

  // Active score highlight
  dom.scoreX.classList.toggle('is-active', isX);
  dom.scoreO.classList.toggle('is-active', !isX);
}

function updateScoreUI(bumped) {
  dom.ptsX.textContent    = state.scores.X;
  dom.ptsO.textContent    = state.scores.O;
  dom.ptsDraw.textContent = state.scores.D;

  // Bump animation
  if (bumped === 'X') triggerBump(dom.ptsX);
  if (bumped === 'O') triggerBump(dom.ptsO);
  if (bumped === 'D') triggerBump(dom.ptsDraw);
}

function triggerBump(el) {
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}

/* ═══════════════════════════════════════════
   EVENT LISTENERS — BUTTONS
   ═══════════════════════════════════════════ */
dom.btnVsHuman.addEventListener('click', () => startGame('human'));
dom.btnVsCpu.addEventListener('click',   () => startGame('cpu'));

dom.roundBtn.addEventListener('click', () => {
  newRound();
});

dom.menuBtn.addEventListener('click', () => {
  showScreen(dom.screenStart);
  state.scores = { X: 0, O: 0, D: 0 };
});

dom.btnPlayAgain.addEventListener('click', () => {
  newRound();
  showScreen(dom.screenGame);
});

dom.btnResultMenu.addEventListener('click', () => {
  showScreen(dom.screenStart);
  state.scores = { X: 0, O: 0, D: 0 };
});

/* ═══════════════════════════════════════════
   KEYBOARD: Space/Enter on board for focus
   ═══════════════════════════════════════════ */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const gameActive = dom.screenGame.classList.contains('active');
    const resultActive = dom.screenResult.classList.contains('active');
    if (gameActive || resultActive) {
      showScreen(dom.screenStart);
      state.scores = { X: 0, O: 0, D: 0 };
    }
  }
});