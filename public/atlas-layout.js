// Trim-sheet layout shared by the atlas painter (browser) and the geometry
// builder (browser + Node tests). Every road-side surface samples this one
// texture, so a whole stretch of freeway is a single draw call.
//
// Bands repeat horizontally (U runs along the road) and are stacked
// vertically. `period` is the road length in metres covered by one U repeat.
export const ATLAS_WIDTH=1024,ATLAS_HEIGHT=2048;
export const BAND=Object.freeze({
 lane:{y:0,h:256,period:8},       // asphalt across one 4 m lane, tyre tracks at 1/4 and 3/4
 paint:{y:264,h:40,period:8},     // road paint, tinted yellow with vertex colour
 concrete:{y:312,h:128,period:8}, // barriers, decks, piers; joints every 4 m
 grass:{y:448,h:128,period:8},    // verges and embankments, gravel edge at t=0
 steel:{y:584,h:64,period:4},     // galvanised W-beam and poles
 rock:{y:656,h:160,period:16},    // cut faces and tunnel hills
 tile:{y:824,h:128,period:16},    // tunnel wall tiles (2.5 m tall zone) with a stripe
 gravel:{y:960,h:56,period:8}     // median strip, ditches
});
// Solid white swatch: geometry that only needs a vertex colour samples here.
export const WHITE={x:8,y:1032,w:48,h:48};
// Sign and facade slots: 2 columns of 512x128 starting below the swatches.
export const SLOT_ORIGIN=1104,SLOT_W=512,SLOT_H=128,SLOT_COLUMNS=2;
export const SIGNS=Object.freeze([
 {title:'NORTHLINE',sub:'LAKE LOOP  ·  ALL LANES',arrow:'up',shield:'N1'},
 {title:'MERGE LEFT',sub:'ENTRANCE LANE ENDS',arrow:'left'},
 {title:'LAKESHORE',sub:'VALLEY VIEW  2 km',arrow:'up'},
 {title:'SUMMIT TUNNEL',sub:'250 m  ·  KEEP YOUR LANE',arrow:'up'},
 {title:'SLOWER TRAFFIC',sub:'KEEP RIGHT',arrow:null},
 {title:'PINE RIDGE',sub:'LAKE AZUR  4 km',arrow:'up'},
 {title:'NORTHLINE MEET',sub:'EXIT 1  ·  150 m',arrow:'right',exit:'EXIT 1'},
 {title:'MEET',sub:'PARK & CRUISE',arrow:'upright',exit:'EXIT 1'},
 {title:'NORTHLINE',sub:'LAKE LOOP  ·  THRU TRAFFIC',arrow:'up',shield:'N1'},
 {title:'NORTHLINE MEET',sub:'PARK  ·  CRUISE  ·  RE-ENTRY',arrow:null,style:'meet'},
 {title:'GLACIER TUNNEL',sub:'300 m  ·  540 m LONG',arrow:'up'},
 {title:'LAKE AZUR',sub:'SCENIC VIEW  ·  NEXT 3 km',arrow:'up'}
]);
export const FACADE_SLOT=12;   // lounge glazing
export const NEON_SLOT=13;     // lounge roof lettering
export const SLOT_COUNT=14;

const inset=(a,b,size)=>[a+.5/size,b-.5/size];
// V (0 at bottom, flipY canvas texture) for a position t∈[0,1] down a band.
export function bandV(band,t){const top=1-(band.y+.5)/ATLAS_HEIGHT,bottom=1-(band.y+band.h-.5)/ATLAS_HEIGHT;return top+(bottom-top)*Math.min(1,Math.max(0,t));}
export const WHITE_UV=Object.freeze([(WHITE.x+WHITE.w/2)/ATLAS_WIDTH,1-(WHITE.y+WHITE.h/2)/ATLAS_HEIGHT]);
export function slotRect(slot){const col=slot%SLOT_COLUMNS,row=Math.floor(slot/SLOT_COLUMNS),x=col*SLOT_W,y=SLOT_ORIGIN+row*SLOT_H;return {x,y,w:SLOT_W,h:SLOT_H};}
// UV of a point inside a slot; (0,0) bottom-left, (1,1) top-right of the panel.
export function slotUV(slot,u,v){const r=slotRect(slot),[u0,u1]=inset(r.x/ATLAS_WIDTH,(r.x+r.w)/ATLAS_WIDTH,ATLAS_WIDTH),[v0,v1]=inset(1-(r.y+r.h)/ATLAS_HEIGHT,1-r.y/ATLAS_HEIGHT,ATLAS_HEIGHT);return [u0+(u1-u0)*u,v0+(v1-v0)*v];}
