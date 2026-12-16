/**
 * Main Game Controller for HyukSudoku (Face Sudoku / Color Region Queens Puzzle).
 * Optimized with flat typed arrays, granular dirty-checked DOM updates,
 * O(1) drag coordinate mapping, region-seam rendering, sparkles, confetti, and live timer.
 */
(function (root) {
  'use strict';

  const Puzzle = root.HyukPuzzle;
  const Palette = root.HyukPalette;
  const Avatar = root.HyukAvatar;
  const Sound = root.HyukSound;
  const Storage = root.HyukStorage;

  const MAX_LIVES = 3;
  const DOUBLE_TAP_MS = 350;
  const CELL_EMPTY = 0;
  const CELL_X = 1;
  const CELL_FACE = 2;

  const SIZE_OPTIONS = [
    { size: 5, label: '입문' },
    { size: 6, label: '쉬움' },
    { size: 7, label: '보통' },
    { size: 8, label: '어려움' },
    { size: 9, label: '고수' },
    { size: 10, label: '마스터' },
  ];

  const SPARKLE_COLORS = ['#FFE066', '#FFFDF9', '#F4A8B8', '#95CF9B', '#B8A4EA'];
  const CONFETTI_COLORS = ['#FFD147', '#F28482', '#95CF9B', '#9B82D8', '#ECA268', '#A2B8D8', '#FFFDF9'];

  const X_SVG =
    '<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<path d="M10 10 L30 30 M30 10 L10 30" stroke="#FFFFFF" stroke-width="6.8" stroke-linecap="round"/>' +
    '</svg>';

  // Cozy warm pastel heart-cookie icon matching the pixel character palette
  const LIFE_SVG =
    '<svg viewBox="0 0 32 32" width="21" height="21" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<path d="M16 27.5s-9.8-6-11.8-12.1C2.8 11 5.6 6.5 10.1 6.5c2.6 0 4.6 1.4 5.9 3.4 1.3-2 3.3-3.4 5.9-3.4 4.5 0 7.3 4.5 5.9 8.9C25.8 21.5 16 27.5 16 27.5z" ' +
    'fill="#F48B94" stroke="#8A5643" stroke-width="2" stroke-linejoin="round"/>' +
    '<circle cx="11" cy="11.5" r="2" fill="#FFE6E9" opacity="0.85"/></svg>';

  const GAME_OVER_SVG =
    '<svg viewBox="0 0 64 64" width="68" height="68">' +
    '<circle cx="32" cy="32" r="26" fill="#FDE8E6" stroke="#D9443A" stroke-width="3"/>' +
    '<path d="M22 22 L42 42 M42 22 L22 42" stroke="#D9443A" stroke-width="5.5" stroke-linecap="round"/></svg>';

  const MANUAL_X_HTML = `<span class="cell-x">${X_SVG}</span>`;
  const AUTO_X_HTML = `<span class="cell-x is-auto">${X_SVG}</span>`;

  // DOM References
  const elLevel = document.getElementById('stat-level');
  const elScore = document.getElementById('stat-score');
  const elIndicators = document.getElementById('region-indicators');
  const elLives = document.getElementById('lives-bar');
  const elRulesCard = document.getElementById('rules-card');
  const elBoard = document.getElementById('puzzle-board');
  const elBoardSize = document.getElementById('board-size-badge');
  const elTimerValue = document.getElementById('timer-value');
  const elToast = document.getElementById('toast-floating');
  const elFxLayer = document.getElementById('fx-layer');
  const elConfettiLayer = document.getElementById('confetti-layer');

  const btnLevels = document.getElementById('btn-levels');
  const btnSettings = document.getElementById('btn-settings');
  const btnToggleRules = document.getElementById('btn-toggle-rules');
  const btnUndo = document.getElementById('btn-undo');
  const btnRestart = document.getElementById('btn-restart');
  const btnMode = document.getElementById('btn-mode');
  const btnModeIcon = document.getElementById('btn-mode-icon');
  const labelMode = document.getElementById('label-mode');
  const badgeRemaining = document.getElementById('badge-remaining');
  const btnHint = document.getElementById('btn-hint');
  const badgeHints = document.getElementById('badge-hints');
  const btnElim = document.getElementById('btn-eliminate');
  const badgeElim = document.getElementById('badge-elim');

  // Rule card map for targeted violation feedback
  const ruleEls = {
    region: elRulesCard.querySelector('[data-rule="region"]'),
    line: elRulesCard.querySelector('[data-rule="line"]'),
    adjacent: elRulesCard.querySelector('[data-rule="adjacent"]'),
  };

  // Modals
  const modalLevels = document.getElementById('modal-levels');
  const modalSettings = document.getElementById('modal-settings');
  const modalResult = document.getElementById('modal-result');
  const sizePicker = document.getElementById('size-picker');
  const highestLevelLabel = document.getElementById('highest-level-label');
  const inputLevelJump = document.getElementById('input-level-jump');
  const btnLevelJump = document.getElementById('btn-level-jump');

  const optAutoX = document.getElementById('opt-auto-x');
  const optStrictMode = document.getElementById('opt-strict-mode');
  const optSound = document.getElementById('opt-sound');
  const shapePicker = document.getElementById('shape-picker');
  const inputFacePhoto = document.getElementById('input-face-photo');
  const btnResetFace = document.getElementById('btn-reset-face');
  const btnResetSave = document.getElementById('btn-reset-save');

  const resultIcon = document.getElementById('result-icon');
  const resultTitle = document.getElementById('result-title');
  const resultDesc = document.getElementById('result-desc');
  const resultStats = document.getElementById('result-stats');
  const btnResultPrimary = document.getElementById('btn-result-primary');
  const btnResultSecondary = document.getElementById('btn-result-secondary');

  // Persistent + Runtime State
  let saveData = Storage.load();
  const state = {
    level: saveData.level,
    score: saveData.score,
    customSizeOverride: null,
    puzzle: null,
    grid: new Uint8Array(0),
    lockedMask: new Uint8Array(0),
    autoXMask: new Uint8Array(0),
    regionSizes: new Int16Array(0),
    lives: MAX_LIVES,
    hintsLeft: 2,
    elimLeft: 2,
    directFaceMode: false,
    history: [],
    mistakes: 0,
    elapsedSec: 0,
    finished: false,
    seedSalt: 0,
  };

  // Cached DOM nodes & dirty-check keys
  let cellEls = [];
  let indicatorEls = [];
  let lastLivesKey = '';
  let lastModeIconVersion = -1;
  let lastHeaderKey = '';
  let toastTimer = null;
  let resultModalTimer = null;
  let timerInterval = null;
  let guideRow = -1;
  let guideCol = -1;
  let lastTapIdx = -1;
  let lastTapTime = 0;

  function resetTapState() {
    lastTapIdx = -1;
    lastTapTime = 0;
  }

  // Drag-to-mark-X pointer tracking
  const dragState = {
    active: false,
    pointerId: null,
    moved: false,
    paintAction: 0,
    startIdx: -1,
    visited: new Uint8Array(0),
    snapshotTaken: false,
    boardRect: null,
  };

  function formatTime(totalSec) {
    const mins = (totalSec / 60) | 0;
    const secs = String(totalSec % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  function startTimer() {
    stopTimer();
    elTimerValue.textContent = formatTime(state.elapsedSec);
    timerInterval = setInterval(() => {
      if (state.finished) return;
      state.elapsedSec++;
      elTimerValue.textContent = formatTime(state.elapsedSec);
    }, 1000);
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function showToast(msg, tone = 'normal', durationMs = 2100) {
    elToast.textContent = msg;
    elToast.classList.toggle('is-error', tone === 'error');
    elToast.classList.toggle('is-good', tone === 'good');
    elToast.classList.add('is-visible');

    if (toastTimer) clearTimeout(toastTimer);
    if (durationMs > 0) {
      toastTimer = setTimeout(() => {
        elToast.classList.remove('is-visible');
        toastTimer = null;
      }, durationMs);
    }
  }

  function flashRuleCard(ruleKey) {
    const el = ruleEls[ruleKey];
    if (!el) return;
    el.classList.remove('is-rule-alert');
    requestAnimationFrame(() => {
      el.classList.add('is-rule-alert');
      setTimeout(() => el.classList.remove('is-rule-alert'), 900);
    });
  }

  function applyRulesCollapsedUi() {
    const collapsed = Boolean(saveData.settings.rulesCollapsed);
    elRulesCard.classList.toggle('is-collapsed', collapsed);
    btnToggleRules.textContent = collapsed ? '규칙 ▾' : '규칙 ▴';
    btnToggleRules.setAttribute('aria-expanded', String(!collapsed));
  }

  function applySettingsToModules() {
    Sound.setEnabled(saveData.settings.sound);
    Avatar.setShapeStyle(saveData.settings.shapeStyle || 'character');
    Avatar.setCustomImage(saveData.settings.customFaceImage || null);

    optAutoX.checked = Boolean(saveData.settings.autoX);
    optStrictMode.checked = Boolean(saveData.settings.strictMode);
    optSound.checked = Boolean(saveData.settings.sound);

    const activeShape = Avatar.getShapeStyle();
    const btns = shapePicker.children;
    for (let i = 0; i < btns.length; i++) {
      btns[i].classList.toggle('is-selected', btns[i].dataset.shape === activeShape);
    }
    applyRulesCollapsedUi();
  }

  function persistSave() {
    saveData.level = state.level;
    saveData.score = state.score;
    saveData.highestLevel = Math.max(saveData.highestLevel || 1, state.level);
    Storage.save(saveData);
  }

  function recomputeAutoX() {
    if (!state.puzzle) return;
    if (!saveData.settings.autoX) {
      state.autoXMask.fill(0);
      return;
    }
    Puzzle.fillAutoXMask(state.puzzle.regions, state.grid, CELL_FACE, state.autoXMask);
  }

  function pushHistory() {
    state.history.push({
      grid: state.grid.slice(),
      lockedMask: state.lockedMask.slice(),
    });
    if (state.history.length > 60) state.history.shift();
    btnUndo.disabled = false;
  }

  function clearHoverGuide() {
    if (guideRow === -1 && guideCol === -1) return;
    const n = state.puzzle ? state.puzzle.size : 0;
    if (guideRow >= 0 && guideRow < n) {
      const base = guideRow * n;
      for (let c = 0; c < n; c++) cellEls[base + c].classList.remove('is-guide');
    }
    if (guideCol >= 0 && guideCol < n) {
      for (let r = 0; r < n; r++) cellEls[r * n + guideCol].classList.remove('is-guide');
    }
    guideRow = -1;
    guideCol = -1;
  }

  function setHoverGuide(idx) {
    if (state.finished || !state.puzzle || idx < 0) {
      clearHoverGuide();
      return;
    }
    const n = state.puzzle.size;
    const r = (idx / n) | 0;
    const c = idx - r * n;
    if (r === guideRow && c === guideCol) return;

    clearHoverGuide();
    guideRow = r;
    guideCol = c;
    const base = r * n;
    for (let cc = 0; cc < n; cc++) cellEls[base + cc].classList.add('is-guide');
    for (let rr = 0; rr < n; rr++) cellEls[rr * n + c].classList.add('is-guide');
  }

  function spawnSparkles(idx) {
    const n = state.puzzle.size;
    const r = (idx / n) | 0;
    const c = idx - r * n;
    const xPct = ((c + 0.5) / n) * 100;
    const yPct = ((r + 0.5) / n) * 100;

    const frag = document.createDocumentFragment();
    const dots = [];
    const count = 7;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() * 0.45 - 0.22);
      const dist = 22 + Math.random() * 20;
      const dot = document.createElement('span');
      dot.className = 'sparkle-dot';
      dot.style.setProperty('--sp-x', `${xPct}%`);
      dot.style.setProperty('--sp-y', `${yPct}%`);
      dot.style.setProperty('--sp-dx', `${(Math.cos(angle) * dist).toFixed(1)}px`);
      dot.style.setProperty('--sp-dy', `${(Math.sin(angle) * dist).toFixed(1)}px`);
      dot.style.setProperty('--sp-color', SPARKLE_COLORS[i % SPARKLE_COLORS.length]);
      dots.push(dot);
      frag.appendChild(dot);
    }
    elFxLayer.appendChild(frag);
    setTimeout(() => {
      for (let i = 0; i < dots.length; i++) dots[i].remove();
    }, 560);
  }

  function spawnConfetti() {
    elConfettiLayer.textContent = '';
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 36; i++) {
      const el = document.createElement('span');
      el.className = 'confetti-piece';
      el.style.setProperty('--cf-x', `${(Math.random() * 96 + 2).toFixed(1)}%`);
      el.style.setProperty('--cf-w', `${(7 + Math.random() * 5).toFixed(0)}px`);
      el.style.setProperty('--cf-h', `${(10 + Math.random() * 6).toFixed(0)}px`);
      el.style.setProperty('--cf-color', CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
      el.style.setProperty('--cf-drift', `${((Math.random() - 0.5) * 110).toFixed(0)}px`);
      el.style.setProperty('--cf-rot', `${(320 + Math.random() * 440).toFixed(0)}deg`);
      el.style.setProperty('--cf-dur', `${(1.3 + Math.random() * 0.8).toFixed(2)}s`);
      el.style.setProperty('--cf-delay', `${(Math.random() * 280).toFixed(0)}ms`);
      frag.appendChild(el);
    }
    elConfettiLayer.appendChild(frag);
    setTimeout(() => {
      elConfettiLayer.textContent = '';
    }, 2400);
  }

  function startLevel(levelNum, sizeOverride = null, salt = 0) {
    if (resultModalTimer) {
      clearTimeout(resultModalTimer);
      resultModalTimer = null;
    }
    clearHoverGuide();
    resetTapState();
    elConfettiLayer.textContent = '';
    elFxLayer.textContent = '';

    state.level = Math.max(1, Math.floor(levelNum));
    state.customSizeOverride = sizeOverride;
    state.seedSalt = salt;

    const size = sizeOverride || Puzzle.getBoardSizeForLevel(state.level);
    const totalCells = size * size;
    const seed = state.level * 104729 + size * 7919 + salt * 997 + 1337;

    state.puzzle = Puzzle.generatePuzzle(size, seed);
    state.grid = new Uint8Array(totalCells);
    state.lockedMask = new Uint8Array(totalCells);
    state.autoXMask = new Uint8Array(totalCells);
    state.regionSizes = new Int16Array(size);

    for (let r = 0; r < size; r++) {
      const row = state.puzzle.regions[r];
      for (let c = 0; c < size; c++) {
        state.regionSizes[row[c]]++;
      }
    }

    dragState.visited = new Uint8Array(totalCells);
    state.lives = MAX_LIVES;
    state.hintsLeft = size >= 8 ? 3 : 2;
    state.elimLeft = 2;
    state.history = [];
    state.mistakes = 0;
    state.elapsedSec = 0;
    state.finished = false;

    persistSave();
    buildBoardAndIndicatorsDom();
    renderAll();
    startTimer();
  }

  function buildBoardAndIndicatorsDom() {
    const n = state.puzzle.size;
    const regions = state.puzzle.regions;

    // 1. Build board cells with region-boundary seams & smart outer/inner corner radii
    elBoard.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
    elBoard.style.gridTemplateRows = `repeat(${n}, 1fr)`;
    const gap = n >= 9 ? 3 : n >= 7 ? 4 : 5;
    const outerR = n >= 9 ? 8 : n >= 7 ? 10 : 13;
    const innerR = n >= 9 ? 3 : 4;
    elBoard.style.setProperty('--cell-gap', `${gap}px`);

    const boardFrag = document.createDocumentFragment();
    cellEls = new Array(n * n);

    for (let r = 0; r < n; r++) {
      const row = regions[r];
      const base = r * n;
      for (let c = 0; c < n; c++) {
        const reg = row[c];
        const color = Palette.getRegionColor(reg);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.dataset.idx = String(base + c);
        btn.dataset.rendered = 'empty';
        btn.style.setProperty('--region-bg', color.bg);
        btn.setAttribute('aria-label', `${r + 1}행 ${c + 1}열`);

        const sameT = r > 0 && regions[r - 1][c] === reg;
        const sameB = r + 1 < n && regions[r + 1][c] === reg;
        const sameL = c > 0 && row[c - 1] === reg;
        const sameR = c + 1 < n && row[c + 1] === reg;

        let cls = 'board-cell';
        if (!sameT) cls += ' edge-top';
        if (!sameB) cls += ' edge-bottom';
        if (!sameL) cls += ' edge-left';
        if (!sameR) cls += ' edge-right';
        btn.className = cls;

        btn.style.setProperty('--r-tl', `${!sameT && !sameL ? outerR : innerR}px`);
        btn.style.setProperty('--r-tr', `${!sameT && !sameR ? outerR : innerR}px`);
        btn.style.setProperty('--r-br', `${!sameB && !sameR ? outerR : innerR}px`);
        btn.style.setProperty('--r-bl', `${!sameB && !sameL ? outerR : innerR}px`);

        cellEls[base + c] = btn;
        boardFrag.appendChild(btn);
      }
    }
    elBoard.replaceChildren(boardFrag);

    // 2. Build indicator slots once
    const indFrag = document.createDocumentFragment();
    indicatorEls = new Array(n);
    for (let reg = 0; reg < n; reg++) {
      const slot = document.createElement('div');
      slot.className = 'indicator-slot';
      slot.title = `색상 영역 ${reg + 1}`;
      slot.dataset.state = '';
      indicatorEls[reg] = slot;
      indFrag.appendChild(slot);
    }
    elIndicators.replaceChildren(indFrag);
  }

  function renderCellVisual(idx, avatarVer, faceHtmlCache) {
    const cellEl = cellEls[idx];
    const val = state.grid[idx];
    const isAutoX = val === CELL_EMPTY && state.autoXMask[idx] === 1;

    if (val === CELL_FACE) {
      const renderKey = `f:${avatarVer}`;
      if (cellEl.dataset.rendered !== renderKey) {
        cellEl.innerHTML = faceHtmlCache;
        cellEl.dataset.rendered = renderKey;
      }
    } else if (val === CELL_X || isAutoX) {
      const kind = isAutoX ? 'a' : 'm';
      if (cellEl.dataset.rendered !== kind) {
        cellEl.innerHTML = isAutoX ? AUTO_X_HTML : MANUAL_X_HTML;
        cellEl.dataset.rendered = kind;
      }
    } else if (cellEl.dataset.rendered !== 'empty') {
      cellEl.textContent = '';
      cellEl.dataset.rendered = 'empty';
    }
  }

  function renderHeader() {
    const n = state.puzzle.size;
    const key = `${state.level}:${state.score}:${n}`;
    if (key === lastHeaderKey) return;
    lastHeaderKey = key;
    elLevel.textContent = String(state.level);
    elScore.textContent = String(state.score);
    elBoardSize.textContent = `${n} × ${n}`;
  }

  function renderLives() {
    const strict = saveData.settings.strictMode;
    const key = strict ? `s:${state.lives}` : 'free';
    if (key === lastLivesKey) return;
    lastLivesKey = key;

    if (strict) {
      let html = '';
      for (let i = 0; i < MAX_LIVES; i++) {
        html += `<span class="life-icon${i >= state.lives ? ' is-lost' : ''}">${LIFE_SVG}</span>`;
      }
      elLives.innerHTML = html;
    } else {
      elLives.innerHTML = '<span class="life-icon is-free">자유 모드 ∞</span>';
    }
  }

  function renderIndicators(placedRegionMask, avatarVer) {
    const n = state.puzzle.size;
    let activeIndHtml = null;

    for (let reg = 0; reg < n; reg++) {
      const slot = indicatorEls[reg];
      const isPlaced = (placedRegionMask & (1 << reg)) !== 0;
      const key = `${isPlaced ? 1 : 0}:${avatarVer}`;
      if (slot.dataset.state === key) continue;

      slot.dataset.state = key;
      slot.classList.toggle('is-placed', isPlaced);
      if (isPlaced) {
        if (activeIndHtml === null) activeIndHtml = Avatar.renderFaceMarkup('indicator');
        slot.innerHTML = activeIndHtml;
      } else {
        slot.innerHTML = Avatar.renderSilhouetteMarkup(Palette.getRegionColor(reg).soft);
      }
    }
  }

  function renderBottomControls(remainingFaces, avatarVer) {
    badgeRemaining.textContent = String(remainingFaces);
    if (lastModeIconVersion !== avatarVer) {
      lastModeIconVersion = avatarVer;
      btnModeIcon.innerHTML = Avatar.renderFaceMarkup('button');
    }
    btnMode.classList.toggle('is-active-mode', state.directFaceMode);
    labelMode.textContent = state.directFaceMode ? '얼굴 놓기 ON' : '스마트 탭';

    const noMoves = state.finished || remainingFaces === 0;
    badgeHints.textContent = String(state.hintsLeft);
    btnHint.disabled = state.hintsLeft <= 0 || noMoves;

    badgeElim.textContent = String(state.elimLeft);
    btnElim.disabled = state.elimLeft <= 0 || noMoves;

    btnUndo.disabled = state.history.length === 0 || state.finished;
  }

  function renderAll() {
    const n = state.puzzle.size;
    const total = n * n;
    const avatarVer = Avatar.getVersion();

    renderHeader();
    renderLives();

    let placedFaces = 0;
    let placedRegionMask = 0;
    for (let r = 0; r < n; r++) {
      const row = state.puzzle.regions[r];
      const base = r * n;
      for (let c = 0; c < n; c++) {
        if (state.grid[base + c] === CELL_FACE) {
          placedFaces++;
          placedRegionMask |= 1 << row[c];
        }
      }
    }

    renderIndicators(placedRegionMask, avatarVer);

    const evalRes = Puzzle.evaluateBoard(state.puzzle.regions, state.grid, CELL_FACE);
    const faceHtml = `<span class="cell-face-wrap">${Avatar.renderFaceMarkup('board')}</span>`;
    const hasConflicts = evalRes.conflicts.size > 0;

    for (let idx = 0; idx < total; idx++) {
      if (hasConflicts) {
        const r = (idx / n) | 0;
        const c = idx - r * n;
        cellEls[idx].classList.toggle('is-conflict', evalRes.conflicts.has(`${r},${c}`));
      } else if (cellEls[idx].classList.contains('is-conflict')) {
        cellEls[idx].classList.remove('is-conflict');
      }
      renderCellVisual(idx, avatarVer, faceHtml);
    }

    // Highlight violated rule card(s) in free mode
    if (hasConflicts && !saveData.settings.strictMode) {
      for (let i = 0; i < evalRes.reasons.length; i++) {
        const reason = evalRes.reasons[i];
        if (reason === 'row' || reason === 'col') flashRuleCard('line');
        else if (reason === 'region') flashRuleCard('region');
        else if (reason === 'adjacent') flashRuleCard('adjacent');
      }
    }

    renderBottomControls(Math.max(0, n - placedFaces), avatarVer);

    if (!state.finished && evalRes.isSolved) {
      handleVictory();
    }
  }

  function updateSingleXCell(idx) {
    renderCellVisual(idx, Avatar.getVersion(), '');
    btnUndo.disabled = state.history.length === 0 || state.finished;
  }

  function animateCells(indices, className, durationMs) {
    for (let i = 0; i < indices.length; i++) {
      const el = cellEls[indices[i]];
      if (el) el.classList.remove(className);
    }
    requestAnimationFrame(() => {
      for (let i = 0; i < indices.length; i++) {
        const el = cellEls[indices[i]];
        if (el) el.classList.add(className);
      }
      setTimeout(() => {
        for (let i = 0; i < indices.length; i++) {
          const el = cellEls[indices[i]];
          if (el) el.classList.remove(className);
        }
      }, durationMs);
    });
  }

  function diagnoseViolation(r, c) {
    const n = state.puzzle.size;
    const reg = state.puzzle.regions[r][c];
    for (let rr = 0; rr < n; rr++) {
      const base = rr * n;
      for (let cc = 0; cc < n; cc++) {
        if (rr === r && cc === c) continue;
        if (state.grid[base + cc] !== CELL_FACE) continue;
        if (Math.abs(rr - r) <= 1 && Math.abs(cc - c) <= 1) {
          return { msg: '얼굴끼리 대각선·상하좌우로 인접할 수 없어요!', rule: 'adjacent' };
        }
        if (rr === r) {
          return { msg: '같은 행에는 얼굴을 1개만 놓을 수 있어요!', rule: 'line' };
        }
        if (cc === c) {
          return { msg: '같은 열에는 얼굴을 1개만 놓을 수 있어요!', rule: 'line' };
        }
        if (state.puzzle.regions[rr][cc] === reg) {
          return { msg: '같은 색깔 영역에는 얼굴을 1개만 놓을 수 있어요!', rule: 'region' };
        }
      }
    }
    return { msg: '여기가 아니에요! 다른 논리로 좁혀보세요.', rule: null };
  }

  function attemptPlaceFace(idx, skipHistoryPush = false) {
    const n = state.puzzle.size;
    const r = (idx / n) | 0;
    const c = idx - r * n;
    if (state.grid[idx] === CELL_FACE) return;

    if (saveData.settings.strictMode) {
      if (state.puzzle.solution[r] !== c) {
        Sound.playMistake();
        state.mistakes++;
        state.lives = Math.max(0, state.lives - 1);
        const diagnosis = diagnoseViolation(r, c);
        if (!skipHistoryPush) pushHistory();
        state.grid[idx] = CELL_X;
        renderLives();
        updateSingleXCell(idx);
        animateCells([idx], 'is-wrong-flash', 420);
        if (diagnosis.rule) flashRuleCard(diagnosis.rule);
        showToast(diagnosis.msg, 'error', 2400);

        if (state.lives <= 0) {
          handleGameOver();
        }
        return;
      }

      if (!skipHistoryPush) pushHistory();
      state.grid[idx] = CELL_FACE;
      state.lockedMask[idx] = 1;
      state.score += 10;
      recomputeAutoX();
      persistSave();
      Sound.playPlaceFace();
      spawnSparkles(idx);
      renderAll();
      return;
    }

    if (!skipHistoryPush) pushHistory();
    state.grid[idx] = CELL_FACE;
    recomputeAutoX();
    Sound.playPlaceFace();
    spawnSparkles(idx);
    renderAll();
  }

  function handleCellTap(idx) {
    if (state.finished) return;
    const current = state.grid[idx];

    if (current === CELL_FACE && saveData.settings.strictMode && state.lockedMask[idx] === 1) {
      resetTapState();
      showToast('정답으로 확정된 얼굴이에요!', 'normal', 1500);
      return;
    }

    if (current === CELL_EMPTY && state.autoXMask[idx] === 1) {
      resetTapState();
      if (state.directFaceMode) {
        attemptPlaceFace(idx);
      } else {
        showToast('이미 놓인 얼굴과 겹쳐서 놓을 수 없는 칸이에요.', 'normal', 1700);
      }
      return;
    }

    if (state.directFaceMode) {
      resetTapState();
      if (current === CELL_FACE) {
        pushHistory();
        state.grid[idx] = CELL_EMPTY;
        recomputeAutoX();
        Sound.playClear();
        renderAll();
      } else {
        attemptPlaceFace(idx);
      }
      return;
    }

    // Smart Tap Mode:
    // - Quick double-tap (<= DOUBLE_TAP_MS) on the same cell -> place Face
    // - Single tap on Empty -> mark X
    // - Paused tap on X -> cancel/clear X back to Empty
    const now = performance.now();
    if (idx === lastTapIdx && now - lastTapTime <= DOUBLE_TAP_MS) {
      resetTapState();
      attemptPlaceFace(idx, true);
      return;
    }

    if (current === CELL_EMPTY) {
      pushHistory();
      state.grid[idx] = CELL_X;
      lastTapIdx = idx;
      lastTapTime = now;
      Sound.playMarkX();
      updateSingleXCell(idx);
    } else if (current === CELL_X) {
      pushHistory();
      state.grid[idx] = CELL_EMPTY;
      lastTapIdx = idx;
      lastTapTime = now;
      Sound.playClear();
      updateSingleXCell(idx);
    } else if (current === CELL_FACE) {
      resetTapState();
      pushHistory();
      state.grid[idx] = CELL_EMPTY;
      recomputeAutoX();
      Sound.playClear();
      renderAll();
    }
  }

  function handleRightClick(idx) {
    if (state.finished) return;
    resetTapState();
    const current = state.grid[idx];
    if (current === CELL_FACE && saveData.settings.strictMode && state.lockedMask[idx] === 1) {
      return;
    }
    if (current === CELL_EMPTY && state.autoXMask[idx] === 1) return;

    pushHistory();
    if (current === CELL_X) {
      state.grid[idx] = CELL_EMPTY;
      Sound.playClear();
      updateSingleXCell(idx);
    } else {
      const wasFace = current === CELL_FACE;
      state.grid[idx] = CELL_X;
      Sound.playMarkX();
      if (wasFace) {
        recomputeAutoX();
        renderAll();
      } else {
        updateSingleXCell(idx);
      }
    }
  }

  function useHint() {
    if (state.finished || state.hintsLeft <= 0) return;
    const n = state.puzzle.size;

    if (!saveData.settings.strictMode) {
      for (let r = 0; r < n; r++) {
        const base = r * n;
        const solC = state.puzzle.solution[r];
        for (let c = 0; c < n; c++) {
          const idx = base + c;
          if (state.grid[idx] === CELL_FACE && c !== solC) {
            pushHistory();
            state.grid[idx] = CELL_X;
            state.hintsLeft--;
            recomputeAutoX();
            Sound.playHint();
            renderAll();
            animateCells([idx], 'is-hint-pulse', 1700);
            showToast('자두가 잘못 놓인 얼굴을 X로 고쳐줬어요! 🐾', 'good', 2200);
            return;
          }
        }
      }
    }

    let bestIdx = -1;
    let bestRegionSize = 0x7fffffff;
    for (let r = 0; r < n; r++) {
      const c = state.puzzle.solution[r];
      const idx = r * n + c;
      if (state.grid[idx] !== CELL_FACE) {
        const rSize = state.regionSizes[state.puzzle.regions[r][c]];
        if (rSize < bestRegionSize) {
          bestRegionSize = rSize;
          bestIdx = idx;
        }
      }
    }
    if (bestIdx === -1) return;

    pushHistory();
    state.grid[bestIdx] = CELL_FACE;
    state.lockedMask[bestIdx] = 1;
    state.hintsLeft--;
    recomputeAutoX();
    Sound.playHint();
    spawnSparkles(bestIdx);
    renderAll();
    animateCells([bestIdx], 'is-hint-pulse', 1700);
    showToast('자두가 정답 위치 1개를 찾아줬어요! 🐾', 'good', 2100);
  }

  function useEliminate() {
    if (state.finished || state.elimLeft <= 0) return;
    const n = state.puzzle.size;
    const safeWrongs = [];

    for (let r = 0; r < n; r++) {
      const solC = state.puzzle.solution[r];
      const base = r * n;
      for (let c = 0; c < n; c++) {
        if (c === solC) continue;
        const idx = base + c;
        if (state.grid[idx] === CELL_EMPTY && state.autoXMask[idx] === 0) {
          safeWrongs.push(idx);
        }
      }
    }

    if (safeWrongs.length === 0) {
      showToast('보리가 지울 빈 오답 칸이 더 이상 없어요!', 'normal', 1900);
      return;
    }

    for (let i = safeWrongs.length - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0;
      const tmp = safeWrongs[i];
      safeWrongs[i] = safeWrongs[j];
      safeWrongs[j] = tmp;
    }
    const countToMark = Math.min(safeWrongs.length, Math.max(3, (n / 2) | 0));
    const marked = safeWrongs.slice(0, countToMark);

    pushHistory();
    for (let i = 0; i < countToMark; i++) {
      state.grid[marked[i]] = CELL_X;
      updateSingleXCell(marked[i]);
    }
    state.elimLeft--;
    badgeElim.textContent = String(state.elimLeft);
    btnElim.disabled = state.elimLeft <= 0;
    Sound.playHint();
    animateCells(marked, 'is-hint-pulse', 1700);
    showToast(`보리가 오답 칸 ${countToMark}개를 X로 지워줬어요! 🐾`, 'good', 2100);
  }

  function undo() {
    if (state.history.length === 0 || state.finished) return;
    resetTapState();
    const prev = state.history.pop();
    state.grid = prev.grid;
    state.lockedMask = prev.lockedMask;
    recomputeAutoX();
    Sound.playClear();
    renderAll();
  }

  function handleVictory() {
    state.finished = true;
    stopTimer();
    clearHoverGuide();

    const n = state.puzzle.size;
    const bonus = n * 15 + (state.mistakes === 0 ? 30 : 0);
    state.score += bonus;
    persistSave();
    renderHeader();
    Sound.playWin();

    // Victory wave bounce across all placed faces + confetti shower
    let waveIdx = 0;
    for (let r = 0; r < n; r++) {
      const base = r * n;
      for (let c = 0; c < n; c++) {
        const idx = base + c;
        if (state.grid[idx] === CELL_FACE) {
          cellEls[idx].style.setProperty('--v-delay', `${waveIdx * 55}ms`);
          cellEls[idx].classList.add('is-victory-bounce');
          waveIdx++;
        }
      }
    }
    spawnConfetti();

    resultModalTimer = setTimeout(() => {
      resultModalTimer = null;
      resultIcon.innerHTML = Avatar.renderFaceMarkup('board');
      resultTitle.textContent = `레벨 ${state.level} 클리어!`;
      resultDesc.textContent =
        state.mistakes === 0
          ? '실수 없이 완벽하게 추리했어요!'
          : '모든 얼굴을 정확히 배치했어요.';

      resultStats.innerHTML =
        `<span class="result-stat-pill">보너스 +${bonus}점</span>` +
        `<span class="result-stat-pill">시간 ${formatTime(state.elapsedSec)}</span>`;

      btnResultSecondary.textContent = '다시 플레이';
      btnResultSecondary.classList.remove('hidden');
      btnResultSecondary.onclick = () => {
        closeModal(modalResult);
        startLevel(state.level, state.customSizeOverride, state.seedSalt + 1);
      };

      btnResultPrimary.textContent = '다음 레벨';
      btnResultPrimary.onclick = () => {
        closeModal(modalResult);
        startLevel(state.level + 1, state.customSizeOverride, 0);
      };

      openModal(modalResult);
    }, 680);
  }

  function handleGameOver() {
    state.finished = true;
    stopTimer();
    clearHoverGuide();

    resultModalTimer = setTimeout(() => {
      resultModalTimer = null;
      resultIcon.innerHTML = GAME_OVER_SVG;
      resultTitle.textContent = '목숨을 모두 사용했어요';
      resultDesc.textContent = '목숨을 채우고 이어서 풀거나 처음부터 다시 도전할 수 있어요.';
      resultStats.innerHTML = `<span class="result-stat-pill">레벨 ${state.level} (${state.puzzle.size}×${state.puzzle.size})</span>`;

      btnResultSecondary.textContent = '처음부터 다시';
      btnResultSecondary.classList.remove('hidden');
      btnResultSecondary.onclick = () => {
        closeModal(modalResult);
        startLevel(state.level, state.customSizeOverride, state.seedSalt);
      };

      btnResultPrimary.textContent = '목숨 채우고 이어하기';
      btnResultPrimary.onclick = () => {
        closeModal(modalResult);
        state.lives = MAX_LIVES;
        state.finished = false;
        renderAll();
        startTimer();
        showToast('목숨이 회복되었어요! 계속 풀어보세요.', 'good', 2000);
      };

      openModal(modalResult);
    }, 360);
  }

  function openModal(modal) {
    modal.classList.remove('hidden');
  }

  function closeModal(modal) {
    modal.classList.add('hidden');
  }

  function buildSizePickerModal() {
    const curSize = state.puzzle ? state.puzzle.size : 5;
    sizePicker.innerHTML = SIZE_OPTIONS.map(
      (item) =>
        `<button type="button" class="size-option-btn${curSize === item.size ? ' is-current' : ''}" data-pick-size="${item.size}">` +
        `${item.size} × ${item.size}<small>${item.label}</small></button>`
    ).join('');
    highestLevelLabel.textContent = String(saveData.highestLevel || 1);
    inputLevelJump.value = String(state.level);
  }

  function getCellIdxFromRect(x, y, rect) {
    const relX = x - rect.left;
    const relY = y - rect.top;
    if (relX < 0 || relY < 0 || relX >= rect.width || relY >= rect.height) return -1;
    const n = state.puzzle.size;
    const c = Math.min(n - 1, ((relX / rect.width) * n) | 0);
    const r = Math.min(n - 1, ((relY / rect.height) * n) | 0);
    return r * n + c;
  }

  function applyDragPaint(idx) {
    if (state.finished || idx < 0 || dragState.visited[idx] === 1) return;
    resetTapState();
    dragState.visited[idx] = 1;

    const current = state.grid[idx];
    if (current === CELL_FACE) return;
    if (current === CELL_EMPTY && state.autoXMask[idx] === 1) return;

    if (dragState.paintAction === CELL_X && current === CELL_EMPTY) {
      if (!dragState.snapshotTaken) {
        pushHistory();
        dragState.snapshotTaken = true;
      }
      state.grid[idx] = CELL_X;
      Sound.playMarkX();
      updateSingleXCell(idx);
    } else if (dragState.paintAction === CELL_EMPTY && current === CELL_X) {
      if (!dragState.snapshotTaken) {
        pushHistory();
        dragState.snapshotTaken = true;
      }
      state.grid[idx] = CELL_EMPTY;
      Sound.playClear();
      updateSingleXCell(idx);
    }
  }

  // Board pointer interactions + subtle row/col hover guide
  elBoard.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch' || dragState.active) return;
    const cellEl = e.target.closest('.board-cell');
    if (cellEl) setHoverGuide(Number(cellEl.dataset.idx));
  });

  elBoard.addEventListener('pointerleave', () => {
    if (!dragState.active) clearHoverGuide();
  });

  elBoard.addEventListener('pointerdown', (e) => {
    if (e.button === 2 || state.finished) return;
    const cellEl = e.target.closest('.board-cell');
    if (!cellEl) return;
    const startIdx = Number(cellEl.dataset.idx);

    dragState.active = true;
    dragState.pointerId = e.pointerId;
    dragState.moved = false;
    dragState.startIdx = startIdx;
    dragState.visited.fill(0);
    dragState.snapshotTaken = false;
    dragState.boardRect = elBoard.getBoundingClientRect();
    dragState.paintAction = state.grid[startIdx] === CELL_X ? CELL_EMPTY : CELL_X;
    setHoverGuide(startIdx);

    try {
      elBoard.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  });

  elBoard.addEventListener('pointermove', (e) => {
    if (!dragState.active || e.pointerId !== dragState.pointerId) return;
    const idx = getCellIdxFromRect(e.clientX, e.clientY, dragState.boardRect);
    if (idx === -1) return;
    setHoverGuide(idx);

    if (!dragState.moved && idx !== dragState.startIdx) {
      dragState.moved = true;
      applyDragPaint(dragState.startIdx);
    }
    if (dragState.moved) {
      applyDragPaint(idx);
    }
  });

  function endPointer(e) {
    if (!dragState.active || e.pointerId !== dragState.pointerId) return;
    const wasMoved = dragState.moved;
    const startIdx = dragState.startIdx;
    dragState.active = false;
    dragState.pointerId = null;
    dragState.boardRect = null;
    if (e.pointerType === 'touch') clearHoverGuide();

    if (!wasMoved && startIdx >= 0) {
      handleCellTap(startIdx);
    }
  }

  elBoard.addEventListener('pointerup', endPointer);
  elBoard.addEventListener('pointercancel', endPointer);
  elBoard.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const cellEl = e.target.closest('.board-cell');
    if (cellEl) handleRightClick(Number(cellEl.dataset.idx));
  });

  // Button Events
  btnToggleRules.addEventListener('click', () => {
    saveData.settings.rulesCollapsed = !saveData.settings.rulesCollapsed;
    persistSave();
    applyRulesCollapsedUi();
  });

  btnMode.addEventListener('click', () => {
    state.directFaceMode = !state.directFaceMode;
    resetTapState();
    Sound.playMarkX();
    btnMode.classList.toggle('is-active-mode', state.directFaceMode);
    labelMode.textContent = state.directFaceMode ? '얼굴 놓기 ON' : '스마트 탭';
    showToast(
      state.directFaceMode
        ? '얼굴 놓기 ON · 한 번 탭으로 바로 배치!'
        : '스마트 탭 · 탭: X 토글 · 빠르게 더블탭: 얼굴',
      'normal',
      2200
    );
  });

  btnHint.addEventListener('click', useHint);
  btnElim.addEventListener('click', useEliminate);
  btnUndo.addEventListener('click', undo);

  btnRestart.addEventListener('click', () => {
    startLevel(state.level, state.customSizeOverride, state.seedSalt);
    showToast('현재 보드를 처음 상태로 되돌렸어요.', 'normal', 1700);
  });

  // Modal Events
  btnLevels.addEventListener('click', () => {
    buildSizePickerModal();
    openModal(modalLevels);
  });

  btnSettings.addEventListener('click', () => {
    applySettingsToModules();
    openModal(modalSettings);
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = document.getElementById(btn.dataset.closeModal);
      if (target) closeModal(target);
    });
  });

  [modalLevels, modalSettings].forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
  });

  sizePicker.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pick-size]');
    if (!btn) return;
    const pickedSize = Number(btn.dataset.pickSize);
    closeModal(modalLevels);
    startLevel(state.level, pickedSize, state.seedSalt + 1);
    showToast(`${pickedSize} × ${pickedSize} 보드로 새 퍼즐을 만들었어요!`, 'good', 2000);
  });

  btnLevelJump.addEventListener('click', () => {
    const targetLevel = Math.max(1, Math.min(999, Number(inputLevelJump.value) || 1));
    closeModal(modalLevels);
    startLevel(targetLevel, null, 0);
  });

  document.querySelectorAll('[data-jump-level]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lvl = Number(btn.dataset.jumpLevel);
      closeModal(modalLevels);
      startLevel(lvl, null, 0);
    });
  });

  // Settings Events
  optAutoX.addEventListener('change', () => {
    saveData.settings.autoX = optAutoX.checked;
    recomputeAutoX();
    persistSave();
    renderAll();
  });

  optStrictMode.addEventListener('change', () => {
    saveData.settings.strictMode = optStrictMode.checked;
    if (saveData.settings.strictMode) {
      state.lives = MAX_LIVES;
    }
    persistSave();
    renderAll();
  });

  optSound.addEventListener('change', () => {
    saveData.settings.sound = optSound.checked;
    Sound.setEnabled(optSound.checked);
    persistSave();
  });

  shapePicker.addEventListener('click', (e) => {
    const btn = e.target.closest('.shape-btn');
    if (!btn) return;
    saveData.settings.shapeStyle = btn.dataset.shape;
    saveData.settings.customFaceImage = null;
    applySettingsToModules();
    persistSave();
    renderAll();
  });

  inputFacePhoto.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const dim = 192;
        canvas.width = dim;
        canvas.height = dim;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, dim, dim);
        saveData.settings.customFaceImage = canvas.toDataURL('image/jpeg', 0.86);
        applySettingsToModules();
        persistSave();
        renderAll();
        showToast('얼굴 사진이 적용되었어요!', 'good', 2000);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
    inputFacePhoto.value = '';
  });

  btnResetFace.addEventListener('click', () => {
    saveData.settings.customFaceImage = null;
    saveData.settings.shapeStyle = 'character';
    applySettingsToModules();
    persistSave();
    renderAll();
    showToast('기본 캐릭터 얼굴로 복원했어요.', 'normal', 1800);
  });

  btnResetSave.addEventListener('click', () => {
    saveData = Storage.reset();
    state.score = 0;
    applySettingsToModules();
    closeModal(modalSettings);
    startLevel(1, null, 0);
    showToast('저장 기록을 초기화했어요.', 'normal', 1900);
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
    } else if (e.key === 'Escape') {
      closeModal(modalLevels);
      closeModal(modalSettings);
    }
  });

  // Boot
  applySettingsToModules();
  startLevel(state.level, null, 0);

  // Register offline Service Worker when served over HTTPS / localhost (PWA install support on Galaxy)
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
})(window);
