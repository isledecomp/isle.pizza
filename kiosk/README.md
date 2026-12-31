# LEGO Island kiosk

Visitors pick an adventure, read the controls while the game loads, then press Start. The instructions stay on
screen until the game takes over. The result stays up for 25 seconds before the chooser returns, or 8 seconds when
the visitor has walked away. Each visit loads a fresh game. The browser remembers the graphics choice across visits.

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
| `tow-truck` | Nubby's mission: drive to the racetrack, where the mechanics hook up the stuck race car, then tow it back to the garage. | 240 s |
| `free-roam` | Starts like dropping Pepper on the pizzeria on the Information Center map: his scene with the Infomaniac plays and he arrives at the pizzeria. From there he can go anywhere, including the buildings, races and vehicles, until the time runs out. | 180 s |

A session ends when the scenario is finished, the time limit runs out, or nobody has touched the controls for 60 s
(a "Still there?" warning appears 10 s before). The time limit stops counting once the ending scene starts. Info
buttons, the registration book, Escape, saving and the menus are disabled. The visitor counts as registered, so the
Information Center lets them leave again. Getting on and off vehicles is disabled too,
except in `free-roam`. Background scenes that the game starts by itself are held back until play begins and during the
ending scene, so they don't talk over the scenario. The game stays silent while the page covers it. Once the
loading screen is gone it holds still for a moment, then the scenario's scenes, voices and music begin.

## Using it

- `https://isle.pizza/kiosk/` (dev: `https://dev.isle.pizza/kiosk/index.html`) shows all scenarios. The only
  setting is the Original/Modern graphics switch. It sits below the cards or beside the heading on short
  landscape screens. The presets match Classic and Modern on the main site.
- Tap or click anywhere on a card. Each page has up to six cards in two columns in portrait or narrow windows
  and three in wider landscape windows. Small screens show pictures, titles and times. On short phones the
  picture can sit beside the title. If you see “Scroll for more”, scroll down for the remaining choices.
- Start can be pressed while the game is still loading. It then begins as soon as it is ready. If the browser is still
  holding back the sound at that moment, Start comes back for one more press. Very short windows leave out the picture
  to keep the story, controls and buttons in view.
- The instructions follow what the visitor used last: touch, keyboard and mouse, or a gamepad.
- The All games button in the corner leaves a running game. It asks first, and the question goes away after 8 seconds.
  Escape on a keyboard and Start or Back on a gamepad open the same question. The game keeps running behind it.
- Use the arrow keys to move between cards. Left and right wrap across pages. In Graphics, arrows change the
  preset. Enter or Space activates the focused button. With no button focused, either key opens the highlighted
  card, starts a ready game or plays again. On a gamepad use the d-pad or left stick, A or Start to choose, and B to go back.
- On touchscreens the intro shows gestures. Slide up on the game and hold to move. A seven-second reminder
  appears on the first matching phase. The goal and clock use the space above the picture when available.
  A triangle marks the last 15 seconds. The clock and reminder clear for ending scenes.
- Play again opens the same intro, and Try next opens the one after it where there is room for the button. All games
  returns to the chooser. The result shows isle.pizza with a QR code where it fits. A load failure caught by the page
  shows an eight-second return countdown.
- The game reads its settings from `kiosk.ini` in the browser's private storage for isle.pizza, so the main site's own
  settings are never used or changed. If the browser refuses private storage (some private or locked-down profiles),
  the Graphics switch is hidden and the game runs with its original settings.
- The page looks after itself. A chosen intro that nobody touches for a minute returns to the chooser. If the game
  stops responding (a download with no progress for two minutes or over five minutes in total, no ending 20 seconds
  after the clock or an idle countdown runs out, a setup that takes over 90 seconds, an ending scene longer than two
  minutes) the page stops the game, shows its error screen and reloads. If the page's own files fail to load,
  `index.html` reloads after a few seconds. If they are only slow, it waits 30 seconds and a little longer on each
  try.
- Each finished visit, each visit left with All games (`left`), each failure and each intro left untouched
  (`walkedAway`) is noted in the browser's local
  storage under `kiosk-log` (the last 100, with time, scenario, how it ended, the phase, time on the page and time
  played). To read it, open the browser console on
  the kiosk page and run `JSON.parse(localStorage['kiosk-log'])`.

## Running it on a kiosk machine

- Chrome or Edge in kiosk mode, for example
  `chrome --kiosk --autoplay-policy=no-user-gesture-required "https://isle.pizza/kiosk/"`.
  The autoplay flag keeps audio from waiting for a user gesture.
- The build scenario needs a mouse or touchscreen for dragging pieces. Driving works with arrow keys, a gamepad or touch.
- To run without an internet connection, open `https://isle.pizza/kiosk/?offline` once on the kiosk machine. That
  browser then saves the whole game, about 1.6 GB for both graphics settings, the current setting first, and keeps it
  for good. An icon in the bottom-right corner of the start screen shows the progress as a ring around a download arrow,
  then turns into a green check for as long as offline play is on. A yellow "!" means the browser doesn't have enough
  space, and a crossed-out arrow means it can't save the game at all. Saving only runs while the start screen is
  showing, picks up where it stopped after a reload, and needs Chrome or Edge with a normal browser profile (incognito
  and guest windows have too little storage, and Safari can delete a site's saved data after about a week without a
  visit). After that the kiosk runs without a connection. When it is online, the page updates itself, and once a day it
  checks for game files that changed on the server and saves them again. `?offline=0` turns it off again and removes the
  saved copy. Without `?offline` the page streams the game and saves nothing.
- Have the machine reopen the kiosk URL if the browser exits or shows its own error page (for example a launcher or
  scheduled task that restarts the browser). The page recovers from game problems by itself, but not from the browser
  failing to load the page at all.
- Before opening, try the setup the way visitors will: a visitor who walks away at the intro, mid-game and on the
  result screen; a full timeout; Play again; the network dropping during a game; the screen sleeping and waking. Then
  check `kiosk-log` for anything unexpected.

## Native

The same scenarios run in the native build of the `kiosk` branch:

```
isle --scenario jetski-race [--time-limit 180] [--idle-timeout 60] [--laps 1] [--build-time 90] [--wait-for-start]
isle --list-scenarios
```

The game exits when the scenario ends, so a launcher script can show its own screens and start it again. With
`--wait-for-start` it waits on the Information Center until Enter, Space, a click or a tap. Times are whole seconds
(0 means no limit) and laps are 1 to 9; anything else stops the game with a message.

## Editing the exhibition

Edit [src/scenarios.js](src/scenarios.js). The order of the `scenarios` array sets the order of the cards.
A seventh entry adds paging buttons automatically. To preview one intro directly, open
`/kiosk/index.html?scenario=jetski-race` with its ID. Reloading that page returns to the chooser.

| Field | Editing guide |
| --- | --- |
| `title`, `blurb`, `duration` | Keep the title short and the blurb to two lines on a large card. Use a time like `'About 2 minutes'` or `'3 minutes'`. Small cards shorten these to “2 min” and “3 min”. The game supplies the actual limit. |
| `art`, `crop`, `brick` | `art: 'race'` uses `src/images/race.webp` (4:3, 640 × 480) and, with Modern graphics selected, `src/images/race-modern.webp` (16:9, 960 × 540) if there is one. Cards crop to equal windows. Optional `crop` sets the CSS object position on the card and compact portrait intro. For example, `'50% 68%'` shows more of the bottom. Check the subject in a narrow crop too. Use a brick with contrasting `color` and `ink`. |
| `intro`, `controls` | Keep the story to two or three short sentences. Reuse `drive`, `build` or `walk`. `move` names what up, sideways and down do (`down` is optional). An optional `pointer` adds a picture for `drag` or `tap` with its own `action`. The page draws keys, a finger or a gamepad to match the visitor. |
| `phases`, `touchHintPhases`, `finale` | Match the phase IDs in the canvas events. Keep each goal to one line. List phases where sliding makes sense. Ending scenes are marked by the game (`"finale": true` on the phase event), so `finale` is only needed for extra phases the page should treat as an ending. |
| `scenes` | Optional phases where the game is between worlds, each with a picture, e.g. `{ toRace: 'race' }` (an `art` name). The page covers the game with that picture and the phase's goal text until the next phase, so visitors don't see the hand-over. |
| `result`, `timeUp` | The optional result function receives the game's result object. Return a headline, message and optional badge with a colour and label. Use `timeUp` for a custom timeout headline and message. |
| `options` | Optional limits for this scenario, in whole seconds: `{ timeLimit: 150, idleTimeout: 45, laps: 1, buildTime: 60 }`. Leave a key out to keep the game's default for that scenario (time limit, 60 s idle, its laps, 90 s of building before the game helps). Update `duration` to match. |

After edits, preview at 375 × 667, 667 × 375 and 555 × 760 with Graphics visible and both presets selected
in turn. Try keyboard and touch on a tablet and a large screen. Check the longest title and goal, the badge
and QR code, idle and timeout returns, and both buttons on the result. The page uses system
fonts and local assets. Reduced motion disables the moving control drawings, the spinner
animation, the screen fade and the moving return bar.

## Adding a scenario

1. In isle-portable, add a step function under `extensions/src/kiosk/` (see `towtrack.cpp`), declare it in
   `extensions/include/extensions/kiosk/scenarios.h`, add the source to `CMakeLists.txt` and register the scenario
   in `extensions/src/kiosk/scenarios.cpp`. The step function sets the game up from the
   Information Center. Pass the current time (`p_now`) to the phase helpers as in the existing scenarios.
   Call `Playing` when the goal changes, `BeginFinale` when the ending scene starts and `End` with the result
   when it is over. A scenario like `freeroam.cpp` can call `Playing` and let the time limit end it. Set
   `allowsExits` if visitors may get on and off vehicles and click things on the island. Without it, clicks on
   buildings, vehicles and characters do nothing, so a stray tap can't end the visit. Make the first `Playing`
   the moment the scene is ready, before its own sounds begin, and wrap that check in `ReadyToShow` so the
   first picture is drawn before the page shows it. Some worlds start their sounds in the same step that draws
   them. The build room and the race hold those while the page covers the game (`HandleBuildIntro`,
   `HandleRaceStart`). Call `Cover` for a phase listed in the page's `scenes`, like `toRace`. The next `Playing`
   shows the game again the same way.
2. Add the matching ID in `src/scenarios.js`. Copy the closest existing entry and change its data. For example,
   the race can use this complete entry with the existing helpers.

```js
{
    id: 'jetski-race',
    title: 'Jet ski race',
    blurb: 'One lap, two rivals, one finish line.',
    art: 'race',
    crop: '50% 68%',
    brick: bricks.blue,
    duration: 'About 2 minutes',
    intro: 'Your jet ski is waiting at the start. Follow the buoys and try to beat the other two racers to the finish line.',
    controls: drive,
    touchHintPhases: ['race'],
    phases: { race: 'Follow the buoys', raceResult: 'Finish!' },
    finale: ['raceResult'],
    result: raceResult
}
```

## Building and deploying

Use Node 20 for the page. Serve the shared game data from `/LEGO/`. The page needs cross-origin isolation
(`Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`). The game script also
runs as a worker and needs the embedder policy there too.

1. Build the web game on the isle-portable `kiosk` branch and copy `isle.js` and `isle.wasm` into `kiosk/public/`
   (gitignored).
2. `npm run kiosk:dev` serves the page at `http://localhost:5174/kiosk/` with the game data from `LEGO/`.
3. `npm run kiosk:build` writes `dist-kiosk/kiosk/` with hashed game files, and points the game's language lookup at
   `kiosk.ini`.
   It also writes `sw.js`, the offline worker, with the list of page files to keep.
4. `npm run kiosk:deploy -- dev` (or `production`) builds and uploads `dist-kiosk/kiosk/` to R2 under `kiosk/`, with
   `sw.js` and then `index.html` last so neither is published before its files. Purge the Cloudflare cache afterwards.

Offline play: `sw.js` (scope `/kiosk/`) keeps the page files of its build and answers game data requests from the
`kiosk-offline` cache, in 8 MB parts keyed by language for `/LEGO/Scripts/`. `src/offline.js` fills that cache from the
start screen with the files each graphics setting in `modes.js` needs, once `?offline` has turned it on (kept in
localStorage as `kiosk-offline`, with the last status in `kiosk-offline-status` so the icon shows it right away
while the page checks the saved copy). Textures the server does not have are saved as not found. Each part keeps its
file's ETag, and once a day (`kiosk-offline-checked`) an online kiosk compares them with the server and saves changed
or newly added files again. Anything missing still comes from the network.

After adding or changing a scenario, check that its ID appears in `isle --list-scenarios`, that every phase ID the
game sends has a label in `phases`, and play it once to a result, once into the idle ending and once into a timeout.
