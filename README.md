# IPPON! — The Perfect Men Challenge

A single-player retro arcade reaction game for the **RMIT Shinsei Kendo Club** booth at Experience Day 2026.

> **FIND YOUR OPENING.** One strike. One opportunity. Can you score an IPPON?

You face an opponent in kamae. They shift, press and feint. When they **lift their shinai**, their Men is open. Strike with **SPACE** or a **click** as fast as you can.

## Running it

No install, no server, no internet. Open `index.html` in Chrome, either by double-clicking it or dragging it into a Chrome window.

The scripts are plain `<script>` files rather than ES modules on purpose, because Chrome blocks modules on `file://`.

## Controls

| Input | Action |
|---|---|
| `SPACE` / click / tap | Start, strike, play again |
| `M` or the speaker icon | Mute / unmute (remembered) |
| `F` or the corner icon | Fullscreen |
| `C` | Toggle the CRT scanline effect |
| `Esc` | Result screen → back to title |
| Letters, `Backspace`, `Enter` | Enter your name for the Hall of Fame |
| `Ctrl` + `Shift` + `Backspace` | **Admin:** clear the Hall of Fame (asks to confirm) |

## Booth checklist

1. Copy the whole folder to the club laptop. All files need to stay together.
2. Open `index.html` in Chrome, then click once (browsers need a click before sound will play).
3. Press `F` for fullscreen. On a 1920×1080 screen every game pixel is exactly 6×6.
4. Before visitors arrive, press `Ctrl+Shift+Backspace` to clear the test scores.
5. Leave it running. After 30 seconds without input the result screen returns to the title screen. The title screen cycles through the title, how-to-play and Hall of Fame panels to attract players.
6. Turn off laptop sleep and screen-saver for the day.

The Hall of Fame (top 5 reaction times) is stored in the browser's `localStorage` on that laptop only. If you open the game in another browser or a private window, that copy starts with an empty Hall of Fame.

## How a round works

1. **Ready**: "READY", then a taiko countdown 3‑2‑1, then **HAJIME!**
2. **Wait**: The opponent makes 0–3 random feints (pressing in, tapping your shinai, dipping toward kote, a fake stamp). The real opening comes at a random time between 2.2 and 7 s after HAJIME.
3. **Strike**: The opening is the opponent raising their shinai, marked by a gold target lock and a `!`. Your reaction time is measured from the first frame that shows it.
4. **Result**: Three referee flags judge the strike. 3 or 2 white flags mean IPPON; 1 flag means a late Men that doesn't count. If you strike early or late, the opponent counters and scores with red flags.

| Reaction | Result | Points | Medal | Flags |
|---|---|---|---|---|
| 0–150 ms | Perfect Men | 100 | Gold | 3 |
| 151–250 ms | Excellent Men | 80 | Silver | 3 |
| 251–400 ms | Good Men | 60 | Bronze | 2 |
| 401–600 ms | Late Men | 30 | — | 1 |
| Before the opening | Premature strike | 0 | — | opponent |
| After 600 ms | Too late | 0 | — | opponent |

These are arcade thresholds, not real Kendo judging standards.

**Anti-guessing:** a strike under 100 ms after the opening counts as premature. That is faster than a human can react to something they see, so it can only be a lucky guess (athletics uses the same rule for false starts). You can change this with `anticipationMs` in `js/config.js`, and `0` turns it off.

## Tuning

Everything balance-related is in **`js/config.js`**: tier thresholds, points, titles, round timing, number of feints, idle timeout, Hall of Fame size and the club text. Edit the file, save it and refresh the browser.

Add `?debug` to the URL (`index.html?debug`) to show the state, the countdown to the opening, the planned feints and the exact reaction time.

## Project layout

```
index.html        page shell + script tags
css/style.css     cabinet framing, pixel-perfect scaling, CRT scanlines
js/config.js      all tunable numbers and text
js/font.js        5x7 bitmap pixel font (no web fonts)
js/gfx.js         dithered dojo background, posable kendoka, lanterns, medals, flags
js/audio.js       synthesised taiko, shinai impact, fanfare, koto title music (no audio files)
js/storage.js     Hall of Fame + settings in localStorage (fails safely)
js/game.js        state machine, choreography, input timing, screens
```

All graphics and sound are generated in code, so there are no image or audio assets to manage or license.
