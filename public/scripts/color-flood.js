const STORE_KEY = 'pf-color-flood-v1';
const GAME_VERSION = 'color-flood-v1';

export const FLOOD_LEVELS = Object.freeze({
  easy: Object.freeze({ size: 10, colorCount: 4, moveLimit: 18, baseScore: 300, moveBonus: 20, label: 'Easy' }),
  medium: Object.freeze({ size: 14, colorCount: 5, moveLimit: 30, baseScore: 600, moveBonus: 35, label: 'Medium' }),
  hard: Object.freeze({ size: 18, colorCount: 6, moveLimit: 44, baseScore: 1000, moveBonus: 50, label: 'Hard' }),
});

export const FLOOD_COLORS = Object.freeze([
  Object.freeze({ name: 'Coral', value: '#f05a65', lip: '#bd3340' }),
  Object.freeze({ name: 'Amber', value: '#f59e2d', lip: '#c26f10' }),
  Object.freeze({ name: 'Gold', value: '#edd03a', lip: '#b69811' }),
  Object.freeze({ name: 'Emerald', value: '#18b384', lip: '#0c7c5b' }),
  Object.freeze({ name: 'Sapphire', value: '#3d7eff', lip: '#2051b8' }),
  Object.freeze({ name: 'Iris', value: '#9661f2', lip: '#6635b8' }),
]);

function hashSeed(seed) {
  let value = 2166136261;
  for (const char of String(seed)) {
    value ^= char.charCodeAt(0);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

export function seededRandom(seed) {
  let value = hashSeed(seed) || 1;
  return () => {
    value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export function utcDateKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function generateBoard(size, colorCount, seed) {
  const random = seededRandom(seed);
  return Array.from({ length: size * size }, () => Math.floor(random() * colorCount));
}

function neighbors(index, size) {
  const row = Math.floor(index / size);
  const column = index % size;
  const result = [];
  if (column > 0) result.push(index - 1);
  if (column < size - 1) result.push(index + 1);
  if (row > 0) result.push(index - size);
  if (row < size - 1) result.push(index + size);
  return result;
}

export function initialRegion(board, size) {
  if (!Array.isArray(board) || board.length !== size * size) return [];
  const color = board[0];
  const region = new Uint8Array(board.length);
  const queue = [0];
  region[0] = 1;
  for (let head = 0; head < queue.length; head += 1) {
    for (const next of neighbors(queue[head], size)) {
      if (!region[next] && board[next] === color) {
        region[next] = 1;
        queue.push(next);
      }
    }
  }
  return queue;
}

export function expandFlood(board, size, region, currentColor, nextColor) {
  if (nextColor === currentColor) return { board: [...board], region: [...region], changed: false };
  const flooded = new Uint8Array(board.length);
  const queue = [];
  for (const index of region) {
    if (Number.isInteger(index) && index >= 0 && index < board.length && !flooded[index]) {
      flooded[index] = 1;
      queue.push(index);
    }
  }
  const updated = [...board];
  for (const index of queue) updated[index] = nextColor;
  for (let head = 0; head < queue.length; head += 1) {
    for (const next of neighbors(queue[head], size)) {
      if (!flooded[next] && board[next] === nextColor) {
        flooded[next] = 1;
        updated[next] = nextColor;
        queue.push(next);
      }
    }
  }
  return { board: updated, region: queue, changed: true };
}

export function getFloodPercent(region, size) {
  return Math.round((region.length / (size * size)) * 100);
}

export function calculateFloodScore(difficulty, movesUsed) {
  const level = FLOOD_LEVELS[difficulty];
  if (!level || !Number.isInteger(movesUsed) || movesUsed < 0 || movesUsed > level.moveLimit) return 0;
  return level.baseScore + Math.max(0, level.moveLimit - movesUsed) * level.moveBonus;
}

export function dailyBoard(date = new Date()) {
  const dateKey = utcDateKey(date);
  const level = FLOOD_LEVELS.medium;
  return { dateKey, board: generateBoard(level.size, level.colorCount, GAME_VERSION + ':' + dateKey) };
}

function safeRead() {
  try {
    const value = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return value;
  } catch {
    return {};
  }
}

function validBoard(board, level) {
  return Array.isArray(board) &&
    board.length === level.size * level.size &&
    board.every((value) => Number.isInteger(value) && value >= 0 && value < level.colorCount);
}

function sameNumbers(first, second) {
  return first.length === second.length && first.every((value, index) => value === second[index]);
}

function sameMembers(first, second) {
  if (!Array.isArray(first) || !Array.isArray(second) || first.length !== second.length) return false;
  const firstSet = new Set(first);
  const secondSet = new Set(second);
  return firstSet.size === first.length && secondSet.size === second.length &&
    first.every((value) => secondSet.has(value));
}

export function isValidFloodSession(session, today = utcDateKey()) {
  if (!session || typeof session !== 'object' || !['playing', 'paused'].includes(session.status)) return false;
  const level = FLOOD_LEVELS[session.difficulty];
  if (!level || !validBoard(session.initialBoard, level) || !validBoard(session.board, level)) return false;
  if (typeof session.seed !== 'string' || !['standard', 'daily'].includes(session.mode)) return false;
  if (!Number.isInteger(session.movesUsed) || session.movesUsed < 0 || session.movesUsed >= level.moveLimit) return false;
  if (session.mode === 'daily' && (session.dailyDate !== today ||
    !sameNumbers(session.initialBoard, dailyBoard(new Date(today + 'T12:00:00.000Z')).board))) return false;
  if (!Array.isArray(session.region)) return false;
  const region = initialRegion(session.board, level.size);
  return region.length > 0 && sameMembers(region, session.region) &&
    session.currentColor === session.board[0] &&
    session.currentColor >= 0 && session.currentColor < level.colorCount;
}

function safeWrite(store) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // Gameplay remains available when storage is blocked or full.
  }
}

export function createFloodSession(difficulty, mode, seed, board, dailyDate = null) {
  const level = FLOOD_LEVELS[difficulty];
  const copy = [...board];
  return {
    status: 'playing',
    difficulty,
    mode,
    seed,
    dailyDate,
    initialBoard: copy,
    board: [...copy],
    currentColor: copy[0],
    region: initialRegion(copy, level.size),
    movesUsed: 0,
  };
}

if (typeof document !== 'undefined') bootGame();

function bootGame() {
  const root = document.querySelector('[data-color-flood]');
  if (!root) return;

  const byId = (id) => root.querySelector('#' + id);
  const screens = ['flood-play', 'flood-result'];
  const colors = FLOOD_COLORS;
  let selectedDifficulty = 'easy';
  let session = null;
  let lastResult = null;
  let undoStack = [];
  let redoStack = [];
  let prevRegionSet = new Set();

  const boardElement = byId('flood-board');
  const bezelElement = byId('flood-bezel');
  const palette = byId('flood-palette');
  const status = byId('flood-feedback');
  const undoButton = byId('flood-undo-button');
  const redoButton = byId('flood-redo-button');
  const restartButton = byId('flood-restart-button');
  const newGameButton = byId('flood-new-game');
  const resultTitle = byId('flood-result-title');
  const shareStatus = byId('flood-share-status');
  const movesDot = byId('flood-moves-dot');
  const movesText = byId('flood-moves-text');
  const progressFill = byId('flood-progress-fill');
  const progressBar = byId('flood-progress');
  const levelLabel = byId('flood-level-label');

  function switchScreen(name) {
    for (const id of screens) {
      const el = byId(id);
      if (el) el.hidden = id !== name;
    }
  }

  function updateDiffButtons(difficulty) {
    selectedDifficulty = difficulty;
    root.querySelectorAll('.flood-diff-btn').forEach((btn) => {
      const isMatch = btn.dataset.difficulty === difficulty;
      btn.classList.toggle('is-active', isMatch);
      btn.setAttribute('aria-pressed', String(isMatch));
    });
  }

  function updateActionButtons() {
    const canInteract = session && session.status === 'playing';
    if (undoButton) undoButton.disabled = !canInteract || undoStack.length === 0;
    if (redoButton) redoButton.disabled = !canInteract || redoStack.length === 0;
    if (restartButton) restartButton.disabled = !session || (session.movesUsed === 0 && session.status === 'playing');
  }

  function snapshotState() {
    return {
      board: [...session.board],
      region: [...session.region],
      currentColor: session.currentColor,
      movesUsed: session.movesUsed,
    };
  }

  function applySnapshot(snap) {
    session.board = [...snap.board];
    session.region = [...snap.region];
    session.currentColor = snap.currentColor;
    session.movesUsed = snap.movesUsed;
    session.status = 'playing';
  }

  function storeSession() {
    const saved = safeRead();
    saved.active = session && session.status === 'playing' ? session : null;
    saved.undoStack = saved.active ? undoStack.slice(-60) : [];
    saved.redoStack = saved.active ? redoStack.slice(-60) : [];
    if (!saved.best || typeof saved.best !== 'object' || Array.isArray(saved.best)) saved.best = {};
    if (!saved.dailyCompleted || typeof saved.dailyCompleted !== 'object' || Array.isArray(saved.dailyCompleted)) saved.dailyCompleted = {};
    safeWrite(saved);
  }

  function drawBoard(animateNew = false) {
    if (!session) return;
    const level = FLOOD_LEVELS[session.difficulty];
    const currentRegionSet = new Set(session.region);

    if (bezelElement) {
      bezelElement.dataset.size = session.difficulty;
    }
    boardElement.dataset.size = String(level.size);
    boardElement.style.setProperty('--board-size', String(level.size));
    boardElement.setAttribute(
      'aria-label',
      'Color Flood grid (' + level.size + '×' + level.size + '): ' +
      session.region.length + ' of ' + session.board.length + ' cells flooded; current color ' + colors[session.currentColor].name + '.'
    );

    const existingCells = boardElement.children;
    const canReuse = existingCells.length === session.board.length;

    if (canReuse) {
      for (let i = 0; i < session.board.length; i += 1) {
        const colorIndex = session.board[i];
        const color = colors[colorIndex];
        const cell = existingCells[i];
        const isFlooded = currentRegionSet.has(i);
        const justAbsorbed = animateNew && isFlooded && !prevRegionSet.has(i);

        cell.style.setProperty('--cell-color', color.value);
        cell.style.setProperty('--cell-lip', color.lip);
        cell.dataset.color = String(colorIndex);
        cell.classList.toggle('is-flooded', isFlooded);
        cell.classList.toggle('is-clickable', !isFlooded && colorIndex !== session.currentColor && session.status === 'playing');
        if (justAbsorbed) {
          cell.classList.remove('is-pop');
          // Trigger micro pop on newly absorbed territory tiles
          void cell.offsetWidth;
          cell.classList.add('is-pop');
        }
      }
    } else {
      const fragment = document.createDocumentFragment();
      session.board.forEach((colorIndex, index) => {
        const color = colors[colorIndex];
        const isFlooded = currentRegionSet.has(index);
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.tabIndex = -1;
        cell.className = 'flood-cell' + (isFlooded ? ' is-flooded' : '') + ((!isFlooded && colorIndex !== session.currentColor) ? ' is-clickable' : '');
        cell.style.setProperty('--cell-color', color.value);
        cell.style.setProperty('--cell-lip', color.lip);
        cell.dataset.color = String(colorIndex);
        cell.setAttribute('aria-hidden', 'true');
        cell.addEventListener('click', () => {
          const idx = Number(cell.dataset.color);
          if (Number.isInteger(idx)) chooseColor(idx);
        });
        fragment.append(cell);
      });
      boardElement.replaceChildren(fragment);
    }

    prevRegionSet = currentRegionSet;

    const percent = getFloodPercent(session.region, level.size);
    if (levelLabel) {
      levelLabel.textContent = level.label + (session.mode === 'daily' ? ' · Daily' : '');
    }
    if (movesText) {
      movesText.textContent = session.movesUsed + ' / ' + level.moveLimit + ' moves';
    }
    if (movesDot) {
      movesDot.style.backgroundColor = colors[session.currentColor].value;
    }
    if (progressBar) {
      progressBar.setAttribute('aria-valuenow', String(percent));
    }
    if (progressFill) {
      progressFill.style.width = percent + '%';
    }

    drawPalette();
    updateActionButtons();
  }

  function drawPalette() {
    const level = FLOOD_LEVELS[session.difficulty];
    const fragment = document.createDocumentFragment();
    colors.slice(0, level.colorCount).forEach((color, index) => {
      const button = document.createElement('button');
      const active = index === session.currentColor;
      button.type = 'button';
      button.className = 'flood-color-choice' + (active ? ' is-current' : '');
      button.disabled = active || session.status !== 'playing';
      button.setAttribute('aria-label', active ? color.name + ', current flood color' : 'Flood with ' + color.name);
      button.setAttribute('aria-pressed', String(active));
      button.title = active ? color.name + ' (current)' : 'Flood with ' + color.name;
      button.style.setProperty('--swatch-color', color.value);
      button.style.setProperty('--swatch-lip', color.lip);

      const swatch = document.createElement('span');
      swatch.className = 'flood-swatch';
      swatch.setAttribute('aria-hidden', 'true');

      const label = document.createElement('span');
      label.className = 'flood-color-name';
      label.textContent = color.name;

      button.append(swatch, label);
      button.addEventListener('click', () => chooseColor(index));
      fragment.append(button);
    });
    palette.replaceChildren(fragment);
  }

  function rollDailyIfDateChanged() {
    if (!session || session.mode !== 'daily' || session.dailyDate === utcDateKey()) return false;
    const daily = dailyBoard();
    session = createFloodSession('medium', 'daily', GAME_VERSION + ':' + daily.dateKey, daily.board, daily.dateKey);
    undoStack = [];
    redoStack = [];
    prevRegionSet = new Set(session.region);
    lastResult = null;
    if (status) status.textContent = 'A new Daily Challenge is ready for today (UTC).';
    storeSession();
    switchScreen('flood-play');
    drawBoard(false);
    return true;
  }

  function showFinish(won) {
    if (!session || session.status !== 'playing') return;
    const level = FLOOD_LEVELS[session.difficulty];
    const remaining = level.moveLimit - session.movesUsed;
    const score = won ? calculateFloodScore(session.difficulty, session.movesUsed) : 0;
    session.status = won ? 'won' : 'lost';
    lastResult = {
      won,
      score,
      difficulty: session.difficulty,
      movesUsed: session.movesUsed,
      moveLimit: level.moveLimit,
      remaining,
      mode: session.mode,
      seed: session.seed,
      initialBoard: [...session.initialBoard],
      dailyDate: session.dailyDate,
    };
    const saved = safeRead();
    const best = saved.best && typeof saved.best === 'object' && !Array.isArray(saved.best) ? { ...saved.best } : {};
    if (won) {
      best[session.difficulty] = Math.max(Number.isFinite(best[session.difficulty]) ? best[session.difficulty] : 0, score);
      if (session.mode === 'daily') {
        const daily = saved.dailyCompleted && typeof saved.dailyCompleted === 'object' && !Array.isArray(saved.dailyCompleted) ? { ...saved.dailyCompleted } : {};
        daily[session.dailyDate] = { completed: true, score, movesUsed: session.movesUsed };
        for (const key of Object.keys(daily).sort().slice(0, Math.max(0, Object.keys(daily).length - 30))) delete daily[key];
        saved.dailyCompleted = daily;
      }
    }
    saved.best = best;
    saved.active = null;
    saved.undoStack = [];
    saved.redoStack = [];
    safeWrite(saved);

    if (resultTitle) resultTitle.textContent = won ? 'Board Flooded!' : 'Out of Moves';
    const msgEl = byId('flood-result-message');
    if (msgEl) {
      msgEl.textContent = won
        ? 'You connected every tile in ' + session.movesUsed + ' of ' + level.moveLimit + ' moves.'
        : 'You reached the ' + level.moveLimit + '-move limit. Try a fresh route!';
    }
    byId('flood-result-difficulty').textContent = level.label + (session.mode === 'daily' ? ' · Daily' : '');
    byId('flood-result-moves').textContent = session.movesUsed + ' / ' + level.moveLimit;
    byId('flood-result-score').textContent = String(score);
    byId('flood-result-best').textContent = String(best[session.difficulty] || 0);
    byId('flood-result-score-wrap').hidden = !won;
    byId('flood-result-best-wrap').hidden = !won;
    byId('flood-result-kicker').textContent = won ? 'BOARD COMPLETE' : 'ROUND COMPLETE';
    byId('flood-play-again').textContent = won ? 'Play Again' : 'Retry Board';
    byId('flood-share').hidden = !won;
    if (shareStatus) shareStatus.textContent = '';

    drawBoard(false);
    switchScreen('flood-result');
  }

  function chooseColor(nextColor) {
    if (rollDailyIfDateChanged()) return;
    if (!session || session.status !== 'playing' || nextColor === session.currentColor) return;
    const level = FLOOD_LEVELS[session.difficulty];
    const result = expandFlood(session.board, level.size, session.region, session.currentColor, nextColor);
    if (!result.changed) return;

    undoStack.push(snapshotState());
    redoStack = [];

    session.board = result.board;
    session.region = result.region;
    session.currentColor = nextColor;
    session.movesUsed += 1;

    drawBoard(true);
    if (status) {
      status.textContent = colors[nextColor].name + ' · ' + session.region.length + ' of ' + session.board.length + ' cells flooded.';
    }
    storeSession();

    if (session.region.length === session.board.length) {
      showFinish(true);
    } else if (session.movesUsed >= level.moveLimit) {
      showFinish(false);
    }
  }

  function undoMove() {
    if (!session || session.status !== 'playing' || undoStack.length === 0) return;
    const prev = undoStack.pop();
    redoStack.push(snapshotState());
    applySnapshot(prev);
    drawBoard(false);
    if (status) status.textContent = 'Undid last move.';
    storeSession();
  }

  function redoMove() {
    if (!session || session.status !== 'playing' || redoStack.length === 0) return;
    const next = redoStack.pop();
    undoStack.push(snapshotState());
    applySnapshot(next);
    drawBoard(true);
    if (status) status.textContent = 'Redid move.';
    storeSession();

    const level = FLOOD_LEVELS[session.difficulty];
    if (session.region.length === session.board.length) {
      showFinish(true);
    } else if (session.movesUsed >= level.moveLimit) {
      showFinish(false);
    }
  }

  function beginStandard(difficulty = selectedDifficulty) {
    const seed = 'random:' + Date.now().toString(36) + ':' + Math.random().toString(36).slice(2);
    const level = FLOOD_LEVELS[difficulty] || FLOOD_LEVELS.easy;
    selectedDifficulty = difficulty;
    updateDiffButtons(difficulty);
    undoStack = [];
    redoStack = [];
    session = createFloodSession(difficulty, 'standard', seed, generateBoard(level.size, level.colorCount, seed));
    prevRegionSet = new Set(session.region);
    lastResult = null;
    if (status) status.textContent = '';
    storeSession();
    switchScreen('flood-play');
    drawBoard(false);
    if (session.region.length === session.board.length) showFinish(true);
  }

  function beginDaily() {
    const saved = safeRead();
    const daily = dailyBoard();
    if (isValidFloodSession(saved.active) && saved.active.mode === 'daily' && saved.active.dailyDate === daily.dateKey) {
      session = saved.active;
      session.status = 'playing';
      undoStack = Array.isArray(saved.undoStack) ? saved.undoStack : [];
      redoStack = Array.isArray(saved.redoStack) ? saved.redoStack : [];
      prevRegionSet = new Set(session.region);
      selectedDifficulty = session.difficulty;
      updateDiffButtons(session.difficulty);
      switchScreen('flood-play');
      drawBoard(false);
      return;
    }
    undoStack = [];
    redoStack = [];
    session = createFloodSession('medium', 'daily', GAME_VERSION + ':' + daily.dateKey, daily.board, daily.dateKey);
    prevRegionSet = new Set(session.region);
    selectedDifficulty = 'medium';
    updateDiffButtons('medium');
    if (status) status.textContent = 'Daily Challenge · ' + daily.dateKey + ' UTC';
    storeSession();
    switchScreen('flood-play');
    drawBoard(false);
    if (session.region.length === session.board.length) showFinish(true);
  }

  function restartCurrent() {
    if (!session) return;
    if (rollDailyIfDateChanged()) return;
    undoStack = [];
    redoStack = [];
    session = createFloodSession(session.difficulty, session.mode, session.seed, session.initialBoard, session.dailyDate);
    prevRegionSet = new Set(session.region);
    lastResult = null;
    if (status) status.textContent = 'Board restarted.';
    storeSession();
    switchScreen('flood-play');
    drawBoard(false);
  }

  function shareText() {
    if (!lastResult) return '';
    return 'I flooded a board in PuzzleFeels.com Color Flood Game! Difficulty: ' +
      lastResult.difficulty[0].toUpperCase() + lastResult.difficulty.slice(1) +
      ', moves: ' + lastResult.movesUsed + ', score: ' + lastResult.score +
      '. Play free: https://puzzlefeels.com/color-flood-game/';
  }

  async function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch { /* Fall through to legacy copy path. */ }
    }
    try {
      const field = document.createElement('textarea');
      field.value = text;
      field.readOnly = true;
      field.style.position = 'fixed';
      field.style.left = '-9999px';
      document.body.append(field);
      field.select();
      const copied = document.execCommand('copy');
      field.remove();
      return copied;
    } catch {
      return false;
    }
  }

  async function shareResult() {
    const text = shareText();
    if (!text) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'My Color Flood score · PuzzleFeels', text });
        if (shareStatus) shareStatus.textContent = 'Thanks for sharing your score!';
        return;
      } catch (error) {
        if (error && error.name === 'AbortError') return;
      }
    }
    if (shareStatus) {
      shareStatus.textContent = await copyText(text) ? 'Score copied to clipboard.' : 'Could not copy score.';
    }
  }

  root.querySelectorAll('.flood-diff-btn').forEach((button) => {
    button.addEventListener('click', () => {
      const diff = button.dataset.difficulty;
      if (diff && FLOOD_LEVELS[diff]) {
        beginStandard(diff);
      }
    });
  });

  undoButton?.addEventListener('click', undoMove);
  redoButton?.addEventListener('click', redoMove);
  restartButton?.addEventListener('click', restartCurrent);
  newGameButton?.addEventListener('click', () => beginStandard(selectedDifficulty || 'easy'));

  byId('flood-play-again')?.addEventListener('click', () => {
    if (!lastResult) {
      beginStandard(selectedDifficulty || 'easy');
      return;
    }
    if (!lastResult.won) {
      if (lastResult.mode === 'daily' && lastResult.dailyDate !== utcDateKey()) {
        beginDaily();
        return;
      }
      undoStack = [];
      redoStack = [];
      session = createFloodSession(lastResult.difficulty, lastResult.mode, lastResult.seed, lastResult.initialBoard, lastResult.dailyDate);
      prevRegionSet = new Set(session.region);
      if (status) status.textContent = 'Same board, fresh start.';
      storeSession();
      switchScreen('flood-play');
      drawBoard(false);
      return;
    }
    if (lastResult.mode === 'daily') beginDaily();
    else beginStandard(lastResult.difficulty);
  });

  byId('flood-result-new-game')?.addEventListener('click', () => beginStandard(selectedDifficulty || 'easy'));
  byId('flood-share')?.addEventListener('click', shareResult);

  // Subtle keyboard shortcuts (U = Undo, R = Redo) when not inside input fields
  window.addEventListener('keydown', (event) => {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!session || session.status !== 'playing') return;
    if (event.key === 'u' || event.key === 'U') {
      if (!event.metaKey && !event.ctrlKey && !event.altKey) undoMove();
    } else if (event.key === 'r' || event.key === 'R') {
      if (!event.metaKey && !event.ctrlKey && !event.altKey) redoMove();
    }
  });

  const query = new URLSearchParams(window.location.search);
  if (query.has('daily')) {
    beginDaily();
  } else {
    const stored = safeRead();
    if (isValidFloodSession(stored.active)) {
      session = stored.active;
      session.status = 'playing';
      undoStack = Array.isArray(stored.undoStack) ? stored.undoStack : [];
      redoStack = Array.isArray(stored.redoStack) ? stored.redoStack : [];
      prevRegionSet = new Set(session.region);
      selectedDifficulty = session.difficulty;
      updateDiffButtons(session.difficulty);
      switchScreen('flood-play');
      drawBoard(false);
    } else {
      beginStandard('easy');
    }
  }
}
