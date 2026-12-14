/**
 * Persistent game progress & user preferences in localStorage.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'hyuksudoku_save_v2';
  const LEGACY_KEY = 'hyuksudoku_save_v1';

  const DEFAULT_SAVE = {
    level: 1,
    score: 0,
    highestLevel: 1,
    settings: {
      autoX: true,
      strictMode: true,
      sound: true,
      rulesCollapsed: false,
      shapeStyle: 'character',
      customFaceImage: null,
    },
  };

  function normalizeSave(parsed, forceCharacter = false) {
    return {
      level: Number.isInteger(parsed.level) && parsed.level >= 1 ? parsed.level : 1,
      score: Number.isFinite(parsed.score) && parsed.score >= 0 ? parsed.score : 0,
      highestLevel:
        Number.isInteger(parsed.highestLevel) && parsed.highestLevel >= 1
          ? parsed.highestLevel
          : 1,
      settings: {
        ...DEFAULT_SAVE.settings,
        ...(parsed.settings || {}),
        ...(forceCharacter ? { shapeStyle: 'character' } : null),
      },
    };
  }

  function load() {
    try {
      const raw = root.localStorage.getItem(STORAGE_KEY);
      if (raw) return normalizeSave(JSON.parse(raw), false);

      const legacyRaw = root.localStorage.getItem(LEGACY_KEY);
      if (legacyRaw) return normalizeSave(JSON.parse(legacyRaw), true);
    } catch {
      // Fallback to default save on storage/parse error
    }
    return {
      ...DEFAULT_SAVE,
      settings: { ...DEFAULT_SAVE.settings },
    };
  }

  function save(data) {
    try {
      root.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }

  function reset() {
    try {
      root.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    return {
      ...DEFAULT_SAVE,
      settings: { ...DEFAULT_SAVE.settings },
    };
  }

  root.HyukStorage = {
    DEFAULT_SAVE,
    load,
    save,
    reset,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
