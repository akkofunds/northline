import assert from 'node:assert/strict';
import * as THREE from '../public/assets/three.module.js';
import {lowCarMaterials} from '../public/car-materials.js';

// The BMW export blends its opaque cabin, grille and badge textures. On Low the
// cabin turns solid and the grilles cut out; in the cockpit the cabin (and the
// steering wheel) draw first and the cabin skips back faces. Other presets
// keep every original setting, and switching back restores them exactly.
const name=part=>`bBMW_M4CompetitionG82TNR0_2021${part}_Material1`,box=new THREE.BoxGeometry();
const interior=new THREE.MeshPhysicalMaterial({name:name('InteriorA'),transparent:true,depthWrite:false,side:THREE.DoubleSide});
const grille=new THREE.MeshPhysicalMaterial({name:name('GrilleNoAlpha9A'),transparent:true,depthWrite:false,side:THREE.DoubleSide});
const paint=new THREE.MeshPhysicalMaterial({name:'bBMW_M4CompetitionG82TNR0_2021PaintTNR_Material_00',side:THREE.DoubleSide});
const player=new THREE.Group(),cabin=new THREE.Mesh(box,interior),front=new THREE.Mesh(box,grille),body=new THREE.Mesh(box,paint);
const wheel=new THREE.Group();wheel.name='BMW steering wheel';const rim=new THREE.Mesh(box,interior.clone());rim.material.transparent=false;rim.material.depthWrite=true;wheel.add(rim);
player.add(cabin,front,body,wheel);
const original=()=>{assert(interior.transparent&&!interior.depthWrite&&interior.alphaTest===0&&interior.side===THREE.DoubleSide);assert(grille.transparent&&!grille.depthWrite&&grille.alphaTest===0);for(const m of [cabin,rim,body,front])assert.equal(m.renderOrder,0);assert.equal(rim.material.side,THREE.DoubleSide);assert.equal(paint.side,THREE.DoubleSide);};
const set=lowCarMaterials(player);
set(false,false);original();set(false,true);original();
set(true,false);
assert(!interior.transparent&&interior.depthWrite&&interior.alphaTest===0,'solid cabin on Low');assert(!grille.transparent&&grille.depthWrite&&grille.alphaTest===.35,'grille holes cut out');
assert.equal(cabin.renderOrder,0);assert.equal(interior.side,THREE.DoubleSide,'outside the cockpit the cabin keeps both sides');
set(true,true);
assert.equal(cabin.renderOrder,-1);assert.equal(rim.renderOrder,-1);assert.equal(body.renderOrder,0);assert.equal(front.renderOrder,0);
assert.equal(interior.side,THREE.FrontSide);assert.equal(rim.material.side,THREE.DoubleSide);assert.equal(paint.side,THREE.DoubleSide);
// No shadow maps on Low: cabin materials get the roof-shade shader, the paint does not.
assert.equal(typeof interior.onBeforeCompile,'function');assert(Object.hasOwn(interior,'onBeforeCompile')&&Object.hasOwn(grille,'onBeforeCompile')&&Object.hasOwn(rim.material,'onBeforeCompile'),'cabin shaded on Low');assert(!Object.hasOwn(paint,'onBeforeCompile'),'paint keeps the sun');
const shader={uniforms:{},vertexShader:THREE.ShaderLib.physical.vertexShader,fragmentShader:THREE.ShaderLib.physical.fragmentShader};interior.onBeforeCompile(shader);
assert(shader.uniforms.carInverse&&/vCabin=\(carInverse\*modelMatrix/.test(shader.vertexShader)&&/reflectedLight\.directDiffuse\*=shade/.test(shader.fragmentShader),'roof shade injected');
set(false,true);original();assert(!Object.hasOwn(interior,'onBeforeCompile')&&!Object.hasOwn(interior,'customProgramCacheKey')&&!Object.hasOwn(grille,'onBeforeCompile'),'Balanced keeps the original shader');
set(true,true);set(false,false);original();
console.log('PASS Low cockpit: solid cabin drawn first with one-sided faces, roof shade instead of shadows, grille cutouts, other presets untouched and restored');
