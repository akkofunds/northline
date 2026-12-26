import {Vector4} from './assets/three.module.js';

// An analytic cloud field projected along the light direction. All cameras
// sample the same coordinates. Short objects use the light at the car,
// long surfaces correct for changes along the road in the vertex shader.
const sky={value:new Vector4()};
const shade={value:1};
function wave(x,z){
 return .52*Math.sin(x+.63*Math.cos(z))+.27*Math.cos(1.89*z+.55*x)
   +.14*Math.sin(x*4.67+z*3.26)+.07*Math.cos(z*11.3-x*8.22);
}
export function sunThroughClouds(light,car,state,time){
 const d=state.lightDir;
 const amount=.56*state.levels.day;
 const scale=-.008/Math.max(.24,d.y);
 sky.value.set(d.x*scale,d.z*scale,time*.012,amount);
 const x=car.x*.008+car.y*sky.value.x+sky.value.z;
 const z=car.z*.008+car.y*sky.value.y+sky.value.z*.31;
 const f=Math.min(1,Math.max(0,(wave(x,z)-.06)*1.84));
 shade.value=1-amount*f*f*(3-2*f);
 light.intensity=light.userData.base*shade.value;
}

export function sunPatches(shader){
 shader.uniforms.skyProjection=sky;
 shader.uniforms.localSun=shade;
 shader.vertexShader='uniform vec4 skyProjection; varying float sunlight;\n'+shader.vertexShader
  .replace('#include <project_vertex>',`
   #include <project_vertex>
   vec4 landPos=vec4(transformed,1.);
   #ifdef USE_INSTANCING
    landPos=instanceMatrix*landPos;
   #endif
   landPos=modelMatrix*landPos;
   vec2 uvSky=landPos.xz*.008+landPos.y*skyProjection.xy+skyProjection.z*vec2(1.,.31);
   float sx=uvSky.x,sz=uvSky.y;
   float wave=.52*sin(sx+.63*cos(sz))+.27*cos(1.89*sz+.55*sx)
             +.14*sin(sx*4.67+sz*3.26)+.07*cos(sz*11.3-sx*8.22);
   sunlight=1.-skyProjection.w*smoothstep(.06,.60348,wave);
  `);
 shader.fragmentShader='uniform float localSun; varying float sunlight;\n'+shader.fragmentShader
  .replace('#include <lights_fragment_end>',`
   #include <lights_fragment_end>
   reflectedLight.directDiffuse*=sunlight/localSun;
   reflectedLight.directSpecular*=sunlight/localSun;
  `);
}
