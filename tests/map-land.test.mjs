import assert from 'node:assert/strict';
import {register} from 'node:module';
// city.js and world.js import 'three' by name, as the browser's import map does.
const three=new URL('../public/assets/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export async function resolve(s,c,next){return s==='three'?{url:${JSON.stringify(three)},shortCircuit:true}:next(s,c);}`));
const {buildLand,groundHoles,inGroundHole,waterField,REGION}=await import('../public/city.js');
const {sectionAt,SECTION}=await import('../public/world.js');
const {SAMPLES:T,DECK,deckPoint}=await import('../public/track.js');

// The coastline never jumps: next to it, the water field changes smoothly.
let jumps=0;
for(let z=REGION.z0;z<=REGION.z1;z+=20)for(let x=REGION.x0;x<REGION.x1;x+=2){const a=waterField(x,z),b=waterField(x+2,z);if(Math.min(Math.abs(a),Math.abs(b))<150&&Math.abs(a-b)>10)jumps++;}
for(let x=REGION.x0;x<=REGION.x1;x+=20)for(let z=REGION.z0;z<REGION.z1;z+=2){const a=waterField(x,z),b=waterField(x,z+2);if(Math.min(Math.abs(a),Math.abs(b))<150&&Math.abs(a-b)>10)jumps++;}
assert.equal(jumps,0,'steps in the coastline');

// The land stops at the water's edge: no ground reaches out over the sea, the
// river or the canal, and the sea fills the rest.
const holes=groundHoles(),{land,patch,sea}=buildLand(holes);
const tris=g=>{const p=g.attributes.position.array,out=[];for(let i=0;i<p.length;i+=9)out.push([p[i],p[i+2],p[i+3],p[i+5],p[i+6],p[i+8]]);return out;};
const area=t=>Math.abs((t[2]-t[0])*(t[5]-t[1])-(t[4]-t[0])*(t[3]-t[1]))/2;
let overWater=0,inland=0,landArea=0,seaArea=0;const box=[Infinity,Infinity,-Infinity,-Infinity];
for(const t of [...tris(land),...(patch?tris(patch):[])]){
 for(let k=0;k<6;k+=2){box[0]=Math.min(box[0],t[k]);box[2]=Math.max(box[2],t[k]);box[1]=Math.min(box[1],t[k+1]);box[3]=Math.max(box[3],t[k+1]);}
 if(area(t)>5e5)continue;// the plain sheets past the coarse cells
 landArea+=area(t);if(waterField((t[0]+t[2]+t[4])/3,(t[1]+t[3]+t[5])/3)>10)overWater++;
}
for(const t of tris(sea)){if(area(t)>5e5)continue;seaArea+=area(t);if(waterField((t[0]+t[2]+t[4])/3,(t[1]+t[3]+t[5])/3)<-25)inland++;}
assert.equal(overWater,0,'ground over the water');
assert.equal(inland,0,'water drawn well inland');
assert(seaArea>1e7&&landArea>1e8,`land ${(landArea/1e6).toFixed(0)} km², water ${(seaArea/1e6).toFixed(0)} km²`);
// The city does not end at a straight edge: land runs on well past it.
assert(box[1]<REGION.z0-5000&&box[2]>REGION.x1+5000,'land past the city: '+box.map(v=>v.toFixed(0)).join(','));

// The road crosses water only on the bay bridge, and never runs at grade at
// the very edge of it.
const lifted=SECTION.bridge|SECTION.elevated|SECTION.tunnel;let wet=0,offBridge=0;
for(let i=0;i<T.count;i++){const sec=sectionAt(i*T.step),f=waterField(T.x[i],T.z[i]);if(!(sec&lifted)&&f>-8)wet++;if(f>0&&!(sec&SECTION.bridge))offBridge++;}
assert.equal(wet,0,'road samples at grade by the water');
assert.equal(offBridge,0,'road over the water off the bridge');

// Where the road runs down into a cutting, the ground above it is open from
// wall to wall, and closed again past the outer wall.
const p={};let cut=0;
for(let s=0;s<T.length;s+=4){if(!(sectionAt(s)&SECTION.cutting)||deckPoint(s,0,0,p).y>-.3)continue;cut++;
 for(const x of [DECK.left+.5,0,DECK.right-.5]){deckPoint(s,x,0,p);assert(inGroundHole(holes,p.x,p.z),`ground over the cutting at s ${s}, ${x} m`);}
 deckPoint(s,DECK.right+1.2,0,p);assert(!inGroundHole(holes,p.x,p.z),`ground missing beside the cutting at s ${s}`);}
assert(cut>100,'cutting samples checked: '+cut);
console.log(`PASS map: coastline continuous, no ground over water (land ${(landArea/1e6).toFixed(0)} km², water ${(seaArea/1e6).toFixed(0)} km²), land past the city edge, road over water only on the bridge, ${cut} cutting sections open`);
