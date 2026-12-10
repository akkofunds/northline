import * as THREE from 'three';

// Night over Northline: a deep blue sky with the city's glow along the
// horizon, a moon, faint stars and clouds lit orange from below, plus a far
// skyline band (towers and hills with lit windows) beyond the modelled city.
// The same sky is baked into the environment map that cars, glass and water
// reflect.
const PRESETS={
 night:{moon:'#9fb4ff',moonIntensity:.42,elevation:34,azimuth:-28,hemiSky:'#24324f',hemiGround:'#3b2a1c',hemi:.55,exposure:1.05,envIntensity:.55,
  zenith:'#02040b',upper:'#071230',horizon:'#25263a',glow:'#a35a34',fog:'#141a26',fogDensity:.00042,stars:1,cloud:'#3a2a2a',cloudLit:'#c27a4c',windows:1},
 dusk:{moon:'#ffd2a8',moonIntensity:1.1,elevation:4,azimuth:-62,hemiSky:'#5468a0',hemiGround:'#4b3626',hemi:1.05,exposure:1,envIntensity:.85,
  zenith:'#0b1638',upper:'#2b3d7a',horizon:'#b9707a',glow:'#ff9a5a',fog:'#4a4258',fogDensity:.00036,stars:.25,cloud:'#5b4060',cloudLit:'#ffae7c',windows:.75}
};
export const LIGHTING_MODES=Object.keys(PRESETS);

function cloudTexture(){
 const w=1024,h=256,c=document.createElement('canvas');c.width=w;c.height=h;const ctx=c.getContext('2d'),img=ctx.createImageData(w,h);
 let seed=1337;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const octave=(gx,gy)=>{const g=new Float32Array(gx*(gy+2));for(let i=0;i<g.length;i++)g[i]=rnd();return (x,y)=>{const fx=x/w*gx,fy=y/h*gy,ix=Math.floor(fx),iy=Math.floor(fy),tx=fx-ix,ty=fy-iy,sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty),a=g[iy*gx+ix%gx],b=g[iy*gx+(ix+1)%gx],cc=g[(iy+1)*gx+ix%gx],d=g[(iy+1)*gx+(ix+1)%gx];return a+(b-a)*sx+(cc-a)*sy+(a-b-cc+d)*sx*sy;};};
 const o=[octave(6,2),octave(14,5),octave(34,11),octave(80,26)];
 for(let y=0;y<h;y++){const v=y/h,band=Math.exp(-Math.pow((v-.18)/.14,2))*.9+Math.exp(-Math.pow((v-.5)/.2,2))*.35;for(let x=0;x<w;x++){const n=o[0](x,y)*.45+o[1](x,y)*.3+o[2](x,y)*.17+o[3](x,y)*.08;let d=(n-.55+band*.3)*3;d=Math.max(0,Math.min(1,d))*band;const i=((h-1-y)*w+x)*4;img.data[i]=img.data[i+1]=img.data[i+2]=Math.round(d*255);img.data[i+3]=255;}}
 ctx.putImageData(img,0,0);const t=new THREE.CanvasTexture(c);Object.assign(t,{wrapS:THREE.RepeatWrapping,wrapT:THREE.ClampToEdgeWrapping,generateMipmaps:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter});t.colorSpace=THREE.NoColorSpace;return t;
}
// Far skyline: heights (R), lit-window density (G) and hills (B) around the
// horizon, 2048 steps of azimuth.
function skylineTexture(){
 const w=2048,data=new Uint8Array(w*4);let seed=4417;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 let x=0;while(x<w){const width=2+Math.floor(rnd()*9),tall=rnd()<.12,h=tall?.35+rnd()*.65:.06+rnd()*.3,lit=.2+rnd()*.6;for(let k=0;k<width&&x<w;k++,x++){data[x*4]=Math.round(h*255);data[x*4+1]=Math.round(lit*255);}}
 for(let i=0;i<w;i++){const a=i/w*Math.PI*2;const hill=.5+.22*Math.sin(a*3+.7)+.16*Math.sin(a*7+2.1)+.08*Math.sin(a*17);data[i*4+2]=Math.round(Math.max(0,Math.min(1,hill))*255);data[i*4+3]=255;}
 const t=new THREE.DataTexture(data,w,1,THREE.RGBAFormat);t.wrapS=THREE.RepeatWrapping;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestFilter;t.needsUpdate=true;return t;
}

const SKY_FRAGMENT=`uniform vec3 zenith;uniform vec3 upper;uniform vec3 horizon;uniform vec3 glow;uniform vec3 moonColor;uniform vec3 moonDir;uniform vec3 cloudColor;uniform vec3 cloudLit;
uniform sampler2D clouds;uniform sampler2D skyline;uniform float stars;uniform float windows;uniform float time;varying vec3 vDir;
float sh(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
void main(){
 vec3 d=normalize(vDir);float h=d.y;float az=atan(d.x,-d.z)*.15915494+.5;
 vec3 col=mix(horizon,upper,smoothstep(0.,.3,h));col=mix(col,zenith,smoothstep(.25,.85,h));
 // City glow: light pollution low over the horizon.
 col+=glow*exp(-max(h,0.)*11.)*.55+glow*exp(-max(h,0.)*3.5)*.08;
 // Stars.
 if(h>.04){vec2 g=vec2(az*1800.,h*600.);vec2 id=floor(g);float r=sh(id);float twinkle=.7+.3*sin(time*2.+r*40.);
  float star=step(.9965,r)*(1.-smoothstep(.0,.35,length(fract(g)-.5)))*twinkle*smoothstep(.04,.25,h);col+=vec3(.85,.9,1.)*star*stars*1.6;}
 // Moon.
 float m=dot(d,moonDir);col+=moonColor*(smoothstep(.99965,.9998,m)*4.+pow(max(m,0.),120.)*.35+pow(max(m,0.),12.)*.06);
 // Clouds lit from below by the city.
 if(h>0.){float c=texture2D(clouds,vec2(az+time*.0004,asin(h)/.75)).r*smoothstep(0.,.05,h);vec3 cc=mix(cloudColor,cloudLit,exp(-h*4.)*.9);col=mix(col,cc,c*.85);}
 // Far skyline: towers in front of hills, windows lit.
 vec4 sk=texture2D(skyline,vec2(az,.5));float e=h*12.;
 float hill=sk.b*.55,tower=sk.r*1.4;
 if(e<max(hill,tower)&&e>-1.){
  vec3 dark=mix(horizon*.18,horizon*.32,smoothstep(-.5,1.,e));
  if(e<tower){vec2 g=vec2(az*9000.,e*90.);vec2 id=floor(g);float lit=step(sh(id),sk.g*.55)*step(.25,fract(g.x))*step(.3,fract(g.y));
   vec3 wc=mix(vec3(1.,.75,.45),vec3(.8,.88,1.),step(.6,sh(id+3.1)));dark+=wc*lit*windows*.9*(1.-smoothstep(.0,.15,-e));}
  col=mix(col,dark,1.);
  col+=glow*.12*(1.-smoothstep(0.,.6,e));
 }
 col=mix(col,horizon*.35,smoothstep(0.,-.03,h));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

export function lighting(scene,renderer,moon){
 const hemi=scene.children.find(o=>o.isHemisphereLight);
 const uniforms={zenith:{value:new THREE.Color()},upper:{value:new THREE.Color()},horizon:{value:new THREE.Color()},glow:{value:new THREE.Color()},moonColor:{value:new THREE.Color()},moonDir:{value:new THREE.Vector3(0,.5,-1).normalize()},
  cloudColor:{value:new THREE.Color()},cloudLit:{value:new THREE.Color()},clouds:{value:cloudTexture()},skyline:{value:skylineTexture()},stars:{value:1},windows:{value:1},time:{value:0}};
 const material=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms,
  vertexShader:'varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',fragmentShader:SKY_FRAGMENT});
 const sky=new THREE.Mesh(new THREE.SphereGeometry(5000,48,24),material);
 sky.renderOrder=1000;sky.frustumCulled=false;sky.name='sky';scene.add(sky);
 scene.background=null;
 // Environment map from the same sky (and skyline) for reflections.
 const envScene=new THREE.Scene(),envSky=new THREE.Mesh(new THREE.SphereGeometry(100,48,24),material);envScene.add(envSky);
 let envTarget=null;const pmrem=new THREE.PMREMGenerator(renderer);
 function bakeEnvironment(){const old=envTarget;envTarget=pmrem.fromScene(envScene,0,.1,1000);scene.environment=envTarget.texture;old?.dispose();}
 let preset=PRESETS.night;
 const apply=mode=>{
  preset=PRESETS[mode]||PRESETS.night;const p=preset,el=p.elevation*Math.PI/180,az=p.azimuth*Math.PI/180,dir=new THREE.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),-Math.cos(az)*Math.cos(el));
  moon.color.set(p.moon);moon.intensity=moon.userData.base=p.moonIntensity;moon.userData.dir=dir.clone();
  if(hemi){hemi.color.set(p.hemiSky);hemi.groundColor.set(p.hemiGround);hemi.intensity=hemi.userData.base=p.hemi;}
  if(scene.fog){scene.fog.color.set(p.fog);scene.fog.density=scene.userData.fogDensity=p.fogDensity;}
  renderer.toneMappingExposure=p.exposure;scene.environmentIntensity=p.envIntensity;
  for(const k of ['zenith','upper','horizon','glow'])uniforms[k].value.set(p[k]);uniforms.moonColor.value.set(p.moon);uniforms.moonDir.value.copy(dir);
  uniforms.cloudColor.value.set(p.cloud);uniforms.cloudLit.value.set(p.cloudLit);uniforms.stars.value=p.stars;uniforms.windows.value=p.windows;
  bakeEnvironment();
  scene.userData.atmosphere={mode,moonDir:dir.clone(),horizon:new THREE.Color(p.horizon),glow:new THREE.Color(p.glow),windows:p.windows};
 };
 apply.update=(time,camera)=>{uniforms.time.value=time;sky.position.copy(camera.position);};
 apply.preset=()=>preset;
 return apply;
}
