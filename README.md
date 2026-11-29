# Tumbleworks — Physics Sandbox

[![make.fun bounty](https://img.shields.io/badge/make.fun-bounty-blue)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) [![vanilla JS — no dependencies](https://img.shields.io/badge/vanilla%20JS-no%20dependencies-brightgreen)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

Entry for the [make.fun best-physics-sandbox-game bounty](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300) (29 Nov 2026).

A complete original 2D physics sandbox game in plain static files — no build
step, no network requests, no third-party engine. Open `game/index.html` in a
desktop browser and play.

**Build** with the toolbar: balls, boxes, planks, wheels, spring links, bombs.
Drag parts to throw them, link parts with springs to build cars and cranes,
detonate bombs to smash it all. Gravity, wind, pause, slow-mo and gravity-flip
controls included.

**Challenges:** Tower Test (build above the gold line and hold 4s), Bridge the
Gap (span the canyon, roll a ball to the flag), Knock 'Em Down (clear every
target crate off the perch) — plus open Free Play.

**Tech:** own small rigid-body engine in vanilla JS (`game/src/physics.js` —
circles/boxes, SAT collisions, sequential impulses, spring joints), canvas
rendering, WebAudio synth sound, deterministic `?shot=` scenes for
screenshots. Hand-in via `main.ts` (see `shots.json` for the shot list).

Entry for the make.fun best-physics-sandbox-game bounty (29 Nov 2026).
