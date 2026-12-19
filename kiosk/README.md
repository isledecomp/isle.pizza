# LEGO Island kiosk

A standalone page for exhibitions: visitors pick a short, bounded scenario, read a splash screen that explains it,
play, and get an outro screen before the page returns to the start. Every visit is a fresh page load, so no state
carries over from one visitor to the next and nothing is saved.

It needs a game build from the isle-portable `kiosk` branch, which adds the kiosk extension. The main site is not
involved: the kiosk has its own Vite config, its own output folder and its own deploy script, and only files under
`/kiosk/` are uploaded.

## Scenarios

| id | What happens | Time limit |
| --- | --- | --- |
| `jetski-build-race` | Build the jet ski, then race it (1 lap). After 90 s of building, the remaining pieces are placed for the visitor. | 300 s |
| `jetski-race` | Race a ready-made jet ski (1 lap). | 180 s |
| `pizza-brickster` | Pepper takes Papa Brickolini's pizza to the jail; ends with the Brickster's escape. The helicopter counts as built. | 240 s |

A session ends when the scenario is finished, the time limit runs out, or nobody has touched the controls for 60 s
(a "Still there?" warning appears 10 s before). Leaving buttons (info, exit, the hands on the handlebars) are disabled,
and so are Escape, saving and the menus.

## URLs

- Pick from all scenarios: `https://isle.pizza/kiosk/` (dev: `https://dev.isle.pizza/kiosk/index.html`)
- One scenario: `?scenario=jetski-race`
- Dedicated station for one scenario (the outro returns to that scenario's intro instead of the list):
  `?scenario=jetski-race&station=1`

Optional overrides, kept when the page returns to the start:

| Parameter | Meaning |
| --- | --- |
| `time` | Time limit in seconds (0 = none) |
| `idle` | Idle timeout in seconds (0 = none) |
| `laps` | Laps in the race scenarios |
| `build` | Seconds of building before pieces are placed automatically (0 = never) |

The intro, outro and list can also be driven with Enter/Space or a gamepad (A or Start), and the list with the arrow
keys or the d-pad.

## Running it on a kiosk machine

- Chrome or Edge in kiosk mode, for example
  `chrome --kiosk --autoplay-policy=no-user-gesture-required "https://isle.pizza/kiosk/?scenario=jetski-race&station=1"`.
  The autoplay flag keeps audio from waiting for a user gesture.
- The build scenario needs a mouse or touchscreen for dragging pieces. Racing works with arrow keys, a gamepad or touch.
- The page streams the game from isle.pizza. Without a reliable connection, use the native build instead (below).

## Native

The same scenarios run in the native build of the `kiosk` branch:

```
isle --scenario jetski-race [--time-limit 180] [--idle-timeout 60] [--laps 1] [--build-time 90]
isle --list-scenarios
```

The game exits when the scenario ends, so a launcher script can show its own screens and start it again.

## Building and deploying

1. Build the web game on the isle-portable `kiosk` branch and copy `isle.js` and `isle.wasm` into `kiosk/public/`
   (gitignored).
2. `npm run kiosk:dev` serves the page at `http://localhost:5174/kiosk/` with the game data from `LEGO/`.
3. `npm run kiosk:build` writes `dist-kiosk/kiosk/` with hashed game files.
4. `npm run kiosk:deploy -- dev` (or `production`) builds and uploads `dist-kiosk/kiosk/` to R2 under `kiosk/`. Purge the
   Cloudflare cache afterwards.
