// Graphics presets. Low runs without post-processing and with the nearest
// city only; Balanced adds bloom on the lamps and MSAA; High adds real lights
// at the nearest street lamps and sharper shadows; Ultra adds ambient
// occlusion; MAX renders at one and a half times the screen resolution with
// wet, reflective roads, for a fast desktop GPU. Towers: the modelled glass
// out to towerGlass metres (boxes beyond), frames out to towerFrames;
// reflections: the size of the city reflection probe in the tower glass (0: sky only).
export const QUALITY=Object.freeze({
 low:Object.freeze({label:'Low',pixelRatio:1,scale:1,shadows:0,post:false,msaa:0,bloom:0,ao:false,traffic:110,trafficRange:560,worldRange:1500,cityRange:2400,outerCity:false,lampLights:0,headlights:false,lowCar:true,wet:0,glow:1,towerGlass:900,towerFrames:320,reflections:0}),
 balanced:Object.freeze({label:'Balanced',pixelRatio:1.25,scale:1,shadows:1024,post:true,msaa:4,bloom:.6,ao:false,traffic:140,trafficRange:820,worldRange:2600,cityRange:4200,outerCity:true,lampLights:0,headlights:true,lowCar:false,wet:0,glow:1,towerGlass:1800,towerFrames:650,reflections:0}),
 high:Object.freeze({label:'High',pixelRatio:1.5,scale:1,shadows:2048,post:true,msaa:4,bloom:.7,ao:false,traffic:160,trafficRange:1000,worldRange:3600,cityRange:6000,outerCity:true,lampLights:4,headlights:true,lowCar:false,wet:0,glow:1,towerGlass:3200,towerFrames:1100,reflections:128}),
 ultra:Object.freeze({label:'Ultra',pixelRatio:2,scale:1,shadows:4096,post:true,msaa:4,bloom:.75,ao:true,traffic:180,trafficRange:1100,worldRange:5000,cityRange:9000,outerCity:true,lampLights:6,headlights:true,lowCar:false,wet:.15,glow:1,towerGlass:6000,towerFrames:1800,reflections:256}),
 max:Object.freeze({label:'MAX',pixelRatio:2,scale:1.5,shadows:4096,post:true,msaa:4,bloom:.8,ao:true,traffic:190,trafficRange:1100,worldRange:8000,cityRange:12000,outerCity:true,lampLights:8,headlights:true,lowCar:false,wet:.55,glow:1,towerGlass:1e9,towerFrames:3000,reflections:512})
});
export const QUALITY_NAMES=Object.freeze(Object.keys(QUALITY));
// Pixel ratio a preset renders at on this screen.
export const renderScale=(q,devicePixelRatio=1)=>Math.min(devicePixelRatio,q.pixelRatio)*q.scale;
