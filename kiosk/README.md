# LEGO Island kiosk

A standalone page for exhibitions: visitors pick a short scenario, read a splash screen that explains it, play, and
get an outro screen before the page returns to the start. Every visit is a fresh page load, so nothing carries over
from one visitor to the next and nothing is saved.

It needs a game build from the isle-portable `kiosk` branch, which adds the kiosk extension. The main site is not
involved: the kiosk has its own Vite config, output folder and deploy script, and only files under `/kiosk/` are
uploaded.

## Scenarios

| id | What happens | Time limit |
| --- | --- | --- |
| `jetski-build-race` | Build the jet ski, then race it (1 lap). After 90 s of building, the remaining pieces are placed for the visitor. | 300 s |
| `jetski-race` | Race a ready-made jet ski (1 lap). | 180 s |
| `pizza-brickster` | Pepper takes Papa Brickolini's pizza to the jail; ends with the Brickster's escape. The helicopter counts as built. | 240 s |
| `ambulance` | The doctor's mission: pick up the patients at the police station and the pizzeria, then drive back to the hospital. Each pickup finishes on its own a few seconds after the paramedics arrive. | 360 s |
| `tow-truck` | Nubby's mission: find the broken-down race car, hook it up and tow it back to the garage. | 240 s |
| `free-roam` | Starts like dropping Pepper on the pizzeria on the Information Center map: her scene with Infoman plays and she arrives at the pizzeria. From there she can go anywhere, including the buildings, races and vehicles, until the time runs out. | 180 s |

A session ends when the scenario is finished, the time limit runs out, or nobody has touched the controls for 60 s
(a "Still there?" warning appears 10 s before). The time limit stops counting once the ending scene starts. Info
buttons, the registration book, Escape, saving and the menus are disabled. The visitor counts as registered, so the
Information Center lets them leave again. Getting on and off vehicles is disabled too,
except in `free-roam`. Background scenes that the game starts by itself are held back until play begins and during the
ending scene, so they don't talk over the scenario.

## Using it

- `https://isle.pizza/kiosk/` (dev: `https://dev.isle.pizza/kiosk/index.html`) shows all scenarios. There is nothing to
  configure: the only setting is the Original/Modern graphics switch at the bottom of the start screen, which matches
  the Classic and Modern presets on the main site's Configure page and is remembered by the browser.
- Mouse, touch, Enter/Space, arrow keys and a gamepad (A or Start, d-pad, B to go back) all work on the kiosk screens.
- On touchscreens the game uses the on-screen joystick (touch anywhere and slide). The splash screen shows touch
  instructions instead of keys, and a short hint appears when the driving or walking starts.
- Every outro screen ends with a QR code and a note that the whole game is free to play at isle.pizza.
- The game reads its settings from `kiosk.ini` in the browser's private storage for isle.pizza, so the main site's own
  settings are never used or changed.

## Running it on a kiosk machine

- Chrome or Edge in kiosk mode, for example
  `chrome --kiosk --autoplay-policy=no-user-gesture-required "https://isle.pizza/kiosk/"`.
  The autoplay flag keeps audio from waiting for a user gesture.
- The build scenario needs a mouse or touchscreen for dragging pieces. Driving works with arrow keys, a gamepad or touch.
- The page streams the game from isle.pizza. Without a reliable connection, use the native build instead (below).

## Native

The same scenarios run in the native build of the `kiosk` branch:

```
isle --scenario jetski-race [--time-limit 180] [--idle-timeout 60] [--laps 1] [--build-time 90]
isle --list-scenarios
```

The game exits when the scenario ends, so a launcher script can show its own screens and start it again.

## Adding a scenario

1. In isle-portable, add a step function and a `Scenario` entry under `extensions/src/kiosk/` (see `towtrack.cpp` for a
   small one) and list it in `extensions/src/kiosk/scenarios.cpp`. The step function sets the game up from the
   Information Center, calls `Playing(phase)` whenever the visitor's goal changes, `BeginFinale(phase)` when the ending
   scene starts and `End("completed", result)` when it is over. A scenario without a goal (like `freeroam.cpp`) just
   calls `Playing` and lets the time limit end it; set `allowsExits` if visitors may get on and off vehicles.
2. Here, add an entry with the same `id` to `kiosk/src/scenarios.js`: card text, brick colour, picture, intro,
   controls (with `touch` labels for touchscreens), the phases in which touchscreens get a short "slide to move" hint
   (`touchHintPhases`), a label for each phase and the outro for its result, or `timeUp` for one shown when the time
   runs out. Pictures go in `kiosk/src/images/`.

## Building and deploying

1. Build the web game on the isle-portable `kiosk` branch and copy `isle.js` and `isle.wasm` into `kiosk/public/`
   (gitignored).
2. `npm run kiosk:dev` serves the page at `http://localhost:5174/kiosk/` with the game data from `LEGO/`.
3. `npm run kiosk:build` writes `dist-kiosk/kiosk/` with hashed game files, and points the game's language lookup at
   `kiosk.ini`.
4. `npm run kiosk:deploy -- dev` (or `production`) builds and uploads `dist-kiosk/kiosk/` to R2 under `kiosk/`. Purge the
   Cloudflare cache afterwards.
