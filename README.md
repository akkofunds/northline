# Northline — Midnight Run

![Northline underground garage with the P1](docs/underground.jpg)

Choose **Mode** on the right dial to switch between **No Hesi** and **Racing** at **Kaze GP**. Pick a car in **Garage**, then press the centre **Drive** button. Use **Esc** to switch modes while driving. Switching leaves the room and opens the selected world. Every driver starts with the M4. Earn race coins to buy the SVJ and P1.

| Mode | Where you start | How it plays |
| --- | --- | --- |
| [No Hesi](docs/grand-loop.jpg) | Lac d’Azur shoulder | Merge left into three lanes of traffic on [Alpenpass](docs/grand-map.jpg), a 40-mile Swiss Alps loop. Climb through forests and rock cuts, cross the [lake](docs/grand-lake.jpg) and descend into [terraced villages](docs/alpine-village.jpg). Look for the [Glacier local](docs/alpine-rail.jpg) on the two railway viaducts. |
| [Racing · Kaze GP](docs/gp.jpg) | Staggered pit straight grid | Race two laps of the [16.19 km circuit](docs/gp-map.jpg). The route has 49 bends with at least 60 metres of straight road between turns. Its largest change of heading in one bend is about 107°. Watch the braking boards before tight bends. Pass the [grandstands](docs/kaze-skyline.jpg) at the first turn and follow the green arrows through the [ridge tunnel](docs/kaze-tunnel.jpg). The track stays level. The [forest passes](docs/forest-pass.jpg) have a yellow centre stripe, white shoulders, steel rails and grass runoff. |

Use `?mode=hesi` or `?mode=racing` to open setup. Add `&drive=1` to go straight to the road. Both routes default to daylight. Your saved sky preference takes priority.

Solo races start automatically and have no time limit. Online, press **T** on the grid. When everyone is ready, the four-second countdown begins. Reversing subtracts distance from your lap. The server or private host calculates order and crossing times from driver positions.

The first crossing after a full lap records your split. The second ends the race. The car continues on autopilot as the [results panel](docs/gp-finish.jpg) shows both lap times, your total and the live standings. Press **T** to restart solo. Online, **T** retires you during the race and votes for a rematch when the results are final. Online races close when everyone finishes or retires, or after 30 minutes.

## Play locally

Install Node.js, run `npm start`, and open http://127.0.0.1:4173. On Windows, **Start Game.cmd** does the same. No dependency installation is required.

- Accelerate with W / Up, steer with A / D or Left / Right, and brake with S / Down. Holding the brake at a stop keeps the car stationary. Hold Q to reverse.
- Lift off W mid-turn to coast through a corner. Rear grip recovers as you lift during a drift.
- To [drift](docs/drift.jpg), hold **Space** while turning above 11 mph (18 km/h). Use W for power and A or D to adjust the slide. Release Space to regain grip. B recovers the car and R restarts a solo drive.
- In **Tuning** or **Pause**, choose **Drift momentum**. The default **Assisted** setting helps hold speed while you stay on the gas. **Natural** lets the tires scrub speed as you slide. Both settings save on this device. Braking, lifting and running onto grass still slow the car.
- Hold **Shift** with the accelerator to use nitro. Listen for the opening hiss and rising intake note. You can see boost jets on other drivers’ cars too. The cyan N₂O gauge holds four seconds of boost. The flow pauses during shifts, braking and drift mode. Release Shift and keep moving to recharge after a two-second delay. A full refill takes 20 seconds of driving, with up to triple the rate in a controlled slide.
- Z / X: left / right indicator. Press it again to cancel; it also cancels itself once you have changed lane, or when the wheel comes back after a turn. The arrows on the dashboard work too.
- Press C to move smoothly between chase, cockpit and bonnet views. **Tuning** and **Pause** both have a separate **Cockpit FOV** slider from 55° to 92° vertically. It starts at 76°. **Cockpit gauges** lets you add the game speedometer alongside the physical dash. This extra readout starts on for windows narrower than 900 px. Both choices save on this device.
- Use T for a No Hesi roll race above 35 mph or the grid and rematch actions in Racing.
- Drag to orbit and scroll to zoom. V glides back to the centered chase view from any camera.
- Press M or click the minimap to open the full map. Close it with M, Esc or a click. The session continues while you look at the map.
- Esc: pause, change graphics or the time of day.
- On a standard gamepad, steer with the left stick, accelerate and brake with the triggers, and hold A or B for drift mode. X reverses, Y changes camera, LB and RB signal turns and a left stick click activates nitro.

In No Hesi, check the right lane and merge left from the shoulder. All three lanes follow the same loop.

## Interface

The menu shows your car in a live garage. Use the dial or the tabs to choose a route, customize the car, tune the drift angle and camera, or join friends. Each route card traces the roads you’ll drive.

| Menu | Driving |
| --- | --- |
| ![Main menu](docs/underground.jpg) | ![Driving with the dashboard](docs/instruments.jpg) |
| **Alpenpass map (M)** | **Pause** |
| ![Alpenpass map](docs/grand-map.jpg) | ![Pause screen](docs/pause.jpg) |

- The camera moves around your actual car in a 3D underground garage. Use the mouse wheel or arrow keys to rotate the dial, then press Enter. You can also click any sector. Esc returns to the dial. A [startup screen](docs/startup.jpg) shows progress until the model, saved paint and shaders are ready. The centre button tracks any later car swaps.
- [No Hesi](docs/expressway-loading.jpg) and [Kaze GP](docs/gp-loading.jpg) have their own loading screens. The map outline follows the actual course. The meter shows preparation stages and file transfer details. Before you drive, the game builds the selected world, compiles shaders and renders two frames with the controls and timer locked. A failed load offers a retry.
- On HTTPS and localhost, the game caches large model, texture and circuit files by content version when the browser allows storage. Each drive loads just the selected world. Repeat visits can reuse these files, but the device still has to decode models and prepare the graphics. Clearing site data or running low on storage may require another download.
- Use **Mode** for graphics and **Tuning** for drift angle, momentum, camera and motion blur. Switch sections directly with the tabs. The menu clock shows Central Time.
- Press M to enlarge the map. The No Hesi map shows the district, mile marker and road ahead. The Racing map follows the selected circuit to the finish.
- **HUD** shows points, combo and distance in No Hesi. Kaze GP shows the lap, running time, distance to the line and a lap progress bar. The standings appear in multiplayer. The speedometer arc follows engine RPM and turns red near the limiter.
- Open Pause to change modes, adjust graphics, copy a room invite or return to the main menu.

The circular map at bottom left rotates with your heading. The label underneath shows your current car. The right dial tracks RPM and redline for each engine, with a gear indicator, road speed and remaining nitro.

## Garage

**Garage** in the main menu (or Pause → Garage & settings → Garage) picks your car, repaints it and changes its number plates. Every change shows at once on the car behind the menu.

![Garage with vehicle, paint, finish and number plate settings](docs/garage.jpg)

- **Car** — Choose the BMW M4 Competition or select a locked car to see its price. Use the purchase button to buy and equip it. Each car has its own physics, engine sound, cockpit and lights. Friends see your chosen model, paint colour and plate even if they haven’t bought that car.
- **Paint:** twelve colours (the model's own teal, white, black, greys, silver, red, yellow, orange, blue, violet and green) or any colour from the rainbow swatch's picker, in a metallic, gloss or matte finish.
- **Cockpit instruments** — The wheel turns in front of the live dashboard. Its display shows speed in mph, gear, engine rpm and remaining nitro. The digital panel updates at up to 30 Hz and dims with the sky. The upper rim has a centre mark to show steering angle during slides.
- **P1 interior** — Pick Graphite (the default), Ivory, Saddle, Carmine, McLaren orange, MSO blue or a custom colour. While the picker has focus, the garage shows the cockpit. The seats, dashboard, doors and steering wheel change together. This setting stays in your browser and leaves the body, carbon and exterior accents alone.
- **Number plates** — Choose up to eight capitals, digits, spaces or dashes on a white or black NORTHLINE plate. The M4 has plates front and rear. The SVJ and P1 have a rear plate only. The M4's front plate replaces the model's own plate, which carried the modeller's watermark. The P1's US-size plate (305 × 152 mm) sits under its tail lamps.
- Each car has its own garage, saved in this browser. The SVJ starts in red gloss and the P1 in McLaren orange, each with your M4's plate. Other drivers in a private room or on a public server see which car you drive, its paint and your plates (your text, in your style). Only a known car, a plain `#rrggbb` colour and plate text cleaned to what a plate can hold are accepted from the network.

### Race coins

Finish both laps of Kaze GP online. At least one other driver from the starting grid must complete a lap with a different browser profile. Solo races, No Hesi, unfinished races, a parked second car and two tabs in the same browser earn nothing.

- Each lap is worth 300 coins. Both lap rewards and a 400-coin finish bonus are paid together at the flag once the room confirms eligibility and placement.
- First place gets an extra 250 coins. Second gets an extra 100. Each finish pays once, even if you reopen the results.
- The SVJ costs 4,500 coins (4–5 finishes) and the P1 costs 6,500 (6–7 from zero). The M4 is free.

Coins, purchases and the selected car use local storage on this site in this browser profile. Clearing site data removes that progress. If storage is blocked, purchases and earnings last for the session. The room determines the payout from race progress. The local balance and ownership can be edited in the browser, so they are unsuitable for competitive account enforcement.

## Alpenpass

Drive 40 miles (64.37 km) through twelve districts, five crossings and eight tunnels. The route climbs about 723 m from the lowest lakeside stretch to its summit. The tightest turn has a radius of roughly 111 m. Press **M** to find your friends on the [relief map](docs/grand-map.jpg). The cyan line traces the next 1.75 km. On wider screens you can follow your elevation and see the distance to the next three districts. Mile 40 flows straight into the next loop.

| Section | Look for |
| --- | --- |
| Lac d’Azur → Val des Pins → Gorge du Loup | Red gondolas, a lakeside village and the [railway viaduct](docs/alpine-rail.jpg) |
| Fichtenwald → Grünsee → Steinwand | Dense spruce forest, the [Grünsee suspension bridge](docs/grand-lake.jpg) and cliff tunnels |
| Weissgrat → Gletscherpass → Alpenwiesen | [Weissgrat steel arch](docs/grand-ridge.jpg), ski lifts and a long descent |
| Sonnenalp → Val Fleuri → Bellevue | [Timber chalets](docs/alpine-village.jpg), high meadows and the return to Lac d’Azur |

![Alpenpass in daylight](docs/grand-loop.jpg)

Watch for red triangles before sharp bends and blue signs with tunnel lengths. Four open-sided avalanche galleries shelter parts of the mountainside. Look for the lights along the bridge cables after sunset.

The fictional road cuts into a height field derived from the Valais Alps. The terrain uses Mapzen elevation tiles with Copernicus EU-DEM and USGS data. Rock and meadow textures come from Poly Haven. See [terrain sources and processing](public/assets/alpine/CREDITS.md). Terrain, guardrails, signs and forest cells use distance culling. Car geometry and textures remain the same across presets.

On the [lakeside approach](docs/alpine-verge.jpg), the fir roots, shrubs and boulders follow the same triangles as the hillside. The [forest floor](docs/alpine-bank.jpg) uses the local rock texture, patches of grass and canopy shade. Players share the same planting sites. Low draws a smaller window of ground cover.

## Day and night

**Live · Central Time** puts the sun and moon where they really are over Chicago, on US Central Time (CST, or CDT in summer): sunrise and sunset come at the real times for the date, the sunlight warms towards evening, twilight glows after sunset, and the moon shows its real phase. Street lamps come on around sunset and go off around sunrise. Office windows fill through the morning and empty after six (and stay mostly dark at weekends); homes light up in the evening. **Day**, **Sunset** and **Night** fix the sky instead. Choose it in the menu or on the pause screen; the dashboard clock shows the time in the scene.

## No Hesi traffic

All 2,800 persistent vehicles follow Alpenpass. Each lane averages about 14 vehicles per km. The fleet includes 60% hatchbacks, 20% BMWs, 12% pickups and 8% semis. Each driver has a preferred speed (78–142 km/h, mostly around 108; semis 82–98), reaction time, headway, acceleration and braking, and the flow settles around 75–85 km/h with the slow-downs real dense traffic has.

- **Following:** they brake for slower vehicles and players and, after someone cuts in close, accept the short gap and let it grow back instead of stamping on the brakes. Semis are slow to pick up speed and slow to stop.
- **Lane changes:** they overtake when the next lane is clearly better, move back right afterwards, and let faster cars through. Before a change the driver waits, checks the gap again and eases across over a few seconds. They never pull out in front of a closing player or someone they would make brake hard. Semis keep out of the fast lane.
- **No walls:** a driver catching two vehicles side by side in the other lanes holds back until they split, so there is usually a way through to weave.
- **Lights:** every vehicle lights the lamps modelled on it, not boxes added on top. Tail lights glow after dark, brake lights come on whenever a driver brakes, headlights light up at night, and the indicators blink before every lane change. The hatchbacks flash the amber inner lens at the back and the outer end of each headlight; the pickups and semis flash their red stop lamps at the back, as American trucks do, and amber at the front. The BMWs light the M4's L-shaped blades, and their indicators sweep outwards through the lamp and along the light guides at the front.
- **Number plates:** every vehicle carries plates, front and rear: the hatchbacks and pickups on their bumpers and tailgates, the BMWs where the M4 has them; the semis keep the plates painted on their own model, on the tractor's front bumper and the trailer's back. The traffic draws from twenty made-up plates (a few personalised, a fifth of them black); another driver's car shows the plate they chose in their garage.

Traffic slows for the tighter bends on the mountain passes. Nearby vehicles are picked separately for each driver, so friends kilometres apart still meet the same shared population.

## Exhaust afterfire

The M4 has two pairs of outlets, the SVJ two raised pipes and the P1 a single broad outlet. In all three, sustained load followed by a rapid lift or a loaded upshift can produce a short flame. The M4 and SVJ bursts taper from blue at the nozzle to amber at the tip. The [P1 exhaust](docs/shift-flame.jpg) has a longer white core surrounded by gold and orange turbulence. A burst lasts 170 to 193 milliseconds. The effect follows the throttle and gear changes that drive the engine sound. Friends receive a burst event with each new ignition, independent of their render rate. It has no effect on acceleration.

Hold **Shift** with the throttle for [blue nitro jets](docs/nitro.jpg). Light spills onto the road and fades with boost pressure. Motion blur controls the speed streaks and, on High through MAX, heat shimmer above the exhaust in chase view. Turn Motion blur off to remove both effects while keeping the flames. A hard hit can also throw sparks from the point of contact.

This is a tuned-exhaust interpretation. [Science ABC](https://www.scienceabc.com/innovation/how-do-cars-shoot-flames-from-their-exhaust) describes residual fuel burning in a hot exhaust. Haltech explains [shift torque reduction](https://support.haltech.com/portal/en/kb/articles/torque-reduction) and [ignition cut and fuel in the exhaust](https://support.haltech.com/portal/en/kb/articles/traction-control-user-s-guide). Heat thresholds, colours and burst durations are game settings.

## Driving and racing

The BMW M4 Competition (G82, widebody) drives on a single-track model with combined-slip tyres, load transfer, the S58's torque curve (375 kW, 650 Nm), turbo lag and an 8-speed automatic, tuned to the factory figures: 1,725 kg, about 3.8 s to 100 km/h and 11 s to 200 km/h, 290 km/h limited (the M Driver's Package figure), 100–0 km/h in about 32 m. The widebody's wider tyres hold about 1.15 g in a bend (a little more at speed, as its wing adds downforce). The body pitches under braking and power and rolls in corners.

**The Lamborghini Aventador SVJ** (LP 770-4) uses the same model with its own numbers: the 6.5-litre naturally aspirated V12 (566 kW / 770 CV at 8,500 rpm, 720 Nm), the 7-speed ISR gearbox, Haldex all-wheel drive, about 1,770 kg with a driver, P Zero Corsa tyres (255/30 ZR20 front, 355/25 ZR21 rear) and more downforce. Simulated against Lamborghini's figures: 0–100 km/h in 2.8 s (2.8 s), 0–200 km/h in 8.4 s (8.6 s), about 350 km/h flat out (over 350), 100–0 km/h in 30 m (30 m), and about 1.3 g in a bend, rising to nearly 1.5 g at 280 km/h as the wing presses it down. It beats the M4 everywhere: quicker, faster, shorter stops and more grip. There is no turbo to wait for, all four wheels put the power down from a standstill, and the steering works exactly like the M4's. Its cockpit has the real car's left-hand-drive seat, its steering wheel turns with yours, and it is as cramped as the real one: a low roof and a long, shallow windscreen.

**The McLaren P1** uses the same model with its own numbers: the 3.8-litre twin-turbo V8 (542 kW / 737 PS at 7,500 rpm, 720 Nm) with an electric motor (132 kW, 260 Nm from a standstill) for 674 kW (916 PS) and 900 Nm together, the 7-speed dual-clutch gearbox, rear-wheel drive, 1,490 kg DIN (about 1,565 kg with a driver), P Zero Corsa tyres (245/35 R19 front, 315/30 R20 rear) and its wing and underfloor's downforce. Simulated against McLaren's figures: 0–100 km/h in 2.8 s (2.8 s), 0–200 km/h in 6.8 s (6.8 s), 0–300 km/h in 16.7 s (16.5 s), 350 km/h limited (350), 100–0 km/h in 30 m (30 m), and about 1.33 g in a bend, rising past 1.6 g at 280 km/h. It is as quick as the SVJ to 100 km/h and leaves it behind from there; the motor pulls the moment you press the throttle, before the turbos have built their boost. The MSO model has a left-hand-drive cockpit and a fixed raised carbon wing. Other drivers see the same wing on a lighter version of the car.

**Engine sound** comes from a real-time simulation of each car. Every cylinder is built from the engine's dimensions (bore, stroke, con rod, compression ratio, valve sizes, lift and timing) and fires in the real order (the M4's S58 straight-six 1-5-3-6-2-4, the SVJ's V12 1-7-4-10-2-8-6-12-3-9-5-11, the P1's flat-plane V8 1-5-3-7-4-8-2-6). Each cycle it breathes through its valves, burns its charge (a Wiebe heat release) and blows down into its exhaust port as the valve opens: that pulse, sharp at full load, soft on a closed throttle and nothing but pumped air in the fuel cut, is the sound. The pulses travel as pressure waves through each cylinder's primary, the collectors (each bank its own), the turbines, catalysts, pipes and silencers to the tailpipes, which radiate them; the intake works the same way in reverse. The pressure at each exhaust valve also drives a short pulse with its own timing and strength. Each car has a different low resonance and high-frequency rasp. Short reflections reach the two ears at different times. The rev bar and sound rise together as the clutch takes up, fall during an upshift and blip on a downshift. The throttle, boost and gear come from the car's physics, and the power the model's cylinders make at the rated revs comes out a little above each engine's rated output (8–25%, about what friction takes). On top of that: the turbos' whistle, spool and blow-off valve (with the P1's flutter), the P1's electric motor and inverter whine, unburnt fuel popping in the hot exhaust as you lift off and fading as it cools, the cut of a full-throttle upshift and the limiter bouncing the revs. From the cockpit the exhaust is muffled and boomier and the engine behind you comes forward; in the tunnels, under the double deck and between the cuttings' walls the sound echoes back. It runs on the audio thread (an AudioWorklet) where the game is served over HTTPS or from localhost, and in a script processor elsewhere. Tyre squeal, wind, road roar, passing traffic and the indicator relay play around it.

**Steering** responds progressively. Tap for a lane correction or hold the key to turn in harder. With assists enabled, the steering rack moves faster on committed turns and has about 11.2° of extra lock at low speed. Cornering grip increases with steering effort. Bend assist can ease the throttle and brake when approaching a tight corner. Brake before fast entries to leave grip for the turn.

**Drifting** works while you hold Space or the controller’s drift button. In the M4, hold W and D through a right turn and add Space. Release D to reduce the angle or briefly press A to catch the rear. Hold A longer to link into a left bend. Release Space to straighten smoothly, even if W stays down. Space alone leaves a straight-running car coasting. S brakes normally.

Set **Target drift angle** in [Tuning](docs/tuning.jpg) or Pause. The slider runs from 40° to 80° in 5° steps and saves on this device. Use 40° for a faster exit. To try the 80° default, enter the fourth Kaze bend at about 78 mph and hold Space, W and the turn for about three seconds. Ease off the steering as the exit opens. The angle builds continuously while holding throttle and steering. Very low speeds reduce the available angle.

The number below the car measures the angle between the car’s heading and its direction of travel. The front wheels countersteer as the slide develops. The gearbox holds its gear under power in a deep slide so the drop in forward speed alone won’t trigger a downshift. Going beyond the white lines costs grip and adds drag.

The rear wheel controller compares tire speed with the speed along the car’s path. This keeps power available even when the car is nearly sideways. Assisted mode offsets a limited amount of drag in the direction of travel and adds cornering force while you steer. It fades as you straighten the car. Natural mode keeps the steering and yaw assistance but removes those two extra forces.

During a slide, spinning the rear tires uses some of their cornering grip. The rear wheels, engine note and smoke respond to the slip at the tires. The SVJ sends some drive to the front axle, so it tends to pull out of a drift sooner. The game assists with countersteer and limits how fast the car can rotate. The model draws on Stanford’s work on [drift dynamics](https://ddl.stanford.edu/publications/thesis/dynamics-and-control-drifting-automobiles) and [rear wheel speed control](https://ddl.stanford.edu/publications/journal/towards-automated-vehicle-control-beyond-stability-limits-drifting-along).

[Tire smoke](docs/tire-smoke.jpg) builds at the rear contact patches as the wheels slip. Nearby plumes exchange momentum and cast shade inside the [drift wake](docs/drift-wake.jpg). The WebGL shader samples a shared 3D density texture up to seven times along each viewing ray. Low and Balanced use three samples and emit less often. On Kaze GP the rubber marks follow the contact patches even in a sideways slide.

The **chase camera** sits low behind the car. It follows the direction of travel during a drift so the turn stays in view as the rear swings out. On Balanced and up, Camera motion adds a speed effect around the edges. The car is drawn between its 240 Hz physics steps.

Press **C** to cycle to the [cockpit](docs/cockpit-mirrors.jpg) and **V** to return to chase view. The M4, SVJ and P1 show the road, traffic and other drivers in the centre and door mirrors. The view follows the body of the car as it turns or slides. Each mirror takes a different crop from a single rear camera. The centre crop magnifies cars in your lane and overlaps both door views. Screen-space masks track the glass through head motion and FOV changes, keeping speed blur, nitro streaks and cabin contact shadows off the reflected image. Low and Balanced target 30 rear updates per second at 768 and 896 pixels wide. High, Ultra and MAX target 60 at 1152, 1408 and 1664 pixels wide. The actual rate depends on frame rate. The extra camera switches off outside the cockpit.

**Lights:** your car's brake lights come on as you brake (or the bend assist does). The M4's reverse lamps light when you back up. Z / X (or LB / RB) work the indicators: they tick on the dash and sweep outwards along the lamps as the M4's sequential indicators do. The SVJ lights its Y-shaped tail lamps and headlights, the brake strip under its wing and its amber indicators front and rear. The P1, as the US car does, lights the C-shaped LED strips round its tail for its tail lamps, brake lamps and indicators, the brake lamp on its roof scoop, its headlamps and the eyebrow blades above them, white running lights that flash amber as its front indicators. Friends in your room see your brake lights and indicators.

**Roll races** start with T above 35 mph on Alpenpass. With no other player within 300 m, three AI BMWs line up beside you for a 4-mile race. They plan their line through traffic several seconds ahead, brake for bends and slower vehicles, and use the hard shoulder to get past jams. A light catch-up keeps the race close. In a room, a race starts for everyone near you: players within 300 m of the start join during the countdown. The race panel shows your place, the gaps and the finish times.

## Graphics

| [Kaze GP](docs/kaze-skyline.jpg) | [Pit straight at dusk](docs/kaze-pits.jpg) |
| --- | --- |
| ![Kaze highlands](docs/kaze-skyline.jpg) | ![Kaze grandstand](docs/kaze-pits.jpg) |

In the [garage](docs/showroom-light.jpg), High through MAX reflect the current car and overhead fixtures in the concrete floor. On the road, all presets draw soft shadows under the tires and light on the pavement behind the car. High through MAX add local contrast and color grading in the existing output pass.

On [Alpenpass](docs/alpine-sunset.jpg), the peaks stay fixed in the world as the road passes through valleys. Near and far terrain share their border vertices. A lower-resolution copy of the elevations supplies soft shadows on the ridges and a reflected skyline on the lakes. Kaze keeps nearby trees all around the camera and limits distant trees to the viewing direction. Both maps upload only the active portion of each pooled traffic buffer.

Adjust **Motion blur** in Tuning or Pause on any preset. It defaults to 65% (off with reduced motion), saves on this device and adapts to speed, turn rate and frame time. Set it to zero to skip the effect. It softens motion at 20–30 FPS. The effect uses the current frame and adds no interpolated frames.

| Preset | What it adds |
| --- | --- |
| **Low** | Native resolution, soft contact shadows under cars, lightweight motion blur, shorter traffic and scenery ranges. |
| **Balanced** | Native resolution and contact shadows with headlights on the road, the outer city and more distant traffic. |
| **High** | AgX tone mapping, HDR environment lighting, clearcoat matched to the paint finish, 2048 directional shadows, 4× MSAA, selective lamp and sign bloom, damp asphalt and glass reflections. |
| **Ultra** | Ambient occlusion, 4096 directional shadows, six nearby lights, longer sight lines and reflections of nearby scenery in the paint. |
| **MAX** | Eight nearby lights, double the reflection resolution of Ultra, a satin finish on damp asphalt and the longest view distance. |

[Kaze GP](docs/kaze-trees.jpg) and [Alpenpass](docs/spruce.jpg) use seeded tree placement. Each trunk reserves space based on its height. Location varies the lean, taper and branch spread of shared Blender meshes. The same trees stay in place across quality changes and multiplayer sessions. The ground beneath the crowns receives soft shade from the planted trees. Low and Balanced use the same tree locations to project shadows without a real-time shadow map. MAX keeps detailed broadleaves out to 112 m and detailed firs out to 62 m. Low and Balanced switch to baked crowns closer to the car. Kaze GP uses a scaled elevation survey of Mount Fuji for the main summit. The circuit and its surroundings are fictional.

### Weather and cockpit lighting

New players start in **Overcast**. To use the same look with an existing save, choose **Mode → Weather → Overcast** before driving or change **Weather** while paused. The [cockpit view](docs/overcast-cockpit.jpg) keeps the dashboard sharp as trees pass the side windows.

The [Alpenpass highway](docs/overcast-pass.jpg) has amber shoulders and white lane dividers. On three open stretches, [power lines](docs/valley-lines.jpg) follow the downhill side of the road. Both Alpenpass and [Kaze GP](docs/overcast-kaze.jpg) mix evergreen stands with bare hardwoods. The fine twigs grow from branch tips on the same packed trees for every driver. Steeper slopes on both routes have [stone retaining walls and rockfall fences](docs/alpine-cut.jpg). Valley haze follows the height and distance of both rock and tree crowns. In chase view, the camera lifts to clear a tall vehicle close behind and settles as it passes.

**Changing** follows an eight-minute cycle from clear skies through cloud, rain, a storm and mist. Select Clear, Overcast, Mist, [Rain](docs/rain.jpg), Storm or [Snow](docs/snow.jpg) for fixed conditions. Solo preferences stay in local storage. The first driver into an empty room sets the sky and weather for that session. Everyone shares the room clock, cloud shadows, forest wind, moving scenery and wet road conditions. This includes people who join mid-race or stay after the first driver leaves. Leaving a room restores the driver's own settings. Graphics quality stays local and weather has no effect on grip. The tarmac dries more slowly than the rain clears. Tunnels and avalanche galleries shelter the car.

The [M4](docs/m4-dashboard.jpg), [SVJ](docs/svj-dashboard.jpg) and [P1](docs/mclaren-dashboard.jpg) have individual instrument clusters with live speed, gear, revs and nitro. On High through MAX, water on the windshield refracts the view outside. The [cockpit](docs/cockpit-light.jpg) shades trim according to its position under the roof and near the windows. High through MAX use a half-float colour buffer and AgX tone mapping. The browser output is SDR.

The [gloved driver](docs/driver-wheel.jpg) follows each car’s steering column. At large steering angles the rim slides under the palms to keep the wrists within reach. The seat view uses separate Blender meshes with extra geometry on curved trim and baked shadows in recesses. The P1 keeps the garage's interior color. Only the local driver sees the hands and detailed interior.

The gauges interpret real-world display designs using Northline telemetry. The [BMW M View](https://www.press.bmwgroup.com/belux/article/attachment/T0317559FR/461188#page=23) inspired the projected speed, gear and rev lights. The M4 and SVJ show the current route on their centre screens, as seen here [at Kaze GP](docs/driver-kaze.jpg). The [SVJ's digital cluster](https://preview.thenewsmarket.com/Previews/lamb/DocumentAssets/518301.pdf#page=5) inspired the central dial. The [P1 Race display](https://www.themanufacturer.com/articles/mclaren-p1-to-be-race-ready-for-the-geneva-motor-show/) inspired the green, red and blue shift lights. Nitro levels and shift thresholds come from the game.

The grandstands use a Cycles render of 64 seated figures, with steel roof trusses above the crowd. High through MAX add rubber deposits that follow each bend. In No Hesi the hatchback, pickup and truck keep their original textured panels at passing distance on all presets.

Look along the [Alpenpass shoulder](docs/alpine-road.jpg) for the bolted guardrail posts, reflective studs and drain grates. The [ribbed kerbs on Kaze](docs/kaze-kerb.jpg) follow the two edges of the bend independently. Both routes reuse small meshes modelled in Blender near the car. The driving surface and contact physics stay continuous underneath them.

Both circuits use [Poly Haven’s Asphalt 01](https://polyhaven.com/a/asphalt_01) by Charlotte Baglioni and Dario Barresi, [CC0](https://polyhaven.com/license). The local 1K diffuse and OpenGL normal maps add aggregate and fine surface detail. The road shaders filter the grain with distance. The racing line has separate texture coordinates so rubber follows the bends. High through MAX add fine aggregate to Kaze and draw nearby grass beside the forest guardrails in one batch. Trees and bushes are grouped by location and only nearby cells feed the instance buffers.

The sky combines two moving cloud layers with lighting based on the sun’s position. Ultra and MAX add a local cubemap to the clearcoat of the car you drive. All six faces load before driving, then one face updates per frame. The map is 64 px per face on Ultra and 128 px on MAX. Lower presets skip this extra render pass.

Every preset uses the display’s device pixel ratio, including fractional scaling. The full player model, textures, traffic simulation and physics stay the same. Low and Balanced request antialiasing from the browser. High through MAX use multisampling in the post-processing pass. Low and Balanced disable real-time shadow maps. Traffic uses pooled transforms and instanced meshes with distance limits. Frame rate depends on the device, resolution and browser.

## Multiplayer

On the hosted game, select **Online → Quick join** or choose a server. For a private drive, create a **Private room**, then open **Esc → Copy invite**. The link selects the mode and circuit and fills the room code. Your friend enters their name and selects **Join room**. Players only need a browser.

The Vercel build includes a same-origin HTTPS room API in `api/game.js`. No Hesi and Kaze GP each have a separate set of three public rooms. Hosted public and private rooms hold six drivers each. Sessions use [Vercel Runtime Cache](https://vercel.com/docs/functions/functions-api-reference/vercel-functions-package) in a single region. They are temporary and can end on cache eviction or after 12 seconds without an update. Requests and cache operations consume hosting usage while players are connected.

The first active driver simulates the expressway fleet. Each guest receives a nearby group of cars and predicts their motion between packets. Remote drivers send time-stamped samples with their forward and sideways speeds and rate of rotation. The renderer interpolates a short history of positions. It ignores repeated observations and predicts a short arc across a missing update, easing to a stop during a longer outage. The relay advances race timing from driver positions and selects another active driver if the leader drops. Keep the game in the foreground.

For development, `npm start` runs a standalone host with 20 seats per public room and six per private code. Set `NORTHLINE_RELAY=1` to run the hosted room logic against a local memory store. The included Dockerfile and Render blueprint support a dedicated host. If the room API is unreachable, the browser offers the older four-player WebRTC private rooms, which require a network that permits direct peer connections.

## Build and validation

The browser check in [survey-road.mjs](scripts/survey-road.mjs) samples five points across the loaded route every five metres. In a Playwright runner, import its named export and call `await page.evaluate(surveyRoad)` once the car is on the road. Check `gaps` for missing pavement and `hits` for geometry between 13 cm and five metres above it. Run it in both modes.

Install development dependencies with `npm ci`. Run `npm test` to check the road geometry and clearance, traffic, car physics, audio, garage, races, lighting and multiplayer protocols. The Alpenpass tests measure the full three-dimensional road, check the seam, grades, bends and starting grid, and compare traffic snapshots for two drivers. The legacy street tests check local traffic paths, paint widths, scenery credits, setbacks, elevations and connectivity. They drive out from all 20 starting positions and verify that position, speed and heading carry over at each ramp. Run `npm run build` to create the static site in `dist`. The Vercel deployment also packages the room API from the repository root.

To check a multiplayer drive locally, start the server and join the same public room in two browser windows. Select No Hesi, merge left at Lac d’Azur and check that the other driver sees you on the same road. Press M to compare positions as you cross the lake.

### Model pipeline

To rebuild the road pieces from the repository root, run these commands with Blender 5.x available on the path. The first exports the source meshes. The next two pack the game asset and bake the asphalt wear texture.

```sh
blender --background --factory-startup --python scripts/road-kit.py
node scripts/pack-assets.mjs road-kit.glb
node scripts/bake-asphalt.mjs
```

The scenery uses [Blender meshes](scripts/landscape.py) and a [separate forest bake](scripts/forest.py). For the forest, download the 1K Blender version of [Fir Tree 01](https://polyhaven.com/a/fir_tree_01) with its PNG textures into **../fir_tree_01/**. The bark and twig maps belong in its **textures/** directory. Use Blender 5.3 and run the commands below from the repository root. The game ships the packed assets and needs no local Blender installation.

```sh
blender --background --factory-startup --python scripts/foliage.py -- ../branches.png
node -e "require('sharp')('../branches.png').webp({quality:91,alphaQuality:94}).toFile('public/assets/alpine/branches.webp')"
blender --background --factory-startup --python scripts/landscape.py
node scripts/fir-atlas.mjs ../fir_tree_01/textures
blender --background --factory-startup --disable-autoexec --python scripts/forest.py -- ../fir_tree_01/fir_tree_01_1k.blend
node -e "require('sharp')('../fir_tree_01/trees.png').webp({quality:92,alphaQuality:97}).toFile('public/assets/alpine/canopy.webp')"
node scripts/pack-assets.mjs forest.glb
node scripts/pack-assets.mjs landscape.glb
blender --background --factory-startup --python scripts/stand-crowd.py -- ../fans.png
node -e "require('sharp')('../fans.png').webp({quality:89,alphaQuality:95}).toFile('public/assets/supporters.webp')"
```

Rebuild the first-person assets with Blender 5.3 and Node on PATH after packing the three vehicle models. The cabin bake reads the served cars, extracts the fixed trim and traces ambient occlusion in Blender. The separate driver bake produces the glove, sleeve, instrument surrounds and M4 dash grille.

```sh
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/driver.py
blender --background --factory-startup --disable-autoexec --python-exit-code 1 --python scripts/cockpits.py
node scripts/pack-assets.mjs driver.glb
node scripts/pack-assets.mjs cockpits.glb
```

Keep original GLBs in **models/**, outside the site root. Run **npm run assets:pack** to rebuild the matching files in **public/assets/**. The glTF Transform CLI runs with **--simplify false**. The packer preserves float positions for wheel, exhaust and building alignment, quantizes compatible attributes, applies Meshopt compression and encodes WebP textures up to 2048 px without upscaling. It decodes and compares every model before replacing the served files. The browser decoder is distributed with its [MIT license](public/assets/MESHOPT-LICENSE.md).

The 22 models total 35.9 MB after packing, down from 80.0 MB in decimal units. All source textures already fit the cap. WebP reduces transfer size here. Decoded texture dimensions and texel count stay the same.

The visible sky uses a separate [daylight and evening panorama](public/assets/alpine/CREDITS.md) on all presets. A separate overcast panorama stays available throughout the drive. The game aligns the photographed sun with the directional light and uses procedural clouds at night and between the two captured sun elevations.

High through MAX load a local CC0 panorama according to the sun angle. The three environments come from Poly Haven. [Kloppenheim 06 Pure Sky](https://polyhaven.com/a/kloppenheim_06_puresky), [Venice Sunset](https://polyhaven.com/a/venice_sunset), [Shanghai Bund](https://polyhaven.com/a/shanghai_bund). The procedural sky remains available if a panorama cannot load.

## Scope and assets

### Racing scenes

Kaze GP uses a procedural route shared by the renderer, physics, minimap, start grid and race clock. Trackside vegetation combines the forest kit with the maple and bush assets. The distant woodland uses the canopy atlas baked from the same Blender trees.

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
