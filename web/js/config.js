/*
 * IPPON! — The Perfect Men Challenge
 * ----------------------------------
 * All the numbers you might want to tune on Experience Day live here.
 * Edit, save, refresh the browser. No build step.
 */
window.IPPON = window.IPPON || {};

IPPON.CONFIG = {
  // Native pixel resolution of the arcade screen. 320x180 is 16:9 and scales
  // to exactly 1920x1080 at 6x, so pixels stay perfectly square in fullscreen.
  width: 320,
  height: 180,

  // ---- Scoring ------------------------------------------------------------
  // Reaction time = time between the opening appearing on screen and the
  // player's strike. These are arcade thresholds, not real Kendo judging.
  // `flags` = how many of the three referees raise the player's (white) flag.
  tiers: [
    { max: 150, key: 'perfect',   label: 'PERFECT MEN',   points: 100, medal: 'gold',   flags: 3, banner: 'IPPON!' },
    { max: 250, key: 'excellent', label: 'EXCELLENT MEN', points: 80,  medal: 'silver', flags: 3, banner: 'IPPON!' },
    { max: 400, key: 'good',      label: 'GOOD MEN',      points: 60,  medal: 'bronze', flags: 2, banner: 'IPPON!' },
    { max: 600, key: 'late',      label: 'LATE MEN',      points: 30,  medal: null,     flags: 1, banner: 'LATE...' },
  ],
  early:   { key: 'early',   label: 'PREMATURE STRIKE', points: 0, banner: 'TOO EARLY!', sub: 'YOUR OPPONENT COUNTERED' },
  tooLate: { key: 'toolate', label: 'TOO LATE',         points: 0, banner: 'TOO LATE!',  sub: 'THE OPENING CLOSED' },

  // A strike faster than this after the opening can only be a lucky guess
  // (athletics uses 100 ms for false starts). It counts as premature.
  // Set to 0 to disable.
  anticipationMs: 100,

  // Achievement titles, checked top to bottom against the points scored.
  titles: [
    { min: 100, name: 'IPPON MASTER' },
    { min: 81,  name: 'ELITE' },
    { min: 61,  name: 'SENPAI' },
    { min: 31,  name: 'KENSHI' },
    { min: 0,   name: 'BEGINNER' },
  ],

  // ---- Round timing (milliseconds) ---------------------------------------
  round: {
    readyMs: 1100,        // "READY" banner
    countStepMs: 700,     // each of 3, 2, 1
    hajimeMs: 600,        // "HAJIME!" (begin)
    openMinMs: 2200,      // earliest the opening can appear after HAJIME
    openMaxMs: 7000,      // latest the opening can appear after HAJIME
    maxFeints: 3,         // fake movements before the real opening
    feintGapMs: 900,      // min spacing between feints / before the opening
  },

  // ---- Booth behaviour ----------------------------------------------------
  idleTimeoutMs: 30000,   // back to the title screen after this much inactivity
  idleWarningMs: 5000,    // show a countdown for the last N ms
  resultLockMs: 1000,     // ignore input briefly on the result screen (anti-mash)
  hallOfFameSize: 5,
  attractPanelMs: 7000,   // how long each of the 4 title-screen panels stays up

  // ---- The record to beat ----------------------------------------------------
  // The best time from the club booth at Experience Day 2026. It ships with the
  // game, so every copy shows it, whatever that copy's own Hall of Fame holds.
  // `name` is the 3-letter Hall of Fame name, or null if not known.
  record: {
    event: 'EXPERIENCE DAY 2026',
    name: 'LIN',
    ms: 166,
  },

  club: {
    name: 'RMIT SHINSEI KENDO CLUB',
    plaque: 'SHINSEI',
    invite: 'ENJOYED IT? TRY THE REAL THING - JOIN RMIT SHINSEI KENDO CLUB!',
  },

  storageKeys: {
    hallOfFame: 'ippon.hallOfFame.v1',
    muted: 'ippon.muted',
    crt: 'ippon.crt',
  },
};
