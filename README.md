# Northline — Midnight Run

![Northline loading screen](docs/loading.jpg)

Choose a drive in **Game modes**, pick your car, then select **Drive**. To meet friends, select the same mode before joining the same Multiplayer room. **Esc → Change mode** returns to the launcher. Only the selected world loads. The SVJ and P1 retain the existing admin restriction.

| Mode | Where you start | How it plays |
| --- | --- | --- |
| [Free Roam](docs/free-roam.jpg) | Shibuya, Tokyo | Explore [78 km of connected streets](docs/tokyo.jpg), shopping alleys and bay crossings alone or with friends. No AI vehicles. This is an original Tokyo-inspired layout. |
| [No Hesi](docs/no-hesi.jpg) | Westport on-ramp | Merge onto Skyline and weave through the expressways' 2,800 simulated vehicles. |
| [Racing](docs/oval.jpg) | [Your painted grid box](docs/grid.png) | Follow the cones for [one 1.95 km lap](docs/infield.jpg) through the banked turn and infield. Solo starts automatically. Online, everyone presses T to ready up. |

For direct links append `?mode=roam`, `?mode=hesi` or `?mode=racing`. Free Roam opens at night unless you already saved a sky preference.

In Racing the room clock starts a four-second countdown. Keep going past the first coned junction and take the diagonal into the infield at the end of the bank. Go through the dips and the eastern hairpin, then make the tight left back onto the straight. Reverse distance counts against your lap. The server or private host calculates order and crossing times from driver positions. Press T during a multiplayer lap to retire, then T on the results screen to request a rematch. A heat closes after all drivers finish or retire, or after three minutes.

## Play locally

Install Node.js, run `npm start`, and open http://127.0.0.1:4173. On Windows, **Start Game.cmd** does the same. No dependency installation is required.

- W / Up: accelerate. S / Down: brake. A / D or Left / Right: steer.
- Use Q for reverse after stopping, Space for the handbrake, B for recovery and R to restart a solo drive.
- Z / X: left / right indicator. Press it again to cancel; it also cancels itself once you have changed lane, or when the wheel comes back after a turn. The arrows on the dashboard work too.
- C: cycle the chase camera, the cockpit and the bonnet camera.
- Use T for a No Hesi roll race above 35 mph or the grid and rematch actions in Racing.
- Drag / scroll: orbit / zoom the chase camera. V: recenter it.
- M: open the whole network on the dashboard map (and back).
- Esc: pause, change graphics or the time of day.
- Gamepads and wheels (standard mapping): left stick steers, right / left trigger accelerate / brake, A or B handbrake, X reverse, Y camera, LB / RB indicators.

In No Hesi, follow the Westport ramp onto Skyline. Use a signed right-hand exit lane to reach street level.

## Interface

The UI is an original, quiet design in greys and light greys, like a car's centre screen: light rounded panels, upright Barlow type and nothing just for decoration.

| Menu | Driving |
| --- | --- |
| ![Main menu](docs/menu.jpg) | ![Driving with the dashboard](docs/drive.jpg) |
| **City map (M)** | **Pause** |
| ![City map](docs/map.jpg) | ![Pause screen](docs/pause.jpg) |

- **Loading screen:** key art, a thin progress bar and the live load status. It lifts as soon as the car can drive; load errors stay on screen.
- **Main menu:** the live 3D car between a light menu panel (Drive / Game modes / Garage / Camera / Multiplayer, arrow keys or mouse) and a settings card for each tab, with the date and time in Chicago above it.
- **Dashboard (top right):** one small light grey panel: MPH, P R N D with the current gear, a thin power bar, the clock and the frame rate, beside the map. The map turns with your car and shows both carriageways, the harbour and the sea, traffic (semis darker), race rivals and friends. It names where you are and what comes next (for example *Bay Bridge 0.6 mi*). M opens the city map across the top of the screen.
- **HUD:** points, combo and miles top left; close passes pop in as small banners (a near miss scores 250, a close call 400, more with a combo and half as much again past a semi); during a race the countdown, your place, the miles to go and the field sit top right; key hints fade after a few seconds; touch screens get rounded pedal buttons with the dashboard kept clear of them.
- **Pause:** points, miles and lap, Resume / Roll race / Settings / Restart, graphics and time of day, and a controls card.

The key art in `public/assets/ui/` was rendered in the game itself and graded to neutral grey. The in-game HUD uses no blur, backdrop filters or animated shadows, writes text only when it changes, and redraws the map canvas about 20 times a second, so it adds little work on Low.

## Garage

**Garage** in the main menu (or Pause → Settings) picks your car, repaints it and changes its number plates. Every change shows at once on the car behind the menu.

![Garage: car, paint, finish and number plates](docs/garage.jpg)

- **Car:** the BMW M4 Competition, the Lamborghini Aventador SVJ or the McLaren P1 (the SVJ and the P1 are for admins for now). Choosing either asks for the admin password once; after that both are unlocked in this browser until you press **Lock**. Each loads the first time it is picked, or when a friend turns up in one (about 7 MB for the SVJ, 16 MB for the P1 MSO), and takes the M4's place, also mid-drive: same speed and heading, its own physics, engine sound, cockpit and lamps.
- **Paint:** twelve colours (the model's own teal, white, black, greys, silver, red, yellow, orange, blue, violet and green) or any colour from the rainbow swatch's picker, in a metallic, gloss or matte finish.
- **P1 interior** — Pick Graphite (the default), Ivory, Saddle, Carmine, McLaren orange, MSO blue or a custom colour. While the picker has focus, the garage shows the cockpit. The seats, dashboard, doors and steering wheel change together. This setting stays in your browser and leaves the body, carbon and exterior accents alone.
- **Number plates** — Choose up to eight capitals, digits, spaces or dashes on a white or black NORTHLINE plate. The M4 has plates front and rear. The SVJ and P1 have a rear plate only. The M4's front plate replaces the model's own plate, which carried the modeller's watermark. The P1's US-size plate (305 × 152 mm) sits under its tail lamps.
- Each car has its own garage, saved in this browser. The SVJ starts in red gloss and the P1 in McLaren orange, each with your M4's plate. Other drivers in a private room or on a public server see which car you drive, its paint and your plates (your text, in your style). Only a known car, a plain `#rrggbb` colour and plate text cleaned to what a plate can hold are accepted from the network.

**About the admin lock:** the password is kept in the page as base64, which is an encoding, not encryption. Anyone who reads the page's source can decode it, and anyone who edits the page in their browser can unlock the car. It keeps the SVJ and the P1 out of casual hands, nothing more. The rooms server accepts either car from any driver; a real lock needs the server to check the password and to refuse the cars from players it has not unlocked.

## The No Hesi network

The map has about **276 miles (445 km)** of roads. About 215 miles are surface streets, with another 61.5 miles of expressways, connectors and ramps. Press **M** to see the whole network. Thin grey lines show city streets and the darker lines trace the expressways. Filled dots mark entrances and hollow dots mark exits. The small map points towards the nearest entrance and gives its straight-line distance.

- **The Bayshore Line** (21.3 mi, 34.3 km round) runs along the coast from the harbour in the west to East Bay: two 3-lane carriageways side by side (eastbound and westbound) on one deck with a concrete barrier down the middle, so traffic on the far carriageway is the oncoming side. Its bends are long and fast (1,000–2,400 m radius). At each end, out over the water, a turnaround takes it onto the other carriageway: the road swings right, sweeps round a wide left loop of 320 m radius (about 2.7 km from one carriageway to the other) and swings right again, so you carry speed round instead of crawling through a hairpin.
- **The Inner Ring** (6.0 mi, 9.7 km round) circles Downtown one way (anticlockwise on the map): three lanes 12 m up on a viaduct, tighter corners (360–600 m radius) that want a lift or a touch of the brakes at Bayshore speeds, and a 1.8 km tunnel under the park on its north side.
- **Skyline** runs for about 14.4 miles (23 km) above the central districts and around the northern ridge. The south straight passes over the Inner Ring.
- **Connections** include six ramps between expressways and another through the original harbour parking area. From Bayshore westbound, take Skyline near the airport. From Skyline, follow Inner Ring to reconnect with Bayshore.
- **Street access** includes five entrances and five exits. Keep right in the extra lane to take a signed exit. The ramps are clear of AI traffic. Local drivers keep to the outside lanes on city blocks.

| Expressway | Enter from | Exit to |
| --- | --- | --- |
| Skyline | Westport, Downtown, North Ridge | Midtown, Riverside, Uptown |
| Bayshore Line | Harbor, Airport | Harbor, East Bay |
| Inner Ring | Connect from either expressway | Follow a Bayshore connector |

**The No Hesi street network** includes the Westport meet, four gas stations, the northern switchbacks, a lake road, waterfront bridges and an airport runway. The switchbacks climb more than 50 m through the wooded hills of North Ridge. The gas stations are scenery and places to meet. The harbour parking area remains open on Bayshore.

Along the way:

- **Harbor** has a waterfront street grid, a fuel stop and the original parking area under rows of tall lamps.
- **Westport:** the docks, with slips cut into the quay; for 900 m the westbound deck runs directly above the eastbound one (the double deck, lit by ceiling strips). The westbound carriageway climbs onto it and moves across over the eastbound in long, gentle sweeps (450 m each), so you take them flat out.
- **Downtown, Midtown, Uptown and Riverside:** in and around the ring. The towers are tallest at the heart of Downtown, past 400 m; their glass is mirror-like, and behind every pane the shader draws a room (interior mapping: ceiling lights, blinds and a back wall), so the facades have depth and light up floor by floor after dark. A river runs from the bay inlet north through Downtown, under the ring's east side and on past Uptown to a lake; the park over the ring's tunnel is kept open.
- **The Bay Bridge:** a 1.2 km cable-stayed bridge with two pylons, climbing to 44.5 m over the bay inlet.
- **Industrial and the Airport Tunnel:** past the bridge the Bayshore drops into an open cutting between retaining walls and through a 1.2 km tunnel 10 m down under the airport channel, the airport on its peninsula beyond.
- **East Bay:** the city's eastern edge, where the east loop swings out over the sea.

![No Hesi on Skyline](docs/no-hesi.jpg)

**City streets** have one to three lanes each way. The asphalt, sidewalks, paired crossings, arrows, signals, lamps, shelters and street trees come from ModelMaker's street scene. The paint follows curved streets and changes with the lane count. Along the Skyline entrance you can take Foundry Lane or Railway Terrace to explore the blocks on either side of the ramp.

AI drivers run on the No Hesi expressways. Street traffic is disabled.

![North Ridge climb](docs/ridge.jpg)

Each driver sees the same layout. Buildings, lamps, signals and foliage are instanced, with distance limits tied to graphics quality. Road geometry, collision edges and the map share the same street definitions. The freeway decks use smooth transitions, concrete barriers and grade-separated crossings.

## Day and night

**Live · Central Time** puts the sun and moon where they really are over Chicago, on US Central Time (CST, or CDT in summer): sunrise and sunset come at the real times for the date, the sunlight warms towards evening, twilight glows after sunset, and the moon shows its real phase. Street lamps come on around sunset and go off around sunrise. Office windows fill through the morning and empty after six (and stay mostly dark at weekends); homes light up in the evening. **Day**, **Sunset** and **Night** fix the sky instead. Choose it in the menu or on the pause screen; the dashboard clock shows the time in the scene.

## No Hesi traffic

The three circuits share 2,800 persistent vehicles in proportion to road length. Each lane averages about 14 vehicles per km. The fleet includes 60% hatchbacks, 20% BMWs, 12% pickups and 8% semis. Each driver has a preferred speed (78–142 km/h, mostly around 108; semis 82–98), reaction time, headway, acceleration and braking, and the flow settles around 75–85 km/h with the slow-downs real dense traffic has.

- **Following:** they brake for slower vehicles and players and, after someone cuts in close, accept the short gap and let it grow back instead of stamping on the brakes. Semis are slow to pick up speed and slow to stop.
- **Lane changes:** they overtake when the next lane is clearly better, move back right afterwards, and let faster cars through. Before a change the driver waits, checks the gap again and eases across over a few seconds. They never pull out in front of a closing player or someone they would make brake hard. Semis keep out of the fast lane.
- **No walls:** a driver catching two vehicles side by side in the other lanes holds back until they split, so there is usually a way through to weave.
- **Lights:** every vehicle lights the lamps modelled on it, not boxes added on top. Tail lights glow after dark, brake lights come on whenever a driver brakes, headlights light up at night, and the indicators blink before every lane change. The hatchbacks flash the amber inner lens at the back and the outer end of each headlight; the pickups and semis flash their red stop lamps at the back, as American trucks do, and amber at the front. The BMWs light the M4's L-shaped blades, and their indicators sweep outwards through the lamp and along the light guides at the front.
- **Number plates:** every vehicle carries plates, front and rear: the hatchbacks and pickups on their bumpers and tailgates, the BMWs where the M4 has them; the semis keep the plates painted on their own model, on the tractor's front bumper and the trailer's back. The traffic draws from twenty made-up plates (a few personalised, a fifth of them black); another driver's car shows the plate they chose in their garage.

Traffic slows for the turnaround loops and the ring's tighter corners. Nearby vehicles are picked separately for each driver, so friends kilometres apart still meet the same shared population.

## Exhaust afterfire

[Compare the three bursts](docs/afterfire.png). The M4 has two pairs of outlets, the SVJ two raised pipes and the P1 a single broad outlet. In all three, sustained load followed by a rapid lift or a loaded upshift can produce a short flame. The effect runs on the same throttle and gear changes as the engine synth. Friends receive a burst event with each new ignition, independent of their render rate. It has no effect on acceleration.

This is a tuned-exhaust interpretation. [Science ABC](https://www.scienceabc.com/innovation/how-do-cars-shoot-flames-from-their-exhaust) describes residual fuel burning in a hot exhaust. Haltech explains [shift torque reduction](https://support.haltech.com/portal/en/kb/articles/torque-reduction) and [ignition cut and fuel in the exhaust](https://support.haltech.com/portal/en/kb/articles/traction-control-user-s-guide). Heat thresholds, colours and burst durations are game settings.

## Driving and racing

The BMW M4 Competition (G82, widebody) drives on a single-track model with combined-slip tyres, load transfer, the S58's torque curve (375 kW, 650 Nm), turbo lag and an 8-speed automatic, tuned to the factory figures: 1,725 kg, about 3.8 s to 100 km/h and 11 s to 200 km/h, 290 km/h limited (the M Driver's Package figure), 100–0 km/h in about 32 m. The widebody's wider tyres hold about 1.15 g in a bend (a little more at speed, as its wing adds downforce). The body pitches under braking and power and rolls in corners.

**The Lamborghini Aventador SVJ** (LP 770-4) uses the same model with its own numbers: the 6.5-litre naturally aspirated V12 (566 kW / 770 CV at 8,500 rpm, 720 Nm), the 7-speed ISR gearbox, Haldex all-wheel drive, about 1,770 kg with a driver, P Zero Corsa tyres (255/30 ZR20 front, 355/25 ZR21 rear) and more downforce. Simulated against Lamborghini's figures: 0–100 km/h in 2.8 s (2.8 s), 0–200 km/h in 8.4 s (8.6 s), about 350 km/h flat out (over 350), 100–0 km/h in 30 m (30 m), and about 1.3 g in a bend, rising to nearly 1.5 g at 280 km/h as the wing presses it down. It beats the M4 everywhere: quicker, faster, shorter stops and more grip. There is no turbo to wait for, all four wheels put the power down from a standstill, and the steering works exactly like the M4's. Its cockpit has the real car's left-hand-drive seat, its steering wheel turns with yours, and it is as cramped as the real one: a low roof and a long, shallow windscreen.

**The McLaren P1** uses the same model with its own numbers: the 3.8-litre twin-turbo V8 (542 kW / 737 PS at 7,500 rpm, 720 Nm) with an electric motor (132 kW, 260 Nm from a standstill) for 674 kW (916 PS) and 900 Nm together, the 7-speed dual-clutch gearbox, rear-wheel drive, 1,490 kg DIN (about 1,565 kg with a driver), P Zero Corsa tyres (245/35 R19 front, 315/30 R20 rear) and its wing and underfloor's downforce. Simulated against McLaren's figures: 0–100 km/h in 2.8 s (2.8 s), 0–200 km/h in 6.8 s (6.8 s), 0–300 km/h in 16.7 s (16.5 s), 350 km/h limited (350), 100–0 km/h in 30 m (30 m), and about 1.33 g in a bend, rising past 1.6 g at 280 km/h. It is as quick as the SVJ to 100 km/h and leaves it behind from there; the motor pulls the moment you press the throttle, before the turbos have built their boost. The MSO model has a left-hand-drive cockpit and a fixed raised carbon wing. Other drivers see the same wing on a lighter version of the car.

**Engine sound** comes from a real-time simulation of each car. Every cylinder is built from the engine's dimensions (bore, stroke, con rod, compression ratio, valve sizes, lift and timing) and fires in the real order (the M4's S58 straight-six 1-5-3-6-2-4, the SVJ's V12 1-7-4-10-2-8-6-12-3-9-5-11, the P1's flat-plane V8 1-5-3-7-4-8-2-6). Each cycle it breathes through its valves, burns its charge (a Wiebe heat release) and blows down into its exhaust port as the valve opens: that pulse, sharp at full load, soft on a closed throttle and nothing but pumped air in the fuel cut, is the sound. The pulses travel as pressure waves through each cylinder's primary, the collectors (each bank its own), the turbines, catalysts, pipes and silencers to the tailpipes, which radiate them; the intake works the same way in reverse. The pressure at each exhaust valve also drives a short pulse with its own timing and strength. Each car has a different low resonance and high-frequency rasp. Short reflections reach the two ears at different times. The rev bar and sound rise together as the clutch takes up, fall during an upshift and blip on a downshift. The throttle, boost and gear come from the car's physics, and the power the model's cylinders make at the rated revs comes out a little above each engine's rated output (8–25%, about what friction takes). On top of that: the turbos' whistle, spool and blow-off valve (with the P1's flutter), the P1's electric motor and inverter whine, unburnt fuel popping in the hot exhaust as you lift off and fading as it cools, the cut of a full-throttle upshift and the limiter bouncing the revs. From the cockpit the exhaust is muffled and boomier and the engine behind you comes forward; in the tunnels, under the double deck and between the cuttings' walls the sound echoes back. It runs on the audio thread (an AudioWorklet) where the game is served over HTTPS or from localhost, and in a script processor elsewhere. Tyre squeal, wind, road roar, passing traffic and the indicator relay play around it.

**Steering:** the keys turn a steering wheel progressively: a tap is a small correction and a held key full lock, reached in about a tenth of a second at speed, and the wheel snaps straight when you let go. With the assists on (the default) the wheel asks for a rate of turn. Full lock is all the grip the tyres have at your speed (about 1.15–1.2 g, without the front tyres ploughing past their grip; half lock is half that). Nothing steers for you: with the wheel straight the car goes straight, in a bend too, so you turn into every corner yourself and hold the key (or tap it) for as much turn as you want. The car answers within a few hundredths of a second, and when you let go it stops turning where it points: no swing back, so the next key goes straight into the next move. A sliding tail is caught with opposite lock; stability control brakes a front wheel if the car still rotates too fast, and traction control and ABS leave room for cornering grip. A gamepad or wheel sets the lock directly. Go into a bend too fast for the tyres with the wheel held well over (past 60% of its lock) and the bend assist backs off for you, the way a driver would: looking a second ahead, it eases the throttle first, then brakes gently (the brake lights come on), braking the inside wheels a little harder to help the nose in, so the car makes the bend instead of running wide into the wall. It leaves the car alone while the bend is within grip or the wheel is near straight, and it is off with the assists. Touch the outside wall in a bend and the car glances off and steers away: the wall stops it sliding into the barrier without kicking the tail, which used to swing the nose back into the wall at every touch and pin the car there. The turnaround loops (320 m) go at about 220 km/h (137 mph) in the M4, 240 km/h (150 mph) in the SVJ and 250 km/h (157 mph) in the P1; the Inner Ring's corners (360–600 m) at 235–305 km/h (145–190 mph) in the M4; the Bayshore's bends are flat out. A climb slows you, a crest lightens the car, and walls and other vehicles push back.

**Chase camera:** low and close behind the car like a sim racer's chase cam (2 m up and 5.9 m back, looking a few degrees down), locked to the car's heading so the car stays square on screen and the view turns the moment the car does. On Balanced and up the edges of the frame streak with speed while the car and the road ahead stay sharp (with the Camera motion setting). The car is drawn between its 240 Hz physics steps, so it moves smoothly at any frame rate.

**Cockpit:** C switches to the driver's seat of either car. The cabin is lit a little brighter than the glare outside would leave it, as your eyes would adjust, so the dashboard, the wheel and the trim show their detail by day and at night; the darker a surface, the more it is lifted, so bright trim does not wash out. The outside views, the paint and the glass are unchanged.

**Lights:** your car's brake lights come on as you brake (or the bend assist does). The M4's reverse lamps light when you back up. Z / X (or LB / RB) work the indicators: they tick on the dash and sweep outwards along the lamps as the M4's sequential indicators do. The SVJ lights its Y-shaped tail lamps and headlights, the brake strip under its wing and its amber indicators front and rear. The P1, as the US car does, lights the C-shaped LED strips round its tail for its tail lamps, brake lamps and indicators, the brake lamp on its roof scoop, its headlamps and the eyebrow blades above them, white running lights that flash amber as its front indicators. Friends in your room see your brake lights and indicators.

**Roll races:** press T above 35 mph on Skyline, the Bayshore Line or the Inner Ring (not on a turnaround, a ramp or in the parking area). With no other player within 300 m, three AI BMWs line up beside you for a 4-mile race (2.7 miles on the Inner Ring, under half a lap); take an exit and the race is over. They plan their line through traffic several seconds ahead, brake for bends and slower vehicles, and use the hard shoulder to get past jams. A light catch-up keeps the race close. In a room, a race starts for everyone near you: players within 300 m of the start join during the countdown. The race panel shows your place, the gaps and the finish times.

## Graphics

| Preset | What it adds |
| --- | --- |
| **Low** | No post-processing, shadows or anti-aliasing, the nearest city only, simpler tower glass (lit rooms without the 3D interiors) and lighter traffic models: built for Chromebooks and laptops. When the frame rate falls under about 50 fps the resolution drops (to 60% at the least) and it climbs back when the frame rate recovers. From the cockpit the car's interior draws with lighter materials and the parts you cannot see from the seat are skipped; the street lighting adds up the two nearest lamps instead of three, and is skipped by day while the lamps are off. |
| **Balanced** | Bloom on lamps, headlights and windows, 4× MSAA, shadows, headlights that light the road, the outer city. |
| **High** | Sharper shadows, real lights at the nearest street lamps, more traffic drawn further out, and the city reflected in the towers' glass (a live reflection probe). |
| **Ultra** | Ambient occlusion, 4096 shadows, a damp road. |
| **MAX** | Renders at 1.5× the screen resolution, a wet, reflective road, eight live street lights and the furthest draw distance: meant for a fast desktop GPU (MAX has been checked in a software renderer, not yet on a real one). |

Traffic count, simulation and physics are identical on every preset; presets change only what is drawn. The FPS counter reports local performance.

## Multiplayer

**Private rooms:** choose Multiplayer → Private room, then give your friend the code. They choose Join room. Up to four drivers connect over WebRTC. The host shares traffic in No Hesi and manages the race clock in Racing. Keep the host's game open and active. Restrictive networks can still block direct WebRTC connections; no TURN relay is provisioned.

**Public rooms:** Quick Join and the optional server list support three rooms per mode with up to 20 drivers each. A running Node host serves both the game and `/api` endpoints. The server owns expressway traffic and sends each driver the vehicles around them; drivers are non-colliding ghosts. Each new session gets a separate starting spot in the selected mode. Race packets from other players are checked before they are trusted. Room state is in memory and resets on server restart.

**The existing static Vercel deployment has no room backend.** It can run solo and private rooms but cannot provide public Quick Join. The UI disables public joining when the API is unavailable.

To host public rooms after merging this PR:

1. Connect `akkofunds/northline` in Render and create a Blueprint from the included `render.yaml` (Node web service).
2. Deploy it, then use the resulting HTTPS game link for everyone. Both the game and room API are served there; no separate URL configuration is needed.
3. The included free plan can sleep when idle and is suitable for trying the prototype. See [Render's free-service limits](https://render.com/docs/free). The Blueprint follows [Render's specification](https://render.com/docs/blueprint-spec).

A Dockerfile is also included for a Node/container host. For trusted LAN play, set `$env:HOST='0.0.0.0'` in PowerShell before `npm start`, then friends open this PC's LAN IP on port 4173. Localhost links only work on this PC. No public deployment has been performed by this PR.

## Build and validation

Run `npm test` to check the road geometry and clearance, traffic, car physics, audio, garage, races, lighting and multiplayer protocols. The street tests check local traffic paths, paint widths, scenery credits, setbacks, elevations and connectivity. They drive out from all 20 starting positions and verify that position, speed and heading carry over at each ramp. Run `npm run build` to create the static site in `dist`. Public rooms require the Node server.

To check a multiplayer drive locally, start the server and join the same public room in two browser windows. Select No Hesi and merge onto Skyline and take the Midtown exit. Confirm that the second window still sees the same driver. Press R to return to your own spot at the meet.

## Scope and assets

### Racing scene

[Cartoon Race Track – Oval](https://sketchfab.com/3d-models/cartoon-race-track-oval-f88b33a3a65c4965b03578dc7f4f6eb4) by [RCC Design](https://sketchfab.com/retrovalorem), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original 320,685,440-byte GLB is stored losslessly in `public/assets/oval`. Run `node tools/pack-oval.mjs path/to/source.glb` to regenerate the chunks. The reconstruction test verifies the original SHA-256.

The renderer uses the supplied geometry, trees, lights, scenery and signs. It adapts legacy specular-gloss materials for Three.js and animates the start lights. MAX with an 8192-capable GPU selects the original textures at scene load. Other presets use smaller WebP copies of eight large maps. The driving samples in `oval-path.js` trace the bank and infield meshes, with the grid taken from the painted start positions. The track mesh is unchanged.

This is an independent browser prototype: an original city and road network in the spirit of night-time highway traffic-weaving, not a recreation of any existing game's map. It does not use Assetto Corsa technology, model deformation, accounts or anti-cheat.

- BMW M4: user-supplied `bmw-m4-widebody-wwwvecarzcom.zip`; no license file supplied.
- Lamborghini Aventador SVJ (`public/assets/aventador.glb`): "2019 Lamborghini Aventador SVJ" by Ddiaz Design (https://sketchfab.com/ddiaz-design), https://sketchfab.com/3d-models/2019-lamborghini-aventador-svj-1910d24bbad34fdda0c4fe30f01b3cc1, licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), user-supplied as `lamborghini-aventador.zip`. Changes: transforms baked, meshes joined per part and material, unused vertex data and the glass's transmission removed, scaled to the real car's 4,943 mm and turned nose-forward; the wheels centred on their hubs, the brake calipers split by corner and the steering wheel put on its own node so they can move.
- The McLaren P1 MSO in `public/assets/p1.glb` is adapted from [FREE - McLaren P1 MSO](https://sketchfab.com/3d-models/free-mclaren-p1-mso-c7687064e08c4be9a0af88e98bcf0a8e) by [bohmerang](https://sketchfab.com/bohmerang), supplied as `free_-_mclaren_p1_mso.glb`. The original model and this model adaptation are licensed under [CC BY-NC-SA 4.0 (Attribution-NonCommercial-ShareAlike)](https://creativecommons.org/licenses/by-nc-sa/4.0/). For Northline we rescaled and reoriented the car, welded vertices, simplified the tyres and mechanical parts, separated the wheels, calipers, steering wheel and lamp faces, adjusted glass, paint and cabin materials, and removed the blank plate. Both the main model and the lighter multiplayer scene retain the raised wing and its supports and share textures and vertex data.
- Rally car (the hatchback traffic): user-supplied `rally_car_unity3d.glb`; no separate license supplied.
- Semi (`public/assets/semi.glb`): "semi truck" by zairiqzairiq (https://sketchfab.com/zairiqzairiq), https://sketchfab.com/3d-models/semi-truck-672abd5b5e5b4cd9baf20c528a9e2f77, licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: re-oriented and scaled for the traffic, textures packed into one atlas.
- Pickup (`public/assets/pickup.glb`): "Gmc Sierra Work Truck" by Renafox (https://sketchfab.com/kryik1023), https://sketchfab.com/3d-models/gmc-sierra-work-truck-1fae2b50fbe14d2c98296a2560a38399, licensed **CC BY-NC 4.0** (https://creativecommons.org/licenses/by-nc/4.0/). Changes: re-oriented and scaled for the traffic, textures resized. **NonCommercial:** this model may not be used in a commercial release; replace it before selling or monetising the game.
- Skyscrapers (`public/assets/skyscrapers.glb`): "Low Poly Skyscrapers" by exleute (https://sketchfab.com/exleute), https://sketchfab.com/3d-models/low-poly-skyscrapers-4d51f4281a8649528569021411820d28, licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: split into seven towers, glass panes tagged for the window shader, roofs and base plates merged into one part, a core added and set back behind the glass.
- Three.js r170 and its post-processing add-ons (`public/assets/jsm/`): MIT, https://github.com/mrdoob/three.js
- PeerJS 1.5.4: MIT, https://github.com/peers/peerjs
- Barlow font: SIL Open Font License 1.1, The Barlow Project Authors, https://github.com/jpt/barlow (`public/assets/fonts/OFL.txt`).
- UI key art and README screenshots: rendered from this game.
- The expressway network, the city, the street lighting, the sky, the engine models behind the car sounds and the tunnels' echo are procedural and were created for this project. Cockpits and steering wheels: the supplied BMW geometry and the SVJ and P1 models' own. The number plates added to the P1 and the traffic are this project's own.

### Street scenery

[Game Ready City Buildings Pack](https://sketchfab.com/3d-models/game-ready-city-buildings-pack-f1cde08f5aea4b30a9c6d2cbae2ed89e) by [ModelMaker](https://sketchfab.com/mireubay1) is credited under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). **This pack is for noncommercial use.** The adapted buildings are in `metropolis.glb`. The road textures, markings, lights, street furniture and tree are in `streetkit.glb`. These versions use selected and recentered meshes, material batching, some simplified geometry and resized WebP textures. The game repeats the road materials and animates the signal lenses.

The eight supplied assets below are credited under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The versions in `public/assets/city/` use selected meshes, baked transforms, material batching, simplified geometry and compressed WebP textures. The oak includes a lower detail version for the surrounding woodland.

- [Low-poly City Buildings](https://sketchfab.com/3d-models/low-poly-city-buildings-e0209ac5bb684d2d85e5ade96c92d2ff) by [smooth998](https://sketchfab.com/smooth998) in `midrise.glb`
- [CCity Building Set 1](https://sketchfab.com/3d-models/ccity-building-set-1-a2d5c7bfcc2148fb8994864c43dfcc97) by Neberkenezer (https://sketchfab.com/neberkenezer) in `blocks.glb`
- [Gas station](https://sketchfab.com/3d-models/gas-station-eeb913b90b4344ddbd7852f82a7ef160) by Elbolillo (https://sketchfab.com/Elbolilloduro) in `fuel.glb`
- [Hero Mountain](https://sketchfab.com/3d-models/hero-mountain-83b3fd690ea44e988d086d5165a5f2ca) by solararchitect (https://sketchfab.com/solararchitect) in `mountain.glb`
- [Low Poly Tree Scene Free](https://sketchfab.com/3d-models/low-poly-tree-scene-free-89daa5e21f0d4f08a59dba0d566e88bd) by Nicholas-3D (https://sketchfab.com/Nicholas01) in `oak.glb`
- [Maple tree](https://sketchfab.com/3d-models/maple-tree-4b27adcf92f644bdabf8ecc6c5bef399) by atrodler (https://sketchfab.com/atrodler) in `maple.glb`
- [Photorealistic Bush](https://sketchfab.com/3d-models/photorealistic-bush-8db54bf299954daa9ee29b233e923672) by Adrian Sheremet (https://sketchfab.com/adriansheremet) in `bush.glb`
- [Road Traffic Sign](https://sketchfab.com/3d-models/road-traffic-sign-13eeb2da01c046a1a0fc8ce8a7e262ab) by Solarliu (https://sketchfab.com/jacky15621419) in `signals.glb`
