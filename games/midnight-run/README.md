# Midnight Run — Driving Build 02

Standalone browser driving game using your BMW M4 model. This is an independent prototype inspired by highway driving simulators, not Assetto Corsa or its physics engine.

## Play

From the repository root, run `npm run drive` and open http://127.0.0.1:4173. Node.js is required; no ZIP or dependency installation is needed for this driving game. Alternatively double-click **Start Game.cmd** in this folder on Windows. Keep the server terminal open.

W/Up: accelerate. S/Down/Space: brake. A/D or Left/Right: steer. C: change camera. Esc: pause/settings. R: reset. Touch controls are provided.

Camera settings include driver seat, hood, chase and bumper views, field of view, and camera motion. The driver seat uses a custom dashboard approximation, not a scanned BMW cockpit. Late afternoon and clear daylight lighting are available.

## Play with friends

Each player opens their own copy of the game. Open Multiplayer, enter a name, and choose Host room. Share the room code with friends. They choose Join room and enter the code. Up to four drivers can connect. The host must keep the game tab active and open. Traffic and player states are shared; players are non-colliding ghosts. This is free driving with a score leaderboard, not a timed race mode.

The default public PeerJS service supplies signaling, then WebRTC carries game data. No account, microphone or camera is used. Restrictive networks and symmetric NAT can prevent connection; this build does not provision a TURN relay. Two local browser clients were tested successfully; cross-network internet play has not been verified. Hosting a room does not make a private website publicly accessible; friends can run the downloadable copy locally instead.

## Build changes

- Lower, damped chase view and steady driver-seat view with steering wheel, instruments and rear-view mirror.
- Adjustable FOV and camera movement, braking pitch and body roll.
- Speed-sensitive steering, drag, braking, automatic gears, collision damage.
- HDR car reflections, directional shadows, foliage with individual leaves, terrain, coastal water, shaped traffic cars.
- Four-player host/join rooms, host-shared traffic and live score leaderboard.
- Compact session setup and driving HUD.

## Limits

This remains a browser prototype with simplified driving physics, procedural scenery and traffic models. The straight highway recycles scenery; there is no unique open-world map or full race system. It does not have AAA graphics, licensed Assetto Corsa technology, force feedback, or a production multiplayer backend. Multiplayer is peer-hosted and requires an active host tab.

## Assets

BMW M4 visual model: supplied by the user in bmw-m4-widebody-wwwvecarzcom.zip. No license file was present in that archive.
Three.js r170: MIT, https://github.com/mrdoob/three.js
PeerJS 1.5.4: MIT, https://github.com/peers/peerjs
Venice Sunset HDR: Poly Haven CC0 asset, distributed with Three.js examples, https://polyhaven.com/a/venice_sunset
Other environment art, cockpit and traffic geometry: generated for this project.

## Driving Build 03

Traffic now uses the supplied rally_car_unity3d.glb (shared instanced geometry and materials, with spinning wheels). The visual collision helper in that asset is excluded. The default camera is Free Chase: drag the road view to orbit, scroll to zoom, V to recenter, C for the other views. The camera keeps your chosen orbit angle while driving. Press V to recenter manually.

Keyboard steering has faster input response and a capped lateral speed for more predictable highway weaving. Five distinct impacts end the run. A continuous scrape counts once; simultaneous contacts count as one crash. The run-over screen freezes driving and score. Try again or R resets the score, distance, vehicle and crash count.

Verified in-browser: rally model orientation, orbit controls, counter increments through all five crashes, driving lockout after the fifth, and restart to 0/5. Automated checks cover sustained contacts, simultaneous contacts, reset, high-speed steering, braking, and timestep consistency.

Additional asset: rally_car_unity3d.glb supplied by the user; no separate license document was supplied.


