# Raycast Menagerie

![Concept art: First-person view of a mossy test chamber where a spore plant and a kill beast guard a green exit door.](docs/concept-art.svg)

Explore raycast chambers in first person and blast strange creatures and spore plants.

> Inspired by an older game. It is not affiliated with or endorsed by that game's creators or rights holders.

**Play it:** https://raycast-menagerie.vercel.app

![raycast-menagerie Architecture](docs/architecture.svg)

<details>
<summary>Technical Architecture &amp; Audit Flowchart (Mermaid)</summary>

```mermaid
flowchart TB
    subgraph Entry["1. Entry & Interface (JavaScript/HTML)"]
        UI["render.js, fx.js"]
    end
    subgraph Core["2. Audited Code Modules"]
        Logic["makeTex, stone, door, ensureTextures"]
    end
    subgraph Data["3. State, Assets & Integrations"]
        Store["Local Runtime"]
        Audit["[AUDIT] No CI/CD workflow (.github/workflows)"]
    end
    UI -->|"Invokes / Events"| Logic
    Logic -->|"Reads / Writes"| Store
    Logic -.->|"Audit Finding"| Audit
```

</details>

## Features
- **Software raycaster** — DDA grid traversal, distance-shaded walls,
  exit door rendered in green, ceiling/floor gradient sky.
- **Hitscan weapon** — Pulse Repeater with fire cooldown, ammo economy,
  and a viewmodel gun.
- **Creature AI** — Kill Beasts chase the player; Spore Plants hold ground
  and shove slowly; both deal contact damage on a cooldown.
- **2 chambers** — TEST CHAMBER 1 and TANGLE GARDEN, generated
  deterministically with guaranteed connectivity.
- **Headless sim** — `sim.js` runs under Node; 16 smoke checks cover
  movement, collision, turning, shooting, kills, AI, death, and level flow.

## How to play
Open `game/index.html` in any modern browser.

- **← / →** — turn
- **↑ / ↓** — move forward / back
- **Q / E** — strafe
- **Space / J / X** — fire Pulse Repeater
- **Enter** — start / return to title

Fight or sneak past creatures and reach the green **EXIT** door. Each
chamber ends at its exit; clearing the final chamber completes the demo.

## Getting started

```bash
open game/index.html                 # macOS
python3 -m http.server -d game 8000  # or serve statically

node game/tests/smoke.js             # 16 headless checks
```

## Game content
Two chambers with 5 and 8 creatures respectively, mixed Spore Plants and
Kill Beasts. The player has 100 HP and 40 pulse cells; kills score 100–250
points and the exit awards 500. Death shows SIGNAL LOST; completion shows
DEMO COMPLETE — mirroring the demo's tech-showcase purpose.

## Project structure

```
game/js/data.js     — level generator, creatures, weapon, player tuning
game/js/sim.js      — pure sim: movement, collision, AI, hitscan, exits
game/js/render.js   — raycaster + billboards + HUD
game/js/game.js     — input + loop
game/tests/smoke.js — 16 headless checks
```

## Design notes
Raycasting was chosen deliberately: it is the cheapest technique that still *feels* like a 3D engine, which matches the source's identity as an engine demo rather than a finished game. The sim/render split keeps the engine testable headless: `sim.js` owns grid collision, hitscan, and AI while `render.js` is a pure function of state. Level generation is deterministic so the smoke suite can rely on fixed layouts while the open-floor-plus-blocks approach guarantees every enemy and the exit stay reachable.

## Roadmap / known issues
Textured walls, doors, and the Smacker intro are noted in `TODO.md` for future passes.

## Credits

- Code, art and text in this repository: the project author, with AI assistance.

## License

MIT, see [LICENSE](LICENSE). It covers this project's own code, art and text.
