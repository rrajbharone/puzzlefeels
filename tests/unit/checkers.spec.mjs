import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialBoard,
  countPieces,
  getLegalMoves,
  getLegalStepMoves,
  applyStepMove,
  applyMove,
  getGameStatus,
  chooseAiMove,
  positionKey,
  DRAW_HALF_MOVE_LIMIT,
} from '../../src/lib/checkers.js';

function emptyBoard() {
  return new Array(64).fill(0);
}

test('Initial setup has 12 Red and 12 Black pieces on dark squares only', () => {
  const b = createInitialBoard();
  const c = countPieces(b);
  assert.equal(c.redMen, 12);
  assert.equal(c.blackMen, 12);
  assert.equal(c.redKings, 0);
  assert.equal(c.blackKings, 0);

  for (let i = 0; i < 64; i++) {
    const r = Math.floor(i / 8);
    const col = i % 8;
    if ((r + col) % 2 === 0) assert.equal(b[i], 0, `Light square ${i} must be empty`);
  }

  // Red starts with 7 legal opening moves
  assert.equal(getLegalMoves(b, 'r').length, 7);
  assert.equal(getLegalMoves(b, 'b').length, 7);
});

test('Regular pieces move forward diagonally only; cannot move backward', () => {
  const b = emptyBoard();
  b[4 * 8 + 3] = 'r'; // row 4, col 3
  const redMoves = getLegalMoves(b, 'r');
  assert.deepEqual(redMoves.map(m => m.to).sort((a, b) => a - b), [3 * 8 + 2, 3 * 8 + 4]);

  const b2 = emptyBoard();
  b2[3 * 8 + 2] = 'b';
  const blackMoves = getLegalMoves(b2, 'b');
  assert.deepEqual(blackMoves.map(m => m.to).sort((a, b) => a - b), [4 * 8 + 1, 4 * 8 + 3]);
});

test('Mandatory capture rule forbids non-capture slides when a jump exists', () => {
  const b = emptyBoard();
  b[5 * 8 + 0] = 'r'; // could slide to (4,1)
  b[4 * 8 + 3] = 'r'; // can jump (3,4) -> (2,5)
  b[3 * 8 + 4] = 'b';

  const steps = getLegalStepMoves(b, 'r');
  assert.equal(steps.length, 1);
  assert.equal(steps[0].from, 4 * 8 + 3);
  assert.equal(steps[0].to, 2 * 8 + 5);
  assert.equal(steps[0].capture, 3 * 8 + 4);
});

test('Multi-jump capture chains correctly and locks piece until complete', () => {
  const b = emptyBoard();
  b[6 * 8 + 1] = 'r';
  b[5 * 8 + 2] = 'b';
  b[3 * 8 + 4] = 'b';

  // Full move generation finds double jump
  const moves = getLegalMoves(b, 'r');
  assert.equal(moves.length, 1);
  assert.deepEqual(moves[0].path, [6 * 8 + 1, 4 * 8 + 3, 2 * 8 + 5]);
  assert.deepEqual(moves[0].captures, [5 * 8 + 2, 3 * 8 + 4]);

  // Interactive step-by-step enforces continuation
  const step1 = getLegalStepMoves(b, 'r')[0];
  const after1 = applyStepMove(b, step1);
  assert.equal(after1.mustContinueJump, true);
  assert.equal(after1.nextTurn, 'r');
  assert.equal(after1.nextForcedFrom, 4 * 8 + 3);

  const step2Moves = getLegalStepMoves(after1.board, 'r', after1.nextForcedFrom);
  assert.equal(step2Moves.length, 1);
  const after2 = applyStepMove(after1.board, step2Moves[0]);
  assert.equal(after2.mustContinueJump, false);
  assert.equal(after2.nextTurn, 'b');
  assert.equal(countPieces(after2.board).blackTotal, 0);
});

test('Standard American Checkers: promotion to King immediately ends turn even if backward jump exists', () => {
  const b = emptyBoard();
  b[2 * 8 + 1] = 'r';
  b[1 * 8 + 2] = 'b'; // Jumping to (0,3) promotes to 'R'
  b[1 * 8 + 4] = 'b'; // Backwards jump available ONLY if promotion didn't end turn

  const moves = getLegalMoves(b, 'r');
  assert.equal(moves.length, 1);
  assert.equal(moves[0].to, 0 * 8 + 3);
  assert.equal(moves[0].captures.length, 1);
  assert.equal(moves[0].promoted, true);

  const step = getLegalStepMoves(b, 'r')[0];
  const res = applyStepMove(b, step);
  assert.equal(res.promoted, true);
  assert.equal(res.mustContinueJump, false);
  assert.equal(res.nextTurn, 'b');
  assert.equal(res.board[0 * 8 + 3], 'R');
});

test('Kings move and capture diagonally in all four directions', () => {
  const b = emptyBoard();
  b[4 * 8 + 3] = 'R';
  const slides = getLegalMoves(b, 'r').map(m => m.to).sort((a, b) => a - b);
  assert.deepEqual(slides, [3 * 8 + 2, 3 * 8 + 4, 5 * 8 + 2, 5 * 8 + 4]);

  // Backward capture by king
  b[5 * 8 + 4] = 'b';
  const capMoves = getLegalMoves(b, 'r');
  assert.equal(capMoves.length, 1);
  assert.equal(capMoves[0].to, 6 * 8 + 5);
  assert.equal(capMoves[0].captures[0], 5 * 8 + 4);
});

test('Win, stalemate-loss, 40-move draw, and threefold repetition draw detection', () => {
  // No Black pieces -> Red wins
  const bWin = emptyBoard();
  bWin[4 * 8 + 3] = 'r';
  assert.equal(getGameStatus(bWin, 'b').winner, 'r');

  // Blocked piece -> loses
  const bBlocked = emptyBoard();
  bBlocked[7 * 8 + 0] = 'b'; // Back row? Actually regular Red piece blocked at top:
  const bStale = emptyBoard();
  bStale[0 * 8 + 1] = 'b';
  bStale[1 * 8 + 0] = 'r';
  bStale[1 * 8 + 2] = 'r';
  bStale[2 * 8 + 3] = 'r';
  // Black man at (0,1) cannot move to (1,0) or (1,2) and cannot jump (1,2)->(2,3) because occupied
  assert.equal(getGameStatus(bStale, 'b').winner, 'r');

  // 40-move rule draw
  const bDraw = emptyBoard();
  bDraw[4 * 8 + 3] = 'R';
  bDraw[1 * 8 + 2] = 'B';
  assert.equal(getGameStatus(bDraw, 'r', DRAW_HALF_MOVE_LIMIT).winner, 'draw');

  // Threefold repetition draw
  const key = positionKey(bDraw, 'r');
  assert.equal(getGameStatus(bDraw, 'r', 0, { [key]: 3 }).winner, 'draw');
});

test('Easy, Medium, and Hard AI always return legal moves and respect mandatory captures', () => {
  const b = createInitialBoard();
  for (const diff of ['easy', 'medium', 'hard']) {
    const move = chooseAiMove(b, 'b', diff);
    assert.ok(move, `${diff} AI must return a move`);
    const legal = getLegalMoves(b, 'b');
    assert.ok(legal.some(l => l.from === move.from && l.to === move.to), `${diff} AI move must be legal`);
  }

  // Mandatory winning double-jump position
  const tac = emptyBoard();
  tac[1 * 8 + 2] = 'b';
  tac[2 * 8 + 3] = 'r';
  tac[4 * 8 + 5] = 'r';
  for (const diff of ['easy', 'medium', 'hard']) {
    const move = chooseAiMove(tac, 'b', diff);
    assert.ok(move);
    assert.equal(move.captures.length, 2, `${diff} AI must execute full mandatory double jump`);
    const next = applyMove(tac, move);
    assert.equal(countPieces(next).redTotal, 0);
  }
});

test('Hard AI spots tactical capture / promotion traps and never hangs a free piece unnecessarily', () => {
  // Position where Black king can either walk into a free capture or take safe central square
  const b = emptyBoard();
  b[3 * 8 + 4] = 'B';
  b[5 * 8 + 2] = 'r'; // If Black goes to (4,3), Red captures (4,3)->(3,4)
  b[6 * 8 + 5] = 'r';
  const move = chooseAiMove(b, 'b', 'hard');
  assert.ok(move);
  assert.notEqual(move.to, 4 * 8 + 3, 'Hard AI must not blunder into immediate capture');
});
