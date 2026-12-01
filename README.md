# Temple of Boom

**Temple of Boom** is a pixel-art platform shooter that sends you through winding caves beneath an ancient temple. Move across scrolling routes, avoid or fight the guardians, collect the hammer at the far end, and smash the sealed cave entrance to reach the next level.

This repository contains a small React/Vite playable prototype with a custom Canvas-based game loop and a styled mission interface.

## Features

- Pixel-art-inspired cave setting rendered with the HTML Canvas API
- Three-screen scrolling routes that end at sealed cave entrances; reach the far-end hammer and break the stone seal, with guardian fights optional
- Platforming with movement, jumping, climbable ladders, rocky platforms, and cave exits
- Mouse aiming and hold-to-fire shooting
- Keyboard movement and shooting controls
- Enemy guardians with different visual types: a stompable Goomba, crabs, tortoises, and guardians
- Health, collectible heart and ammo pickups, score, coin collection, and guardian progress HUD
- Cave shrines between levels where run coins buy ammo, an extra heart, or a one-hit ward; permanent outfit coins remain banked
- Guardian projectiles introduced from Level 6 onward with visible attack telegraphs
- Levels 1–5 share a bright pixel-art sky with moving clouds, distant birds, grassy brick platforms, and pipe plants that pop up and retract; eggs grant a 10-second skateboard boost, while collecting broccoli makes the player slightly bigger until a hit returns them to normal
- Level 6 has rising lava and stepping stones but no fireballs; rolling fireballs begin at Level 7 after a 10-second grace period
- Animated gold coins placed throughout each level; collecting one awards 50 points, adds to the persistent outfit wallet, and can be spent at the next cave shrine
- Golden Raider player dress automatically unlocks and equips after collecting 100 coins
- Home screen, level map, pause screen, and victory screen
- Twenty-five playable cave routes in the current prototype:
  - **Cave Entrance** — Level 1
  - **Lava Cave** — Level 2
  - Levels 3–25 use numbered cave-route labels
  - Level 6 introduces lava, volcano scenery, and raised stepping-stone bridges
- Each level spans three screen widths and is designed to take around two minutes, depending on play style
- Responsive layout around a fixed 960 × 540 scrolling game viewport

## How to play

1. Launch the game and choose **Start Game** or **Quick Start**.
2. Move through the caves using platforms and ladders. Each level scrolls across three sections. When you reach a ladder, hold `W` or `↑` to climb up; hold `S` or `↓` to climb down.
3. Aim with the mouse and click or hold the left mouse button to fire. In Levels 1–5, collect a fallen bird egg for a 10-second speed boost.
4. Cross the cave route; fight or bypass guardians as you choose. The hammer is waiting near the sealed exit.
5. Collect the hammer, reach the sealed stone exit, and press **Up**, **W**, or **Enter** to smash it. Press again to enter the next cave.
6. Clear all 25 levels to win the run.

### Controls

| Action | Controls |
| --- | --- |
| Move left/right | `A` / `D` or `←` / `→` |
| Jump (stomp Goombas from above) | `W`, `↑`, or `Space` |
| Climb ladders | Hold `W` / `↑` up, or `S` / `↓` down |
| Aim | Mouse cursor |
| Fire | Hold left mouse button, `X`, or `J` |
| Pause/resume | `P` |
| Use the hammer / enter the cave exit | `W`, `↑`, or `Enter` |

> The on-screen controls panel lists the primary mouse and keyboard controls. Keyboard shooting with `X` and `J` is also supported.

## Getting started

### Requirements

- Node.js 18 or newer recommended
- npm

### Install dependencies

```bash
npm install
```

### Start the development server

```bash
npm run dev
```

Vite will print a local URL, usually `http://localhost:5173`.

### Create a production build

```bash
npm run build
```

### Preview the production build

```bash
npm run preview
```

## Project structure

```text
.
├── index.html              # Application HTML entry point
├── package.json            # Scripts and dependencies
├── src/
│   ├── main.jsx            # React UI and Canvas game logic
│   └── styles.css          # Interface, overlays, and responsive styles
├── dist/                   # Generated production output
└── game-improvement-plan.md # Notes and proposed future improvements
```

## Technical overview

The application is a React single-page app powered by Vite. The scrolling game viewport is drawn directly to a 960 × 540 `<canvas>` element. React manages menus, overlays, level state, pause state, HUD updates, and progression, while the Canvas loop handles player movement, collisions, projectiles, enemies, particles, and rendering.

The game currently uses no external art, audio, or game engine. Visuals are generated with Canvas drawing commands and the interface is styled with CSS.

## Current prototype limitations

This is an early playable prototype. Some interface and gameplay elements are intentionally incomplete:

- Coin progress and the highest unlocked level are saved in the browser; `START GAME` resumes at the highest unlocked level.
- The mute button is present, but audio has not yet been added.
- Ammunition is limited, but collectible ammo crates restore bullets when picked up; heart pickups restore lost health.
- From Level 6 onward, guardian enemies fire telegraphed projectiles that must be dodged or blocked.
- Losing all health now shows a dedicated `Temple Lost` screen with restart and home options.
- Levels 2–4 currently reuse the same grassy platform layout while varying enemy difficulty.
- The footer's “High Score” value currently reflects the active run score rather than a saved best score.

See [`game-improvement-plan.md`](./game-improvement-plan.md) for planned improvements and design notes.

## Development notes

The main gameplay entry point is [`src/main.jsx`](./src/main.jsx). Important areas include:

- `TempleCanvas` — Canvas setup, input handling, and animation loop
- `updateGame` — Movement, shooting, collision, enemy, and progression logic
- `drawGame` — World, characters, effects, and HUD rendering
- `App` — Menus, level transitions, pause state, and overlays

## License

No license has been specified for this prototype yet.
