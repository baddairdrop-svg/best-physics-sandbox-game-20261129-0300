# CHAOS ENGINE — Physics Playground

![make.fun bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)
![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/baddairdrop-svg/best-physics-sandbox-game-20261129-0300/rank.svg)
![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/baddairdrop-svg/best-physics-sandbox-game-20261129-0300/reward.svg)

CHAOS ENGINE is an original physics sandbox game for [make.fun's best physics sandbox game bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300). It runs offline in a desktop browser from its own static files, with no build step and no network request. You are the yardmaster of a harbour at dusk: spawn crates, planks, steel beams, wheels, wrecking balls, TNT barrels, rockets and balloons; weld, rope and spring them into bridges, carts and towers; lift loads with the travelling crane; then watch your construction fly, float or come down in a chain of explosions — in slow motion if you want to savour it.

## What it does

- **Eight parts** — Crate, Plank, Beam, Wheel, Ball, TNT barrel, Rocket and Balloon, each with its own weight, friction and behaviour. Rockets thrust along their nose, balloons lift, TNT cooks off on a hard landing and chains to its neighbours.
- **Six tools** — Build (precise placement with rotation and grid snap), Grab (drag and throw), Weld (rigid links), Rope, Spring and Erase. Build mode holds the physics still while you place; Play mode lets it run.
- **A working crane** — travel with A/D, hoist with the arrow keys, hook and release loads with F. Loads swing, bridges sag, and over-stretched welds snap, so a build can be broken and improved.
- **Six scored challenges** — Bridge the Channel, Topple the Silo, Rocket Cart to Pier, Balloon Lift, Crane Stack Five and Demolition Chain, each awarding up to three stars for an efficient build, plus a free-build yard with a starter rocket cart.
- **A living harbour** — dusk sky, animated water with splashes and buoyancy, textured wood and steel, impact dust, rocket smoke and blast debris, and procedural sound (thuds, booms, splashes) with no audio files.
- **Tunable physics** — gravity from 0.2x to 2x and wind both ways, changed live from the keyboard, so the same build can be tested on the Moon or in a gale.
- **Slow motion, undo/redo and stress tint** — time drops to 0.25x at a keypress, every placement, link and erase can be undone and redone, welds glow green → yellow → red as their load grows (with a legend in the toolbar), snapped welds shout CRACK and blasts shout BOOM, and every part carries a budget price in mk that the HUD totals as you build.

Stars and the best demolition chain are kept in the browser (localStorage when available).

## Controls

- Mouse: pick a part or tool in the left toolbar, click the yard to place, drag to grab and throw, right-click to erase.
- Keys 1–8 pick parts; B/G/W/T/Y/X pick tools; R/Q rotate the ghost; Space toggles Build/Play; P pauses; L toggles slow motion; Z undoes (Shift+Z or U redoes); F hooks the crane; C resets the yard; N moves to the next challenge; M toggles grid snap; −/= change gravity; ,/. change wind.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Hand in the dossier locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/` — the playable game: `index.html` plus `src/config.js`, `src/random.js`, `src/physics.js` (Verlet core), `src/parts.js` (part factory), `src/world.js` (rules, crane, challenges), `src/input.js`, `src/render.js` (harbour, materials, toolbar), `src/audio.js` (procedural sound), `src/shots.js` (screenshot scenes) and `src/main.js` (the loop)
- `main.ts` — Node 22 hand-in program using `vendor/makefun-game.ts`
- `screenshots/` — genuine renders of the game (cover, flight, collapse, result)
- `serve.ts` — tiny local static server for `game/`
- `shots.json` — the screenshot scenes behind `?shot=cover|flight|collapse|result`

## License

MIT — see `LICENSE`.
