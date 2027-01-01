import {roadsideLight} from './asphalt.js';
import {passWalls} from './pass-walls.js';
import {groundLight} from './forest-light.js';
import {weatherUniforms} from './weather.js';
import * as T from 'three';
import {roadKit} from './road-kit.js';
import {venue,terraces} from './kaze-venue.js';
import {highlands,spectators} from './kaze-scenery.js';
import {bloomSource} from './material-patch.js';
import {landscape,outcropField} from './landscape.js';
import {forest} from './gp-forest.js';
import {gp} from './course.js';
import {rockCut,trackSurface,tunnelLining} from './gp-surface.js';
import {forestPass,passBank,gpTurns,gpBox,GP_EDGE,GP_WALL,TUNNEL_IN,TUNNEL_OUT,ridgeTunnel} from './gp-path.js';

const ice=0xf4f7f9,red=0xeb3829,blue=0x1254ad,steel=0x687382,black=0x161d29;
function canvasMap(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'));
 const m=new T.CanvasTexture(c);m.colorSpace=T.SRGBColorSpace;m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=4;return m;
}
const tint=new T.Color();
const pos=(p,r,y)=>[p.x-r*p.uz,p.y+r*p.bank+y,p.z+r*p.ux];
export async function buildGP(scene){
 let state=11653;
 const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
 const root=new T.Group();root.name='Kaze Grand Prix';scene.add(root);
 const cube=new T.BoxGeometry();
 const parts=landscape(true);
 const [woodland,rock,hardware,fans,kit]=await Promise.all([parts.then(kit=>forest(root,kit)),rockCut(),roadKit(root,gp),spectators(root,gp),parts,highlands(root)]);
 const batches=new Map(),groups=[],M=new T.Matrix4();
 groups.push(...passWalls(root,rock.userData.stone,gp));
 const crags=outcropField(root,kit,gp);
 const lattice=new T.MeshStandardMaterial({vertexColors:true,roughness:.44,metalness:.57});
 // The tyre wall is set back behind the barrier on the outer radius.
 const rubberStack=new T.MeshStandardMaterial({vertexColors:true,roughness:.82});
 for(const bend of gpTurns){
  if(Math.abs(bend.angle)<1.06||ridgeTunnel(bend.apex))continue;
  const side=-Math.sign(bend.angle),offset=side*15.46;
  const pitch=.789/(1+Math.abs(offset)/bend.radius);
  for(let i=-16;i<=16;i++){
   const p=gp.section(bend.apex+i*pitch);
   const shade=Math.floor((i+16)/5)%3;
   instance(rubberStack,kit.Tyres,...pos(p,offset,0),1,2.09,1,i*.57,[0x282e36,0xdad9ca,0xc53a2f][shade]);
  }
 }
 const plain=new T.MeshLambertMaterial(),glow=new T.MeshBasicMaterial();
 const glazing=new T.MeshStandardMaterial({metalness:.61,roughness:.18,envMapIntensity:1.2});
 const led=new T.MeshBasicMaterial({color:0xffffff});bloomSource(led);
 // Spatial batches keep the far end of the lap off the GPU on low presets.
 function instance(mat,geo,x,y,z,l,h,w,angle,color){
  const key=mat.id+'/'+geo.id+'/'+Math.floor(x/300)+'/'+Math.floor(z/300);
  if(!batches.has(key))batches.set(key,{mat,geo,items:[]});
  const matrix=M.makeRotationY(angle).scale(new T.Vector3(l,h,w)).setPosition(x,y,z).clone();
  batches.get(key).items.push({matrix,color});
 }
 function bar(p,r,y,l,h,w,color,mat=plain,turn=0){
  instance(mat,cube,...pos(p,r,y),l,h,w,Math.atan2(-p.uz,p.ux)+turn,color);
 }
 venue({bar,instance,plain,glazing,led,canvasMap,pos,root,groups});
 // The outside terraces follow the bend. Roof cantilevers and seat
 // boards widen towards the outside so their edges meet on curves.
 const joint=new T.BoxGeometry().rotateX(.59);
 const cantilever=new T.BoxGeometry().rotateX(.083);
 for(const [start,side,count] of terraces)for(let i=0;i<count;i++){
  const s=start+i*7,p=gp.section(s);
  const r=side*21.1,turn=Math.atan2(-p.uz,p.ux);
  const width=7.12*(1-r*gp.curvature(s));
  for(let j=0;j<8;j++){
   const d=side*(16.5+j*1.03),y=j*.78+.95;
   bar(p,d,(y-3)/2,width,y+3,1.13,0x686862);
   bar(p,d,y+.25,width,.5,1,(j+i)%5?blue:ice);
  }

  bar(p,side*26.05,4.8,.32,15,.32,steel);
  bar(p,side*26.05,9.12,width,5.12,.22,0x26323a);
  bar(p,side*15.92,1.53,width,.16,.19,steel);
  bar(p,side*15.92,2.41,width,.09,.11,steel);
  bar(p,side*15.91,2,.11,1.04,.16,steel);
  instance(plain,cantilever,...pos(p,r,12.04),width,.37,12.1,turn+(side===1?0:Math.PI),0xe4e4e1);
  instance(plain,joint,...pos(p,side*23.94,10.31),.19,.22,5.05,turn+(side===1?0:Math.PI),steel);
  // Tie back both canopy edges to the outer columns.
  for(const k of [-1,1]){
   const post=gp.section(s+k*3.4);
   bar(post,side*25.7,8.8,.14,6.4,.14,steel);
   bar(post,side*21,11.46,.19,.27,11.12,steel);
   bar(post,side*15.6,7.05,.095,9.23,.095,steel);
  }
  instance(lattice,kit.RoofTruss,...pos(p,side*15.68,11.18),width/7,1,1,turn,0xffffff);
  bar(p,side*15.24,12.42,width,.88,.31,i%5===0?red:blue);
  bar(p,side*15.35,11.96,width,.07,.22,0xffeac6,led);
  if(i%2===0){
   bar(p,side*25,13.82,.08,5.04,.08,steel);
   bar(gp.section(s+1.11),side*25,15.49,2.18,1.28,.045,i%4?red:ice);
  }
 }
 const signCache=new Map();
 function sign(copy,bg='#092958',fg='#ffffff'){
  const key=copy+bg+fg;
  if(!signCache.has(key)){
   const short=copy.length<=3,W=short?192:1024;
   const map=canvasMap(W,192,c=>{
    c.fillStyle=bg;c.fillRect(0,0,W,192);
    if(!short){
     c.fillStyle='#ff543a';
     for(let n=0;n<3;n++){c.beginPath();const x=n*29+33;c.moveTo(x,140);c.lineTo(x+31,52);c.lineTo(x+51,52);c.lineTo(x+20,140);c.fill();}
    }
    c.fillStyle=fg;c.font='italic 900 '+(short?117:110)+'px Arial';c.textAlign='center';c.textBaseline='middle';
    c.fillText(copy,short?96:571,104,W-(short?24:195));
   });
   signCache.set(key,new T.MeshBasicMaterial({map}));
  }
  return signCache.get(key);
 }
 function face(p,r,h,w,height,material,turn=-Math.PI/2){
  const plane=new T.Mesh(panel,material);plane.position.set(...pos(p,r,h));plane.rotation.y=Math.atan2(-p.uz,p.ux)+turn;
  plane.scale.set(w,height,1);root.add(plane);
 }
 const panel=new T.PlaneGeometry();
 // UV1 carries the rubbered-in racing line independently of the aggregate.
 const rubber=canvasMap(512,256,c=>{
  c.fillStyle='white';c.fillRect(0,0,512,256);
  const wash=c.createLinearGradient(140,0,372,0);
  for(const [x,color] of [[0,'white'],[.3,'#dedede'],[.5,'#cecece'],[.7,'#dedede'],[1,'white']])wash.addColorStop(x,color);
  c.fillStyle=wash;c.fillRect(0,0,512,256);
  for(let i=0;i<760;i++){
   const x=256+(i%2?16:-16)+(random()+random()+random()-1.5)*27;
   c.fillStyle='rgba(26,23,21,.047)';c.fillRect(x,random()*256-46,random()*2.6,26+random()*56);
  }
 });
 rubber.channel=1;rubber.colorSpace=T.NoColorSpace;
 const asphalt=trackSurface(rubber),lining=tunnelLining();
 const verge=new T.MeshLambertMaterial({map:kit.grass,vertexColors:true,side:T.DoubleSide});
 verge.onBeforeCompile=shader=>{
  groundLight(shader);
  shader.uniforms.cloudCover=weatherUniforms.cloudCover;
  shader.uniforms.snowAmount=weatherUniforms.snowAmount;
  shader.uniforms.waterFilm=weatherUniforms.waterFilm;
  shader.vertexShader='varying vec3 lawn;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nlawn=position;');
  shader.fragmentShader='varying vec3 lawn;uniform float waterFilm,snowAmount,cloudCover;\n'+shader.fragmentShader
   .replace('#include <map_fragment>','')
   .replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 field=lawn.xz+vec2(.51,.79)*lawn.y;
    vec3 blades=texture2D(map,field*.268).rgb;
    float broad=texture2D(map,field.yx*.023).g;
    float lawnSide=smoothstep(.008,.076,vColor.g-vColor.r);
    float detail=clamp(.32+1.88*blades.g+1.65*broad,.51,1.51);
    vec3 lawnTint=mix(vec3(.67,.91,.72),vec3(1.24,1.12,.7),smoothstep(.09,.31,blades.r));
    diffuseColor.rgb*=mix(vec3(.68+.31*detail),detail*lawnTint,lawnSide)*(1.-.26*waterFilm);
    float straw=dot(diffuseColor.rgb,vec3(.24,.65,.11));
    diffuseColor.rgb=mix(diffuseColor.rgb,straw*vec3(.94,.739,.54),.8*cloudCover*lawnSide);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.61,.67,.72)*(.65+1.23*blades.g),
     snowAmount*smoothstep(.025,.17,broad+blades.g*.71)*(.37+.6*lawnSide));
   `);
 };
 // Mottled, weathered zinc across the steel faces, in world space.
 const zinc=new T.MeshStandardMaterial({roughness:.53,metalness:.37,vertexColors:true,side:T.DoubleSide});
 zinc.onBeforeCompile=shader=>{
  roadsideLight(shader);
  shader.vertexShader='varying vec3 railWorld;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nrailWorld=position;');
  shader.fragmentShader='varying vec3 railWorld;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   float t=railWorld.x*.64+railWorld.z*.78;
   float speck=fract(sin(dot(floor(railWorld*75.),vec3(33.17,4.28,73.17)))*374.75);
   float proximity=1.-smoothstep(7.,26.,length(vViewPosition));
   float tarnish=.51+.28*sin(2.9*t+.72*sin(17.*t))+.21*sin(18.*railWorld.y);
   diffuseColor.rgb*=.81+.26*proximity*speck+.15*tarnish;
   diffuseColor.rgb*=mix(vec3(.69,.57,.4),vec3(1.),smoothstep(.03,.32,tarnish));
  `);
 };
 const stripes=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 const fence=new T.MeshBasicMaterial({side:T.DoubleSide,alphaTest:.4,map:canvasMap(128,128,c=>{
  c.strokeStyle='#56606c';c.lineWidth=1.5;c.beginPath();
  for(let n=-128;n<256;n+=16){c.moveTo(n,0);c.lineTo(n+128,128);c.moveTo(n,0);c.lineTo(n-128,128);}c.stroke();
 })});
 // Broken paint and cast ribs on the rumble strips. Preserve
 // the original width of the safety area in both directions.
 const kerb=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,map:canvasMap(256,512,c=>{
  c.fillStyle='#deded9';c.fillRect(0,0,256,512);
  for(let y=0;y<512;y+=64){
   const rib=c.createLinearGradient(0,y,0,y+64);
   for(const [at,col] of [[0,'#5c5854'],[.09,'#bab7b3'],[.34,'#ffffff'],[.7,'#e2e1d7'],[1,'#929090']])rib.addColorStop(at,col);
   c.fillStyle=rib;c.fillRect(21,y,212,64);
  }
  for(let k=0;k<7200;k++){
   c.fillStyle=k%4?'#272a3021':'#fffbdf42';
   c.fillRect(random()*256,random()*512,random()*4,random()*9);
  }
  for(let k=0;k<104;k++){
   c.fillStyle='#17161c24';c.fillRect(12+random()*172,random()*512,random()*4,random()*200);
  }
 })});
 const ribbons=new Map();
 function strip(mat,a,b,c,d,col=ice,u=1,v=1,start=0,left=0){
  if(!ribbons.has(mat))ribbons.set(mat,{verts:[],indices:[],uv:[],colors:[],wear:[]});
  const {verts,indices,uv,colors}=ribbons.get(mat),i=verts.length/3;
  verts.push(...a,...b,...c,...d);indices.push(i,i+1,i+2,i+1,i+3,i+2);
  uv.push(left,start,u,start,left,start+v,u,start+v);
  tint.set(col);for(let k=0;k<4;k++)colors.push(tint.r,tint.g,tint.b);
 }
 function flush(){
  for(const [mat,{verts,indices,uv,colors,wear}] of ribbons){
   const g=new T.BufferGeometry();
   for(const [key,arr,item] of [['position',verts,3],['uv',uv,2],['color',colors,3]])g.setAttribute(key,new T.Float32BufferAttribute(arr,item));
   if(wear.length)g.setAttribute('uv1',new T.Float32BufferAttribute(wear,2));
   g.setIndex(indices);g.computeVertexNormals();
   const mesh=new T.Mesh(g,mat);mesh.receiveShadow=true;root.add(mesh);groups.push(mesh);
  }
  ribbons.clear();
 }
 const bridges=[915,3120,4850,6480,8380,9710,11710,13280,15790];
 const apexes=gpTurns.filter(t=>Math.abs(t.angle)>.82).map(t=>t.apex);
 const count=Math.ceil(gp.length/3),step=gp.length/count;
 const section=i=>gp.section(i*step);
 function bankProfile(d,p,n){
  const {shoulder,crest,base,top}=passBank(d,n);
  return [pos(p,n*20,0),pos(p,n*shoulder,base),pos(p,n*crest,top),pos(p,n*43,-3.5)];
 }
 const line=s=>4.85*Math.tanh(118*gp.curvature(s)-59*gp.curvature(s-115)-59*gp.curvature(s+115));
 let a=section(0),here=line(0);
 for(let i=0;i<count;i++){
  const b=section(i+1),s=step*i,straight=s<445||s>gp.length-260;
  const road=(x,y,X,Y,col,mat=stripes,u=1,v=1,t=0)=>strip(mat,pos(a,x,y),pos(a,X,Y),pos(b,x,y),pos(b,X,Y),col,u,v,t);
  const tunnel=ridgeTunnel(s),pass=forestPass(s),dir=pass?-1:1;
  const next=line(s+step);
  const underBridge=bridges.some(d=>Math.abs(s-d)<3.25);
  const shade=tunnel?(i%3?0x929bb0:0x828b9d):underBridge?0xb6bed1:ice;
  // A flat cross section only needs one asphalt quad per segment.
  road(-GP_EDGE,0,GP_EDGE,0,shade,asphalt,1,dir*step/16,dir*s/16);
  const wear=ribbons.get(asphalt).wear;
  for(const r of [-GP_EDGE,GP_EDGE])wear.push(.5+(r-here)/26,s/17);
  for(const r of [-GP_EDGE,GP_EDGE])wear.push(.5+(r-next)/26,(s+step)/17);
  for(const n of [-1,1]){
   if(pass){
    // Retain the full runoff and put the steel rail at the contact plane.
    const rail=n*GP_WALL;
    road(n*GP_EDGE,0,n*9.18,-.015,0x4d514a);
    road(n*9.18,-.015,rail,0,0x718449,verge,1,step/7,s/7);
    road(rail,0,n*20,0,0x596d41,verge,1,step/6,s/6);
    road(rail,.41,rail+n*.105,.54,0x8a9297,zinc);
    road(rail+n*.105,.54,rail,.66,0xc9cece,zinc);
    road(rail,.66,rail+n*.105,.78,0x7b848a,zinc);
    road(rail+n*.105,.78,rail,.91,0xb6c0c4,zinc);
    road(rail,.91,rail+n*.17,.92,ice);
    bar(a,rail+n*.18,.49,.115,1.02,.12,steel);
    if(i%4===0){
     bar(a,rail+n*.18,1.03,.10,.45,.10,ice);
     bar(a,rail+n*.18,1.22,.12,.102,.122,0xffa238,glow);
    }
    // Stagger the two cuts. Heights at shared vertices have to match
    // across the 300 m geometry batches, including both ends of a pass.
    const l=bankProfile(s,a,n),r=bankProfile(s+step,b,n);
    strip(rock,l[0],l[1],r[0],r[1],ice,.65,step/9,s/9);
    strip(rock,l[1],l[2],r[1],r[2],0xc6d1ad,1,step/9,s/9,.65);
    strip(verge,l[2],l[3],r[2],r[3],0x58753d,3,step/8,s/8);
    continue;
   }
   road(n*8.37,.018,n*8.58,.018,ice);
   if(!straight&&i%2===0)road(n*11.06,.056,n*11.25,.056,ice);
   road(n*GP_EDGE,.002,n*9.93,.05,i%2?red:ice,kerb);
   road(n*9.93,.031,n*11.4,.03,0x347569,verge,1,step/4,s/4);
   road(n*11.4,.03,n*14.2,.025,straight?0x818888:0x747779,verge,1,step/6,s/6);
   if(!straight&&!tunnel&&Math.abs(gp.curvature(s+18))>.004){
    // Recess the outside drainage channel and paint staggered white
    // diagonal bars on the exposed concrete beyond the kerb.
    const mark=(t,d)=>pos(gp.section(t),n*d,.047);
    strip(stripes,mark(s,11.5),mark(s+1,11.5),mark(s+1.42,13.28),mark(s+2.42,13.28),0xb9bcb2);
   }
   road(n*13.49,.05,n*14.19,.048,0x464949);
   road(n*14.19,.048,n*14.44,.04,0x252831);
   road(n*14.2,.024,n*20,0,straight?0x646a74:0x749756,straight?stripes:verge,1,step/9,s/9);
   road(n*20,0,n*43,-3.5,0x789751,verge,3,step/9,s/9);
   const side=n*GP_WALL;
   road(side-n*.06,.05,side-n*.06,.28,0x262e37);
   road(side,0,side,1.08,straight?0xc1c6cd:Math.floor(i/4)%3?0xe6e7e8:blue);
   road(side,1.08,side+n*.48,1.14,0xbac3cc);
   road(side+n*.26,1.1,side+n*.26,3.15,ice,fence,2,1);
   if(!(i%2))bar(a,side+n*.26,1.65,.11,3.35,.11,steel);
   if(!tunnel&&i%5===0)bar(a,n*14.32,.8,.56,.105,.105,0xffc047,glow);
   if(tunnel){
    road(n*14.4,0,n*14.4,6.2,0x9da6a9,lining,6.2,step,s);
    strip(lining,pos(a,n*14.4,6.2),pos(a,n*11,9),pos(b,n*14.4,6.2),pos(b,n*11,9),0x6b7785,9,step,s,6.2);
    road(n*14,1.04,n*14,1.47,0xf27923);
    road(n*14,1.61,n*14,1.76,ice);
    if(i%6===0)bar(a,14.27*n,3.58,.27,6.9,.32,steel);
    for(const y of [4.78,4.95,5.12])bar(a,n*14.12,y,3.11,.122,.16,black);
    bar(a,n*10.4,8.61,3.14,.21,.21,black);
    bar(a,n*13.92,1.78,3.13,.064,.1,0xffcf94,led);
    if(i%3===0)bar(a,n*13.91,2.22,1.9,.09,.13,0x92f6e4,led);
    bar(a,8.2*n,8.58,2.54,.18,.7,0xffedbf,led);
    bar(a,5.7*n,8.8,3.15,.37,.48,steel);
    if(i%4===0)bar(a,n*14.18,1.7,.27,.45,.27,0x65faff,glow);
   }else if(i%26===0){
    bar(a,n*15.2,6,.16,12,.16,steel);
    bar(a,n*14,11.9,.34,.17,2.6,steel);bar(a,n*12.95,11.72,1.8,.24,.82,ice,glow);
   }
  }
  if(tunnel){
   strip(lining,pos(a,-11,9),pos(a,11,9),pos(b,-11,9),pos(b,11,9),0x67645f,34,step,s,12);
   if(i%6===0)bar(a,0,8.78,.41,.26,22.7,black);
   if(i%2===0)for(const n of [-1,1])bar(a,n*1.45,8.6,6.14,.32,.24,0x44464c);
   for(const n of [-1,1])road(n*11,9,n*39,-.6,0x587044,verge,3,step/8,s/8);
  }
  here=next;a=b;if(i%100===99||i===count-1)flush();
 }
 const land=new T.PlaneGeometry(7400,6500,160,148);land.rotateX(-Math.PI/2);
 const heights=land.attributes.position,colors=[];
 for(let i=0;i<heights.count;i++){
  const x=heights.getX(i),z=heights.getZ(i)-820,d=Math.hypot(x-90,(z+820)*1.65);
  // The old raised horizon occluded the volcano through a second fog layer.
  const far=Math.max(0,d-2510),h=-3-far*.056;
  heights.setXYZ(i,x,h,z);tint.set(far>0?0x395d49:0x708946).multiplyScalar(.86+random()*.14);colors.push(tint.r,tint.g,tint.b);
 }
 land.setAttribute('color',new T.Float32BufferAttribute(colors,3));land.computeVertexNormals();
 root.add(new T.Mesh(land,stripes));
 // The front of every grid box is shared with gridStart on the server.
 for(let i=0;i<20;i++){
  const [x,r]=gpBox(i),p=gp.section(x-5);
  bar(p,r,.022,.18,.022,3.3,ice);
  for(const n of [-1,1])bar(gp.section(x-5.72),r+n*1.58,.022,1.58,.022,.15,ice);
 }
 for(let i=0;i<40;i++)for(let j=0;j<3;j++)bar(gp.section((j-1)*.42),-8.19+i*.42,.021,.42,.026,.42,(i+j)%2?black:ice);
 const lights=[];
 function gantry(s,text,start=false){
  const p=gp.section(s);
  for(const n of [-1,1])bar(p,n*15.1,4,.78,8,.86,steel);
  bar(p,0,7.8,1,2.55,31.3,black);
  face(gp.section(s-.55),0,7.8,15.6,2.42,sign(text,'#101929'));
  for(const n of [-1,1]){
   bar(p,n*11.7,7.8,1.18,2.36,7.61,n===1?blue:red);
   for(const y of [6.38,9.19])bar(p,n*7.68,y,1.42,.16,15.74,steel);
   bar(p,n*15.1,3,1.5,5.96,1.67,0x73777e);
   for(let k=0;k<6;k++)bar(p,n*15.1,1.04+k*.67,1.56,.22,1.73,k%2?ice:red);
  }
  bar(p,0,9.84,.085,.095,31.32,steel);
  for(let j=-14;j<=14;j+=2)bar(p,j,9.54,.084,.85,.083,steel);
  bar(p,0,6.5,1.08,.08,27.11,0xffe5be,led);
  if(start){
   bar(p,0,5.96,.65,1.43,5.66,black);
   for(const side of [-1,0,1]){
    const led=new T.Mesh(new T.SphereGeometry(.45,12,8),new T.MeshBasicMaterial());
    led.position.set(...pos(gp.section(s-.4),side*1.54,5.92));lights.push(led);root.add(led);
   }
  }
 }
 gantry(32,'KAZE   /   GP',true);gantry(1810,'EAST   /   BOWL');gantry(5440,'KAZE   /   02');
 gantry(7900,'NORTHLINE');gantry(10180,'RIDGE');gantry(11240,'KAZE   /   03');gantry(15110,'STADIUM');
 for(const {entry:s,angle} of gpTurns){
  if(Math.abs(angle)<1.08||ridgeTunnel(s))continue;
  for(const d of [150,100,50]){
   const p=gp.section(s-d),side=angle>0?-1:1;
   const pass=forestPass(s-d);
   bar(p,side*15.2,1.6,.14,3.2,.14,steel);
   face(p,side*14.94,pass?2.64:3.35,pass?1.65:2.32,pass?1.22:1.8,sign(String(d),'#f6f8fa','#142440'));
  }
 }
 // Ridge gallery portals.
 for(const s of [TUNNEL_IN,TUNNEL_OUT]){
  const p=gp.section(s);
  for(const n of [-1,1]){
   bar(p,n*18,4.5,5,11,8.2,0x919699);
   bar(p,n*14.42,3,5,6,.18,red);
   for(let j=0;j<5;j++)bar(p,n*14.49,1+j*1.35,5.1,.51,.44,ice);
  }
  bar(p,0,10.2,5,3.5,44,0x9da0a3);
  bar(p,0,11.95,5.2,.52,44.5,blue);
 }
 face(gp.section(TUNNEL_IN-2.64),0,10,15,2.25,sign('KAZE   /   RIDGE'));
 // Crossover footbridges, stair towers and blue glazing.
 for(const s of bridges){
  const p=gp.section(s);
  for(const n of [-1,1]){
   bar(p,n*18.2,5.7,6.3,12,6.5,0x939ca4);
   bar(p,n*18.2,9.85,6.45,2.5,6.6,0x24455d);
   bar(p,n*18.2,12,7,.8,7.5,red);
  }
  bar(p,0,7.12,4.2,.7,33,0x435365);
  bar(p,0,9.1,3.5,3.3,33,0x57728c,glazing);
  bar(p,0,7.34,3.64,.075,32,0xffe6cc,led);
  bar(p,0,10.92,4.66,.42,33,ice);
  for(let j=-7;j<=7;j++)bar(p,j*2,9.1,3.74,3.3,.14,steel);
  face(gp.section(s-2.18),0,8.45,12,2.2,sign('NORTHLINE',s===4850?'#b52514':'#112238'));
 }
 // Braking references on both the approach and the inside apex.
 for(const s of apexes){
  if(forestPass(s))continue;
  const side=gp.curvature(s)>0?1:-1;
  for(let j=-1;j<=1;j++){
   const p=gp.section(s+j*2.5);
   bar(p,side*14.38,1.87,.44,1.47,.13,0xff6932);
   bar(p,side*14.37,2.21,.45,.26,.14,ice,glow);
  }
 }
 // A timing pylon, marshal posts and team banners distinguish the sectors.
 const board=gp.section(354);
 bar(board,-20,12,3,24,5.2,black);
 for(let i=0;i<8;i++){
  const p=gp.section(352.4);
  face(p,-20,21.7-i*2.15,4.7,1.87,sign(['GP','01','02','03','04','05','06','07'][i],i?'#132239':'#c9371d'));
 }
 for(const s of [400,1140,1690,2460,2910,3900,4390,5340,5650,6150,7240,8040,8800,9500,10930,11600,12500,13200,14510,15200]){
  if(forestPass(s))continue;
  const side=gp.curvature(s+60)>0?-1:1;
  for(let j=0;j<6;j++){
   const p=gp.section(s+j*7),r=side*16.1;
   bar(p,r,3.45,.085,7,.085,steel);
   bar(p,r+side*.63,5.2,.07,3.65,1.18,j%2?red:blue);
   for(let k=0;k<3;k++)bar(p,r+side*.63,4.4+k*.35,.09,.13,1.19,ice);
  }
 }
 // Pit building, glass suites and an occupied covered grandstand.
 for(let i=-16;i<32;i++){
  const p=gp.section(i*10);
  bar(p,-22,5.35,10,10.7,12,0xcad0d8);
  bar(p,-15.93,2.22,8.9,4.4,.22,0x293444);
  bar(p,-15.8,4.97,10,.8,.52,i%4?blue:red);
  bar(p,-15.92,7.4,9.65,3.3,.22,0x40596c,glazing);
  for(const y of [.28,2.18,4.24])bar(p,-15.76,y,8.93,.14,.14,steel);
  for(let j=0;j<13;j++)bar(p,-15.73,2.36+.13*j,8.91,.05,.11,0x596170);
  bar(p,-15.51,4.47,9.26,.11,.16,0xffe9c8,led);
  bar(p,-15.41,5.39,10,.25,1.52,black);
  bar(p,-15.36,9.39,10,.22,1.48,steel);
  bar(p,-16.7,11.86,10,.11,.13,steel);
  for(let k=-2;k<=2;k++)bar(gp.section(i*10+2*k),-16.7,11.52,.088,.86,.08,steel);
  for(const y of [6.16,8.63])bar(p,-15.75,y,9.86,.085,.11,steel);
  bar(p,-20,10.82,10,.68,15,0xe2e6e8);
  for(let n=0;n<4;n++)bar(gp.section(i*10+n*2.5-3.75),-15.75,7.4,.12,3.33,.2,steel);
  if(i%5===1)face(p,-15.36,7.5,13,2.1,sign('KAZE  MOTORSPORT'),0);
  instance(lattice,kit.RoofTruss,...pos(p,15.16,13.96),10/7,1.33,1,Math.atan2(-p.uz,p.ux),0xffffff);
  bar(p,27,8.1,.3,16.2,.3,steel);
  bar(p,23.4,15.2,10,.39,18.7,ice);
  bar(p,14.12,15,10,.9,.33,i%4?blue:red);
  bar(p,14.23,14.53,9.94,.065,.26,0xffefe6,led);
  bar(p,17.2,14.41,10,.18,.18,steel);
  bar(p,23.4,14.89,.26,.57,18.6,0x374254);
  bar(p,28.14,10.2,10,7,.19,0x263444);
  bar(p,16.08,1.8,10,.14,.08,steel);
  for(const side of [17.2,23,26.4])bar(p,side,14.68,8.51,.12,.35,0xfff2df,led);
  if(i%3===0)bar(p,27.9,11.73,8.6,2.14,.42,i%2?blue:red);
  for(let j=0;j<11;j++){
   const y=j*.78+.95;
   bar(p,16.5+j*1.03,y/2,10,y,1.07,0x9399a1);
   bar(p,16.5+j*1.03,y+.25,10,.49,1,j%4===0?ice:blue);

  }
 }
 // Broad direction bands on the outside of slower corners.
 for(const s of apexes){
  if(forestPass(s))continue;
  const side=gp.curvature(s)>0?-1:1;
  for(let k=-3;k<=3;k++){
   const p=gp.section(s+k*10);
   face(p,side*14.18,1.9,3.6,1.45,sign(side<0?'❯❯':'❮❮','#c6291a'),side<0?-.28:Math.PI+.28);
  }
 }
 // Ridge lookout and beacon, visible over the trees along the back straight.
 // Each tier has a wraparound balcony and wide, tapering eaves.
 const tower=gp.section(7775);
 const [tx,,tz]=pos(tower,73,0),base=-3;
 for(let i=0;i<5;i++){
  const y=base+i*7.8,w=22-i*2;
  instance(plain,cube,tx,y+3.3,tz,w,6.6,w,0,i?0xd6c8a6:0x61493b);
  for(const side of [-1,1]){
   instance(plain,cube,tx+side*w*.5,y+4,tz,.35,2.8,w,0,black);
   instance(plain,cube,tx,y+4,tz+side*w*.5,w,2.8,.35,0,black);
   for(let k=-2;k<=2;k++){
    const offset=k*w*.24;
    instance(plain,cube,tx+offset,y+3.3,tz+side*(w*.5+.28),.48,6.6,.48,0,0xb3371b);
    instance(plain,cube,tx+side*(w*.5+.28),y+3.3,tz+offset,.48,6.6,.48,0,0xb3371b);
   }
  }
  instance(plain,cube,tx,y+1,tz,w+4,.45,w+4,0,0xa72c15);
  instance(plain,cube,tx,y+6.1,tz,w+7,.3,w+7,0,0xc57638);
  const eaves=new T.Mesh(new T.CylinderGeometry((w-6)*.72,(w+8)*.72,3.65,4),new T.MeshLambertMaterial({color:0x213340}));
  eaves.position.set(tx,y+8,tz);eaves.rotation.y=Math.PI/4;root.add(eaves);
 }
 instance(plain,cube,tx,base+43,tz,.56,8,.56,0,0xd5a94a);
 for(let i=0;i<6;i++)instance(glow,cube,tx,base+42+i*.63,tz,2.1-i*.27,.25,2.1-i*.27,0,0xf8bb51);
 // A wheel beyond the first turn provides a sight line from the pit exit.
 const wheel=new T.Group();wheel.position.set(966,59,32);wheel.rotation.y=-1.14;root.add(wheel);
 const disc=new T.Group();wheel.add(disc);
 const rim=new T.MeshBasicMaterial({color:ice});bloomSource(rim);
 for(const radius of [47,50]){
  const ring=new T.Mesh(new T.TorusGeometry(radius,.54,5,96),rim);disc.add(ring);
 }
 // Two draws for the cabins and spokes, with upright gondolas as the
 // rim rotates. No per-frame allocation or new draw per passenger car.
 const arms=new T.InstancedMesh(cube,plain,24),cabins=new T.InstancedMesh(cube,glazing,24);
 cabins.instanceMatrix.setUsage(T.DynamicDrawUsage);
 for(let i=0;i<24;i++){
  const t=i*Math.PI/12;
  arms.setMatrixAt(i,M.makeRotationZ(t).scale(new T.Vector3(.32,49,.38)).setPosition(-24.5*Math.sin(t),24.5*Math.cos(t),0));
  cabins.setColorAt(i,tint.set(i%2?red:blue));
 }
 disc.add(arms);wheel.add(cabins);
 for(const n of [-1,1]){
  const leg=new T.Mesh(cube,plain);leg.scale.set(2,67,2);leg.position.set(n*13,-29,-3);leg.rotation.z=n*.42;wheel.add(leg);
 }
 function rotateWheel(time,camera,night){
  wheel.visible=wheel.position.distanceToSquared(camera.position)<1850**2;
  if(!wheel.visible)return;
  disc.rotation.z=time*.044;
  rim.color.setScalar(1+night*2.7);
  for(let i=0;i<24;i++){
   const t=disc.rotation.z+i*Math.PI/12;
   cabins.setMatrixAt(i,M.makeScale(4,3.8,4).setPosition(-49*Math.sin(t),49*Math.cos(t)-1.54,0));
  }
  cabins.instanceMatrix.needsUpdate=true;
 }
 for(const {mat,geo,items} of batches.values()){
  const mesh=new T.InstancedMesh(geo,mat,items.length);
  if(mat===rubberStack){
   mesh.name='Trackside tyre wall';mesh.userData.closeDetail=true;
  }
  mesh.castShadow=mesh.receiveShadow=mat===plain||mat===rubberStack||mat===lattice;
  items.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint.set(color));});
  mesh.computeBoundingSphere();root.add(mesh);groups.push(mesh);
 }
 batches.clear();
 for(const o of groups)if(!o.isInstancedMesh)o.geometry.computeBoundingSphere();
 let range=1300,low=false,max=false;
 return {root,course:gp,quality:q=>{low=q.lean;max=q.reflections>=512;range=low?560:1350;
  if(Boolean(asphalt.defines.DETAIL)!==q.physical){
   if(q.physical)asphalt.defines.DETAIL=1;else delete asphalt.defines.DETAIL;
   asphalt.needsUpdate=true;
  }
  asphalt.envMapIntensity=q.physical?.22:.72;
  asphalt.roughness=.84-q.wet*.086;},update(time,night,elapsed,camera,station){
  hardware(station,low);crags(station,low);
  woodland(camera,low,max);fans(night);rotateWheel(time,camera,night);
  led.color.setScalar(1.51+night*3.3);glow.color.setScalar(1+night*1.75);
  for(const mesh of groups){
   const b=mesh.isInstancedMesh?mesh.boundingSphere:mesh.geometry.boundingSphere;
   const far=mesh.userData.closeDetail?(low?135:255):range;
   mesh.visible=camera.position.distanceToSquared(b.center)<(far+b.radius)**2;
  }
  for(let i=0;i<lights.length;i++)lights[i].material.color.set(elapsed==null?0x200904:elapsed>=0?0x42ff69:elapsed>=i-3?0xff1d0c:0x200904);
 }};
}
