import * as THREE from 'three';
import {RGBELoader} from './assets/RGBELoader.js';

// Dusk lighting for Northline. The world rotates around the player, so the sun
// keeps a fixed bearing: low and ahead-right, over the lake. The sky dome is
// drawn after all opaque geometry (only uncovered pixels are shaded).
const PRESETS={
 golden:{sun:'#ffc28a',sunIntensity:3.1,elevation:9,azimuth:38,hemiSky:'#b4c0e0',hemiGround:'#7a6a58',hemi:2.3,exposure:1.08,
  zenith:'#1f3361',upper:'#4c6196',horizon:'#cfa6a2',warm:'#ffbe85',fog:'#c4a19d',sunGlow:'#ffb36b',cloudDark:'#6f6680',cloudLit:'#ffb88f'},
 day:{sun:'#fff1dc',sunIntensity:2.9,elevation:38,azimuth:30,hemiSky:'#c8d9ec',hemiGround:'#6e6a56',hemi:1.8,exposure:1,
  zenith:'#3f6fa8',upper:'#6f9bcc',horizon:'#cfdde6',warm:'#f2e2c8',fog:'#c3d0d8',sunGlow:'#fff0d0',cloudDark:'#9aa6b6',cloudLit:'#ffffff'}
};

function cloudTexture(){
 const w=1024,h=256,c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d'),img=ctx.createImageData(w,h);
 let seed=1337;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const octave=(gx,gy)=>{const g=new Float32Array(gx*(gy+2));for(let i=0;i<g.length;i++)g[i]=rnd();return (x,y)=>{const fx=x/w*gx,fy=y/h*gy,ix=Math.floor(fx),iy=Math.floor(fy),tx=fx-ix,ty=fy-iy,sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty),a=g[iy*gx+ix%gx],b=g[iy*gx+(ix+1)%gx],cc=g[(iy+1)*gx+ix%gx],d=g[(iy+1)*gx+(ix+1)%gx];return a+(b-a)*sx+(cc-a)*sy+(a-b-cc+d)*sx*sy;};};
 const o=[octave(6,2),octave(14,5),octave(34,11),octave(80,26)];
 for(let y=0;y<h;y++){const v=y/h,band=Math.exp(-Math.pow((v-.22)/.16,2))*.9+Math.exp(-Math.pow((v-.55)/.2,2))*.45;for(let x=0;x<w;x++){const n=o[0](x,y)*.45+o[1](x,y)*.3+o[2](x,y)*.17+o[3](x,y)*.08;let d=(n-.52+band*.32)*3.2;d=Math.max(0,Math.min(1,d))*band;const i=((h-1-y)*w+x)*4;img.data[i]=img.data[i+1]=img.data[i+2]=Math.round(d*255);img.data[i+3]=255;}}
 ctx.putImageData(img,0,0);const t=new THREE.CanvasTexture(c);Object.assign(t,{wrapS:THREE.RepeatWrapping,wrapT:THREE.ClampToEdgeWrapping,generateMipmaps:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});return t;
}

export function lighting(scene,renderer,sun){
 const hemi=scene.children.find(o=>o.isHemisphereLight);
 const uniforms={zenith:{value:new THREE.Color()},upper:{value:new THREE.Color()},horizon:{value:new THREE.Color()},warm:{value:new THREE.Color()},sunColor:{value:new THREE.Color()},cloudDark:{value:new THREE.Color()},cloudLit:{value:new THREE.Color()},sunDir:{value:new THREE.Vector3(0,.2,-1)},clouds:{value:cloudTexture()},cloudAmount:{value:.85}};
 const sky=new THREE.Mesh(new THREE.SphereGeometry(9000,32,16),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms,
  vertexShader:'varying vec3 vDir;void main(){vDir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:`uniform vec3 zenith;uniform vec3 upper;uniform vec3 horizon;uniform vec3 warm;uniform vec3 sunColor;uniform vec3 cloudDark;uniform vec3 cloudLit;uniform vec3 sunDir;uniform sampler2D clouds;uniform float cloudAmount;varying vec3 vDir;
void main(){
 vec3 d=normalize(vDir);float h=d.y,s=max(dot(d,sunDir),0.);
 vec2 flat2=normalize(d.xz+vec2(1e-5)),sun2=normalize(sunDir.xz);float toward=pow(max(dot(flat2,sun2),0.),2.5);
 vec3 col=mix(mix(horizon,warm,toward),upper,smoothstep(0.,.28,h));col=mix(col,zenith,smoothstep(.22,.9,h));
 col+=sunColor*(pow(s,6.)*.32+pow(s,48.)*.55);
 if(h>0.){float elev=asin(h);float c=texture2D(clouds,vec2(atan(d.x,-d.z)*.15915494+.5,elev/.75)).r*smoothstep(0.,.04,h);vec3 cc=mix(cloudDark,cloudLit,toward*.85)+sunColor*pow(s,10.)*.9;col=mix(col,cc,c*cloudAmount);}
 col=mix(col,horizon,smoothstep(0.,-.04,h));
 col+=sunColor*smoothstep(.99962,.99985,s)*6.;
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`}));
 sky.renderOrder=1000;sky.frustumCulled=false;sky.name='sky';scene.add(sky);
 scene.background=null;
 new RGBELoader().load('./assets/sunset.hdr',texture=>{texture.mapping=THREE.EquirectangularReflectionMapping;const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromEquirectangular(texture).texture;scene.environmentIntensity=.95;texture.dispose();pmrem.dispose();});
 return mode=>{
  const p=PRESETS[mode]||PRESETS.golden,el=p.elevation*Math.PI/180,az=p.azimuth*Math.PI/180,dir=new THREE.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el));
  sun.color.set(p.sun);sun.intensity=sun.userData.base=p.sunIntensity;sun.position.copy(dir).multiplyScalar(160);sun.target.position.set(0,0,0);
  Object.assign(sun.shadow.camera,{left:-60,right:60,top:30,bottom:-30,near:10,far:420});sun.shadow.camera.updateProjectionMatrix();sun.shadow.bias=-.0005;sun.shadow.normalBias=.04;
  if(hemi){hemi.color.set(p.hemiSky);hemi.groundColor.set(p.hemiGround);hemi.intensity=hemi.userData.base=p.hemi;}
  if(scene.fog)scene.fog.color.set(p.fog);
  renderer.toneMappingExposure=p.exposure;
  for(const k of ['zenith','upper','horizon','warm','cloudDark','cloudLit'])uniforms[k].value.set(p[k]);uniforms.sunColor.value.set(p.sunGlow);uniforms.sunDir.value.copy(dir);
  scene.userData.atmosphere={sunDir:dir.clone(),sunColor:new THREE.Color(p.sunGlow),horizon:new THREE.Color(p.horizon),upper:new THREE.Color(p.upper),warm:new THREE.Color(p.warm)};
 };
}
