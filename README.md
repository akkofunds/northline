# Northline — Midnight Run

A standalone browser highway driving game with the supplied BMW M4 and rally-car traffic. The racing game runs at `/`; the previous shooter has been removed.

## Play locally

Install Node.js, then run `npm run dev` and open http://127.0.0.1:4173. On Windows you can also double-click **Start Game.cmd**. No dependency installation is required.

W/Up accelerates; S/Down/Space brakes; A/D or Left/Right steers. Drag to orbit the camera, scroll to zoom, V to recenter manually, C to toggle chase/BMW cockpit, M to expand/collapse the circuit map, Esc to pause, and R to restart. Your selected orbit angle stays in place while driving. Collisions do not end your drive.

The BMW has four independently centered wheel hubs: rotation follows distance traveled and front wheels turn with steering, including a tighter inside-wheel angle. Rally traffic has spinning wheels and front-wheel steering along the road; traffic never changes lanes.

## Build and deploy

Run `npm test` for driving, crash lifecycle, and actual BMW geometry/wheel checks. Run `npm run build` to copy the playable static app from `public/` into `dist/`. Vercel uses the checked-in configuration to serve `dist/` at the site root. Source changes belong in `public/`, not the generated `dist/`.

## Multiplayer

Multiplayer → Quick Join selects an available 20-player room. Expand Choose a server to pick one of three rooms. The Node service owns persistent traffic and relays player state. Each driver starts at a staggered position on the entrance ramp. Players remain non-colliding ghosts. Private PeerJS rooms remain available for four friends on static hosting.

**Public servers need a running Node host.** The existing static Vercel build does not run the room service. Use the included Dockerfile with a Node/container hosting provider and expose its PORT; the game and /api endpoints must share an origin. Room state is in memory and resets on server restart. This is a prototype without accounts, anti-cheat, cross-region matchmaking or a production load guarantee.

For friends on the same trusted LAN, PowerShell: set $env:HOST='0.0.0.0', then npm start. They open your PC's LAN IP on port 4173 while the server is running. Internet play needs a publicly reachable Node deployment; localhost links only work on this PC.

## Circuit build 11

A closed 9.36 km circuit replaces the endless forward strip. Begin on a 420 m entrance/acceleration ramp and merge left. Scenery and geometry join continuously at the lap boundary. The population contains 960 cars circulating in fixed lanes; only nearby cars are rendered. Traffic continues indefinitely without spawning cars beside the driver. Traffic density is fixed: all sessions simulate 960 cars and render up to 96 nearby cars.

Road Grip steering is deliberately assisted, with a stronger cornering response. The visible front-wheel angle now matches the useful steering range at the current speed, instead of showing full lock while the tire-force cap prevents the car turning. The same assisted handling is used for everyone, with full low-speed lock. This is simplified bicycle physics, not an Assetto Corsa tire simulation.

Validation: eleven Node test files cover steering response, circuit continuity, traffic coverage, collisions, wheel geometry, 20-player room capacity and real HTTP requests from 20 simulated clients. Two browser clients joined the same room and displayed the moving remote BMW. Twenty simultaneous rendered browser clients, cross-network deployment and Chromebook FPS are not verified.

## Scope and assets

This is an independent browser prototype with simplified vehicle physics and a closed scenic highway circuit. It does not use Assetto Corsa technology or provide a full open world or production racing backend.

- BMW M4 model: user-supplied bmw-m4-widebody-wwwvecarzcom.zip; no license file supplied.
- Rally traffic: user-supplied rally_car_unity3d.glb; no separate license supplied.
- Three.js r170: MIT, https://github.com/mrdoob/three.js
- PeerJS 1.5.4: MIT, https://github.com/peers/peerjs
- Venice Sunset HDR: Poly Haven CC0, https://polyhaven.com/a/venice_sunset
- Procedural environment: created for this project. Cockpit and steering wheel: extracted from the supplied BMW model.

## Urban driving build 05

The route is now a fictional urban freeway with flowing bends, frontage roads, elevated crossings, decorative flyovers, windowed towers and an observation-tower landmark. It streams deterministic chunks as you drive; flyovers are not driveable exits.

Steering now integrates yaw using a bicycle model with a 2.82 m wheelbase and tire-grip limit. Releasing A/D centers the front wheels without restoring the vehicle heading. Countersteer to straighten out. Physical highway barriers still bound the roadway. Speed-sensitive steering reduces abrupt keyboard input at speed without imposing a heading cap. The chase camera is lower and closer, with a 56-degree default field of view; the BMW retains its 4.65 m model length, alongside 4 m lanes.

Tests cover persistent heading, wheel animation, route continuity and collision feedback. Local browser loading and steering were checked. Multiplayer alignment was updated to the shared route, but this build has not been tested with multiple clients.

## Handling build 06

Removed chassis roll/pitch from the exterior model. Increased front-wheel steering travel and response while retaining tire-grip limits and persistent heading. Q holds reverse once stopped; S brakes; Space is a separate handbrake. Collisions keep you in the session.

Collision detection now uses oriented car rectangles with overlap separation and closing-speed impulses rather than axis-aligned proximity and a fixed 60% speed cut. Angled barrier contact accounts for the full car footprint. Traffic impacts can slow host-authoritative traffic. Physics updates subdivide frames to at most 1/120 second to reduce tunneling. This is a simplified planar collision model, without deformation or full suspension simulation.

Five automated suites pass. Browser checked reverse, steering, model loading and a single barrier impact. This revision has not been multiplayer-tested.

## World build 08

B recovers a stuck car into the clearest lane without resetting progress. Holding throttle while pinned at low speed also triggers recovery. Traffic now spawns ahead and behind, varies paint/lane/speed/spacing, and accelerates back toward cruising speed after impacts. Traffic still uses the supplied rally model; other multiplayer drivers now use BMW models with independent wheel animation and smoothed heading.

New runs generate seeded smooth road bends and varied downtown, park/waterfront, warehouse and uptown districts. Building setbacks, foliage, loading areas, parked vehicles and crossings add variation. Host packets share the road seed with joining clients.

Graphics presets: Low-end / Chromebook, Balanced, High. Low-end disables shadows and live mirrors, reduces scenery range/density and solo traffic to 12, and adapts render resolution toward a 60 FPS target. FPS is shown in the HUD. Multiplayer traffic remains host-controlled. There is no guaranteed 60 FPS minimum on untested Chromebook hardware.

Steering uses smooth grip saturation and tire scrub speed loss. This remains simplified planar physics. Eight automated test suites pass. Browser verified low/high settings, randomized runs, manual recovery retaining crash count, and two local multiplayer clients sharing a seed and rendering a remote BMW. Internet multiplayer and actual Chromebook performance remain unverified.

## Driving build 09

Graphics can now be changed directly on the Esc pause screen. The settings button explicitly names graphics and always opens the driving/settings section. Both graphics selectors stay synchronized.

Removed the speed-dependent steering-angle reduction and reduced artificial cornering drag from a maximum 5.5 to 0.65 m/s². Steering response is faster; full wheel travel is available while tire force still limits high-speed cornering. Regression tests check acceleration during sustained turns from 15, 30 and 50 m/s, full steering travel, and a low-speed turning radius under 6 m. Eight suites and the static build pass; pause-screen graphics selection was verified in-browser.

## Traffic build 10

Low / Sharp keeps a 1.0 render pixel ratio and antialiasing instead of lowering resolution when FPS drops. Shadows, scenery detail and distance still scale down, while traffic density is independent of graphics: Light 36, Busy 72 (default), Heavy 96. More traffic and sharper rendering increase GPU load; Chromebook frame rates remain unverified.

Traffic stays in fixed lanes, including after recycling. Cars follow highway bends but never initiate lane changes. A nearest-leader following model provides bounded acceleration/braking, closer staggered spacing and replenishment around the player. Updated paint/glass and visible brake lights improve the supplied rally model; no new car models were added. Brake state is included in multiplayer snapshots.

Tests include 60 seconds of fixed-lane traffic and recycling, density, following brakes and full-size Low rendering. Eight suites/build pass; browser verified 72/96 cars, dense traffic ahead, pixel ratio 1.0 on Low and no load errors. This traffic revision was not retested with multiple clients.

## Free-drive interface update

Removed the crash counter and terminal crash limit. Impact physics, camera feedback and recovery remain. Place labels and server names now use fictional Northline districts.

Removed steering, lighting and traffic selectors. Graphics and camera preferences remain. The home screen presents the car and circuit; the driving HUD has an analog speed needle, digital speed, gear and RPM arc. The top-left live minimap expands to the whole circuit with M and marks other drivers. C cycles only between free chase and the original BMW interior. The wheel is extracted from the supplied interior geometry and rotates with steering; windshield transparency is adjusted while inside. Dashboard/mirror textures are the supplied model's textures, not live instruments or reflections.

Rebuilt highway and entrance barriers as continuous surfaces, moved ramp lights outside the lane, removed overlapping frontage pavement and nearby sidewalk/industrial clutter, and aligned the merge opening with collision boundaries.

Validation: all eleven test files and the static build pass. Browser checked the simplified menu, clear ramp, cockpit visibility, wheel animation, two-camera cycle, HUD and expanded map. No new public multiplayer deployment was performed.
