import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from '../public/assets/three.module.js';
import {modelGeometry} from './model-fixture.mjs';
import {LAMP,MASK,BLINK,blink,flashes,clipPolygon,buildLamps,lampPolygons,splitLamps,modelLamps,HATCH_LAMPS,SEMI_LAMPS,BMW_LAMPS,lampMaterial,lampMesh,TurnSignal} from '../public/vehicle-lamps.js';

// Each model as the traffic renderer loads it, as parts in its frame.
function parts(model){model.updateMatrixWorld(true);const out=[];model.traverse(o=>{if(o.isMesh)out.push({geometry:o.geometry.clone().applyMatrix4(o.matrixWorld),material:o.material,name:o.name,parent:o.parent?.name||''});});return out;}
function hatch(){
 const m=modelGeometry(new URL('../public/assets/rally.glb',import.meta.url)),drop=[];m.traverse(o=>{if(/^Collision/.test(o.name))drop.push(o);});drop.forEach(o=>o.removeFromParent());
 m.rotation.y=Math.PI;m.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(m);m.scale.multiplyScalar(4.5/box.getSize(new THREE.Vector3()).z);m.updateMatrixWorld(true);
 box.setFromObject(m);const c=box.getCenter(new THREE.Vector3());m.position.set(-c.x,-box.min.y,-c.z);return parts(m);
}
function bmw(){
 const m=modelGeometry(new URL('../public/assets/bmw.glb',import.meta.url)),box=new THREE.Box3().setFromObject(m),s=box.getSize(new THREE.Vector3());
 m.rotation.y=Math.PI;m.scale.setScalar(4.65/Math.max(s.x,s.z));box.setFromObject(m);const c=box.getCenter(new THREE.Vector3());m.position.sub(c);m.position.y-=box.min.y-c.y;
 return parts(m).filter(p=>/LightA_Material1$|^emit$|^wmit_red$/.test(p.material.name));
}
// Where each role sits: per role and side, the box of its vertices.
function layout(geometry){
 const p=geometry.attributes.position,part=geometry.attributes.aLampPart,out={};
 for(let i=0;i<p.count;i++){const k=part.getX(i)+':'+part.getY(i);const b=out[k]||(out[k]={n:0,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity],seq:[Infinity,-Infinity],mask:part.getW(i)});
  b.n++;for(let a=0;a<3;a++){const v=[p.getX(i),p.getY(i),p.getZ(i)][a];b.min[a]=Math.min(b.min[a],v);b.max[a]=Math.max(b.max[a],v);}b.seq[0]=Math.min(b.seq[0],part.getZ(i));b.seq[1]=Math.max(b.seq[1],part.getZ(i));}
 return out;
}

test('clipping keeps the part of a face on one side, with its texture coordinates',()=>{
 const tri=[[0,0,0,0,0,1,0,0],[2,0,0,0,0,1,1,0],[0,2,0,0,0,1,0,1]];
 const half=clipPolygon(tri,q=>1-q[0]);
 assert.equal(half.length,4);assert.ok(half.every(q=>q[0]<=1+1e-9));
 const cut=half.find(q=>Math.abs(q[0]-1)<1e-9&&Math.abs(q[1]-1)<1e-9);assert.ok(cut,'the edge is cut where it crosses');assert.ok(Math.abs(cut[6]-.5)<1e-9&&Math.abs(cut[7]-.5)<1e-9,'UVs follow the cut');
 assert.equal(clipPolygon(tri,q=>-1-q[0]).length,0);
});

test('lamps split by side, into inner and outer lamps, and only sequential lamps sweep',()=>{
 const quad=(x0,x1)=>[[x0,1,2,0,0,1,0,0],[x1,1,2,0,0,1,1,0],[x1,1.2,2,0,0,1,1,1],[x0,1.2,2,0,0,1,0,1]];
 const lamps=[{polygons:[quad(-1,-.4),quad(.4,1)],role:LAMP.tail,mask:MASK.red,outer:{role:LAMP.stopTurn,at:.5}},{polygons:[quad(.4,1)],role:LAMP.signal,sequential:true},{polygons:[quad(-.05,.05)],role:LAMP.tail}];
 const {geometry,glows}=buildLamps(lamps,{lift:.01}),L=layout(geometry);
 assert.ok(L['0:-1']&&L['4:-1']&&L['0:1']&&L['4:1'],'both sides, inner tail and outer stop/turn');
 assert.ok(L['4:1'].min[0]>=.7-1e-6&&L['0:1'].max[0]<=.7+1e-6,'cut at half its width');
 assert.deepEqual(L['0:1'].seq,[0,0],'non-sequential lamps do not sweep');
 assert.ok(L['1:1'].seq[0]<1e-6&&L['1:1'].seq[1]>1-1e-6,'a sequential lamp runs 0 to 1 from its inner end');
 assert.ok(L['0:0'],'a lamp across the middle is a centre lamp (never an indicator)');
 assert.ok(Math.abs(L['0:1'].min[2]-2.01)<1e-6,'lifted along the normal');
 assert.equal(L['0:-1'].mask,MASK.red);
 const g=glows.find(g=>g.role===LAMP.stopTurn&&g.side===1);assert.ok(g&&g.pos[0]>.7&&g.dir[2]===1,'a glow on each lamp, facing back');
 const [steady,signal]=splitLamps(geometry,role=>role===LAMP.signal);
 assert.equal(signal.attributes.position.count,6);assert.equal(steady.attributes.position.count,geometry.attributes.position.count-6);
});

test('faces belong to the lens their UV centre is in, cut to it',()=>{
 const g=new THREE.PlaneGeometry(1,1,1,1).toNonIndexed();// UVs 0..1
 assert.equal(lampPolygons(g,{rect:[.6,.6,.9,.9]}).length,0,'a face that only reaches into the lens is not part of it');
 assert.ok(lampPolygons(g,{rect:[.6,.6,.9,.9],overlap:true}).length>0,'unless asked for (big faces carrying a small lens)');
 const all=lampPolygons(g,{rect:[0,0,1,1]});assert.equal(all.length,2);
});

test('the rally hatch lights its own lenses: red tail lamps, clear inner indicators, headlights',()=>{
 const {geometry}=modelLamps(hatch(),HATCH_LAMPS),L=layout(geometry);
 for(const side of [-1,1]){
  const tail=L[`${LAMP.tail}:${side}`],sig=L[`${LAMP.signal}:${side}`],head=L[`${LAMP.head}:${side}`];
  assert.ok(tail&&tail.min[2]>1.7&&tail.min[1]>.8&&tail.max[1]<1.0,'tail lamp lens at the back');
  assert.ok(Math.min(...tail.min.slice(0,1).map(Math.abs),...tail.max.slice(0,1).map(Math.abs))>.6,'tail lamps at the corners');
  assert.ok(head&&head.max[2]<-1.6,'headlights at the front');
  assert.ok(sig&&sig.min[2]<-1.6&&sig.max[2]>2,'indicators at both ends');
 }
 assert.ok(!Object.keys(L).some(k=>k.endsWith(':0')),'nothing picked across the middle');
});

test('the semi lights its own lamp strip and headlight panels, not added boxes',()=>{
 const m=modelGeometry(new URL('../public/assets/semi.glb',import.meta.url)),all=parts(m);
 const {geometry}=modelLamps(all.filter(p=>!/^lamps_/.test(p.parent)&&!/^lamps_/.test(p.name)),SEMI_LAMPS),L=layout(geometry);
 for(const side of [-1,1]){
  const tail=L[`${LAMP.tail}:${side}`],turn=L[`${LAMP.stopTurn}:${side}`];
  assert.ok(tail&&turn&&tail.min[2]>8&&turn.min[2]>8,'round lamps on the rear frame');
  assert.ok(Math.abs(turn.min[0])>Math.abs(tail.min[0])||Math.abs(turn.max[0])>Math.abs(tail.max[0]),'the outer pair is the stop and turn lamp');
  assert.equal(tail.mask,MASK.red,'only the red lamps in the strip glow');
  assert.ok(L[`${LAMP.head}:${side}`].max[2]<-8&&L[`${LAMP.signal}:${side}`].max[2]<-8,'headlights with indicators at their outer ends');
 }
});

test('the M4 lights its light blades, sequential chambers, light guides and centre light',()=>{
 const {geometry,glows}=modelLamps(bmw(),BMW_LAMPS),L=layout(geometry);
 for(const side of [-1,1]){
  const tail=L[`${LAMP.tail}:${side}`],sig=L[`${LAMP.signal}:${side}`],drl=L[`${LAMP.drl}:${side}`],head=L[`${LAMP.head}:${side}`];
  assert.ok(tail.min[2]>1.7&&tail.min[1]>.7,'light blades in the tail lamps');
  assert.ok(sig.min[2]>1.7&&sig.seq[0]<.01&&sig.seq[1]>.99,'the chamber sweeps inner to outer');
  assert.ok(Math.min(Math.abs(sig.min[0]),Math.abs(sig.max[0]))<.3&&Math.max(Math.abs(sig.min[0]),Math.abs(sig.max[0]))>.7,'across the whole lamp');
  assert.ok(drl.max[2]<-1.7&&drl.seq[1]>.99,'the light guides round the headlights, sweeping too');
  assert.ok(head.max[2]<-1.7,'headlights');
  assert.ok(L[`${LAMP.reverse}:${side}`].max[1]<.5,'reversing lights low in the bumper');
 }
 const centre=L[`${LAMP.tail}:0`];assert.ok(centre&&centre.min[2]>2.2&&centre.max[1]<.4,'the centre light in the diffuser is a third brake lamp');
 assert.ok(glows.filter(g=>g.role===LAMP.tail).length===3);
});

test('flashing: 0.7 s cycle, lit first, sweeping in the first part of each flash',()=>{
 assert.ok(blink(10,10).on&&blink(10,10).sweep===0);
 assert.ok(blink(10.1,10).on&&blink(10.1,10).sweep>.3&&blink(10.1,10).sweep<.5);
 assert.ok(!blink(10.5,10).on&&blink(10.75,10).on,'off, then on again a cycle later');
 assert.ok(BLINK.period>=.5&&BLINK.period<=1,'60 to 120 flashes a minute');
 for(const r of [LAMP.signal,LAMP.drl,LAMP.stopTurn,LAMP.park])assert.ok(flashes(r));
 for(const r of [LAMP.tail,LAMP.head,LAMP.reverse])assert.ok(!flashes(r));
});

test('the turn signal stalk: on, off, switch sides, self-cancelling',()=>{
 const s=new TurnSignal();
 assert.equal(s.press(-1,5,0).side,-1);assert.equal(s.start,5);
 assert.equal(s.press(-1,6,0).side,0,'press again to cancel');
 s.press(1,7,1.8);assert.equal(s.press(-1,7.5,1.8).side,-1,'the other side switches');
 // A lane change to the right, then straight: cancels.
 s.press(1,8,1.8);assert.equal(s.update({x:3.5,psi:.05}),1,'still moving across');assert.equal(s.update({x:5.2,psi:.01}),0,'cancelled once across and straight');
 // Moving the other way never cancels it.
 s.press(1,9,5.2);assert.equal(s.update({x:1.6,psi:0}),1);
 // A turn: the wheel goes over and comes back.
 s.press(-1,10,0);s.update({hand:-.6});assert.equal(s.side,-1);s.update({hand:-.2});assert.equal(s.side,-1);s.update({hand:0});assert.equal(s.side,0,'cancelled when the wheel returns');
});

test('the lamp material adds light on top, after glass, with no reserved words in its shader',()=>{
 const m=lampMaterial(null);assert.equal(m.blending,THREE.AdditiveBlending);assert.ok(m.transparent&&!m.depthWrite);
 const shader={uniforms:{},vertexShader:'void main(){\n#include <fog_vertex>\n}',fragmentShader:'void main(){vec4 diffuseColor=vec4(1.);\n#include <color_fragment>\n}'};m.onBeforeCompile(shader);
 assert.ok(shader.vertexShader.includes('aLampPart')&&shader.vertexShader.includes('aLampState'));assert.ok(shader.uniforms.lampClock&&shader.uniforms.lampNight);
 for(const word of ['active','sample','filter','input','output','flat','smooth','common'])assert.ok(!new RegExp(`\\b(float|bool|vec3)\\s+${word}\\b|[,(]\\s*${word}\\s*=`).test(shader.vertexShader+shader.fragmentShader),`no GLSL reserved word "${word}" as a name`);
 const mesh=lampMesh(new THREE.BufferGeometry(),m,4);assert.equal(mesh.renderOrder,12);assert.equal(mesh.geometry.attributes.aLampState.count,4);
});
