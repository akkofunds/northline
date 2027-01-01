import {weatherUniforms} from './weather.js';
import {RGBELoader} from './assets/RGBELoader.js';
import * as THREE from 'three';
import {skyAt,lightLevels,skyDirection,TIME_MODES} from './daylight.js';

// Northline's sky, on Chicago's clock: the sun and moon where they really are
// over Chicago now (or a fixed day, sunset or night), with the sky, sunlight,
// ambient light, haze and exposure blended by the sun's elevation. At night
// the city glow lights the horizon and the clouds from below; stars come out;
// the moon shows its real phase. A far skyline band (towers and hills, their
// windows lit at night, hazy by day) rings the horizon beyond the modelled
// city. The same sky is baked into the environment map that cars, glass and
// water reflect, again whenever the light has moved on.
export {TIME_MODES};

// Key skies by the sun's elevation (degrees). Colours are sRGB.
const KEYS=[
 {el:-90,zenith:'#02040b',upper:'#071230',horizon:'#172637',glow:'#28536a',ground:'#0b0d14',fog:'#141a26',fogDensity:.00042,hemiSky:'#24324f',hemiGround:'#3b2a1c',hemi:.55,exposure:1.05,env:.55,cloud:'#2b3b53',cloudLit:'#42617f',sun:'#000000',sunLight:0,sunDisc:0,sunGlow:0,silhouette:'#06070c',haze:0},
 {el:-12,zenith:'#02050e',upper:'#081434',horizon:'#182a3b',glow:'#28536a',ground:'#0c0e16',fog:'#151b28',fogDensity:.00042,hemiSky:'#25344f',hemiGround:'#3b2a1c',hemi:.56,exposure:1.05,env:.56,cloud:'#2a3a50',cloudLit:'#42617f',sun:'#000000',sunLight:0,sunDisc:0,sunGlow:0,silhouette:'#07080e',haze:0},
 {el:-7,zenith:'#050c22',upper:'#12265a',horizon:'#45456a',glow:'#a85c3c',ground:'#11131c',fog:'#202638',fogDensity:.0004,hemiSky:'#2e3f66',hemiGround:'#3a2c22',hemi:.62,exposure:1.04,env:.6,cloud:'#3c3040',cloudLit:'#b87a60',sun:'#ff6a3a',sunLight:0,sunDisc:0,sunGlow:.1,silhouette:'#0b0d16',haze:.05},
 {el:-3.5,zenith:'#0c1b44',upper:'#2a4790',horizon:'#8d7a98',glow:'#c0704c',ground:'#1a1b26',fog:'#3b3d55',fogDensity:.00038,hemiSky:'#43578c',hemiGround:'#3e3028',hemi:.72,exposure:1.02,env:.68,cloud:'#4a3c55',cloudLit:'#d88a6c',sun:'#ff7038',sunLight:0,sunDisc:0,sunGlow:.35,silhouette:'#151622',haze:.15},
 {el:-.8,zenith:'#18306a',upper:'#4466ae',horizon:'#e08c6c',glow:'#ff9a5a',ground:'#262430',fog:'#6a5866',fogDensity:.00034,hemiSky:'#5f73aa',hemiGround:'#4a3a2e',hemi:.82,exposure:1,env:.78,cloud:'#5c4660',cloudLit:'#ffa27a',sun:'#ff7a32',sunLight:.25,sunDisc:16,sunGlow:.85,silhouette:'#2a2632',haze:.35},
 {el:2.5,zenith:'#244a90',upper:'#5f8cca',horizon:'#f4ae80',glow:'#ffa060',ground:'#3a3638',fog:'#a8908a',fogDensity:.0003,hemiSky:'#7e95c8',hemiGround:'#5a4636',hemi:.9,exposure:.98,env:.88,cloud:'#6a5670',cloudLit:'#ffbc8c',sun:'#ff9a4c',sunLight:1.1,sunDisc:26,sunGlow:1,silhouette:'#4c4450',haze:.6},
 {el:8,zenith:'#2a5aa8',upper:'#74a2da',horizon:'#eccaa6',glow:'#c08a60',ground:'#4c4a4a',fog:'#c2b6aa',fogDensity:.00026,hemiSky:'#9ab4dc',hemiGround:'#665444',hemi:.98,exposure:.94,env:.95,cloud:'#8a8aa0',cloudLit:'#fff0dc',sun:'#ffc47e',sunLight:2,sunDisc:40,sunGlow:.75,silhouette:'#6c7080',haze:.8},
 {el:18,zenith:'#2c64b8',upper:'#79aae0',horizon:'#cddcea',glow:'#000000',ground:'#565858',fog:'#b8c8d8',fogDensity:.00023,hemiSky:'#b0c8ea',hemiGround:'#6a6050',hemi:1.02,exposure:.9,env:1,cloud:'#9ea8ba',cloudLit:'#ffffff',sun:'#ffe6c8',sunLight:2.6,sunDisc:55,sunGlow:.5,silhouette:'#8494a8',haze:1},
 {el:45,zenith:'#2462c0',upper:'#6aa6e6',horizon:'#bed6ee',glow:'#000000',ground:'#5a5c5c',fog:'#b4c8dc',fogDensity:.00021,hemiSky:'#b8d0f0',hemiGround:'#6e6452',hemi:1.05,exposure:.88,env:1.02,cloud:'#a6b0c2',cloudLit:'#ffffff',sun:'#ffefd9',sunLight:3,sunDisc:60,sunGlow:.4,silhouette:'#8a9cb2',haze:1},
 {el:90,zenith:'#2462c0',upper:'#6aa6e6',horizon:'#bed6ee',glow:'#000000',ground:'#5a5c5c',fog:'#b4c8dc',fogDensity:.00021,hemiSky:'#b8d0f0',hemiGround:'#6e6452',hemi:1.05,exposure:.88,env:1.02,cloud:'#a6b0c2',cloudLit:'#ffffff',sun:'#fff4e8',sunLight:3,sunDisc:60,sunGlow:.4,silhouette:'#8a9cb2',haze:1}
];
const COLOR_KEYS=Object.keys(KEYS[0]).filter(k=>typeof KEYS[0][k]==='string');
const NUMBER_KEYS=Object.keys(KEYS[0]).filter(k=>k!=='el'&&typeof KEYS[0][k]==='number');
const LINEAR=KEYS.map(k=>Object.fromEntries(COLOR_KEYS.map(c=>[c,new THREE.Color(k[c])])));
// The sky at one elevation: every key blended (linear colour).
export function skyKey(elevation,out={}){
 let i=0;while(i<KEYS.length-2&&elevation>KEYS[i+1].el)i++;
 const a=KEYS[i],b=KEYS[i+1],t=Math.max(0,Math.min(1,(elevation-a.el)/(b.el-a.el))),s=t*t*(3-2*t);
 for(const c of COLOR_KEYS)(out[c]||(out[c]=new THREE.Color())).copy(LINEAR[i][c]).lerp(LINEAR[i+1][c],s);
 for(const n of NUMBER_KEYS)out[n]=a[n]+(b[n]-a[n])*s;
 return out;
}

// Bake a seamless height field once. Two colour channels store slopes
// so sunlight can move across the cloud edges without a ray march.
function cloudTexture(){
 const n=512,mask=n-1,field=new Float32Array(n*n);
 const pixels=new Uint8ClampedArray(n*n*4);
 let seed=17051;
 const smooth=t=>t*t*(3-2*t);
 let weight=.36;
 for(let size=4;size<=256;size*=2){
  const grid=new Float32Array(size*size),last=size-1;
  for(let i=0;i<grid.length;i++)grid[i]=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296-.5;
  for(let y=0;y<n;y++){
   const py=y*size/n,iy=Math.floor(py),ty=smooth(py-iy),a=iy*size,b=((iy+1)&last)*size;
   for(let x=0;x<n;x++){
    const px=x*size/n,ix=Math.floor(px),tx=smooth(px-ix),jx=(ix+1)&last;
    const top=grid[a+ix]*(1-tx)+grid[a+jx]*tx;
    const bottom=grid[b+ix]*(1-tx)+grid[b+jx]*tx;
    field[y*n+x]+=weight*(top+(bottom-top)*ty);
   }
  }
  weight*=.67;
 }
 const at=(x,y)=>field[(x&mask)+n*(y&mask)];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=4*(x+y*n);
  pixels[i]=255*(.5+1.3*at(x,y));
  pixels[i+1]=128+1400*(at(x-3,y)-at(x+3,y));
  pixels[i+2]=128+1400*(at(x,y-3)-at(x,y+3));
  pixels[i+3]=128+550*(at(x,y)-at(x+5,y+7));
 }
 const texture=new THREE.DataTexture(new Uint8Array(pixels.buffer),n,n);
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.generateMipmaps=true;texture.minFilter=THREE.LinearMipmapLinearFilter;
 texture.magFilter=THREE.LinearFilter;texture.needsUpdate=true;
 return texture;
}
// Far skyline: heights (R), lit-window density (G) and hills (B) around the
// horizon, 2048 steps of azimuth.
function skylineTexture(){
 const w=2048,data=new Uint8Array(w*4);let seed=4417;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 let x=0;while(x<w){const width=2+Math.floor(rnd()*9),tall=rnd()<.12,h=tall?.35+rnd()*.65:.06+rnd()*.3,lit=.2+rnd()*.6;for(let k=0;k<width&&x<w;k++,x++){data[x*4]=Math.round(h*255);data[x*4+1]=Math.round(lit*255);}}
 for(let i=0;i<w;i++){const a=i/w*Math.PI*2;const hill=.5+.22*Math.sin(a*3+.7)+.16*Math.sin(a*7+2.1)+.08*Math.sin(a*17);data[i*4+2]=Math.round(Math.max(0,Math.min(1,hill))*255);data[i*4+3]=255;}
 const t=new THREE.DataTexture(data,w,1,THREE.RGBAFormat);t.wrapS=THREE.RepeatWrapping;t.magFilter=THREE.NearestFilter;t.minFilter=THREE.NearestFilter;t.needsUpdate=true;return t;
}

const SKY_FRAGMENT=`uniform vec3 zenith;uniform vec3 upper;uniform vec3 horizon;uniform vec3 glow;uniform vec3 ground;uniform vec3 silhouette;
uniform vec3 sunColor;uniform vec3 sunDir;uniform float sunDisc;uniform float sunGlow;uniform vec3 moonColor;uniform vec3 moonDir;uniform float moonUp;
uniform vec3 cloudColor;uniform vec3 cloudLit;uniform float directOutput,sunLit;uniform float haze;
uniform sampler2D cloudDome,stormDome;uniform float stormReady;
uniform vec3 domeParams,weatherHorizon;uniform float overcastDay;uniform float cloudCover,rainAmount;
uniform sampler2D clouds;uniform sampler2D skyline;uniform float towers;uniform float stars;uniform float windows;uniform float time;varying vec3 vDir;
float sh(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
void main(){
 // Straight up, atan(0,0) and asin(>1) are undefined (NaN on some GPUs);
 // one NaN pixel in the reflection probe would spread over the whole frame.
 vec3 d=normalize(vDir);float h=clamp(d.y,-1.,1.);vec2 xz=dot(d.xz,d.xz)>1e-10?d.xz:vec2(0.,-1.);float az=atan(xz.x,-xz.y)*.15915494+.5;
 vec3 col=mix(horizon,upper,smoothstep(0.,.3,h));col=mix(col,zenith,smoothstep(.25,.85,h));
 // City glow: light pollution low over the horizon (night only).
 col+=glow*exp(-max(h,0.)*11.)*.55+glow*exp(-max(h,0.)*3.5)*.08;
 // Sun: the disc, the bright aureole round it and, low in the sky, the warm
 // band along the horizon beneath it.
 float cs=dot(d,sunDir);
 col+=sunColor*(smoothstep(.99993,.99997,cs)*sunDisc+pow(max(cs,0.),900.)*sunGlow*2.5+pow(max(cs,0.),60.)*sunGlow*.35+pow(max(cs,0.),6.)*sunGlow*.16);
 col+=sunColor*sunGlow*.22*pow(max(cs,0.),2.)*exp(-max(h,0.)*7.)*(1.-smoothstep(.05,.35,sunDir.y));
 // Stars.
 if(h>.04&&stars>0.){vec2 g=vec2(az*1800.,h*600.);vec2 id=floor(g);float r=sh(id);float twinkle=.7+.3*sin(time*2.+r*40.);
  float star=step(.9965,r)*(1.-smoothstep(.0,.35,length(fract(g)-.5)))*twinkle*smoothstep(.04,.25,h);col+=vec3(.85,.9,1.)*star*stars*.68;}
 // Moon: a lit sphere whose phase comes from where the sun is, the dark
 // side faintly earthlit, and a halo.
 if(moonUp>0.){
  float m=dot(d,moonDir);
  if(m>.9998){vec3 X=normalize(cross(moonDir,vec3(0.,1.,0.)+vec3(1e-4,0.,0.))),Y=cross(X,moonDir);vec2 p=vec2(dot(d,X),dot(d,Y))/.0175;float r2=dot(p,p);
   if(r2<1.){vec3 n=p.x*X+p.y*Y-sqrt(1.-r2)*moonDir;float lit=smoothstep(-.06,.06,dot(n,sunDir));float mare=.82+.18*sh(floor(p*6.+11.));
    col=mix(col,moonColor*(lit*4.2*mare+.035),(1.-smoothstep(.9,1.,r2))*moonUp);}}
  col+=moonColor*(pow(max(m,0.),160.)*.3+pow(max(m,0.),14.)*.05)*moonUp;
 }
 // Project the cloud deck above the horizon. The farther parts
 // compress naturally and the high and low layers move at different rates.
 if(h>0.&&domeParams.x>0.){
  // Azimuth and elevation of the photographed sun, relative to the
  // directional light. Keep the horizon and zenith fixed when shifting it.
  float angle=asin(h)*.63661977;
  float e=clamp(asin(clamp(sunDir.y,0.,1.))*.63661977,.025,.97);
  float v=angle<e ? angle*domeParams.y/e : mix(domeParams.y,1.,(angle-e)/(1.-e));
  vec3 enc=textureLod(cloudDome,vec2(az+domeParams.z,v),0.).rgb;
  vec3 photo=(exp2(7.*enc)-1.)*.125;
  bool evening=domeParams.y<.25;
  vec3 lit=evening ? photo*vec3(1.28,.65,.41) : photo*vec3(1.43,1.68,1.82);
  float luma=dot(lit,vec3(.21,.72,.07));
  lit*=.82+.23*smoothstep(.16,.94,luma);
  lit=mix(lit,lit*vec3(.8,.91,1.1),smoothstep(.15,.75,h));
  // Distance haze at the water line and a restrained solar corona.
  lit+=sunColor*sunGlow*(.48*pow(max(cs,0.),13.)+7.*pow(max(cs,0.),1400.));
  lit+=sunColor*sunDisc*smoothstep(.99993,.99997,cs);
  float fade=smoothstep(.002,.077,h)*domeParams.x;
  col=mix(col,lit,fade);
 }else if(h>0.){
  vec2 uv=d.xz*.092/(h+.073);
  vec2 wind=vec2(.00041,-.00015)*time;
  vec4 cloud=texture2D(clouds,uv+wind);
  vec4 detail=texture2D(clouds,uv.yx*3.37+wind.yx*2.34);
  float depth=cloud.r+.33*(detail.r-.5)+.065*(cloud.a-.5);
  // Backlit high wisps above a thicker cloud deck. Shade the bank
  // from a second sample towards the sun so it keeps depth at dusk.
  vec4 dome=texture2D(clouds,uv*.87+wind+.016*sunDir.xz);
  float curl=detail.a;
  float cirrus=smoothstep(.52,.8,texture2D(clouds,uv*vec2(.79,3.6)-wind*.62).r+.06*(curl-.5));
  float opacity=smoothstep(.488,.624,depth+.063*(curl-.5))*smoothstep(.018,.14,h);
  float occlusion=smoothstep(.49,.77,texture2D(clouds,uv+wind+.018*sunDir.xz).r);
  col=mix(col,cloudLit,.16*cirrus*smoothstep(.04,.55,h));
  float relief=dot((cloud.gb-.5)+.25*(detail.bg-.5),sunDir.xz);
  float rim=1.-smoothstep(.54,.71,depth);
  float light=clamp(.47+.58*rim+.86*relief+.27*(cloud.a-.5)-.52*occlusion+.22*(dome.r-.5),0.,1.);
  vec3 bank=mix(cloudColor,cloudLit,mix(.80*exp(-h*4.),light,sunLit));
  bank*=1.+sunLit*(.21+1.84*rim*pow(max(0.,cs),6.));
  bank*=mix(vec3(1.),vec3(.69,.78,.9),occlusion*(1.-rim)*sunLit);
  // Forward scattering and the warm lower rim of clouds near sunset.
  float glare=pow(max(cs,0.),12.);
  bank+=sunColor*sunGlow*rim*(.24+glare)*(.18+.82*(1.-sunLit));
  col+=sunColor*sunGlow*.75*glare*(1.-.74*opacity);
  bank+=sunColor*(.23+rim)*sunGlow*pow(max(0.,cs),19.);
  col=mix(col*mix(vec3(1.),vec3(.61,.81,1.05),sunLit*smoothstep(.015,.29,h)),bank,opacity*.94);
 }
 // The low layer advances in front of the sun and the clear-sky dome.
 // Use coarser mip levels towards the horizon where the projection narrows.
 if(cloudCover>.001){
  vec2 drift=vec2(.0019,.00071)*time;
  vec2 deck=d.xz*(.083/(max(h,0.)+.122));
  vec4 base=texture2D(clouds,deck+drift);
  vec4 low=texture2D(clouds,deck*2.63+base.gb*.056+drift*2.39);
  float knots=texture2D(clouds,deck*8.6+drift*3.43).r;
  float density=clamp((base.r-.48)*1.75+(low.a-.5)*.54+(knots-.5)*.38+.5,0.,1.);
  float light=clamp(.91-.79*density+.49*dot(base.gb-.5,sunDir.xz),.075,1.);
  vec3 anvil=mix(vec3(.095,.128,.17),vec3(.92,.97,1.02),light);
  anvil*=weatherHorizon*(1.-.22*rainAmount);
  anvil+=sunColor*(.035+.15*light)*sunGlow*pow(max(0.,cs),11.);
  float skyline=smoothstep(.042,.52,h);
  // Real storm cells supply the large shapes. Let the moving low
  // layer cross them at a different speed to break up the outlines.
  if(stormReady>.5){
   vec2 direction=vec2(az+.238+.00032*time,asin(max(0.,h))*.63662);
   direction+=vec2(.007,.024)*(base.gb-.5)*skyline;
   vec3 rgb=textureLod(stormDome,direction,0.).rgb;
   vec3 photo=(exp2(rgb*7.)-1.)*.125;
   float energy=dot(photo,vec3(.21,.72,.07));
   // A shallow stratiform deck has a soft underside and broad,
   // brighter breaks facing the sun. Compress the source panorama's
   // hot spots before grading so the road keeps its exposure.
   vec3 silver=mix(vec3(energy),photo,.29)*vec3(.757,.891,1.105);
   silver*=1.12/(1.+energy*.78);
   silver*=mix(.081,.84,sunLit)*(.97-.41*rainAmount);
   silver*=.81+.34*light;
   anvil=mix(anvil,silver,.86);
   vec2 swell=d.xz*vec2(.13,.22)/(max(h,0.)+.21)+drift*.24;
   float veil=texture2D(clouds,swell+.04*low.gb).r;
   float scatter=pow(max(cs,0.),3.)*.46;
   anvil+=weatherHorizon*(.05+scatter)*(.48+veil);
   anvil*=.85+.29*veil;
   skyline=smoothstep(-.004,.118,h);
  }
  if(overcastDay>.001){
   // Retain the photographed luminance with a soft, nearly neutral
   // daylight white point. The high sheet catches more light than
   // the lower scud. Breaks follow the deck's existing wind field.
   float y=dot(anvil,vec3(.2126,.7152,.0722));
   float sheet=texture2D(clouds,deck*1.39+drift*1.16+.062*low.gb).r;
   float breakUp=smoothstep(.24,.73,sheet*.64+base.r*.36);
   float lumen=.085+1.52*y+.088*breakUp;
   lumen*=mix(.62,1.14,smoothstep(.045,.48,h))*(.77+.41*breakUp);
   vec3 neutral=vec3(.965,.999,1.087)*lumen;
   neutral*=mix(.946,.565,directOutput);
   anvil=mix(anvil,neutral,overcastDay);
  }
  vec3 cover=mix(weatherHorizon,anvil,skyline);
  // Avoid a bright pinhole from the clear sky disc in solid cloud.
  float opacity=cloudCover*smoothstep(.18,.68,density+cloudCover*.64);
  col=mix(col,cover,opacity);
  col=mix(col,min(col,cover*1.73),smoothstep(.37,.82,cloudCover));
 }
 // Far skyline: towers in front of hills; windows lit at night, hazy by day.
 vec4 sk=texture2D(skyline,vec2(az,.5));float e=h*12.;
 float hill=sk.b*.55,tower=sk.r*1.4*towers;
 if(e<max(hill,tower)&&e>-1.){
  vec3 dark=mix(horizon*.18,horizon*.32,smoothstep(-.5,1.,e));dark=mix(dark,silhouette*mix(.92,1.06,smoothstep(-.5,1.,e)),haze);
  if(e<tower&&windows>0.){
   // Keep the waterfront legible in the showroom and at low render scales.
   vec2 g=vec2(az*2180.,e*21.),id=floor(g);
   float lit=step(sh(id),sk.g*.44)*smoothstep(.06,.32,fract(g.x))*smoothstep(.18,.53,fract(g.y));
   vec3 wc=mix(vec3(1.,.63,.32),vec3(.46,.8,1.),step(.38,sh(floor(id/vec2(6.,2.)))));
   dark+=wc*lit*windows*.45*(1.-smoothstep(.0,.15,-e));
   dark+=vec3(.036,.063,.092)*windows*(.5+.5*sk.g)*(1.-smoothstep(.0,.58,e));
   float edge=1.-smoothstep(.004,.03,tower-e);
   dark+=vec3(1.,.028,.01)*edge*step(.5,tower)*step(.85,sh(vec2(id.x,23.)))*windows;
  }
  col=dark+glow*.12*(1.-smoothstep(0.,.6,e));
 }
 col=mix(col,ground,1.-smoothstep(-.03,0.,h));
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;

// light: the scene's directional light; the sun by day, the moon (or the
// city sky) at night.
export function lighting(scene,renderer,light){
 const hemi=scene.children.find(o=>o.isHemisphereLight);
 const color=()=>({value:new THREE.Color()});
 const uniforms={...weatherUniforms,zenith:color(),upper:color(),horizon:color(),glow:color(),ground:color(),silhouette:color(),sunColor:color(),sunDir:{value:new THREE.Vector3(0,1,0)},sunDisc:{value:0},sunGlow:{value:0},
  moonColor:{value:new THREE.Color('#d8e2ff')},moonDir:{value:new THREE.Vector3(0,.5,-1).normalize()},moonUp:{value:1},cloudColor:color(),cloudLit:color(),sunLit:{value:0},haze:{value:0},
  stormReady:{value:0},stormDome:{value:null},cloudDome:{value:null},domeParams:{value:new THREE.Vector3()},clouds:{value:cloudTexture()},skyline:{value:skylineTexture()},towers:{value:0},stars:{value:1},windows:{value:1},time:{value:0}};
 const material=new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,fog:false,uniforms,
  vertexShader:'varying vec3 vDir;void main(){vDir=position;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}',fragmentShader:SKY_FRAGMENT});
 const sky=new THREE.Mesh(new THREE.SphereGeometry(5000,48,24),material);
 sky.renderOrder=1000;sky.frustumCulled=false;sky.name='sky';sky.layers.enable(1);scene.add(sky);
 scene.background=null;
 // Environment map from the same sky (and skyline) for reflections.
 const envScene=new THREE.Scene(),envSky=new THREE.Mesh(new THREE.SphereGeometry(100,48,24),material);envScene.add(envSky);
 let envTarget=null;const pmrem=new THREE.PMREMGenerator(renderer);
 let hdr=null,requested='',pending=null,physical=false,level=1;
 function environment(){
  scene.environment=hdr?.texture??envTarget?.texture;
  scene.environmentIntensity=state.environment=hdr?level:state.env;
 }
 // Keep the procedural sky visible. High presets light the paint and road
 // from one local HDR panorama, replacing it only when the light changes.
 function reflections(enable=physical){
  physical=enable;
  const sun=state.sun.elevation;
  const id=!enable?'':sun<-6?'shanghai_bund':sun<10?'venice_sunset':'kloppenheim_06_puresky';
  if(requested===id)return pending;
  requested=id;hdr?.dispose();hdr=null;environment();
  if(!id){lastSky=-1e9;return pending=null;}
  level=sun<-6?.11:sun<10?.46:.48;
  return pending=new RGBELoader().loadAsync('./assets/'+id+'.hdr').then(texture=>{
   try{
    if(requested===id){hdr?.dispose();hdr=pmrem.fromEquirectangular(texture);hdr.texture.name=id;environment();}
   }finally{texture.dispose();}
  }).catch(e=>console.warn('Using the live sky for reflections',e));
 }
 // Keep the weather layer resident so a shower never starts a download.
 let skyURL=null,skyName='',skyLoad=null;
 let stormLoad;
 function panorama(url=skyURL){
  if(!url)return;
  stormLoad??=new THREE.TextureLoader().loadAsync(url('./assets/overcast.webp')).then(map=>{
   map.wrapS=THREE.RepeatWrapping;uniforms.stormDome.value=map;uniforms.stormReady.value=1;
  }).catch(()=>console.warn('Using procedural storm layer'));
  return Promise.all([stormLoad,dayDome(url)]);
 }
 function dayDome(url){
  if(!url)return;
  skyURL=url;
  const {elevation,azimuth}=state.sun;
  const name=elevation< -2?'':elevation<13?'evening':'midday';
  const params=uniforms.domeParams.value;
  const evening=name==='evening';
  params.y=evening?53/1024:545/1024;
  params.z=(evening?2506:2437)/4096-.5-azimuth/360;
  const strength=THREE.MathUtils.smoothstep(elevation,-2,2)
    *(evening?1-THREE.MathUtils.smoothstep(elevation,7,13):THREE.MathUtils.smoothstep(elevation,13,31));
  if(name===skyName){
   params.x=uniforms.cloudDome.value?strength:0;
   return skyLoad;
  }
  skyName=name;params.x=0;
  uniforms.cloudDome.value?.dispose();uniforms.cloudDome.value=null;
  if(!name)return skyLoad=null;
  return skyLoad=new THREE.TextureLoader().loadAsync(url('./assets/'+name+'.webp')).then(map=>{
   if(name!==skyName){map.dispose();return;}
   map.wrapS=THREE.RepeatWrapping;
   uniforms.cloudDome.value=map;params.x=strength;
   if(!hdr)bakeEnvironment();
  }).catch(()=>console.warn('Using procedural clouds for',name));
 }
 function bakeEnvironment(){const old=envTarget;envTarget=pmrem.fromScene(envScene,0,.1,1000);environment();old?.dispose();}

 let mode='live',baked=null,lastSky=-1e9;const key={},sunV=[0,0,0],moonV=[0,0,0];
 // What the rest of the game reads: light levels (day, sun, lamps, stars,
 // twilight), window shares, the light's direction, the Central Time clock.
 const state={mode,fog:new THREE.Color(),hemiSky:new THREE.Color(),levels:lightLevels(-90),windows:{office:.3,home:.5},lightDir:new THREE.Vector3(0,1,0),sun:{elevation:-90,azimuth:0},moon:{elevation:30,azimuth:0},clock:null,hour:22};
 function refresh(now){
  const s=skyAt(mode,new Date(now));
  const L=lightLevels(s.sun.elevation),k=skyKey(s.sun.elevation,key);
  Object.assign(state,{mode,levels:L,windows:s.windows,sun:s.sun,moon:s.moon,clock:s.clock,hour:s.hour});
  if(skyURL)dayDome(skyURL);
  skyDirection(s.sun.elevation,s.sun.azimuth,sunV);skyDirection(s.moon.elevation,s.moon.azimuth,moonV);
  uniforms.sunDir.value.set(...sunV);uniforms.moonDir.value.set(...moonV);
  for(const c of ['zenith','upper','horizon','glow','ground','silhouette'])uniforms[c].value.copy(k[c]);
  uniforms.sunColor.value.copy(k.sun);uniforms.sunDisc.value=k.sunDisc*(s.sun.elevation>-1.2?1:0);uniforms.sunGlow.value=k.sunGlow;
  uniforms.cloudColor.value.copy(k.cloud);uniforms.cloudLit.value.copy(k.cloudLit);uniforms.directOutput.value=renderer.toneMapping===THREE.ACESFilmicToneMapping?1:0;
  uniforms.sunLit.value=L.day;uniforms.haze.value=k.haze;
  uniforms.stars.value=L.stars;uniforms.windows.value=L.lamps;
  // The moon above the horizon (it fades in the daylight).
  const moonUp=Math.max(0,Math.min(1,(s.moon.elevation+1)/3));uniforms.moonUp.value=moonUp*(1-.75*L.day);
  // One directional light: the sun while it is up; then the moon, or the
  // glow of the city sky from overhead when the moon is down.
  const illumination=s.moon.illumination??.5;
  if(s.sun.elevation>-1.5){light.color.copy(k.sun);light.intensity=k.sunLight*(1+.98*L.day);state.lightDir.set(...sunV);}
  else{
   const night=1-L.day,moonLight=moonUp*(.18+.34*illumination);
   if(moonUp>.05&&s.moon.elevation>4){light.color.set('#9fb4ff');light.intensity=Math.max(moonLight,.16)*night;state.lightDir.set(...moonV);}
   else{light.color.set('#8a9fd6');light.intensity=.16*night;state.lightDir.set(...skyDirection(62,200,[0,0,0]));}
  }
  // Keep the light high enough that shadows stay inside the shadow camera.
  if(state.lightDir.y<.08){state.lightDir.y=.08;state.lightDir.normalize();}
  light.userData.dir=state.lightDir.clone();light.userData.base=light.intensity;
  state.fog.copy(k.fog);state.hemiSky.copy(k.hemiSky);
  if(hemi){hemi.color.copy(k.hemiSky);hemi.groundColor.copy(k.hemiGround);hemi.intensity=hemi.userData.base=k.hemi*(1-.054*L.day);}
  if(scene.fog){scene.fog.color.copy(k.fog);scene.userData.fogDensity=k.fogDensity;scene.fog.density=k.fogDensity*(scene.userData.fogScale||1);}
  renderer.toneMappingExposure=k.exposure;state.env=k.env;environment();if(physical)reflections();
  scene.userData.atmosphere={mode,sunDir:uniforms.sunDir.value.clone(),moonDir:uniforms.moonDir.value.clone(),horizon:k.horizon.clone(),glow:k.glow.clone(),windows:L.lamps,levels:L};
  // Rebuild the fallback only after a visible sky change. The selected
  // HDR image already supplies the reflections on physical presets.
  const sig=[mode,Math.round(s.sun.elevation/.4),Math.round(s.sun.azimuth/1.5),Math.round(s.moon.elevation/1.5)].join();
  if(!hdr&&sig!==baked){baked=sig;bakeEnvironment();}
 }
 return {
  state,reflections,panorama,
  finishSky:{finishDome:uniforms.cloudDome,finishClouds:uniforms.stormDome,finishParams:uniforms.domeParams,
   finishSun:uniforms.sunDir,finishStorm:uniforms.stormReady,finishTime:uniforms.time},
  setCity(enabled){uniforms.towers.value=enabled?1:0;baked=null;lastSky=-1e9;},
  setMode(next){mode=TIME_MODES.includes(next)?next:'live';lastSky=-1e9;baked=null;refresh(Date.now());},
  // The sky follows the clock about once a second.
  update(time,camera,now=Date.now()){uniforms.time.value=time;sky.position.copy(camera.position);if(now<lastSky||now-lastSky>1000){lastSky=now;refresh(now);}},
  get mode(){return mode;}
 };
}
