/**
 * High-Performance Puzzle Engine for HyukSudoku
 * (1-piece per row/col/color-region, no 8-way adjacency, guaranteed unique solution).
 * Uses bitmask MRV backtracking, O(1) leaf connectivity pruning, and reusable typed buffers.
 */
(function (root) {
  'use strict';

  const MAX_N = 10;
  const MAX_CELLS = MAX_N * MAX_N;
  const DIRS_R = [-1, 1, 0, 0];
  const DIRS_C = [0, 0, -1, 1];
  // Bitmask of columns within distance <= 1 of column c (safe for c = 0 without negative shifts)
  const ADJ_COL_MASK = new Int32Array([0x3, 0x7, 0xe, 0x1c, 0x38, 0x70, 0xe0, 0x1c0, 0x380, 0x700]);

  // Reusable scratch buffers (safe because engine functions are synchronous & single-threaded)
  const visitMarks = new Uint32Array(MAX_CELLS);
  const dfsStack = new Int16Array(MAX_CELLS);
  let visitStamp = 0;

  // Reusable frontier dedup stamps for growRegions
  const frontierMarks = new Uint32Array(MAX_N * MAX_CELLS);
  let frontierStamp = 0;

  // Seeded PRNG (Mulberry32) for deterministic level generation
  function createRng(seed) {
    let a = (seed >>> 0) || 1;
    return function next() {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng, len = arr.length) {
    for (let i = len - 1; i > 0; i--) {
      const j = (rng() * (i + 1)) | 0;
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  /**
   * Generate a valid solution: `sol[row] = col`, unique cols, |sol[r] - sol[r-1]| >= 2.
   */
  function generateValidSolution(n, rng) {
    const sol = new Array(n).fill(-1);
    const colOrder = Array.from({ length: n }, () => new Int8Array(n));

    function backtrack(row, usedColMask) {
      if (row === n) return true;
      const prevCol = row > 0 ? sol[row - 1] : -10;
      const cands = colOrder[row];
      let count = 0;

      for (let c = 0; c < n; c++) {
        if (usedColMask & (1 << c)) continue;
        const diff = c - prevCol;
        if (diff >= -1 && diff <= 1) continue;
        cands[count++] = c;
      }

      shuffle(cands, rng, count);
      for (let i = 0; i < count; i++) {
        const c = cands[i];
        sol[row] = c;
        if (backtrack(row + 1, usedColMask | (1 << c))) return true;
      }
      sol[row] = -1;
      return false;
    }

    if (!backtrack(0, 0)) {
      throw new Error(`No valid solution exists for board size ${n}`);
    }
    return sol;
  }

  /**
   * Check whether `regionId` remains 4-connected if (skipR, skipC) is removed.
   * Uses an O(1) leaf-node shortcut and zero-allocation stamp-based DFS.
   */
  function isRegionConnectedWithout(regions, n, regionId, skipR, skipC) {
    // Fast path: count how many 4-neighbors of (skipR, skipC) belong to regionId.
    // If <= 1 neighbor is in regionId, removing a leaf (or isolated cell) cannot disconnect it!
    let sameNeighbors = 0;
    let startIdx = -1;
    for (let d = 0; d < 4; d++) {
      const nr = skipR + DIRS_R[d];
      const nc = skipC + DIRS_C[d];
      if (nr >= 0 && nr < n && nc >= 0 && nc < n && regions[nr][nc] === regionId) {
        sameNeighbors++;
        startIdx = nr * n + nc;
      }
    }
    if (sameNeighbors === 0) return false; // removing the only cell of the region
    if (sameNeighbors === 1) return true;  // leaf cell: always safe to remove

    let total = 0;
    for (let r = 0; r < n; r++) {
      const row = regions[r];
      for (let c = 0; c < n; c++) {
        if (row[c] === regionId) total++;
      }
    }
    total--; // excluding (skipR, skipC)
    if (total <= 1) return total === 1;

    if (++visitStamp === 0xffffffff) {
      visitMarks.fill(0);
      visitStamp = 1;
    }

    const stamp = visitStamp;
    const skipIdx = skipR * n + skipC;
    visitMarks[skipIdx] = stamp;
    visitMarks[startIdx] = stamp;

    let top = 0;
    dfsStack[top++] = startIdx;
    let count = 0;

    while (top > 0) {
      const idx = dfsStack[--top];
      count++;
      const r = (idx / n) | 0;
      const c = idx - r * n;

      if (r > 0) {
        const nIdx = idx - n;
        if (visitMarks[nIdx] !== stamp && regions[r - 1][c] === regionId) {
          visitMarks[nIdx] = stamp;
          dfsStack[top++] = nIdx;
        }
      }
      if (r + 1 < n) {
        const nIdx = idx + n;
        if (visitMarks[nIdx] !== stamp && regions[r + 1][c] === regionId) {
          visitMarks[nIdx] = stamp;
          dfsStack[top++] = nIdx;
        }
      }
      if (c > 0) {
        const nIdx = idx - 1;
        if (visitMarks[nIdx] !== stamp && regions[r][c - 1] === regionId) {
          visitMarks[nIdx] = stamp;
          dfsStack[top++] = nIdx;
        }
      }
      if (c + 1 < n) {
        const nIdx = idx + 1;
        if (visitMarks[nIdx] !== stamp && regions[r][c + 1] === regionId) {
          visitMarks[nIdx] = stamp;
          dfsStack[top++] = nIdx;
        }
      }
    }

    return count === total;
  }

  /**
   * Grow N connected color regions from the N solution cells using flat indices & O(1) swap-pop.
   */
  function growRegions(n, solution, rng) {
    const regions = Array.from({ length: n }, () => new Array(n).fill(-1));
    const frontier = Array.from({ length: n }, () => []);
    const sizes = new Int16Array(n);
    const weights = new Float64Array(n);
    const activeIds = new Int8Array(n);
    const activeWeights = new Float64Array(n);

    if (++frontierStamp === 0xffffffff) {
      frontierMarks.fill(0);
      frontierStamp = 1;
    }
    const fStamp = frontierStamp;
    const totalCells = n * n;

    for (let i = 0; i < n; i++) {
      sizes[i] = 1;
      const roll = rng();
      if (roll < 0.16) weights[i] = 0.08;
      else if (roll < 0.72) weights[i] = 1.0;
      else weights[i] = 2.6;
    }
    if (n >= 6) {
      weights[(rng() * n) | 0] = 0.04;
    }

    for (let r = 0; r < n; r++) {
      regions[r][solution[r]] = r;
    }

    function addNeighbors(regionId, r, c) {
      const f = frontier[regionId];
      const base = regionId * totalCells;
      for (let d = 0; d < 4; d++) {
        const nr = r + DIRS_R[d];
        const nc = c + DIRS_C[d];
        if (nr >= 0 && nr < n && nc >= 0 && nc < n && regions[nr][nc] === -1) {
          const idx = nr * n + nc;
          if (frontierMarks[base + idx] !== fStamp) {
            frontierMarks[base + idx] = fStamp;
            f.push(idx);
          }
        }
      }
    }

    for (let r = 0; r < n; r++) {
      addNeighbors(r, r, solution[r]);
    }

    let remaining = totalCells - n;

    while (remaining > 0) {
      let activeCount = 0;
      let totalWeight = 0;

      for (let id = 0; id < n; id++) {
        const f = frontier[id];
        let writeIdx = 0;
        for (let i = 0; i < f.length; i++) {
          const idx = f[i];
          const fr = (idx / n) | 0;
          const fc = idx - fr * n;
          if (regions[fr][fc] === -1) {
            f[writeIdx++] = idx;
          }
        }
        f.length = writeIdx;

        if (writeIdx > 0) {
          const w = weights[id] / (1 + sizes[id] * 0.12);
          activeIds[activeCount] = id;
          activeWeights[activeCount] = w;
          activeCount++;
          totalWeight += w;
        }
      }

      if (activeCount === 0) break;

      let pick = rng() * totalWeight;
      let chosenId = activeIds[activeCount - 1];
      for (let i = 0; i < activeCount; i++) {
        pick -= activeWeights[i];
        if (pick <= 0) {
          chosenId = activeIds[i];
          break;
        }
      }

      const f = frontier[chosenId];
      const cellIdx = (rng() * f.length) | 0;
      const idx = f[cellIdx];
      // O(1) swap-pop
      f[cellIdx] = f[f.length - 1];
      f.pop();

      const nr = (idx / n) | 0;
      const nc = idx - nr * n;
      if (regions[nr][nc] !== -1) continue;

      regions[nr][nc] = chosenId;
      sizes[chosenId]++;
      remaining--;
      addNeighbors(chosenId, nr, nc);
    }

    return regions;
  }

  /**
   * Bitmask MRV Exact Solver.
   * Zero per-recursion array allocations; finds up to `maxSolutions` solutions.
   */
  function solvePuzzle(regions, maxSolutions = 2) {
    const n = regions.length;
    const regCounts = new Int16Array(n);
    for (let r = 0; r < n; r++) {
      const row = regions[r];
      for (let c = 0; c < n; c++) {
        regCounts[row[c]]++;
      }
    }

    // Flat CSR-style layout for region cells: regStart[reg]..regStart[reg+1]
    const regStart = new Int16Array(n + 1);
    for (let reg = 0; reg < n; reg++) {
      regStart[reg + 1] = regStart[reg] + regCounts[reg];
    }
    const total = regStart[n];
    const cellRows = new Int8Array(total);
    const cellCols = new Int8Array(total);
    const cursor = regStart.slice(0, n);

    // Also store flat region IDs per row for fast row forward-checking
    const flatRegions = new Int8Array(n * n);
    for (let r = 0; r < n; r++) {
      const row = regions[r];
      const rowOffset = r * n;
      for (let c = 0; c < n; c++) {
        const reg = row[c];
        flatRegions[rowOffset + c] = reg;
        const pos = cursor[reg]++;
        cellRows[pos] = r;
        cellCols[pos] = c;
      }
    }

    const placement = new Int8Array(n).fill(-1);
    const solutions = [];
    const allMask = (1 << n) - 1;

    function backtrack(placedCount, rowMask, colMask, regMask) {
      if (solutions.length >= maxSolutions) return;
      if (placedCount === n) {
        solutions.push(Array.from(placement));
        return;
      }

      // MRV: pick the unassigned region with fewest legal cells
      let bestReg = -1;
      let bestCount = 0x7fffffff;

      for (let reg = 0; reg < n; reg++) {
        if (regMask & (1 << reg)) continue;
        const start = regStart[reg];
        const end = regStart[reg + 1];
        let count = 0;

        for (let i = start; i < end; i++) {
          const r = cellRows[i];
          if (rowMask & (1 << r)) continue;
          const c = cellCols[i];
          if (colMask & (1 << c)) continue;
          if (r > 0) {
            const pc = placement[r - 1];
            if (pc !== -1 && pc >= c - 1 && pc <= c + 1) continue;
          }
          if (r + 1 < n) {
            const nc = placement[r + 1];
            if (nc !== -1 && nc >= c - 1 && nc <= c + 1) continue;
          }
          count++;
          if (count >= bestCount) break;
        }

        if (count === 0) return; // dead end
        if (count < bestCount) {
          bestCount = count;
          bestReg = reg;
          if (bestCount === 1) break;
        }
      }

      // Forward check: every unused row must have at least one legal column
      let remRows = allMask ^ rowMask;
      while (remRows !== 0) {
        const rBit = remRows & -remRows;
        const r = 31 - Math.clz32(rBit);
        remRows ^= rBit;

        let availCols = allMask ^ colMask;
        if (r > 0) {
          const pc = placement[r - 1];
          if (pc !== -1) availCols &= ~ADJ_COL_MASK[pc];
        }
        if (r + 1 < n) {
          const nc = placement[r + 1];
          if (nc !== -1) availCols &= ~ADJ_COL_MASK[nc];
        }

        const rowOffset = r * n;
        let hasAny = false;
        while (availCols !== 0) {
          const cBit = availCols & -availCols;
          const c = 31 - Math.clz32(cBit);
          availCols ^= cBit;
          if (!(regMask & (1 << flatRegions[rowOffset + c]))) {
            hasAny = true;
            break;
          }
        }
        if (!hasAny) return;
      }

      // Branch over legal cells of bestReg
      const nextRegMask = regMask | (1 << bestReg);
      const start = regStart[bestReg];
      const end = regStart[bestReg + 1];

      for (let i = start; i < end; i++) {
        const r = cellRows[i];
        if (rowMask & (1 << r)) continue;
        const c = cellCols[i];
        if (colMask & (1 << c)) continue;
        if (r > 0) {
          const pc = placement[r - 1];
          if (pc !== -1 && pc >= c - 1 && pc <= c + 1) continue;
        }
        if (r + 1 < n) {
          const nc = placement[r + 1];
          if (nc !== -1 && nc >= c - 1 && nc <= c + 1) continue;
        }

        placement[r] = c;
        backtrack(placedCount + 1, rowMask | (1 << r), colMask | (1 << c), nextRegMask);
        placement[r] = -1;
        if (solutions.length >= maxSolutions) break;
      }
    }

    backtrack(0, 0, 0, 0);
    return solutions;
  }

  /**
   * Mutate non-solution cells in `regions` to kill alternate solutions while preserving
   * `targetSolution` and 4-connectivity of every region.
   */
  function repairToUnique(regions, targetSolution, rng, maxSteps = 45) {
    const n = regions.length;
    const diffRows = new Int8Array(n);
    const neighborRegs = new Int8Array(4);

    for (let step = 0; step < maxSteps; step++) {
      const sols = solvePuzzle(regions, 2);
      if (sols.length === 1) return true;
      if (sols.length === 0) return false;

      let firstMatchesTarget = true;
      for (let r = 0; r < n; r++) {
        if (sols[0][r] !== targetSolution[r]) {
          firstMatchesTarget = false;
          break;
        }
      }
      const alt = firstMatchesTarget ? sols[1] : sols[0];

      let diffCount = 0;
      for (let r = 0; r < n; r++) {
        if (targetSolution[r] !== alt[r]) {
          diffRows[diffCount++] = r;
        }
      }
      shuffle(diffRows, rng, diffCount);

      let mutated = false;
      for (let i = 0; i < diffCount && !mutated; i++) {
        const r = diffRows[i];
        const c = alt[r];
        const oldReg = regions[r][c];

        let nCount = 0;
        for (let d = 0; d < 4; d++) {
          const nr = r + DIRS_R[d];
          const nc = c + DIRS_C[d];
          if (nr < 0 || nr >= n || nc < 0 || nc >= n) continue;
          const nReg = regions[nr][nc];
          if (nReg !== oldReg) {
            let dup = false;
            for (let k = 0; k < nCount; k++) {
              if (neighborRegs[k] === nReg) {
                dup = true;
                break;
              }
            }
            if (!dup) neighborRegs[nCount++] = nReg;
          }
        }
        if (nCount === 0) continue;
        if (!isRegionConnectedWithout(regions, n, oldReg, r, c)) continue;

        regions[r][c] = neighborRegs[(rng() * nCount) | 0];
        mutated = true;
      }

      if (!mutated) {
        const boundary = [];
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (targetSolution[r] === c) continue;
            const oldReg = regions[r][c];
            for (let d = 0; d < 4; d++) {
              const nr = r + DIRS_R[d];
              const nc = c + DIRS_C[d];
              if (nr >= 0 && nr < n && nc >= 0 && nc < n && regions[nr][nc] !== oldReg) {
                boundary.push((r << 8) | (c << 4) | regions[nr][nc]);
              }
            }
          }
        }
        shuffle(boundary, rng);
        for (let i = 0; i < boundary.length; i++) {
          const packed = boundary[i];
          const r = packed >>> 8;
          const c = (packed >>> 4) & 0xf;
          const newReg = packed & 0xf;
          if (isRegionConnectedWithout(regions, n, regions[r][c], r, c)) {
            regions[r][c] = newReg;
            mutated = true;
            break;
          }
        }
        if (!mutated) break;
      }
    }

    return solvePuzzle(regions, 2).length === 1;
  }

  function permuteRegionIds(regions, rng) {
    const n = regions.length;
    const perm = new Int8Array(n);
    for (let i = 0; i < n; i++) perm[i] = i;
    shuffle(perm, rng, n);
    for (let r = 0; r < n; r++) {
      const row = regions[r];
      for (let c = 0; c < n; c++) {
        row[c] = perm[row[c]];
      }
    }
    return regions;
  }

  function getBoardSizeForLevel(level) {
    if (level <= 2) return 5;
    if (level <= 5) return 6;
    if (level <= 9) return 7;
    if (level <= 14) return 8;
    if (level <= 19) return 9;
    return 10;
  }

  function generatePuzzle(size, seed = Date.now()) {
    const n = Math.max(4, Math.min(MAX_N, Math.floor(size)));
    const rng = createRng(seed);

    for (let attempt = 0; attempt < 120; attempt++) {
      const solution = generateValidSolution(n, rng);
      const regions = growRegions(n, solution, rng);
      if (repairToUnique(regions, solution, rng, 50)) {
        permuteRegionIds(regions, rng);
        return {
          size: n,
          regions,
          solution,
          seed,
        };
      }
    }

    throw new Error(`Failed to generate unique puzzle of size ${n}`);
  }

  /**
   * Validate a player's current board placements against all 3 rules.
   * Accepts either a 2D boolean grid `faceGrid[r][c]` or a flat Uint8Array where value === 2.
   */
  function evaluateBoard(regions, faceGrid, faceValue = true) {
    const n = regions.length;
    const faceR = [];
    const faceC = [];
    const faceReg = [];

    if (ArrayBuffer.isView(faceGrid)) {
      for (let r = 0; r < n; r++) {
        const row = regions[r];
        const base = r * n;
        for (let c = 0; c < n; c++) {
          if (faceGrid[base + c] === faceValue) {
            faceR.push(r);
            faceC.push(c);
            faceReg.push(row[c]);
          }
        }
      }
    } else {
      for (let r = 0; r < n; r++) {
        const row = regions[r];
        const fRow = faceGrid[r];
        for (let c = 0; c < n; c++) {
          if (fRow[c]) {
            faceR.push(r);
            faceC.push(c);
            faceReg.push(row[c]);
          }
        }
      }
    }

    const count = faceR.length;
    const conflicts = new Set();
    const reasons = new Set();

    for (let i = 0; i < count; i++) {
      const r1 = faceR[i];
      const c1 = faceC[i];
      const reg1 = faceReg[i];
      for (let j = i + 1; j < count; j++) {
        const r2 = faceR[j];
        const c2 = faceC[j];
        const reg2 = faceReg[j];

        let bad = false;
        if (r1 === r2) {
          bad = true;
          reasons.add('row');
        }
        if (c1 === c2) {
          bad = true;
          reasons.add('col');
        }
        if (reg1 === reg2) {
          bad = true;
          reasons.add('region');
        }
        if (Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1) {
          bad = true;
          reasons.add('adjacent');
        }

        if (bad) {
          conflicts.add(`${r1},${c1}`);
          conflicts.add(`${r2},${c2}`);
        }
      }
    }

    return {
      faceCount: count,
      conflicts,
      reasons: Array.from(reasons),
      isSolved: count === n && conflicts.size === 0,
    };
  }

  /**
   * Compute all cells automatically blocked by placing a face at (r, c).
   */
  function getBlockedCells(regions, r, c) {
    const n = regions.length;
    const targetReg = regions[r][c];
    const blocked = [];

    for (let rr = 0; rr < n; rr++) {
      const row = regions[rr];
      const sameRow = rr === r;
      const nearRow = rr >= r - 1 && rr <= r + 1;
      for (let cc = 0; cc < n; cc++) {
        if (sameRow && cc === c) continue;
        if (sameRow || cc === c || row[cc] === targetReg || (nearRow && cc >= c - 1 && cc <= c + 1)) {
          blocked.push([rr, cc]);
        }
      }
    }
    return blocked;
  }

  /**
   * Zero-allocation flat auto-X mask computation for the UI:
   * fills `outMask[r * n + c] = 1` for every cell blocked by any placed face.
   */
  function fillAutoXMask(regions, flatGrid, faceValue, outMask) {
    const n = regions.length;
    outMask.fill(0);

    let rowMask = 0;
    let colMask = 0;
    let regMask = 0;

    // Pass 1: mark rows, cols, regions, and 8-neighbors of each face
    for (let r = 0; r < n; r++) {
      const base = r * n;
      const row = regions[r];
      for (let c = 0; c < n; c++) {
        if (flatGrid[base + c] !== faceValue) continue;
        rowMask |= 1 << r;
        colMask |= 1 << c;
        regMask |= 1 << row[c];

        // Mark 8 neighbors directly
        const rMin = r > 0 ? r - 1 : 0;
        const rMax = r + 1 < n ? r + 1 : n - 1;
        const cMin = c > 0 ? c - 1 : 0;
        const cMax = c + 1 < n ? c + 1 : n - 1;
        for (let rr = rMin; rr <= rMax; rr++) {
          const rBase = rr * n;
          for (let cc = cMin; cc <= cMax; cc++) {
            outMask[rBase + cc] = 1;
          }
        }
      }
    }

    if (rowMask === 0) return;

    // Pass 2: mark cells matching blocked rows, cols, or regions (excluding face cells themselves)
    for (let r = 0; r < n; r++) {
      const base = r * n;
      const row = regions[r];
      const rowBlocked = (rowMask & (1 << r)) !== 0;
      for (let c = 0; c < n; c++) {
        const idx = base + c;
        if (flatGrid[idx] === faceValue) {
          outMask[idx] = 0;
        } else if (
          outMask[idx] === 1 ||
          rowBlocked ||
          (colMask & (1 << c)) !== 0 ||
          (regMask & (1 << row[c])) !== 0
        ) {
          outMask[idx] = 1;
        }
      }
    }
  }

  const api = {
    createRng,
    generateValidSolution,
    generatePuzzle,
    solvePuzzle,
    evaluateBoard,
    getBlockedCells,
    fillAutoXMask,
    getBoardSizeForLevel,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.HyukPuzzle = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
