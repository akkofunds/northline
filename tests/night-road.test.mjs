import assert from 'node:assert/strict';
import test from 'node:test';
import {register} from 'node:module';
import * as T from '../public/assets/three.module.js';
register('./three-hooks.mjs',import.meta.url);
const {updateRoadLights,pavementDetail,roadsideLight}=await import('../public/asphalt.js');
const {asphaltMaterial}=await import('../public/night-materials.js');

function standard(){
 const {vertexShader,fragmentShader}=T.ShaderLib.standard;
 return {vertexShader,fragmentShader,uniforms:{}};
}

test('unpainted travel lanes do not receive the reflective paint emission at dusk',()=>{
 const road=standard();
 asphaltMaterial().onBeforeCompile(road);
 const paint=road.fragmentShader.split('\n').filter(line=>line.includes('totalEmissiveRadiance+=')&&line.includes('paint'));
 assert.equal(paint.length,1);
 assert.match(paint[0],/paint\s*\*\s*paintMask/);
});

test('the projected light follows the car, including tilt, in both maps and switches off by day',()=>{
 const road=standard(),circuit=standard(),rail=standard();
 asphaltMaterial().onBeforeCompile(road);
 pavementDetail(circuit,'m');
 roadsideLight(rail);
 const pose=new T.Matrix4().makeRotationFromEuler(new T.Euler(.08,1.2,-.02)).setPosition(101,9,615);
 updateRoadLights(pose,.73,1,false);
 for(const shader of [road,circuit,rail]){
  const {beamStrength,roadToCar}=shader.uniforms;
  assert.equal(beamStrength.value,1);
  const target=new T.Vector3(3,0,-32);
  const actual=target.clone().applyMatrix4(pose).applyMatrix4(roadToCar.value);
  assert(actual.distanceTo(target)<1e-6);
  assert.equal(beamStrength,road.uniforms.beamStrength);
 }
 assert.equal(road.uniforms.beamSpan.value,.73);
 updateRoadLights(pose,.72,1,true);
 assert(road.uniforms.beamStrength.value>0&&road.uniforms.beamStrength.value<1);
 updateRoadLights(pose,.72,0,false);
 assert.equal(road.uniforms.beamStrength.value,0);
});
