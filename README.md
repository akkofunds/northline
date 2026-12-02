# Northline — Midnight Run

A standalone browser highway driving game with the supplied BMW M4 and rally-car traffic. The racing game runs at `/`; the previous shooter has been removed.

## Play locally

Install Node.js, then run `npm run dev` and open http://127.0.0.1:4173. On Windows you can also double-click **Start Game.cmd**. No dependency installation is required.

W/Up accelerates; S/Down/Space brakes; A/D or Left/Right steers. Drag to orbit the camera, scroll to zoom, V to recenter manually, C to change view, Esc to pause, and R to restart. Your selected orbit angle stays in place while driving. Five distinct crashes end the run.

The BMW has four independently centered wheel hubs: rotation follows distance traveled and front wheels turn with steering, including a tighter inside-wheel angle. Rally traffic has spinning wheels and front-wheel steering during lane changes.

## Build and deploy

Run `npm test` for driving, crash lifecycle, and actual BMW geometry/wheel checks. Run `npm run build` to copy the playable static app from `public/` into `dist/`. Vercel uses the checked-in configuration to serve `dist/` at the site root. Source changes belong in `public/`, not the generated `dist/`.

## Multiplayer

Open Multiplayer, enter your name and host a room. Friends open the game and join with your room code. Up to four players share traffic and scores. Players are non-colliding ghosts. The host must keep the tab open and active.

PeerJS provides signaling and WebRTC transports game state. Two local clients were verified in the previous build. Cross-network play has not been verified, and restrictive networks may require a TURN relay, which this prototype does not provide.

## Scope and assets

This is an independent browser prototype with simplified vehicle physics and a repeating scenic highway. It does not use Assetto Corsa technology or provide a full open world or production racing backend.

- BMW M4 model: user-supplied bmw-m4-widebody-wwwvecarzcom.zip; no license file supplied.
- Rally traffic: user-supplied rally_car_unity3d.glb; no separate license supplied.
- Three.js r170: MIT, https://github.com/mrdoob/three.js
- PeerJS 1.5.4: MIT, https://github.com/peers/peerjs
- Venice Sunset HDR: Poly Haven CC0, https://polyhaven.com/a/venice_sunset
- Procedural environment and approximate cockpit: created for this project.
