/*
 * Hall of Fame + settings, kept in the browser's localStorage on the booth
 * laptop. Every access is wrapped in try/catch: if storage is blocked (private
 * window, locked-down machine) the game keeps working with an in-memory list.
 */
(function () {
  'use strict';

  const CFG = IPPON.CONFIG;
  const KEYS = CFG.storageKeys;
  let memory = [];

  function read(key, fallback) {
    try { const v = localStorage.getItem(key); return v == null ? fallback : JSON.parse(v); }
    catch (e) { return fallback; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage unavailable */ }
  }

  function valid(e) {
    return e && typeof e.ms === 'number' && isFinite(e.ms) && e.ms >= 0 && typeof e.name === 'string';
  }

  const Store = {
    load() {
      const list = read(KEYS.hallOfFame, null);
      if (Array.isArray(list)) memory = list.filter(valid);
      memory.sort((a, b) => a.ms - b.ms || a.at - b.at);
      memory = memory.slice(0, CFG.hallOfFameSize);
      return memory.slice();
    },
    list() { return memory.slice(); },
    best() { return memory.length ? memory[0] : null; },
    // Which rank (0-based) would this time take? -1 if it doesn't qualify.
    rankFor(ms) {
      let i = 0;
      while (i < memory.length && memory[i].ms <= ms) i++;
      return i < CFG.hallOfFameSize ? i : -1;
    },
    insert(entry) {
      const rank = Store.rankFor(entry.ms);
      if (rank < 0) return -1;
      memory.splice(rank, 0, entry);
      memory = memory.slice(0, CFG.hallOfFameSize);
      write(KEYS.hallOfFame, memory);
      return rank;
    },
    rename(entry, name) {
      entry.name = name;
      write(KEYS.hallOfFame, memory);
    },
    clear() { memory = []; write(KEYS.hallOfFame, memory); },
    getSetting(key, fallback) { return read(KEYS[key], fallback); },
    setSetting(key, value) { write(KEYS[key], value); },
  };

  IPPON.Store = Store;
})();
