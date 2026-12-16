# Parking Trainer

A top-down car parking trainer that runs in the browser. You steer a white car — pick from ten vehicles sized after real reference cars, from a MINI Cooper to a Mercedes-Maybach S-Class — into parallel, perpendicular and diagonal bays, and through busy car parks. It works with a keyboard on desktop and with on-screen controls on phones. It is a fully static site with no build step and no dependencies.

**▶ Play online: https://jianhuagao.github.io/parking-simulator/**

Forked from [potocpav/parking-simulator](https://github.com/potocpav/parking-simulator); this fork adds a **custom level editor** — build your own levels with cones, barriers, walls, parked cars and trees, save them in your browser, and export/import them as JSON. Start at [Custom levels](https://jianhuagao.github.io/parking-simulator/#/custom).

Every scenario has its own URL, so you can send a link straight to one:

| Group | Level | Par | Link |
|---|---|---|---|
| Diagonal parking | Diagonal 45° | 0 | https://jianhuagao.github.io/parking-simulator/#/play/diagonal-45 |
| | Diagonal 60°, reverse | 1 | https://jianhuagao.github.io/parking-simulator/#/play/diagonal-60-reverse |
| Turning around | Turn around (empty street) | 0 | https://jianhuagao.github.io/parking-simulator/#/play/turn-around-empty |
| | Two-point turn | 2 | https://jianhuagao.github.io/parking-simulator/#/play/two-point-turn |
| | Multi-point turn | 4 | https://jianhuagao.github.io/parking-simulator/#/play/multi-point-turn |
| Perpendicular parking | Nose-in bay | 0 | https://jianhuagao.github.io/parking-simulator/#/play/perpendicular-forward |
| | Reverse into a bay | 1 | https://jianhuagao.github.io/parking-simulator/#/play/perpendicular-reverse |
| Parallel parking | Forward parallel | 0 | https://jianhuagao.github.io/parking-simulator/#/play/parallel-forward |
| | Parallel parking | 1 | https://jianhuagao.github.io/parking-simulator/#/play/parallel-easy |
| | Tight parallel | 2 | https://jianhuagao.github.io/parking-simulator/#/play/parallel-tight |
| Parking lot | Parking lot | 2 | https://jianhuagao.github.io/parking-simulator/#/play/parking-lot-easy |
| | Busy parking lot | 3 | https://jianhuagao.github.io/parking-simulator/#/play/parking-lot-hard |

Groups have their own links too, for example https://jianhuagao.github.io/parking-simulator/#/group/parallel.

## Vehicles

The main menu's **Vehicle** section lets you pick your car. Length, width and wheelbase match the reference cars (current China-market versions, width without mirrors); steering lock shrinks as cars get bigger, and each body type (hatchback, sedan, SUV, MPV) is drawn with its own top-down proportions. The choice is remembered, applies to every level including custom ones and the editor, and best results are recorded per vehicle.

| Class | Reference | Length × width (mm) | Wheelbase (mm) | Steering lock |
|---|---|---|---|---|
| 紧凑两厢 (default) | Ford Focus class | 4380 × 1830 | 2700 | 35° |
| 小型车 | MINI Cooper 3-door | 3876 × 1744 | 2495 | 38° |
| A级车 | Nissan Sylphy | 4652 × 1815 | 2712 | 35° |
| B级车 | Volvo S60 | 4778 × 1850 | 2872 | 35° |
| C级车 | BMW 530Li | 5175 × 1900 | 3105 | 34° |
| D级车 | Mercedes-Maybach S-Class | 5469 × 1921 | 3396 | 33° |
| 中型SUV | Volvo XC60 | 4708 × 1902 | 2865 | 35° |
| 中大型SUV | BMW X5 (long wheelbase) | 5060 × 2004 | 3105 | 34° |
| 大型SUV | Mercedes-Benz GLS | 5210 × 2030 | 3135 | 32.5° |
| MPV | Lexus LM | 5125 × 1890 | 3000 | 33° |

Bigger cars are a real challenge: a Maybach is longer than a standard 5 m bay (the nose sticks out, which the bay rule allows) and barely shorter than the tight parallel gap.

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Steer | `←` `→` (or `A` `D`) | ◀ ▶ (bottom left) |
| Forward / reverse | `↑` `↓` (or `W` `S`) | ▲ D / ▼ R (bottom right) |
| Sound on/off | 🔊 in the top bar | 🔊 in the top bar |
| Restart | `R` | ⟲ in the top bar |

- The wheels turn at a fixed rate while you hold a key and, when you let go, **return to straight as the car rolls**, in proportion to the distance driven (about 4 m from full lock). They stay put while the car is stopped.
- Speed is capped at parking pace: 18 km/h forward and 13 km/h in reverse. Pressing the opposite pedal brakes first.
- Curbs, sidewalks and grass islands can be driven over; each wheel thuds as it crosses a curb, but nothing else happens. Walls, parked cars, tree trunks, traffic cones, barriers and the map edges are solid.
- Bumping into something stops the car and shows a red marker. That direction stays blocked; drive the other way to back out. Parked cars you hit keep scratch marks where you hit them until you reset.
- To finish in a **parking bay** (perpendicular, diagonal, parking-lot spots and custom levels), reverse in until the **tail is within 0.6 m of the bay's back line with both sides inside the lines** — the nose may stick out of the front line, so a car longer than the bay can still park. Facing the chevrons, **hold still for 1 second**. Parallel gaps and the turn-around box still need the whole car inside the dashed box. The parking-lot levels have two steps: park in any free spot (anywhere within a wide gap, nose in or reversed, within 8° of perpendicular), then drive back out into the EXIT box. The exit box only needs you to drive into it, either way round.

The camera follows the car and turns with it, so the car always points up the screen. The predicted front-wheel paths (1.5 m ahead and behind, for the current steering) are always shown. The ⚙ menu lets you toggle **parking sensors**, **driven path**, **high resolution** (full screen pixel density; off by default on touch devices, where it costs a lot of frame rate), **pre-rendered scenery** (draws everything static from one cached image; whether that is faster depends on the browser, so compare with the FPS readout), **on-screen controls** (on by default on touch devices) and **sound**.

Sounds are synthesised in the browser with the Web Audio API, so there are no audio files. They are a soft engine hum whose pitch follows speed and throttle, parking-sensor beeps in four steps that match the on-screen bars (slow under 1.5 m, medium under 1.0 m, fast under 0.6 m, a solid tone under 0.3 m), and a thud when you hit something. Sound starts after your first key press or tap, which browsers require, and it is muted while the page is in the background.

### Scoring

There is no timer. Each run counts **reversals**, meaning how many times the car switches between moving forward and moving in reverse, and **crashes**. A level is completed (✓) when you finish it at all. It is perfect (★) when you finish with **0 crashes** and **no more reversals than the level's par**. The par values are estimates set by hand per scenario, `PAR` in `js/scenarios.js`. The top bar shows both counters during a run, with a ★ next to each one while it is still within the target.

In the main menu, scenarios are grouped by type. Each group is a stacked card with one progress mark per level (○ not done, ✓ completed, ★ perfect). Click a group to open its levels in a pop-up: a two-column grid of level cards, each showing its par (for example "Par: 1 reversal") and your best result. Go back with the ‹ button in its top-left corner, Esc, or a click outside.

Your progress stays in your browser's `localStorage`. Best results are kept **separately for each vehicle**: for each level and car, fewest crashes, then fewest reversals. Results recorded before vehicles existed count as the default hatchback's. Results from the earlier time-based version still count as completed. The menu header shows how many levels you've completed, your ★ count, and the total crashes across your best runs.

## Custom levels

The main menu has a **Custom levels** section where you can build your own parking challenge, play-test it, and share it as a JSON file.

Two **sample levels** are built in at the top of that section — no import needed. Play them as they are (best results are recorded), or **Copy to my levels** to get an editable copy in your own list; the samples themselves can't be edited or deleted. In custom and sample levels the edge of the map is a visible perimeter wall with guard rails, so you can see where the drivable area ends; driving into it counts as a crash, like hitting any other wall.

- **＋ New level** opens the editor (`#/editor/new`, then `#/editor/<id>`). Pick a prop from the palette and tap/click the map to place it; drag props to move them, use the ⟳ handle, the rotate buttons/slider, or `[` / `]` to rotate, and the property panel to set exact position, angle, size and colour. Zoom with the buttons, mouse wheel or pinch; drag empty ground (or use the Pan tool) to move the view. `Delete` removes the selected prop, `Ctrl/Cmd+Z` undoes, `Ctrl/Cmd+Shift+Z` / `Ctrl+Y` redoes, `Esc` cancels, arrow keys nudge.
- The level panel sets the name, description, par (target reversals), map size and ground colour. A **Checks** list flags problems live — for example the start or target overlapping a solid prop, or a target too small for the car. Play-testing is blocked while there are ✕ errors; saving asks first and lets you keep a work in progress.
- **Save** stores the level in your browser's `localStorage` (key `parksim.v1.customLevels`), so it survives reloads. While editing, changes are also autosaved as a draft; reopening the editor restores the draft and offers to discard it. Saved levels appear in the Custom levels list with Play / Edit / Duplicate / Export / Delete. Finishing a custom level records your best result just like a built-in one, and the success dialog leads back to the editor or the custom list. The ✎ Edit button in the game top bar jumps straight back into the editor.
- **Export** downloads the level as `<level-name>.parking-level.json`; **Copy JSON** in the editor puts the same JSON on the clipboard. **Import…** accepts a JSON file or pasted JSON text. Imports are validated (schema version, prop types, sizes, counts) and rejected with an explanation if anything is off — existing levels are never overwritten; if the imported id is taken, the copy gets a fresh id.

### Props

| Prop | Default size | Solid? | Notes |
|---|---|---|---|
| Parked car | 4.38 × 1.83 m | yes | colour adjustable; gets scratch marks when bumped |
| Wall | 4 × 0.4 m | yes | colour adjustable |
| Traffic cone | 0.5 × 0.5 m | yes | orange with a white reflective band |
| Barrier | 2 × 0.35 m | yes | striped road barrier on feet |
| Tree | 2.2 m canopy | trunk only | canopy is drawn over the car; the 0.6 m trunk is solid |
| Hedge | 3 × 1 m | yes | |
| Post | 0.35 × 0.35 m | yes | yellow bollard |
| Curb | 4 × 0.25 m | no | drivable, wheels thud crossing it |
| Island | 4 × 2 m | no | drivable grass island |

Plus the two special markers: the **start** (where the player car spawns, with a direction arrow) and the **target bay** (reverse in until the tail is near the back line with both sides inside the lines, facing its heading, hold still for 1 second; the nose may stick out). A level holds at most 300 props; the map can be 12–80 m wide and 10–60 m tall.

### Level JSON format

Exports are versioned (`schemaVersion: 1`). Angles are in degrees, coordinates in metres from the map's top-left corner, rectangles are centre-based with `w` measured along `angle`:

```json
{
  "format": "parking-trainer-custom-level",
  "schemaVersion": 1,
  "exportedAt": "2026-12-16T00:00:00.000Z",
  "level": {
    "schemaVersion": 1,
    "id": "custom-example",
    "name": "Cone slalom",
    "description": "Thread between the cones and park in the bay.",
    "par": 1,
    "map": { "w": 34, "h": 22, "bg": "#474b52" },
    "start": { "x": 4, "y": 11, "angle": 0 },
    "target": { "x": 29, "y": 4.5, "w": 5, "h": 2.6, "angle": -90, "heading": -90 },
    "items": [
      { "id": "item-1", "type": "car", "x": 26.5, "y": 4.5, "w": 4.38, "h": 1.83, "angle": -90, "color": "#1565c0" },
      { "id": "item-2", "type": "cone", "x": 12, "y": 6, "w": 0.5, "h": 0.5, "angle": 0, "color": "#e65100" },
      { "id": "item-3", "type": "barrier", "x": 18, "y": 16, "w": 2, "h": 0.35, "angle": 0, "color": "#f9a825" },
      { "id": "item-4", "type": "tree", "x": 8, "y": 4, "w": 2.2, "h": 2.2, "angle": 0, "color": "#2e7d32" }
    ],
    "createdAt": "2026-12-16T00:00:00.000Z",
    "updatedAt": "2026-12-16T00:00:00.000Z"
  }
}
```

Import also accepts the bare `level` object without the wrapper. Unknown prop types, out-of-range sizes, bad colours and more than 300 props are rejected.

## Run locally

ES modules need to be served over HTTP; opening `index.html` as a file won't work.

**Auto-reloading dev server** (reloads the browser whenever you save a file):

```sh
npx live-server --port=8000
# or: npm run dev
```

Then open http://localhost:8000/.

Without Node, a plain static server works too, but you have to reload manually:

```sh
python3 -m http.server 8000
```

**Tests** (geometry, physics and a consistency check of every scenario: nothing overlaps, and every target fits the car):

```sh
npm test        # = node --test tests/*.test.js
```

## Deploy to GitHub Pages

1. Push this repo to `github.com/jianhuagao/parking-simulator`.
2. Go to **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
3. The site appears at https://jianhuagao.github.io/parking-simulator/ after a minute or so.

All paths are relative and routing uses the URL hash (`#/play/<id>`), so the site needs no 404 handling. `.nojekyll` makes Pages serve the files as they are.

## Project layout

```
index.html        page shell: menu, game view, overlays
css/style.css     all styling
js/main.js        boot, hash router, DOM/HUD glue
js/game.js        simulation loop, collisions, sensors, success detection, world rendering
js/car.js         vehicle table (10 selectable cars) + kinematic bicycle model + path prediction
js/collision.js   oriented-rectangle SAT, contact points, ray casts
js/render.js      canvas drawing (scenery, cars, targets, overlays, camera)
js/input.js       keyboard + multi-touch controls
js/audio.js       synthesised engine, sensor-beep and bump sounds
js/menu.js        scenario cards with rendered previews
js/storage.js     localStorage (best results per vehicle, settings, selected vehicle)
js/scenarios.js   scenario definitions
js/custom.js      custom level model: schema, validation, import/export, storage
js/editor.js      custom level editor (canvas, palette, property panel)
js/samples.js     built-in sample custom levels
tests/            node:test unit tests
```

### Adding a scenario

Add an entry to the `ALL` list in `js/scenarios.js`, then add its id to a group in `GROUPS` and give it a par in `PAR`. The existing helpers (`streetScenario`, `turnAroundScenario`, `lotScenario`, `angledScenario`, `parkingLotScenario`) cover most layouts. The raw shape is:

```js
{
  id: 'my-scenario',              // used in the URL
  title, description, difficulty, // shown on the card
  bounds: { x, y, w, h },         // world rectangle in metres; edges are invisible walls
  bg: '#5f8a43',                  // ground colour
  start: { x, y, angle },         // car body centre; angle in radians, 0 = facing right, +y is down
  targets: [{ x, y, w, h, angle, headings: [rad], tol: 7, requireStop: true, label, parkDeep }],
  // parkDeep (optional, rad): marks a parking bay, pointing from the aisle into
  // the bay — tail to the back line, sides inside, nose may stick out. Without
  // it the whole car must be inside the target box.
  stages: [[...targets], [...targets]],  // optional: reach one target of each stage in turn
  stageHints: ['', 'Now drive out…'],    // optional: hint shown when a stage starts
  obstacles: [{ type: 'car' | 'curb' | 'wall' | 'island' | 'hedge' | 'post' | 'cone' | 'barrier', x, y, w, h, angle, color }],
  scenery: [{ type: 'rect' | 'line' | 'tree' | 'arrow' | 'text', layer: 'ground' | 'top', ... }],
}
```

All rectangles are centre-based, with `w` measured along `angle`. Run `npm test` afterwards: it checks that the start pose is clear, that no parked cars overlap, and that every target can hold the car.

## Ideas / future

- Mirror / 360° camera inset while reversing
- "Realistic" steering mode (wheels only turn while rolling)
- Star ratings, and a readout of final accuracy (angle error, distance to curb)
- Ghost replay of your best run, or of a reference solution
- More scenarios: left-side parallel parking, garage, three-point turn, randomised layouts
- Several player cars (city car, SUV, van) with different turning circles
- Pinch-zoom in follow mode
- First-play tutorial
