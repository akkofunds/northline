import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {TOWER_MODELS,fitTower,sinkCorePositions} from '../public/tower-fit.js';

// The seven towers in the model file: per mesh the glass and core (body)
// positions and the extras the converter wrote.
function readTowers(){
 const buf=fs.readFileSync(new URL('../public/assets/skyscrapers.glb',import.meta.url));
 let off=12,json=null,bin=null;
 while(off<buf.readUInt32LE(8)){const len=buf.readUInt32LE(off),type=buf.readUInt32LE(off+4),chunk=buf.subarray(off+8,off+8+len);off+=8+len;if(type===0x4e4f534a)json=JSON.parse(chunk.toString('utf8'));else bin=chunk;}
 const positions=i=>{const a=json.accessors[i],v=json.bufferViews[a.bufferView];assert.equal(a.componentType,5126);assert.ok(!v.byteStride||v.byteStride===12);
  const start=bin.byteOffset+(v.byteOffset||0)+(a.byteOffset||0);return new Float32Array(bin.buffer.slice(start,start+a.count*12));};
 return json.meshes.map(mesh=>{const part=name=>mesh.primitives.find(p=>json.materials[p.material].name===name);
  return {name:mesh.name,extras:mesh.extras,glass:positions(part('glass').attributes.POSITION),body:positions(part('body').attributes.POSITION),roof:positions(part('roof').attributes.POSITION)};});
}
function hull(points){
 const pts=[...new Map(points.map(p=>[p.map(v=>v.toFixed(5)).join(),p])).values()].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lo=[],up=[];
 for(const p of pts){while(lo.length>1&&cross(lo.at(-2),lo.at(-1),p)<=0)lo.pop();lo.push(p);}
 for(const p of pts.reverse()){while(up.length>1&&cross(up.at(-2),up.at(-1),p)<=0)up.pop();up.push(p);}
 return lo.slice(0,-1).concat(up.slice(0,-1));
}
// Distance of a point inside a counter-clockwise convex polygon (negative: outside).
function depthInside(poly,[x,z]){
 let d=Infinity;
 for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],ex=b[0]-a[0],ez=b[1]-a[1],l=Math.hypot(ex,ez);d=Math.min(d,((x-a[0])*ez-(z-a[1])*ex)*-1/l);}
 return d;
}
const footprint=a=>{const out=[];for(let i=0;i<a.length;i+=3)out.push([a[i],a[i+2]]);return out;};

test('the tower designs match the model file', ()=>{
 const towers=readTowers();
 assert.equal(towers.length,TOWER_MODELS.length);
 towers.forEach((t,i)=>{const m=TOWER_MODELS[i];
  m.size.forEach((v,k)=>assert.ok(Math.abs(v-t.extras.size[k])<1e-3,`${t.name} size`));
  assert.equal(m.floors,t.extras.floors);assert.ok(Math.abs(m.pitch-t.extras.pitch)<1e-3);
 });
});

test('the core always sits well behind the glass (no black faces)', ()=>{
 for(const t of readTowers()){
  const glass=hull(footprint(t.glass)),body=sinkCorePositions(Float32Array.from(t.body));
  let top=-Infinity;for(let i=1;i<body.length;i+=3)top=Math.max(top,body[i]);
  for(let i=0;i<body.length;i+=3){
   if(body[i+1]>=top-1e-3)continue;// the roof
   assert.ok(depthInside(glass,[body[i],body[i+2]])>.15,`${t.name}: core wall too close to the glass`);
  }
  // The glass is the outside of the tower: nothing of it inside the core.
  const core=hull(footprint(body).filter((_,i)=>body[i*3+1]<top-1e-3));
  for(const p of footprint(t.glass))assert.ok(depthInside(core,p)<0,`${t.name}: glass inside the core`);
 }
});

test('every tower keeps the model\'s own roof, over its core', ()=>{
 for(const t of readTowers()){
  const top=t.extras.size[1];let deck=Infinity,coreTop=-Infinity;
  for(let i=1;i<t.roof.length;i+=3)if(t.roof[i]>top/2)deck=Math.min(deck,t.roof[i]);
  for(let i=1;i<t.body.length;i+=3)coreTop=Math.max(coreTop,t.body[i]);
  assert.ok(deck<top&&deck>top-.3,`${t.name}: a roof deck just under the parapet`);
  assert.ok(coreTop<deck,`${t.name}: the core stays under the deck`);
  // The roof spans the whole tower (centred on its footprint): it reaches the outside on every side.
  const e=[Infinity,-Infinity,Infinity,-Infinity];for(let i=0;i<t.roof.length;i+=3){if(t.roof[i+1]<top/2)continue;e[0]=Math.min(e[0],t.roof[i]);e[1]=Math.max(e[1],t.roof[i]);e[2]=Math.min(e[2],t.roof[i+2]);e[3]=Math.max(e[3],t.roof[i+2]);}
  const [w,,d]=t.extras.size;[-w/2,w/2,-d/2,d/2].forEach((v,k)=>assert.ok(Math.abs(e[k]-v)<.03,`${t.name}: roof outline ${e[k]} vs tower ${v}`));
 }
});

test('a tower fills its lot and keeps believable storeys', ()=>{
 let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const used=new Set();
 for(let i=0;i<400;i++){
  const lot={w:18+rnd()*40,d:18+rnd()*40,h:60+rnd()*320,seed:rnd()};
  const t=fitTower(lot),m=TOWER_MODELS[t.type],side=Math.min(lot.w,lot.d);used.add(t.type);
  assert.ok(Number.isInteger(t.type)&&t.type>=0&&t.type<TOWER_MODELS.length);
  assert.ok(t.w<=side+1e-6&&t.d<=side+1e-6,'fits the lot');
  assert.ok(t.sv>=t.sh*.9-1e-9&&t.sv<=t.sh*2.3+1e-9,'storeys stretched at most 2.3 times');
  assert.ok(Math.abs(t.h-m.size[1]*t.sv)<1e-6);
  assert.ok([0,1,2,3].some(k=>Math.abs(t.rot-k*Math.PI/2)<1e-9));
  assert.deepEqual(fitTower(lot),t,'the same lot always gets the same tower');
 }
 assert.equal(used.size,TOWER_MODELS.length,'every design is used');
});
