# IPPON! — The Perfect Men Challenge

A single-player retro arcade reaction game for the **RMIT Shinsei Kendo Club** booth at Experience Day 2026.

> **FIND YOUR OPENING.** One strike. One opportunity. Can you score an IPPON?

You face an opponent in kamae. They shift, press and feint. When they **lift their shinai**, their Men is open. Strike with **SPACE** or a **click** as fast as you can.

## Running it

There are two ways to play. Both run the same game from the `web/` folder.

- **Windows app:** install IPPON! with the Windows installer (see [Windows app](#windows-app)). It opens fullscreen, works offline and needs no browser.
- **Browser:** open `web/index.html` in Chrome, either by double-clicking it or dragging it into a Chrome window. No install, no server, no internet.

The scripts are plain `<script>` files rather than ES modules on purpose, because Chrome blocks modules on `file://`.

## Controls

| Input | Action |
|---|---|
| `SPACE` / click / tap | Start, strike, play again |
| `M` or the speaker icon | Mute / unmute (remembered) |
| `F` or the corner icon | Fullscreen on or off (in the Windows app: the app window) |
| `C` | Toggle the CRT scanline effect |
| `Esc` | Result screen → back to title |
| Letters, `Backspace`, `Enter` | Enter your name for the Hall of Fame |
| `Ctrl` + `Shift` + `Backspace` | **Admin:** clear the Hall of Fame (asks to confirm) |
| `Alt` + `F4` | Quit the Windows app |

## Booth checklist

1. Copy the whole `web` folder to the club laptop. All files need to stay together. (Or install the Windows app and skip steps 2 and 3.)
2. Open `web/index.html` in Chrome, then click once (browsers need a click before sound will play).
3. Press `F` for fullscreen. On a 1920×1080 screen every game pixel is exactly 6×6.
4. Before visitors arrive, press `Ctrl+Shift+Backspace` to clear the test scores.
5. Leave it running. After 30 seconds without input the result screen returns to the title screen. The title screen cycles through the title, how-to-play, Hall of Fame and 166 ms challenge panels to attract players.
6. Turn off laptop sleep and screen-saver for the day.

The Hall of Fame (top 5 reaction times) is stored in `localStorage` on that laptop only. Chrome, another browser, a private window and the Windows app each keep their own Hall of Fame, and each starts empty.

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

**Anti-guessing:** a strike under 100 ms after the opening counts as premature. That is faster than a human can react to something they see, so it can only be a lucky guess (athletics uses the same rule for false starts). You can change this with `anticipationMs` in `web/js/config.js`, and `0` turns it off.

## The 166 ms challenge

166 ms was the best time at Experience Day 2026, set by LIN. Every copy of the game shows it on its own title-screen panel, whatever that copy's Hall of Fame holds. A player who beats or ties it sees a callout on the result screen. The record lives in `record` in `web/js/config.js`.

## Tuning

Everything balance-related is in **`web/js/config.js`**: tier thresholds, points, titles, round timing, number of feints, idle timeout, Hall of Fame size and the club text. Edit the file, save it and refresh the browser.

Add `?debug` to the URL (`web/index.html?debug`) to show the state, the countdown to the opening, the planned feints and the exact reaction time.

## Windows app

The Windows app is the same `web/` game inside a small window made with [Tauri](https://tauri.app). Tauri uses WebView2, the Chrome engine already built into Windows 10 and 11, so the game looks and times exactly as it does in Chrome.

### Getting the installer

GitHub builds the installer for you on a Windows machine, so you don't need Rust or anything else installed:

1. Push a change to `web/` or `src-tauri/`, or a version tag such as `v2.0.0`. You can also start it by hand: **Actions → Windows installer → Run workflow**.
2. When the run finishes, download **IPPON-windows-installer** from the run's **Artifacts** section and unzip it.
3. Run `IPPON_<version>_x64-setup.exe`. It installs for the current user only, so it doesn't need an administrator.

The installer isn't code-signed yet, so Windows SmartScreen will warn "Windows protected your PC" the first time. Click **More info → Run anyway**. Tell members to expect this.

### Building it yourself

You need [Node.js](https://nodejs.org) and [Rust](https://rustup.rs). Then:

```bash
npm install
npm run app            # run the app in a window, for testing
npm run build:windows  # build the installer (on Windows)
```

The installer lands in `src-tauri/target/release/bundle/nsis/`.

### Things that must not change

- **`identifier` in `src-tauri/tauri.conf.json` (`club.shinsei.ippon`).** Windows keeps the app's Hall of Fame in a folder named after it. Change it and every member's scores disappear.
- **`storageKeys` in `web/js/config.js`.** Same reason.

To release a new version, raise `version` in `src-tauri/Cargo.toml` and push a tag to match, for example `v2.0.1`.

## Project layout

```
web/                  the game: every platform runs these files
  index.html          page shell + script tags
  img/                the official club logo
  css/style.css       cabinet framing, pixel-perfect scaling, CRT scanlines
  js/config.js        all tunable numbers and text
  js/font.js          5x7 bitmap pixel font (no web fonts)
  js/gfx.js           dithered dojo background, posable kendoka, lanterns, medals, flags
  js/audio.js         synthesised taiko, shinai impact, fanfare, koto title music (no audio files)
  js/storage.js       Hall of Fame + settings in localStorage (fails safely)
  js/game.js          state machine, choreography, input timing, screens
src-tauri/            the Windows app: window settings, icons, installer
.github/workflows/    builds the Windows installer
package.json          the Tauri build tool
```

Apart from the club logo, all graphics and sound are generated in code, so there are no other image or audio assets to manage or license. The official logo is shown as is, never redrawn. It sits in the corner of the title screen, and also in the spare space beside or above the game screen. When the screen fills the whole window, as on a 16:9 monitor in fullscreen, there is no spare space, so only the title-screen logo shows.
