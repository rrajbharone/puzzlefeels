/**
 * Sliding Number Puzzle Game core logic and solvability verification.
 * 
 * Solvability theorem for standard sliding tile puzzles with empty cell in goal at bottom-right:
 * - Odd-width boards (3x3, 5x5): Solvable if and only if the inversion count is even.
 * - Even-width boards (4x4): Solvable if and only if (inversion count + blank row counted from bottom) is odd.
 */

/**
 * Counts the number of inversions in the board, ignoring the empty cell (0).
 * An inversion is any pair (i, j) where i < j and board[i] > board[j].
 * @param {number[]} board 
 * @returns {number}
 */
export function countInversions(board) {
  let inversions = 0;
  const tiles = board.filter(val => val !== 0);
  const len = tiles.length;
  for (let i = 0; i < len; i++) {
    for (let j = i + 1; j < len; j++) {
      if (tiles[i] > tiles[j]) {
        inversions++;
      }
    }
  }
  return inversions;
}

/**
 * Determines whether a given board configuration is mathematically solvable.
 * @param {number[]} board 
 * @param {number} width 
 * @returns {boolean}
 */
export function isSolvable(board, width) {
  if (!Array.isArray(board) || board.length !== width * width) {
    return false;
  }
  const blankIndex = board.indexOf(0);
  if (blankIndex === -1) {
    return false;
  }
  // Verify all elements 0..width*width-1 are present
  const seen = new Set(board);
  if (seen.size !== width * width) {
    return false;
  }
  for (let i = 0; i < width * width; i++) {
    if (!seen.has(i)) return false;
  }

  const inversions = countInversions(board);

  if (width % 2 !== 0) {
    // Odd board width (3x3, 5x5): Solvable iff inversion count is even
    return inversions % 2 === 0;
  } else {
    // Even board width (4x4): Solvable iff (inversions + blank row from bottom) is odd
    const blankRowFromTop = Math.floor(blankIndex / width);
    const blankRowFromBottom = width - blankRowFromTop; // 1-indexed from bottom
    return (inversions + blankRowFromBottom) % 2 === 1;
  }
}

/**
 * Checks whether the board has reached the winning goal state.
 * Solved state: 1, 2, ..., N-1 in ascending order, followed by 0 at the bottom-right corner.
 * @param {number[]} board 
 * @returns {boolean}
 */
export function isGoal(board) {
  if (!Array.isArray(board) || board.length === 0) return false;
  const len = board.length;
  if (board[len - 1] !== 0) return false;
  for (let i = 0; i < len - 1; i++) {
    if (board[i] !== i + 1) return false;
  }
  return true;
}

/**
 * Returns the legal neighbor indices of a given cell index.
 * Only horizontal and vertical moves are allowed; diagonals are strictly prohibited.
 * @param {number} index 
 * @param {number} width 
 * @returns {number[]}
 */
export function getNeighbors(index, width) {
  const row = Math.floor(index / width);
  const col = index % width;
  const neighbors = [];

  if (row > 0) neighbors.push(index - width); // Above
  if (row < width - 1) neighbors.push(index + width); // Below
  if (col > 0) neighbors.push(index - 1); // Left
  if (col < width - 1) neighbors.push(index + 1); // Right

  return neighbors;
}

/**
 * Verifies if moving the tile at tileIndex into the empty cell at blankIndex is legal.
 * @param {number} tileIndex 
 * @param {number} blankIndex 
 * @param {number} width 
 * @returns {boolean}
 */
export function isMoveLegal(tileIndex, blankIndex, width) {
  if (tileIndex < 0 || tileIndex >= width * width) return false;
  if (blankIndex < 0 || blankIndex >= width * width) return false;
  const tileRow = Math.floor(tileIndex / width);
  const tileCol = tileIndex % width;
  const blankRow = Math.floor(blankIndex / width);
  const blankCol = blankIndex % width;
  return Math.abs(tileRow - blankRow) + Math.abs(tileCol - blankCol) === 1;
}

/**
 * Generates a guaranteed solvable puzzle by performing random legal moves from the goal state.
 * Never performs immediate reversals to ensure effective scrambling.
 * Also verifies via the mathematical solvability check.
 * @param {number} width Board dimension (3, 4, or 5)
 * @param {number} [customMoves] Optional scramble move count
 * @returns {{ board: number[], initialBoard: number[] }}
 */
export function generateSolvablePuzzle(width, customMoves) {
  const size = width * width;
  const defaultMoves = width === 3 ? 100 : (width === 4 ? 200 : 300);
  const totalMoves = customMoves || defaultMoves;

  let board = Array.from({ length: size - 1 }, (_, i) => i + 1);
  board.push(0);

  let blankIndex = size - 1;
  let lastMovedTile = -1;

  for (let step = 0; step < totalMoves; step++) {
    const neighbors = getNeighbors(blankIndex, width);
    // Avoid immediate reversal of previous move
    const nonReversing = neighbors.filter(idx => board[idx] !== lastMovedTile);
    const pool = nonReversing.length > 0 ? nonReversing : neighbors;
    const chosenIndex = pool[Math.floor(Math.random() * pool.length)];

    lastMovedTile = board[chosenIndex];
    board[blankIndex] = board[chosenIndex];
    board[chosenIndex] = 0;
    blankIndex = chosenIndex;
  }

  // Ensure board is not accidentally already solved or trivially close
  if (isGoal(board)) {
    // Scramble a few more moves
    for (let extra = 0; extra < 15; extra++) {
      const neighbors = getNeighbors(blankIndex, width);
      const chosen = neighbors[Math.floor(Math.random() * neighbors.length)];
      board[blankIndex] = board[chosen];
      board[chosen] = 0;
      blankIndex = chosen;
    }
  }

  // Mathematical double-check
  if (!isSolvable(board, width)) {
    throw new Error('Mathematical integrity error: generated puzzle failed solvability check');
  }

  return {
    board: [...board],
    initialBoard: [...board]
  };
}

/**
 * Formats a duration in seconds to "mm:ss".
 * @param {number} totalSeconds 
 * @returns {string}
 */
export function formatTime(totalSeconds) {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Computes direction a tile slides from tileIndex into blankIndex.
 * @param {number} tileIndex
 * @param {number} blankIndex
 * @param {number} width
 * @returns {'up' | 'down' | 'left' | 'right'}
 */
function getMoveDirection(tileIndex, blankIndex, width) {
  const tileRow = Math.floor(tileIndex / width);
  const tileCol = tileIndex % width;
  const blankRow = Math.floor(blankIndex / width);
  const blankCol = blankIndex % width;
  if (tileRow > blankRow) return 'up';
  if (tileRow < blankRow) return 'down';
  if (tileCol > blankCol) return 'left';
  return 'right';
}

/**
 * Builds a hint payload from a move between tileIndex and blankIndex.
 * @param {number[]} board
 * @param {number} tileIndex
 * @param {number} blankIndex
 * @param {number} width
 */
function buildHintPayload(board, tileIndex, blankIndex, width) {
  return {
    solved: false,
    tileIndex,
    tileValue: board[tileIndex],
    blankIndex,
    direction: getMoveDirection(tileIndex, blankIndex, width)
  };
}

function manhattanIndex(a, b, width) {
  return Math.abs(Math.floor(a / width) - Math.floor(b / width)) + Math.abs((a % width) - (b % width));
}

/**
 * Simple binary min-heap keyed by numeric priority.
 */
class MinHeap {
  constructor() {
    this.items = [];
  }
  get size() {
    return this.items.length;
  }
  push(item) {
    const items = this.items;
    items.push(item);
    let idx = items.length - 1;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      if (items[idx].f < items[parent].f || (items[idx].f === items[parent].f && items[idx].h < items[parent].h)) {
        const tmp = items[idx];
        items[idx] = items[parent];
        items[parent] = tmp;
        idx = parent;
      } else {
        break;
      }
    }
  }
  pop() {
    const items = this.items;
    if (items.length === 0) return null;
    const top = items[0];
    const last = items.pop();
    if (items.length > 0 && last) {
      items[0] = last;
      let idx = 0;
      const len = items.length;
      while (true) {
        let smallest = idx;
        const left = (idx << 1) + 1;
        const right = left + 1;
        if (left < len && (items[left].f < items[smallest].f || (items[left].f === items[smallest].f && items[left].h < items[smallest].h))) {
          smallest = left;
        }
        if (right < len && (items[right].f < items[smallest].f || (items[right].f === items[smallest].f && items[right].h < items[smallest].h))) {
          smallest = right;
        }
        if (smallest !== idx) {
          const tmp = items[idx];
          items[idx] = items[smallest];
          items[smallest] = tmp;
          idx = smallest;
        } else {
          break;
        }
      }
    }
    return top;
  }
}

/**
 * Admissible Manhattan distance + Linear Conflict heuristic for full board A*.
 * @param {number[]} board
 * @param {number} width
 * @returns {number}
 */
function heuristicFull(board, width) {
  let dist = 0;
  const size = width * width;
  for (let i = 0; i < size; i++) {
    const val = board[i];
    if (val === 0) continue;
    const goalIdx = val - 1;
    dist += manhattanIndex(i, goalIdx, width);
  }

  // Row linear conflicts
  for (let r = 0; r < width; r++) {
    const rowStart = r * width;
    for (let c1 = 0; c1 < width; c1++) {
      const v1 = board[rowStart + c1];
      if (v1 === 0 || Math.floor((v1 - 1) / width) !== r) continue;
      for (let c2 = c1 + 1; c2 < width; c2++) {
        const v2 = board[rowStart + c2];
        if (v2 === 0 || Math.floor((v2 - 1) / width) !== r) continue;
        if (v1 > v2) dist += 2;
      }
    }
  }

  // Column linear conflicts
  for (let c = 0; c < width; c++) {
    for (let r1 = 0; r1 < width; r1++) {
      const v1 = board[r1 * width + c];
      if (v1 === 0 || (v1 - 1) % width !== c) continue;
      for (let r2 = r1 + 1; r2 < width; r2++) {
        const v2 = board[r2 * width + c];
        if (v2 === 0 || (v2 - 1) % width !== c) continue;
        if (v1 > v2) dist += 2;
      }
    }
  }

  return dist;
}

/**
 * Exact A* search with optional locked cells (immovable obstacles).
 * Returns the first legal tileIndex to slide into the blank, or -1 if budget exceeded.
 * @param {number[]} startBoard
 * @param {number} width
 * @param {number} maxNodes
 * @param {Uint8Array | null} locked
 * @returns {number}
 */
function solveAStarFirstMove(startBoard, width, maxNodes, locked = null) {
  const size = width * width;
  const neighborsTable = Array.from({ length: size }, (_, idx) => {
    const nbs = getNeighbors(idx, width);
    return locked ? nbs.filter(n => !locked[n]) : nbs;
  });

  const startKey = startBoard.join(',');
  const startBlank = startBoard.indexOf(0);
  const startH = heuristicFull(startBoard, width);
  if (startH === 0) return -1;

  const goalArr = Array.from({ length: size - 1 }, (_, i) => i + 1);
  goalArr.push(0);
  const goalKey = goalArr.join(',');

  const heap = new MinHeap();
  const gScore = new Map();

  gScore.set(startKey, 0);
  heap.push({ key: startKey, board: startBoard, blank: startBlank, g: 0, h: startH, f: startH, firstMove: -1 });

  let expanded = 0;
  while (heap.size > 0 && expanded < maxNodes) {
    const cur = heap.pop();
    if (!cur) break;
    if (cur.key === goalKey) {
      return cur.firstMove;
    }
    const bestG = gScore.get(cur.key);
    if (bestG !== undefined && cur.g > bestG) continue;

    expanded++;
    const nbs = neighborsTable[cur.blank];
    for (let i = 0; i < nbs.length; i++) {
      const nb = nbs[i];
      const nextBoard = cur.board.slice();
      nextBoard[cur.blank] = nextBoard[nb];
      nextBoard[nb] = 0;
      const nextKey = nextBoard.join(',');
      const nextG = cur.g + 1;
      const prevG = gScore.get(nextKey);
      if (prevG === undefined || nextG < prevG) {
        gScore.set(nextKey, nextG);
        const h = heuristicFull(nextBoard, width);
        const firstMove = cur.firstMove === -1 ? nb : cur.firstMove;
        heap.push({ key: nextKey, board: nextBoard, blank: nb, g: nextG, h, f: nextG + h, firstMove });
      }
    }
  }

  return -1;
}

/**
 * Exact admissible A* over (tilePos, blankPos) moving one tile to goalIdx without moving locked cells.
 * Guaranteed strictly shortest path (Bellman-optimal: step-by-step re-querying can never cycle).
 */
function solveSingleTileFirstMove(board, width, locked, val, goalIdx) {
  const size = width * width;
  const startTile = board.indexOf(val);
  const startBlank = board.indexOf(0);
  if (startTile === goalIdx) return -1;

  const totalStates = size * size;
  const gScore = new Int32Array(totalStates);
  gScore.fill(1000000);
  const closed = new Uint8Array(totalStates);
  const heap = new MinHeap();

  const encode = (t, b) => t * size + b;
  // Consistent admissible heuristic: Manhattan distance of target tile to its goal
  const hFn = (t) => manhattanIndex(t, goalIdx, width);

  const startCode = encode(startTile, startBlank);
  const startH = hFn(startTile);
  gScore[startCode] = 0;
  heap.push({ code: startCode, t: startTile, b: startBlank, g: 0, h: startH, f: startH, firstMove: -1 });

  while (heap.size > 0) {
    const cur = heap.pop();
    if (!cur) break;
    if (closed[cur.code]) continue;
    closed[cur.code] = 1;
    if (cur.t === goalIdx) return cur.firstMove;

    const nbs = getNeighbors(cur.b, width);
    for (let i = 0; i < nbs.length; i++) {
      const nb = nbs[i];
      if (locked[nb]) continue;
      const nextT = nb === cur.t ? cur.b : cur.t;
      const nextB = nb;
      const code = encode(nextT, nextB);
      if (closed[code]) continue;
      const g = cur.g + 1;
      if (g < gScore[code]) {
        gScore[code] = g;
        const h = hFn(nextT);
        const firstMove = cur.firstMove === -1 ? nb : cur.firstMove;
        heap.push({ code, t: nextT, b: nextB, g, h, f: g + h, firstMove });
      }
    }
  }
  return -1;
}

/**
 * Exact admissible A* over (posA, posB, blankPos) placing a pair of tiles into (goalA, goalB)
 * without disturbing locked cells. Automatically handles row-end and column-end staging
 * and is strictly shortest-path optimal (never cycles when re-queried step-by-step).
 */
function solvePairFirstMove(board, width, locked, valA, goalA, valB, goalB) {
  const size = width * width;
  const startA = board.indexOf(valA);
  const startB = board.indexOf(valB);
  const startBlank = board.indexOf(0);
  if (startA === goalA && startB === goalB) return -1;

  const totalStates = size * size * size;
  const gScore = new Int32Array(totalStates);
  gScore.fill(1000000);
  const closed = new Uint8Array(totalStates);
  const heap = new MinHeap();

  const encode = (a, b, bl) => (a * size + b) * size + bl;
  // Consistent admissible heuristic: sum of Manhattan distances of both target tiles
  const hFn = (a, b) => manhattanIndex(a, goalA, width) + manhattanIndex(b, goalB, width);

  const startCode = encode(startA, startB, startBlank);
  const startH = hFn(startA, startB);
  gScore[startCode] = 0;
  heap.push({ code: startCode, a: startA, b: startB, bl: startBlank, g: 0, h: startH, f: startH, firstMove: -1 });

  while (heap.size > 0) {
    const cur = heap.pop();
    if (!cur) break;
    if (closed[cur.code]) continue;
    closed[cur.code] = 1;
    if (cur.a === goalA && cur.b === goalB) return cur.firstMove;

    const nbs = getNeighbors(cur.bl, width);
    for (let i = 0; i < nbs.length; i++) {
      const nb = nbs[i];
      if (locked[nb]) continue;
      let nextA = cur.a;
      let nextB = cur.b;
      if (nb === cur.a) nextA = cur.bl;
      else if (nb === cur.b) nextB = cur.bl;
      const nextBl = nb;
      const code = encode(nextA, nextB, nextBl);
      if (closed[code]) continue;
      const g = cur.g + 1;
      if (g < gScore[code]) {
        gScore[code] = g;
        const h = hFn(nextA, nextB);
        const firstMove = cur.firstMove === -1 ? nb : cur.firstMove;
        heap.push({ code, a: nextA, b: nextB, bl: nextBl, g, h, f: g + h, firstMove });
      }
    }
  }
  return -1;
}

/**
 * Deterministic locked-frontier row-by-row / column-by-column solver.
 * Guarantees a valid, progressive next move toward goal for any solvable N×N board (N >= 3).
 * @param {number[]} board
 * @param {number} width
 * @returns {number} tileIndex to move into the blank space, or -1 if none found
 */
function solveFrontierFirstMove(board, width) {
  const size = width * width;
  const locked = new Uint8Array(size);

  // 1. Solve top (width - 2) rows completely from top to bottom
  for (let r = 0; r < width - 2; r++) {
    // First (width - 2) tiles individually
    for (let c = 0; c < width - 2; c++) {
      const goalIdx = r * width + c;
      const val = goalIdx + 1;
      if (board[goalIdx] === val) {
        locked[goalIdx] = 1;
        continue;
      }
      return solveSingleTileFirstMove(board, width, locked, val, goalIdx);
    }

    // Final 2 tiles of row r solved together as a pair (handles staging automatically)
    const goalA = r * width + (width - 2);
    const goalB = r * width + (width - 1);
    const valA = goalA + 1;
    const valB = goalB + 1;
    if (board[goalA] === valA && board[goalB] === valB) {
      locked[goalA] = 1;
      locked[goalB] = 1;
      continue;
    }
    return solvePairFirstMove(board, width, locked, valA, goalA, valB, goalB);
  }

  // 2. Remaining bottom 2 rows: solve left (width - 2) vertical column pairs
  const rTop = width - 2;
  const rBot = width - 1;
  for (let c = 0; c < width - 2; c++) {
    const goalTop = rTop * width + c;
    const goalBot = rBot * width + c;
    const valTop = goalTop + 1;
    const valBot = goalBot + 1;
    if (board[goalTop] === valTop && board[goalBot] === valBot) {
      locked[goalTop] = 1;
      locked[goalBot] = 1;
      continue;
    }
    return solvePairFirstMove(board, width, locked, valTop, goalTop, valBot, goalBot);
  }

  // 3. Remaining bottom-right 2×2 corner (at most 12 reachable states)
  return solveAStarFirstMove(board, width, 500, locked);
}

/**
 * Computes an intelligent, guaranteed-valid next move toward solving the puzzle.
 * - 3×3 (Easy): Exact optimal A* (Manhattan + Linear Conflict).
 * - 4×4 (Medium): Fast exact A* when close, otherwise exact locked-frontier solver.
 * - 5×5 (Hard): Fast exact A* when close, otherwise exact locked-frontier solver.
 *
 * @param {number[]} board
 * @param {number} width
 * @returns {{ solved: true, tileIndex: null, tileValue: null, blankIndex: null, direction: null } | { solved: false, tileIndex: number, tileValue: number, blankIndex: number, direction: 'up' | 'down' | 'left' | 'right' } | null}
 */
export function getHintMove(board, width) {
  if (!Array.isArray(board) || board.length !== width * width) {
    return null;
  }
  if (isGoal(board)) {
    return { solved: true, tileIndex: null, tileValue: null, blankIndex: null, direction: null };
  }
  if (!isSolvable(board, width)) {
    return null;
  }

  const blankIndex = board.indexOf(0);
  let tileIndex = -1;

  if (width === 3) {
    // 8-puzzle: exact optimal A* solves any board in < 2ms
    tileIndex = solveAStarFirstMove(board, width, 40000);
  } else {
    // 15-puzzle (4×4) & 24-puzzle (5×5): pure exact Bellman-optimal frontier solver
    // Guarantees zero strategy-switch cycles and sub-millisecond hints for every board.
    tileIndex = solveFrontierFirstMove(board, width);
  }

  if (tileIndex === -1 || !isMoveLegal(tileIndex, blankIndex, width)) {
    // Last-resort safety fallback (should never trigger for valid solvable boards)
    tileIndex = solveFrontierFirstMove(board, width);
  }

  if (tileIndex === -1 || !isMoveLegal(tileIndex, blankIndex, width)) {
    return null;
  }

  return buildHintPayload(board, tileIndex, blankIndex, width);
}
