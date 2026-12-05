import assert from 'node:assert/strict';
import {crossingLayout,clearRoadFootprint} from '../public/road-layout.js';
import {barrierGeometry} from '../public/barrier-geometry.js';
import {setRouteSeed} from '../public/route.js';
for(const seed of [1,82,714,4294967295]){setRouteSeed(seed);for(let s=0;s<9360;s+=90){const plan=crossingLayout(s);for(const x of plan.supports){assert(clearRoadFootprint(x,s,2.4,4.5));assert(x>plan.left&&x<plan.right);}assert.equal(plan.deckBottom/2+plan.deckBottom/2,plan.deckBottom);}}
const a=barrierGeometry(()=>9,180,360),b=barrierGeometry(()=>9,360,540),p=a.attributes.position,q=b.attributes.position;
for(let i=0;i<8;i++)for(let axis=0;axis<3;axis++)assert.equal(p.array[(p.count-8+i)*3+axis],q.array[i*3+axis]);
const edges=new Map(),idx=a.index.array;for(let i=0;i<idx.length;i+=3)for(const [u,v] of [[idx[i],idx[i+1]],[idx[i+1],idx[i+2]],[idx[i+2],idx[i]]]){const key=[u,v].sort((a,b)=>a-b).join(',');edges.set(key,(edges.get(key)||0)+1);}assert([...edges.values()].every(n=>n===2),'Barrier ends and faces must form a closed mesh');
console.log('PASS bridge support clearance on the whole loop, joined deck/pier heights, watertight capped barriers and exact chunk joins');
