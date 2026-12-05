# Northline — Midnight Run

Standalone browser alpine-lake highway driving with the supplied BMW M4 and rally-car traffic. The game lives at `/`.

## Play locally

Install Node.js, run `npm start`, and open http://127.0.0.1:4173. On Windows, **Start Game.cmd** does the same. No dependency installation is required.

- W / Up: accelerate. S / Down: brake. A / D or Left / Right: steer.
- Q: reverse after stopping. Space: handbrake. B: recover. R: return your car to the meet; the map and live traffic stay unchanged.
- C: switch between chase and the actual BMW cockpit.
- Drag / scroll: orbit / zoom chase camera. V: manually recenter.
- M: expand the square heading-up minimap into the whole circuit.
- Esc: pause and change graphics.

Start at **Northline Meet**, a parking court with a covered lounge beside the freeway entrance. Follow the service lane and merge left. Near the end of the 9.36 km loop, take the signed right exit to return to the meet and entrance. Crash impacts affect the car but never end the session.

## The Northline map

Northline is a 9.36 km freeway loop around Lake Azur, built for long cruise-and-weave runs at dusk:

- **Freeway:** four 4 m lanes each way with painted shoulders, a concrete median barrier with twin-arm lamps every 48 m, W-beam guardrails on closed verges, and lane lines cut into one trim-sheet texture so they stay crisp at speed.
- **Signs and gantries:** ten overhead gantries with route, tunnel, lane and exit signs, including the signed right exit back to the meet near the end of the lap.
- **Tunnels:** Summit Tunnel (420 m) and Glacier Tunnel (540 m) run through the ridge with tiled walls, LED light strips, walkways and concrete portals in rock cuttings. The sun and sky light fade as you drive in and return at the exit.
- **Overpasses:** four two-lane road bridges cross the freeway on piers outside the carriageway.
- **Landscape:** the lake (animated ripples, sky reflection and sun glint) on the right, meadows and a lakeside maple row, fir forest and foothills on the left, and a ring of snow-capped mountains on the horizon under a dusk sky with clouds.
- **Northline Meet:** the parking court with marked bays, a lit lounge with a canopy and neon sign, and floodlight masts beside the entrance.

The road is streamed in 180 m sections built within a small per-frame time budget, with a light full-loop ring drawn everywhere else, so nothing pops in or leaves gaps. Every section draws in two batches (one trim-sheet atlas and one ground texture). The terrain is one 23k-triangle mesh that meets the road edges exactly. Road placement, the meet, collisions and all 900 traffic cars are unchanged.

## Traffic and graphics

900 persistent cars circulate in fixed lanes (450 per direction; about 12 cars/km/lane), with irregular gaps and groups. Each driver independently samples a preferred speed of 80–130 km/h from the same distribution in every lane, plus individual reaction time, headway, acceleration and braking. Actual speeds respond to slower leaders and players. Rally and BMW traffic use mostly neutral paint. Rally brake lights illuminate the original rear lenses. Press F3 to inspect desired/actual speeds and braking. Nearby cars are selected separately for each driver, so friends kilometers apart still encounter the same shared population. Cars never change lanes. BMW wheels spin by distance traveled and steer about their hubs; the complete original cabin wheel rotates about its column. Dashboard and mirror images are source-model textures, not live instruments/reflections.

Low / Sharp keeps pixel ratio 1 and antialiasing (no blur) and changes rendering only:

- No shadows, three road sections of detail ahead, every tree drawn as a camera-facing cutout (one draw call for the whole forest).
- Traffic uses lighter models sooner: near cars use a welded mesh (a traffic BMW drops from 265k to about 50k triangles), mid-range cars a coarser one, and cars beyond 150 m a 300–600 triangle silhouette. Off-camera cars are skipped.
- Your own BMW keeps its body, lights and paint, but outside the cockpit the tyres, brakes, axles and cabin use welded meshes and the hidden engine bay is skipped (about 534k → 130k triangles).

On a typical stretch this takes Low from about 1.2 million triangles per frame to about 400k. Traffic count, simulation, IDs and physics are identical on every preset. The source BMW cockpit and steering wheel remain detailed inside. The FPS counter reports local performance; 60 FPS on Chromebook hardware has not been verified here.

Road markings follow curves, barriers have closed ends, and bridge supports stay outside road footprints. R resets only your car and score; joining a different multiplayer world can change the map.

## Multiplayer

**Private rooms:** choose Multiplayer → Private room, then give your friend the code. They choose Join room. Up to four drivers share the complete 900-car fleet in small WebRTC packets. Keep the host's game open and active. Restrictive networks can still block direct WebRTC connections; no TURN relay is provisioned.

**Public rooms:** Quick Join and the optional server list support three rooms with up to 20 drivers each. A running Node host serves both the game and `/api` endpoints. The server owns traffic; drivers are non-colliding ghosts. New sessions have separate parking positions. Room state is in memory and resets on server restart.

**The existing static Vercel deployment has no room backend.** It can run solo and private rooms but cannot provide public Quick Join. The UI disables public joining when the API is unavailable.

To host public rooms after merging this PR:

1. Connect `akkofunds/northline` in Render and create a Blueprint from the included `render.yaml` (Node web service).
2. Deploy it, then use the resulting HTTPS game link for everyone. Both the game and room API are served there; no separate URL configuration is needed.
3. The included free plan can sleep when idle and is suitable for trying the prototype. See [Render's free-service limits](https://render.com/docs/free). The Blueprint follows [Render's specification](https://render.com/docs/blueprint-spec).

A Dockerfile is also included for a Node/container host. For trusted LAN play, set `$env:HOST='0.0.0.0'` in PowerShell before `npm start`, then friends open this PC's LAN IP on port 4173. Localhost links only work on this PC. No public deployment has been performed by this PR.

## Build and validation

`npm test` runs 23 test files, including the freeway scenery (finite sections, a clear driving corridor, crack-free terrain joins, tunnel cover), actual BMW wheel geometry, distant traffic geometry budgets, driver-relative map projection, the driven exit/meet/entrance route, collisions, 20 concurrent HTTP clients, full-loop fleet consistency and private packet reassembly. `npm run build` copies `public/` into ignored `dist/`; edit `public/`, not generated files.

Browser checked cockpit visibility and wheel rotation, square/full map modes, and two private-room clients receiving all 900 cars with a remote BMW. Tests cover traffic availability kilometers apart. Actual Chromebook FPS, 20 rendered browser clients and public cross-network deployment remain unverified.

## Scope and assets

This is an independent browser prototype with simplified bicycle/planar collision physics. It does not use Assetto Corsa technology, model deformation, accounts or anti-cheat.

- BMW M4: user-supplied `bmw-m4-widebody-wwwvecarzcom.zip`; no license file supplied.
- Rally car: user-supplied `rally_car_unity3d.glb`; no separate license supplied.
- Three.js r170: MIT, https://github.com/mrdoob/three.js
- PeerJS 1.5.4: MIT, https://github.com/peers/peerjs
- Venice Sunset HDR: Poly Haven CC0, https://polyhaven.com/a/venice_sunset
- Procedural freeway, signs, terrain and sky: created for this project. Cockpit and steering wheel: supplied BMW geometry.

## Imported scenery assets

User-supplied mountain, tree scene and maple GLBs are prepared as `alpine-mountain.glb`, `alpine-tree.glb` and `alpine-maple.glb` (4.34 MB combined versus 70.15 MB source). The tree scene contributes one extracted tree; its decorative grass/ground meshes are omitted. Maple bark and foliage are merged into two batches; source ground geometry is omitted. Only base-color textures are retained, resized to 1024 pixels for the mountain and 512 for trees. Original files remain unchanged. Run `tools/prepare-scenery.ps1` on Windows to regenerate from Downloads.

Distant trees use 256 × 512 cutouts rendered from those models on load. Balanced and High swap the nearest trees (up to 28 / 46) to the real model geometry; Low uses cutouts only. All 900 traffic cars remain simulated.

Credits (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/):

- "Mountain low poly For distant mountains" by adventurer (https://sketchfab.com/ahmagh2e), https://sketchfab.com/3d-models/mountain-low-poly-for-distant-mountains-cb7f28b5ee0e4ddfb12700ff9d9d35c8 — simplified, retextured tint, instanced around the basin.
- "Maple tree" by atrodler (https://sketchfab.com/atrodler), https://sketchfab.com/3d-models/maple-tree-4b27adcf92f644bdabf8ecc6c5bef399 — merged into two batches, ground removed.

The fir tree comes from a user-supplied tree scene whose license was not included. Road textures, signs, the sky and the terrain are procedural and created for this project.
