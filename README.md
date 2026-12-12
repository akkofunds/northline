# Northline — Midnight Run

![Northline loading screen](docs/loading.jpg)

Driving in the browser on an original, elevated city expressway, by day or night on Chicago's clock: the supplied BMW M4 in your own paint and number plates (and, for admins, a Lamborghini Aventador SVJ and a McLaren P1), each with an engine sound synthesised from its own engine, 1,000 traffic vehicles (hatchbacks, BMWs, pickups and semis) to weave through, roll races against AI rivals or friends, and five graphics presets from Low to MAX. The game lives at `/`.

## Play locally

Install Node.js, run `npm start`, and open http://127.0.0.1:4173. On Windows, **Start Game.cmd** does the same. No dependency installation is required.

- W / Up: accelerate. S / Down: brake. A / D or Left / Right: steer.
- Q: reverse after stopping. Space: handbrake. B: recover. R: return your car to the meet; the map and live traffic stay unchanged.
- Z / X: left / right indicator. Press it again to cancel; it also cancels itself once you have changed lane, or when the wheel comes back after a turn. The arrows on the dashboard work too.
- C: cycle the chase camera, the cockpit and the bonnet camera.
- T: start a roll race (above 35 mph on the expressway), or cancel one.
- Drag / scroll: orbit / zoom the chase camera. V: recenter it.
- M: open the whole loop on the dashboard map (and back).
- Esc: pause, change graphics or the time of day.
- Gamepads and wheels (standard mapping): left stick steers, right / left trigger accelerate / brake, A or B handbrake, X reverse, Y camera, LB / RB indicators.

You start at **Northline Meet**, the harbour car park beside the eastbound carriageway. Drive out onto the expressway; it never ends. At each end of the city a wide loop turns you onto the other carriageway, so the drive is one endless 13.3 mi (21.5 km) lap. Crashes affect the car but never end the session.

## Interface

The UI is an original, quiet design in greys and light greys, like a car's centre screen: light rounded panels, upright Barlow type and nothing just for decoration.

| Menu | Driving |
| --- | --- |
| ![Main menu](docs/menu.jpg) | ![Driving with the dashboard](docs/drive.jpg) |
| **Full-loop map (M)** | **Pause** |
| ![Full-loop map](docs/map.jpg) | ![Pause screen](docs/pause.jpg) |

- **Loading screen:** key art, a thin progress bar and the live load status. It lifts as soon as the car can drive; load errors stay on screen.
- **Main menu:** the live 3D car between a light menu panel (Drive / Session / Garage / Camera / Multiplayer, arrow keys or mouse) and a settings card for each tab, with the date and time in Chicago above it.
- **Dashboard (top right):** one small light grey panel: MPH, P R N D with the current gear, a thin power bar, the clock and the frame rate, beside the map. The map turns with your car and shows both carriageways, the harbour and the sea, traffic (semis darker), race rivals and friends. It names where you are and what comes next (for example *Bay Bridge 0.6 mi*). M opens the whole loop across the top of the screen.
- **HUD:** points, combo and miles top left; close passes pop in as small banners (a near miss scores 250, a close call 400, more with a combo and half as much again past a semi); during a race the countdown, your place, the miles to go and the field sit top right; key hints fade after a few seconds; touch screens get rounded pedal buttons with the dashboard kept clear of them.
- **Pause:** points, miles and lap, Resume / Roll race / Settings / Restart, graphics and time of day, and a controls card.

The key art in `public/assets/ui/` was rendered in the game itself and graded to neutral grey. The in-game HUD uses no blur, backdrop filters or animated shadows, writes text only when it changes, and redraws the map canvas about 20 times a second, so it adds little work on Low.

## Garage

**Garage** in the main menu (or Pause → Settings) picks your car, repaints it and changes its number plates. Every change shows at once on the car behind the menu.

![Garage: car, paint, finish and number plates](docs/garage.jpg)

- **Car:** the BMW M4 Competition, the Lamborghini Aventador SVJ or the McLaren P1 (the SVJ and the P1 are for admins for now). Choosing either asks for the admin password once; after that both are unlocked in this browser until you press **Lock**. Each loads the first time it is picked, or when a friend turns up in one (about 7 MB for the SVJ, 8 MB for the P1), and takes the M4's place, also mid-drive: same speed and heading, its own physics, engine sound, cockpit and lamps.
- **Paint:** twelve colours (the model's own teal, white, black, greys, silver, red, yellow, orange, blue, violet and green) or any colour from the rainbow swatch's picker, in a metallic, gloss or matte finish.
- **Number plates:** up to eight capitals, digits, spaces or dashes on a white or black NORTHLINE plate, front and rear (the SVJ carries only a rear plate). The M4's front plate replaces the model's own plate, which carried the modeller's watermark; the P1 came without plates and gets a US-size plate (305 x 152 mm) on its nose and under its tail lamps.
- Each car has its own garage, saved in this browser. The SVJ starts in red gloss and the P1 in McLaren orange, each with your M4's plate. Other drivers in a private room or on a public server see which car you drive, its paint and your plates (your text, in your style). Only a known car, a plain `#rrggbb` colour and plate text cleaned to what a plate can hold are accepted from the network.

**About the admin lock:** the password is kept in the page as base64, which is an encoding, not encryption. Anyone who reads the page's source can decode it, and anyone who edits the page in their browser can unlock the car. It keeps the SVJ and the P1 out of casual hands, nothing more. The rooms server accepts either car from any driver; a real lock needs the server to check the password and to refuse the cars from players it has not unlocked.

## The Northline map

Northline City Expressway is one closed 13.3 mi (21.5 km) loop through an original harbour city: two 3-lane carriageways side by side (eastbound A, westbound B) on one deck with a concrete barrier down the middle, joined at each end by a wide turnaround loop, so traffic on the far carriageway is the oncoming side.

- **Harbour:** the meet car park with tall lamp rows, the start of the climb onto the viaducts.
- **Downtown:** the expressway rides 16–24 m up between towers; for 600 m the westbound deck runs directly above the eastbound one (the stacked section, lit by ceiling strips). The towers are tallest here, past 400 m at the heart of downtown; their glass is mirror-like, and behind every pane the shader draws a room (interior mapping: ceiling lights, blinds and a back wall), so the facades have depth and light up floor by floor after dark.
- **Riverside and the Bay Bridge:** a river runs beside the road into the bay, with a straight canal from it down to the sea; then a 940 m cable-stayed bridge with two pylons, climbing to 42.5 m over the bay inlet.
- **Industrial sweepers and the Airport Tunnel:** fast clothoid bends, then the road drops into an open cutting between retaining walls and through a 725 m tunnel 8.5 m below ground.
- **Turnarounds:** off the end of each carriageway the road swings right, sweeps round a wide left loop (180 m radius, about 1.4 km round, elevated in the east and at grade by the harbour in the west) and swings right again onto the other carriageway, so you carry speed round instead of crawling through a hairpin.

Grades reach 6.3%, the decks stay flat across through every bend (no banking), and where the carriageways cross there is at least 7.8 m of headroom. Every corner is a clothoid (the curvature builds up smoothly), so the road flows like a real expressway. The city is generated with a fixed seed, so every player sees the same one: a street grid with sodium-lit streets and working traffic lights, about 4,300 skyscrapers with windows that light up at night, the harbour and the sea. Every building is one of the seven modelled tower designs, from 55 m in the harbour and the industrial district up to the downtown giants, always with believable storeys (3.2 m or more). Near the road you see the full model with its window frames; further out its glass and core; in the distance a glass box of the same size, which hands over to the model as you approach. The land runs on past the city to the horizon with a natural coastline all round and quay walls along the water, and the road meets water only on the bridge. The expressway itself has concrete parapets, one central barrier where the carriageways run side by side (no gap between them), box girders, portal piers where one deck crosses another, and street lamps on the median.

## Day and night

**Live · Central Time** (the default) puts the sun and moon where they really are over Chicago, on US Central Time (CST, or CDT in summer): sunrise and sunset come at the real times for the date, the sunlight warms towards evening, twilight glows after sunset, and the moon shows its real phase. Street lamps come on around sunset and go off around sunrise. Office windows fill through the morning and empty after six (and stay mostly dark at weekends); homes light up in the evening. **Day**, **Sunset** and **Night** fix the sky instead. Choose it in the menu or on the pause screen; the dashboard clock shows the time in the scene.

## Traffic

1,000 persistent vehicles drive the loop, about 15 per km per lane: 60% hatchbacks, 20% BMWs, 12% pickups and 8% semis. Each driver has a preferred speed (78–142 km/h, mostly around 108; semis 82–98), reaction time, headway, acceleration and braking, and the flow settles around 75–85 km/h with the slow-downs real dense traffic has.

- **Following:** they brake for slower vehicles and players and, after someone cuts in close, accept the short gap and let it grow back instead of stamping on the brakes. Semis are slow to pick up speed and slow to stop.
- **Lane changes:** they overtake when the next lane is clearly better, move back right afterwards, and let faster cars through. Before a change the driver waits, checks the gap again and eases across over a few seconds. They never pull out in front of a closing player or someone they would make brake hard. Semis keep out of the fast lane.
- **No walls:** a driver catching two vehicles side by side in the other lanes holds back until they split, so there is usually a way through to weave.
- **Lights:** every vehicle lights the lamps modelled on it, not boxes added on top. Tail lights glow after dark, brake lights come on whenever a driver brakes, headlights light up at night, and the indicators blink before every lane change. The hatchbacks flash the amber inner lens at the back and the outer end of each headlight; the pickups and semis flash their red stop lamps at the back, as American trucks do, and amber at the front. The BMWs light the M4's L-shaped blades, and their indicators sweep outwards through the lamp and along the light guides at the front.
- **Number plates:** every vehicle carries plates, front and rear: the hatchbacks and pickups on their bumpers and tailgates, the BMWs where the M4 has them; the semis keep the plates painted on their own model, on the tractor's front bumper and the trailer's back. The traffic draws from twenty made-up plates (a few personalised, a fifth of them black); another driver's car shows the plate they chose in their garage.

Traffic slows for the turnaround loops and the tighter bends. Nearby vehicles are picked separately for each driver, so friends kilometres apart still meet the same shared population.

## Driving and racing

The BMW M4 Competition (G82, widebody) drives on a single-track model with combined-slip tyres, load transfer, the S58's torque curve (375 kW, 650 Nm), turbo lag and an 8-speed automatic, tuned to the factory figures: 1,725 kg, about 3.8 s to 100 km/h and 11 s to 200 km/h, 290 km/h limited (the M Driver's Package figure), 100–0 km/h in about 32 m. The widebody's wider tyres hold about 1.15 g in a bend (a little more at speed, as its wing adds downforce). The body pitches under braking and power and rolls in corners.

**The Lamborghini Aventador SVJ** (LP 770-4) uses the same model with its own numbers: the 6.5-litre naturally aspirated V12 (566 kW / 770 CV at 8,500 rpm, 720 Nm), the 7-speed ISR gearbox, Haldex all-wheel drive, about 1,770 kg with a driver, P Zero Corsa tyres (255/30 ZR20 front, 355/25 ZR21 rear) and more downforce. Simulated against Lamborghini's figures: 0–100 km/h in 2.8 s (2.8 s), 0–200 km/h in 8.4 s (8.6 s), about 350 km/h flat out (over 350), 100–0 km/h in 30 m (30 m), and about 1.3 g in a bend, rising to nearly 1.5 g at 280 km/h as the wing presses it down. It beats the M4 everywhere: quicker, faster, shorter stops and more grip. There is no turbo to wait for, all four wheels put the power down from a standstill, and the steering works exactly like the M4's. Its cockpit has the real car's left-hand-drive seat, its steering wheel turns with yours, and it is as cramped as the real one: a low roof and a long, shallow windscreen.

**The McLaren P1** uses the same model with its own numbers: the 3.8-litre twin-turbo V8 (542 kW / 737 PS at 7,500 rpm, 720 Nm) with an electric motor (132 kW, 260 Nm from a standstill) for 674 kW (916 PS) and 900 Nm together, the 7-speed dual-clutch gearbox, rear-wheel drive, 1,490 kg DIN (about 1,565 kg with a driver), P Zero Corsa tyres (245/35 R19 front, 315/30 R20 rear) and its wing and underfloor's downforce. Simulated against McLaren's figures: 0–100 km/h in 2.8 s (2.8 s), 0–200 km/h in 6.8 s (6.8 s), 0–300 km/h in 16.7 s (16.5 s), 350 km/h limited (350), 100–0 km/h in 30 m (30 m), and about 1.33 g in a bend, rising past 1.6 g at 280 km/h. It is as quick as the SVJ to 100 km/h and leaves it behind from there; the motor pulls the moment you press the throttle, before the turbos have built their boost. Its cockpit has the real car's left-hand-drive seat and steering wheel.

**Engine sound:** each engine is synthesised the way it makes its sound, from the physics' revs, throttle and boost: every cylinder's exhaust pulse in the engine's real firing order (the M4's straight-six 1-5-3-6-2-4, the SVJ's V12 1-7-4-10-2-8-6-12-3-9-5-11, the P1's flat-plane V8 1-5-3-7-4-8-2-6), each bank's pulses through its own headers, pipe and silencers, no two cylinders or cycles quite alike. Around that: the intake's roar, the turbos' whistle, spool and blow-off valve (with the P1's flutter), the P1's electric motor and inverter whine, crackle that bursts as you lift off and then fades, the crack of a full-throttle upshift's ignition cut and the limiter bouncing the revs. From the cockpit the exhaust is muffled and boomier and the engine behind you comes forward. It runs on the audio thread (an AudioWorklet) where the game is served over HTTPS or from localhost, and in a script processor elsewhere. Tyre squeal, wind, road roar, passing traffic and the indicator relay play around it.

**Steering:** the keys turn a steering wheel progressively: a tap is a small correction and a held key full lock, reached in about a tenth of a second at speed, and the wheel snaps straight when you let go. With the assists on (the default) the wheel asks for a rate of turn. Full lock is all the grip the tyres have at your speed (about 1.15–1.2 g, without the front tyres ploughing past their grip; half lock is half that). Nothing steers for you: with the wheel straight the car goes straight, in a bend too, so you turn into every corner yourself and hold the key (or tap it) for as much turn as you want. The car answers within a few hundredths of a second, and when you let go it stops turning where it points: no swing back, so the next key goes straight into the next move. A sliding tail is caught with opposite lock; stability control brakes a front wheel if the car still rotates too fast, and traction control and ABS leave room for cornering grip. A gamepad or wheel sets the lock directly. The turnaround loops (180 m) go at about 160 km/h (100 mph), the downtown bends (200–250 m) at 170–190 km/h (105–120 mph) and the Riverside bends (about 460 m) at about 260 km/h. A climb slows you, a crest lightens the car, and walls and other vehicles push back.

**Chase camera:** low and close behind the car like a sim racer's chase cam (2 m up and 5.9 m back, looking a few degrees down), locked to the car's heading so the car stays square on screen and the view turns the moment the car does. On Balanced and up the edges of the frame streak with speed while the car and the road ahead stay sharp (with the Camera motion setting). The car is drawn between its 240 Hz physics steps, so it moves smoothly at any frame rate.

**Cockpit:** C switches to the driver's seat of either car. The cabin is lit a little brighter than the glare outside would leave it, as your eyes would adjust, so the dashboard, the wheel and the trim show their detail by day and at night; the darker a surface, the more it is lifted, so bright trim does not wash out. The outside views, the paint and the glass are unchanged.

**Lights:** your car's brake lights come on as you brake. The M4's reverse lamps light when you back up. Z / X (or LB / RB) work the indicators: they tick on the dash and sweep outwards along the lamps as the M4's sequential indicators do. The SVJ lights its Y-shaped tail lamps and headlights, the brake strip under its wing and its amber indicators front and rear. The P1, as the US car does, lights the C-shaped LED strips round its tail for its tail lamps, brake lamps and indicators, the brake lamp on its roof scoop, its headlamps and the eyebrow blades above them, white running lights that flash amber as its front indicators. Friends in your room see your brake lights and indicators.

**Roll races:** press T above 35 mph on the expressway. With no other player within 300 m, three AI BMWs line up beside you for a 4-mile race. They plan their line through traffic several seconds ahead, brake for bends and slower vehicles, and use the hard shoulder to get past jams. A light catch-up keeps the race close. In a room, a race starts for everyone near you: players within 300 m of the start join during the countdown. The race panel shows your place, the gaps and the finish times.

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

**Private rooms:** choose Multiplayer → Private room, then give your friend the code. They choose Join room. Up to four drivers share the complete 1,000-vehicle fleet in small WebRTC packets, and race each other. Keep the host's game open and active. Restrictive networks can still block direct WebRTC connections; no TURN relay is provisioned.

**Public rooms:** Quick Join and the optional server list support three rooms with up to 20 drivers each. A running Node host serves both the game and `/api` endpoints. The server owns traffic and sends each driver the vehicles around them; drivers are non-colliding ghosts. New sessions get their own spot in the meet car park. Race packets from other players are checked before they are trusted. Room state is in memory and resets on server restart.

**The existing static Vercel deployment has no room backend.** It can run solo and private rooms but cannot provide public Quick Join. The UI disables public joining when the API is unavailable.

To host public rooms after merging this PR:

1. Connect `akkofunds/northline` in Render and create a Blueprint from the included `render.yaml` (Node web service).
2. Deploy it, then use the resulting HTTPS game link for everyone. Both the game and room API are served there; no separate URL configuration is needed.
3. The included free plan can sleep when idle and is suitable for trying the prototype. See [Render's free-service limits](https://render.com/docs/free). The Blueprint follows [Render's specification](https://render.com/docs/blueprint-spec).

A Dockerfile is also included for a Node/container host. For trusted LAN play, set `$env:HOST='0.0.0.0'` in PowerShell before `npm start`, then friends open this PC's LAN IP on port 4173. Localhost links only work on this PC. No public deployment has been performed by this PR.

## Build and validation

`npm test` runs 28 test files: the loop (continuity across the seam, elevation and grades, turnaround radius, headroom where the decks cross, the bridge, tunnel and meet), the car (acceleration, top speed, braking, grip, steering that answers at once, stops where it points without swinging back and never turns by itself, lane changes and bends on the keys, stability control, pitch and roll, grades, reverse, walls and contact), races (packet checks, start rules, the AI's pace and clean driving through traffic, joining a player's race), the traffic (1,000 vehicles all round the loop, lane changes and walls), the lamps (each model's own lenses, the blink and the sequential sweep, the indicator stalk), the dashboard readout, the sun and moon over Chicago (sunrise and sunset times, the CST/CDT switch, the moon's phase, window lighting by the hour), the map (a continuous coastline, no ground over the water, land past the city edge, the road off the water, the cuttings open from wall to wall), the towers (the model file, cores kept behind the glass, fitting towers to city lots with believable storeys, every building a modelled tower on land and clear of the road, and every tower in view drawn as its model or its box on every preset), the graphics presets and dynamic resolution, the Low cockpit's lighter materials, the garage (paint and plate checks, saving, the plate textures and where they sit on the model), the Aventador SVJ (its size, wheelbase, tracks and tyres, the rig's steering, rolling wheels, calipers, steering wheel and cockpit glass, its own lamps, other drivers' copies, its physics against Lamborghini's figures, the admin lock and its base64 password, a garage for each car, changing cars on the road), the McLaren P1 (its size, wheelbase and tyres, the rig, its own lamps, the cockpit's light box, other drivers' copies, its physics against McLaren's figures and the electric motor, the admin lock), the number plates (each plate facing the right way, sitting on the bumpers of every model that came without, the atlas and its driver slots, the traffic's plates, plates from the network cleaned), the engine sound (each engine's real firing order and banks, the firing harmonics, overrun, the shift cut, the cabin, the limiter, the blow-off valve, the crackle, the turbo whistle, the P1's motor, a launch driven by the physics, the audio worklet), BMW wheel geometry, traffic level-of-detail budgets, public rooms with 20 concurrent HTTP clients, private packet reassembly and the car, paint and plates other drivers see. `npm run build` copies `public/` into ignored `dist/`; edit `public/`, not generated files.

Browser-checked in a software renderer: the menu, the meet, chase, cockpit and bonnet cameras, the chase camera's framing through a tap and its speed blur on Balanced, the stacked deck, the bridge, the tunnel and its open cuttings, the canal and coast from the air, the all-skyscraper city on Low and High by day and on Balanced at night, the turnaround loops, carriageway B and a race start on Low, the Garage panel, the plates front and rear and a repainted Low cockpit, plus MAX with bloom, ambient occlusion and shadows, the day, sunset and night skies and the downtown towers on High. The SVJ: the garage unlock (a wrong password refused, the right one switching cars), its chase, cockpit and bonnet views by day, its lamps at night, a friend's SVJ, and the cockpit camera held to the car within 3 mm a frame at 134 mph on Ultra and MAX. Both cockpits with and without the cabin light, by day and at night on Balanced and by day on Low. The P1: the garage unlock, its chase, cockpit and bonnet views, its plates front and rear, its lamps at night (the C-strips, the roof brake lamp, the eyebrows flashing amber) and the plates on the traffic at night. The engine sound in the game for each car, served by the Node server: the audio worklet running, the engine's level following the revs and dropping on the overrun; the script processor where there is no worklet. The engine sound has been judged from rendered recordings and spectrograms, not yet by ear on speakers. Frame rates on real hardware, 20 rendered browser clients and public cross-network deployment remain unverified.

## Scope and assets

This is an independent browser prototype: an original city and road network in the spirit of night-time highway traffic-weaving, not a recreation of any existing game's map. It does not use Assetto Corsa technology, model deformation, accounts or anti-cheat.

- BMW M4: user-supplied `bmw-m4-widebody-wwwvecarzcom.zip`; no license file supplied.
- Lamborghini Aventador SVJ (`public/assets/aventador.glb`): "2019 Lamborghini Aventador SVJ" by Ddiaz Design (https://sketchfab.com/ddiaz-design), https://sketchfab.com/3d-models/2019-lamborghini-aventador-svj-1910d24bbad34fdda0c4fe30f01b3cc1, licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/), user-supplied as `lamborghini-aventador.zip`. Changes: transforms baked, meshes joined per part and material, unused vertex data and the glass's transmission removed, scaled to the real car's 4,943 mm and turned nose-forward; the wheels centred on their hubs, the brake calipers split by corner and the steering wheel put on its own node so they can move.
- McLaren P1 (`public/assets/p1.glb`): "Mclaren P1 | www.vecarz.com" by vecarz (https://sketchfab.com/heynic), https://sketchfab.com/3d-models/mclaren-p1-wwwvecarzcom-adae2edc721e4ce7b31c1d06a581e30a, licensed CC BY 4.0 (http://creativecommons.org/licenses/by/4.0/), user-supplied as `mclaren_p1__www.vecarz.com.glb`. Changes: transforms baked, meshes joined per part and material, unused vertex data, duplicate glass layers and the buckled seat belts removed, scaled to the real car's 4,588 mm and turned nose-forward; the wheels centred on their hubs, the uprights and calipers split by corner and the steering wheel put on its own node so they can move; the lamps' faces split by what they light (headlamps, eyebrow blades, the tail's C-strips, the roof brake lamp, the reversing lamp) and their own glow removed so the game can light them.
- Rally car (the hatchback traffic): user-supplied `rally_car_unity3d.glb`; no separate license supplied.
- Semi (`public/assets/semi.glb`): "semi truck" by zairiqzairiq (https://sketchfab.com/zairiqzairiq), https://sketchfab.com/3d-models/semi-truck-672abd5b5e5b4cd9baf20c528a9e2f77, licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: re-oriented and scaled for the traffic, textures packed into one atlas.
- Pickup (`public/assets/pickup.glb`): "Gmc Sierra Work Truck" by Renafox (https://sketchfab.com/kryik1023), https://sketchfab.com/3d-models/gmc-sierra-work-truck-1fae2b50fbe14d2c98296a2560a38399, licensed **CC BY-NC 4.0** (https://creativecommons.org/licenses/by-nc/4.0/). Changes: re-oriented and scaled for the traffic, textures resized. **NonCommercial:** this model may not be used in a commercial release; replace it before selling or monetising the game.
- Skyscrapers (`public/assets/skyscrapers.glb`): "Low Poly Skyscrapers" by exleute (https://sketchfab.com/exleute), https://sketchfab.com/3d-models/low-poly-skyscrapers-4d51f4281a8649528569021411820d28, licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: split into seven towers, glass panes tagged for the window shader, roofs and base plates merged into one part, a core added and set back behind the glass.
- Three.js r170 and its post-processing add-ons (`public/assets/jsm/`): MIT, https://github.com/mrdoob/three.js
- PeerJS 1.5.4: MIT, https://github.com/peers/peerjs
- Barlow font: SIL Open Font License 1.1, The Barlow Project Authors, https://github.com/jpt/barlow (`public/assets/fonts/OFL.txt`).
- UI key art and README screenshots: rendered from this game.
- The expressway, the city, the street lighting, the sky and the car sounds are procedural and were created for this project. Cockpits and steering wheels: the supplied BMW geometry and the SVJ and P1 models' own. The number plates added to the P1 and the traffic are this project's own.
