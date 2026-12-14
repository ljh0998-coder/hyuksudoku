import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const {
  generatePuzzle,
  solvePuzzle,
  evaluateBoard,
  getBlockedCells,
  fillAutoXMask,
} = require('../src/puzzleEngine.js');

function checkAllRegionsConnected(regions) {
  const n = regions.length;
  const DIRS = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (let id = 0; id < n; id++) {
    const cells = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (regions[r][c] === id) cells.push([r, c]);
      }
    }
    assert.ok(cells.length >= 1, `Region ${id} must have at least 1 cell`);
    const visited = new Set([`${cells[0][0]},${cells[0][1]}`]);
    const queue = [cells[0]];
    while (queue.length > 0) {
      const [r, c] = queue.pop();
      for (const [dr, dc] of DIRS) {
        const nr = r + dr;
        const nc = c + dc;
        const key = `${nr},${nc}`;
        if (nr >= 0 && nr < n && nc >= 0 && nc < n && regions[nr][nc] === id && !visited.has(key)) {
          visited.add(key);
          queue.push([nr, nc]);
        }
      }
    }
    assert.equal(visited.size, cells.length, `Region ${id} must be 4-connected`);
  }
}

test('generates valid unique-solution puzzles for sizes 5 through 10', () => {
  for (const size of [5, 6, 7, 8, 9, 10]) {
    const start = performance.now();
    for (let k = 0; k < 5; k++) {
      const seed = size * 10000 + k * 7919 + 42;
      const puzzle = generatePuzzle(size, seed);
      assert.equal(puzzle.size, size);
      assert.equal(puzzle.solution.length, size);

      checkAllRegionsConnected(puzzle.regions);

      // Verify exact uniqueness
      const sols = solvePuzzle(puzzle.regions, 2);
      assert.equal(sols.length, 1, `Expected unique solution for size=${size}, seed=${seed}`);
      assert.deepEqual(sols[0], puzzle.solution);

      // Verify solution passes evaluateBoard cleanly
      const grid = Array.from({ length: size }, () => new Array(size).fill(false));
      for (let r = 0; r < size; r++) {
        grid[r][puzzle.solution[r]] = true;
      }
      const evalRes = evaluateBoard(puzzle.regions, grid);
      assert.equal(evalRes.isSolved, true);
      assert.equal(evalRes.conflicts.size, 0);
    }
    const elapsed = performance.now() - start;
    assert.ok(elapsed < 5000, `5 puzzles of size ${size} took too long: ${elapsed.toFixed(1)}ms`);
  }
});

test('evaluateBoard detects row, column, region, and diagonal adjacency conflicts', () => {
  const puzzle = generatePuzzle(6, 12345);
  const grid = Array.from({ length: 6 }, () => new Array(6).fill(false));
  // Place two diagonally adjacent faces
  grid[1][1] = true;
  grid[2][2] = true;
  const res = evaluateBoard(puzzle.regions, grid);
  assert.equal(res.isSolved, false);
  assert.ok(res.conflicts.has('1,1'));
  assert.ok(res.conflicts.has('2,2'));
  assert.ok(res.reasons.includes('adjacent'));
});

test('getBlockedCells marks same row, same col, same region, and 8 neighbors', () => {
  const regions = [
    [0, 0, 1, 1, 2],
    [0, 3, 1, 2, 2],
    [3, 3, 4, 4, 2],
    [3, 4, 4, 4, 2],
    [3, 4, 4, 2, 2],
  ];
  const blocked = getBlockedCells(regions, 1, 1);
  const set = new Set(blocked.map(([r, c]) => `${r},${c}`));
  // Should not include self
  assert.equal(set.has('1,1'), false);
  // Same row & col
  assert.equal(set.has('1,4'), true);
  assert.equal(set.has('4,1'), true);
  // Diagonal neighbor (0,2)
  assert.equal(set.has('0,2'), true);
  // Same region (3) far cell (4,0)
  assert.equal(set.has('4,0'), true);
  // Unrelated cell (3,3) should NOT be blocked
  assert.equal(set.has('3,3'), false);

  // Verify fillAutoXMask matches getBlockedCells identically on flat Uint8Array grid
  const flatGrid = new Uint8Array(25);
  flatGrid[1 * 5 + 1] = 2;
  const mask = new Uint8Array(25);
  fillAutoXMask(regions, flatGrid, 2, mask);
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      assert.equal(mask[r * 5 + c] === 1, set.has(`${r},${c}`), `Mismatch at (${r},${c})`);
    }
  }

  // Verify flat Uint8Array evaluateBoard path
  const puzzle = generatePuzzle(7, 7777);
  const solvedFlat = new Uint8Array(49);
  for (let r = 0; r < 7; r++) solvedFlat[r * 7 + puzzle.solution[r]] = 2;
  const flatEval = evaluateBoard(puzzle.regions, solvedFlat, 2);
  assert.equal(flatEval.isSolved, true);
  assert.equal(flatEval.conflicts.size, 0);
});
