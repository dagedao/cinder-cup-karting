# Cinder Cup Karting 🌋🏁

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/dagedao/cinder-cup-karting/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/dagedao/cinder-cup-karting/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

Eight karts, three laps, one very warm volcano. **Cinder Cup Karting** is an
original top-down kart racer around Cinder Island — a basalt circuit ringed by
cinder cones, lava pools and scorched palms, drawn entirely on a canvas with
synthesized WebAudio sound. No libraries, no assets, no network: open
`game/index.html` in desktop Chrome (or serve `game/` with any static server)
and race.

![On the grid under the Cinder Cup gantry](screenshots/1-grid-countdown.jpg)
![Mid-race: item crates, lap counter and live standings](screenshots/2-mid-race-items.jpg)

## How to play

- **Drive** — `WASD` or arrow keys.
- **Drift** — hold `Shift` while steering at speed. The meter charges;
  release for a boost. A full charge is a bigger boost.
- **Item** — `Space` or click. Drive through a glowing crate to pick one up.
- **Pause** `P`/`Esc` · **Restart** `R` · **Mute** `M` · **Start** `Enter`,
  or click the menu buttons (difficulty, how-to and sound are all clickable).

You start on a two-by-four grid with seven named rivals — Pippa, Bruno, Yuki,
Omar, Lena, Tito and Greta — each with their own colours and pace. Position
(1st–8th), the lap counter, lap and best times, a live minimap, a speedometer
and your held item are always on screen. Cross the chequered line first after
3 laps to lift the cup; the finish screen shows the podium and full standings
with times. Your best race and best lap are remembered locally.

## Items (all original)

| Item | What it does |
| --- | --- |
| 🔥 Ember Flask | A burst of volcanic boost |
| 🫧 Bubble Shield | Blocks one hit, then pops |
| 🧼 Soap Slick | Dropped behind you; spins whoever slides over it |
| ✦ Spark Orb | Homes in on the kart ahead and spins them once |
| 🧲 Magnet Charm | Pulls you back toward the pack with extra pace |

Leaders draw defensive items; tail-enders draw comebacks, so races stay alive
to the last corner. Rivals pick up and use items too — watch for soap on the
racing line.

## The island

- A dusty **ash shortcut** chords the north-east bend: shorter, but the loose
  surface caps your speed, so it only pays off driven cleanly.
- **Lava vents** on corner exits fling you forward if you clip them.
- Deep ash off the track is slow and dusty; the wrong-way warning appears if
  you spin and face the traffic.
- Kart-to-kart bumps share momentum — nobody gets launched into the sea.
- Gentle rubber-banding keeps the pack close but beatable; three rival
  difficulties (Casual 🌴 / Club 🏁 / Volcano 🌋) scale their pace.

## Source layout

| File | Job |
| --- | --- |
| `game/index.html` + `game/style.css` | Page shell |
| `game/src/track.js` | Circuit spline, scenery, shortcut, crate/pad spots |
| `game/src/racers.js` | Drivers, kart physics, drift, rival AI, items |
| `game/src/render.js` | Island art, karts, HUD, menus, podium |
| `game/src/audio.js` | Synthesized engine, effects and music |
| `game/src/main.js` | Game states, input, race officiating, loop |
| `main.ts` | Hands the game in: copies `game/` + `screenshots/` out and writes `dossier.json` |
| `vendor/makefun-game.ts` | The make.fun kit's dossier library, unchanged |

For automated playtests, `window.__cinder` exposes a small staging hook
(read state, start, grant an item, move the player kart along the circuit).
It cannot change standings or times, and normal play never touches it.

## License

MIT — see [LICENSE](LICENSE).
