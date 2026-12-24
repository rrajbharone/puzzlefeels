/**
 * Standard American Checkers (English Draughts) rules engine & 3-tier AI.
 *
 * Board representation: 64-element array (row * 8 + col).
 * Playable dark squares satisfy (row + col) % 2 === 1.
 * Pieces:
 *   0   = empty
 *   'r' = Red man (moves up, dr = -1; promotes at row 0)
 *   'R' = Red king (moves diagonally all 4 ways)
 *   'b' = Black man (moves down, dr = +1; promotes at row 7)
 *   'B' = Black king (moves diagonally all 4 ways)
 */

export const BOARD_SIZE = 8;
export const DRAW_HALF_MOVE_LIMIT = 80; // 40 moves per side without capture or man advance

export function createInitialBoard() {
  const board = new Array(64).fill(0);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 !== 1) continue;
      if (r <= 2) board[r * 8 + c] = 'b';
      else if (r >= 5) board[r * 8 + c] = 'r';
    }
  }
  return board;
}

export function isPlayableSquare(index) {
  if (!Number.isInteger(index) || index < 0 || index >= 64) return false;
  const r = Math.floor(index / 8);
  const c = index % 8;
  return (r + c) % 2 === 1;
}

export function pieceOwner(piece) {
  if (piece === 'r' || piece === 'R') return 'r';
  if (piece === 'b' || piece === 'B') return 'b';
  return null;
}

export function isKing(piece) {
  return piece === 'R' || piece === 'B';
}

export function opponentOf(player) {
  return player === 'r' ? 'b' : 'r';
}

function moveDirections(piece) {
  if (piece === 'r') return [[-1, -1], [-1, 1]];
  if (piece === 'b') return [[1, -1], [1, 1]];
  if (piece === 'R' || piece === 'B') return [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  return [];
}

function shouldPromote(piece, toRow) {
  return (piece === 'r' && toRow === 0) || (piece === 'b' && toRow === 7);
}

/**
 * Generates all legal single-step captures available from `from` index.
 * @param {(0|'r'|'R'|'b'|'B')[]} board
 * @param {number} from
 * @returns {Array<{from:number, to:number, capture:number}>}
 */
export function getSingleJumpsFrom(board, from) {
  const piece = board[from];
  const owner = pieceOwner(piece);
  if (!owner) return [];
  const opp = opponentOf(owner);
  const r = Math.floor(from / 8);
  const c = from % 8;
  const jumps = [];

  for (const [dr, dc] of moveDirections(piece)) {
    const midR = r + dr;
    const midC = c + dc;
    const landR = r + dr * 2;
    const landC = c + dc * 2;
    if (landR < 0 || landR >= 8 || landC < 0 || landC >= 8) continue;
    const midIdx = midR * 8 + midC;
    const landIdx = landR * 8 + landC;
    if (pieceOwner(board[midIdx]) === opp && board[landIdx] === 0) {
      jumps.push({ from, to: landIdx, capture: midIdx });
    }
  }
  return jumps;
}

/**
 * Generates all legal single-step non-capture slides available from `from` index.
 */
export function getSlidesFrom(board, from) {
  const piece = board[from];
  if (!pieceOwner(piece)) return [];
  const r = Math.floor(from / 8);
  const c = from % 8;
  const slides = [];

  for (const [dr, dc] of moveDirections(piece)) {
    const nr = r + dr;
    const nc = c + dc;
    if (nr < 0 || nr >= 8 || nc < 0 || nc >= 8) continue;
    const to = nr * 8 + nc;
    if (board[to] === 0) {
      slides.push({ from, to, capture: null });
    }
  }
  return slides;
}

/**
 * Returns the legal *single interactive step* moves for the UI.
 * Respects mandatory captures and multi-jump lock (`forcedFrom`).
 * @param {(0|'r'|'R'|'b'|'B')[]} board
 * @param {'r'|'b'} player
 * @param {number | null} forcedFrom
 * @returns {Array<{from:number, to:number, capture:number|null}>}
 */
export function getLegalStepMoves(board, player, forcedFrom = null) {
  if (forcedFrom !== null) {
    if (pieceOwner(board[forcedFrom]) !== player) return [];
    return getSingleJumpsFrom(board, forcedFrom);
  }

  const allJumps = [];
  for (let i = 0; i < 64; i++) {
    if (pieceOwner(board[i]) !== player) continue;
    const jumps = getSingleJumpsFrom(board, i);
    for (const j of jumps) allJumps.push(j);
  }
  if (allJumps.length > 0) return allJumps;

  const allSlides = [];
  for (let i = 0; i < 64; i++) {
    if (pieceOwner(board[i]) !== player) continue;
    const slides = getSlidesFrom(board, i);
    for (const s of slides) allSlides.push(s);
  }
  return allSlides;
}

/**
 * Applies a single interactive step (either a slide or one jump).
 * Follows Standard American Checkers promotion rule:
 *   reaching the back row promotes to King and IMMEDIATELY ends the turn.
 */
export function applyStepMove(board, step) {
  const nextBoard = board.slice();
  const movingPiece = nextBoard[step.from];
  const owner = pieceOwner(movingPiece);
  const toRow = Math.floor(step.to / 8);

  nextBoard[step.from] = 0;
  let capturedPiece = 0;
  if (step.capture !== null && step.capture !== undefined) {
    capturedPiece = nextBoard[step.capture];
    nextBoard[step.capture] = 0;
  }

  const promoted = shouldPromote(movingPiece, toRow);
  nextBoard[step.to] = promoted ? (owner === 'r' ? 'R' : 'B') : movingPiece;

  let mustContinueJump = false;
  if (step.capture !== null && step.capture !== undefined && !promoted) {
    if (getSingleJumpsFrom(nextBoard, step.to).length > 0) {
      mustContinueJump = true;
    }
  }

  return {
    board: nextBoard,
    promoted,
    capturedPiece,
    isCapture: step.capture !== null && step.capture !== undefined,
    isManMove: !isKing(movingPiece),
    mustContinueJump,
    nextForcedFrom: mustContinueJump ? step.to : null,
    nextTurn: mustContinueJump ? owner : opponentOf(owner),
  };
}

/**
 * Recursively collects all maximal complete capture sequences starting from `from`.
 * In American Checkers, promotion immediately ends the jump sequence.
 */
function expandCaptures(board, from, path, captures, results) {
  const piece = board[from];
  const jumps = getSingleJumpsFrom(board, from);
  if (jumps.length === 0) {
    results.push({ from: path[0], to: from, path: path.slice(), captures: captures.slice(), promoted: false });
    return;
  }

  for (const jump of jumps) {
    const nextBoard = board.slice();
    const owner = pieceOwner(piece);
    const toRow = Math.floor(jump.to / 8);
    nextBoard[from] = 0;
    nextBoard[jump.capture] = 0;
    const promoted = shouldPromote(piece, toRow);
    nextBoard[jump.to] = promoted ? (owner === 'r' ? 'R' : 'B') : piece;

    path.push(jump.to);
    captures.push(jump.capture);

    if (promoted) {
      // Standard American Checkers: promotion immediately ends the turn
      results.push({ from: path[0], to: jump.to, path: path.slice(), captures: captures.slice(), promoted: true });
    } else {
      expandCaptures(nextBoard, jump.to, path, captures, results);
    }

    path.pop();
    captures.pop();
  }
}

/**
 * Returns all complete legal turn moves for `player` (enforcing mandatory captures & full multi-jumps).
 * @param {(0|'r'|'R'|'b'|'B')[]} board
 * @param {'r'|'b'} player
 * @returns {Array<{from:number, to:number, path:number[], captures:number[], promoted:boolean}>}
 */
export function getLegalMoves(board, player) {
  const captures = [];
  for (let i = 0; i < 64; i++) {
    if (pieceOwner(board[i]) !== player) continue;
    if (getSingleJumpsFrom(board, i).length > 0) {
      expandCaptures(board, i, [i], [], captures);
    }
  }
  if (captures.length > 0) return captures;

  const slides = [];
  for (let i = 0; i < 64; i++) {
    const piece = board[i];
    if (pieceOwner(piece) !== player) continue;
    for (const s of getSlidesFrom(board, i)) {
      const toRow = Math.floor(s.to / 8);
      slides.push({
        from: s.from,
        to: s.to,
        path: [s.from, s.to],
        captures: [],
        promoted: shouldPromote(piece, toRow),
      });
    }
  }
  return slides;
}

/**
 * Applies a complete move sequence (single slide or full multi-jump) to `board`.
 */
export function applyMove(board, move) {
  const nextBoard = board.slice();
  const piece = nextBoard[move.from];
  const owner = pieceOwner(piece);
  nextBoard[move.from] = 0;
  for (const capIdx of move.captures) {
    nextBoard[capIdx] = 0;
  }
  const toRow = Math.floor(move.to / 8);
  const promoted = shouldPromote(piece, toRow);
  nextBoard[move.to] = promoted ? (owner === 'r' ? 'R' : 'B') : piece;
  return nextBoard;
}

/**
 * Counts material on the board.
 */
export function countPieces(board) {
  let redMen = 0, redKings = 0, blackMen = 0, blackKings = 0;
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p === 'r') redMen++;
    else if (p === 'R') redKings++;
    else if (p === 'b') blackMen++;
    else if (p === 'B') blackKings++;
  }
  return {
    redMen,
    redKings,
    blackMen,
    blackKings,
    redTotal: redMen + redKings,
    blackTotal: blackMen + blackKings,
  };
}

export function positionKey(board, turn) {
  return turn + ':' + board.join('');
}

/**
 * Evaluates win/draw status.
 * @param {(0|'r'|'R'|'b'|'B')[]} board
 * @param {'r'|'b'} turn
 * @param {number} [halfMoveClock]
 * @param {Record<string, number>} [positionCounts]
 * @param {number | null} [forcedFrom]
 * @returns {{ over: boolean, winner: 'r'|'b'|'draw'|null, reason: string|null }}
 */
export function getGameStatus(board, turn, halfMoveClock = 0, positionCounts = {}, forcedFrom = null) {
  const counts = countPieces(board);
  if (counts.redTotal === 0) {
    return { over: true, winner: 'b', reason: 'All Red pieces were captured.' };
  }
  if (counts.blackTotal === 0) {
    return { over: true, winner: 'r', reason: 'All Black pieces were captured.' };
  }

  const legal = getLegalStepMoves(board, turn, forcedFrom);
  if (legal.length === 0) {
    const winner = opponentOf(turn);
    return {
      over: true,
      winner,
      reason: `${turn === 'r' ? 'Red' : 'Black'} has no legal moves left.`,
    };
  }

  if (halfMoveClock >= DRAW_HALF_MOVE_LIMIT) {
    return { over: true, winner: 'draw', reason: 'Draw by 40-move rule (no captures or pawn moves).' };
  }

  const key = positionKey(board, turn);
  if (positionCounts && positionCounts[key] >= 3) {
    return { over: true, winner: 'draw', reason: 'Draw by threefold repetition.' };
  }

  return { over: false, winner: null, reason: null };
}

/**
 * Rich positional evaluation from the perspective of `perspective` ('r' or 'b').
 */
export function evaluateBoard(board, perspective) {
  let score = 0;
  let redCount = 0;
  let blackCount = 0;
  let redMobility = 0;
  let blackMobility = 0;

  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p === 0) continue;
    const r = Math.floor(i / 8);
    const c = i % 8;
    const isRed = p === 'r' || p === 'R';
    if (isRed) redCount++;
    else blackCount++;

    let val = 0;
    if (p === 'r') {
      val = 100;
      val += (7 - r) * 4; // Advancement toward row 0
      if (r === 7) val += 10; // Back-row guard
      if (c === 0 || c === 7) val += 5; // Safe side edge
      if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 8; // Center control
    } else if (p === 'R') {
      val = 185;
      if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 10;
      if (r === 0 || r === 7 || c === 0 || c === 7) val -= 3; // Kings prefer central control
    } else if (p === 'b') {
      val = 100;
      val += r * 4; // Advancement toward row 7
      if (r === 0) val += 10; // Back-row guard
      if (c === 0 || c === 7) val += 5; // Safe side edge
      if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 8;
    } else if (p === 'B') {
      val = 185;
      if (r >= 2 && r <= 5 && c >= 2 && c <= 5) val += 10;
      if (r === 0 || r === 7 || c === 0 || c === 7) val -= 3;
    }

    // Mobility (count empty adjacent legal diagonals)
    let mob = 0;
    for (const [dr, dc] of moveDirections(p)) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr * 8 + nc] === 0) mob++;
    }
    if (isRed) {
      redMobility += mob;
      score += val;
    } else {
      blackMobility += mob;
      score -= val;
    }
  }

  if (redCount === 0) return perspective === 'r' ? -100000 : 100000;
  if (blackCount === 0) return perspective === 'b' ? -100000 : 100000;

  score += (redMobility - blackMobility) * 2.5;
  return perspective === 'r' ? score : -score;
}

/**
 * Quiescence search (captures only) to prevent horizon blunders on Hard AI.
 */
function quiescence(board, turn, alpha, beta, perspective, depthLeft) {
  const standPat = evaluateBoard(board, perspective);
  const maximizing = turn === perspective;

  if (depthLeft <= 0) return standPat;

  const captureMoves = getLegalMoves(board, turn).filter(m => m.captures.length > 0);
  if (captureMoves.length === 0) return standPat;

  if (maximizing) {
    let best = -Infinity;
    for (const m of captureMoves) {
      const next = applyMove(board, m);
      const val = quiescence(next, opponentOf(turn), alpha, beta, perspective, depthLeft - 1);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of captureMoves) {
      const next = applyMove(board, m);
      const val = quiescence(next, opponentOf(turn), alpha, beta, perspective, depthLeft - 1);
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

/**
 * Minimax with Alpha-Beta Pruning.
 */
function minimax(board, turn, depth, alpha, beta, perspective, useQuiescence) {
  const moves = getLegalMoves(board, turn);
  const maximizing = turn === perspective;

  if (moves.length === 0) {
    // Player to move has no legal moves -> loses immediately (prefer faster wins!)
    return maximizing ? -90000 - depth * 100 : 90000 + depth * 100;
  }

  if (depth === 0) {
    return useQuiescence
      ? quiescence(board, turn, alpha, beta, perspective, 3)
      : evaluateBoard(board, perspective);
  }

  // Order captures and promotions first for stronger alpha-beta cutoffs
  moves.sort((a, b) => {
    const scoreA = a.captures.length * 10 + (a.promoted ? 6 : 0);
    const scoreB = b.captures.length * 10 + (b.promoted ? 6 : 0);
    return scoreB - scoreA;
  });

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      const next = applyMove(board, m);
      const val = minimax(next, opponentOf(turn), depth - 1, alpha, beta, perspective, useQuiescence);
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      const next = applyMove(board, m);
      const val = minimax(next, opponentOf(turn), depth - 1, alpha, beta, perspective, useQuiescence);
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

/**
 * Selects a legal, complete move for the computer opponent.
 * - 'easy':   Basic legal-move selection (respects mandatory captures & multi-jumps; slight preference for captures/promotions).
 * - 'medium': Depth-3 Minimax with Alpha-Beta pruning + positional evaluation.
 * - 'hard':   Depth-6 Minimax with Alpha-Beta pruning + quiescence search + positional evaluation.
 *
 * @param {(0|'r'|'R'|'b'|'B')[]} board
 * @param {'r'|'b'} player
 * @param {'easy'|'medium'|'hard'} difficulty
 * @returns {{from:number, to:number, path:number[], captures:number[], promoted:boolean} | null}
 */
export function chooseAiMove(board, player, difficulty = 'medium') {
  const moves = getLegalMoves(board, player);
  if (moves.length === 0) return null;
  if (moves.length === 1) return moves[0];

  if (difficulty === 'easy') {
    // Score moves gently and pick among top candidates with controlled variety
    const scored = moves.map((m) => {
      const next = applyMove(board, m);
      const basic = m.captures.length * 40 + (m.promoted ? 35 : 0) + evaluateBoard(next, player) * 0.12;
      return { move: m, score: basic + Math.random() * 28 };
    });
    scored.sort((a, b) => b.score - a.score);
    const pool = scored.slice(0, Math.min(3, scored.length));
    return pool[Math.floor(Math.random() * pool.length)].move;
  }

  const depth = difficulty === 'hard' ? 5 : 3;
  const useQuiescence = difficulty === 'hard';

  // Order root moves captures & promotions first
  moves.sort((a, b) => (b.captures.length * 10 + (b.promoted ? 6 : 0)) - (a.captures.length * 10 + (a.promoted ? 6 : 0)));

  let bestScore = -Infinity;
  let bestMoves = [];
  let alpha = -Infinity;
  const beta = Infinity;

  for (const m of moves) {
    const next = applyMove(board, m);
    const val = minimax(next, opponentOf(player), depth - 1, alpha, beta, player, useQuiescence);
    if (val > bestScore) {
      bestScore = val;
      bestMoves = [m];
    } else if (val === bestScore) {
      bestMoves.push(m);
    }
    if (val > alpha) alpha = val;
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}
