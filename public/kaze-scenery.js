import * as T from 'three';
import {noise} from './night-materials.js';

// An eroded volcanic cone to the east of the pits. All ranges sit
// outside the circuit, fixed in world space for parallax on the bends.
export function highlands(root){
 const stone=new T.MeshLambertMaterial({side:T.DoubleSide});
 stone.onBeforeCompile=shader=>{
  shader.uniforms.strata={value:noise()};
  shader.vertexShader='varying vec3 vRidge;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nvRidge=position;');
  shader.fragmentShader='varying vec3 vRidge; uniform sampler2D strata;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 slope=vec2(vRidge.z+.43*vRidge.x,vRidge.y+.22*vRidge.z);
   vec4 gullies=texture2D(strata,slope*vec2(.0026,.00094));
   vec4 moss=texture2D(strata,vRidge.xz*.035+.11*gullies.rg);
   float h=vRidge.y+214.*(gullies.g-.5)+113.*(moss.g-.5);
   float rock=smoothstep(310.,640.,h);
   float frost=smoothstep(620.,810.,h+190.*(gullies.b-.5));
   vec3 trees=mix(vec3(.011,.036,.029),vec3(.08,.16,.069),moss.r*gullies.g*2.);
   vec3 base=mix(trees,vec3(.106,.115,.147)*(.22+1.1*gullies.g),rock);
   diffuseColor.rgb=mix(base,vec3(.59,.73,.91)*(.31+.75*gullies.g+.54*moss.r),frost);
  `).replace('#include <fog_fragment>',`
   #ifdef USE_FOG
    float haze=1.-exp(-.00028*length(vViewPosition));
    float cap=smoothstep(170.,1190.,vRidge.y);
    gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor*vec3(.57,.73,.96),haze*(.92-.67*cap));
   #endif
  `);
 };
 const count=840,rows=45,stride=rows+1;
 for(let start=0;start<count;start+=70){
  const positions=[],faces=[];
  for(let i=start;i<=start+70;i++){
   const theta=i/count*Math.PI*2,c=Math.cos(theta),s=Math.sin(theta);
   for(let j=0;j<=rows;j++){
    const t=j/rows,r=2540+3780*t;
    const x=r*c,z=r*s-820;
    const dx=x-4930,dz=z+317,dist=Math.hypot(dx,dz);
    const angle=Math.atan2(dz,dx),flute=angle+.00018*dist;
    const flanks=38*Math.sin(flute*31)+21*Math.sin(flute*71)+13*Math.sin(flute*112);
    const rim=9*Math.sin(angle*8)+7*Math.cos(angle*12);
    const cone=1230+rim-.69*Math.max(0,dist-126)+Math.min(1,dist/320)*flanks;
    const folds=Math.sin(.003*x+.002*z)*69+39*Math.cos(.007*z-.003*x)
     +22*Math.sin(.019*x+.012*z)+16*Math.sin(.026*x-.053*z);
    const peak=164+103*Math.sin(theta*7)+90*Math.cos(theta*11)+folds+170*t;
    const y=-54+Math.max(18,cone,peak)*T.MathUtils.smoothstep(t,0,.19);
    const k=positions.length/3;
    positions.push(x,y,z);
    if(i>start&&j>0)faces.push(k-stride-1,k-1,k,k-stride-1,k,k-stride);
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setIndex(faces);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,stone);
  mesh.name='Kaze highlands';mesh.userData.closeDetail=true;
  root.add(mesh);
 }
}

// Each seating tier uses a different stretch of the atlas. Short, offset
// rows overlap on the stairs while leaving the aisles clear.
export function spectators(root,gp){
 const atlas=document.createElement('canvas');atlas.width=2048;atlas.height=512;
 const g=atlas.getContext('2d');
 let seed=453;
 const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
 const pick=items=>items[Math.floor(random()*items.length)];
 const oval=(x,y,w,h,color)=>{
  g.fillStyle=color;g.beginPath();g.ellipse(x,y,w,h,0,0,Math.PI*2);g.fill();
 };
 for(let row=0;row<4;row++)for(let j=0;j<32;j++){
  if(random()<.115)continue;
  const x=64*j+32,y=row*128+51+random()*16;
  const skin=pick(['#bd8062','#e2af89','#955d49','#f4c9ac','#946b5b']);
  const tee=pick(['#2c3e53','#ede8d7','#eb3421','#2157ab','#eaac31','#262934','#d2d5cc','#b93f35']);
  g.save();g.beginPath();g.rect(x-32,row*128,64,128);g.clip();
  for(const n of [-1,1]){
   const cheer=random()<.21;
   g.strokeStyle=skin;g.lineWidth=9;g.lineCap='round';g.beginPath();
   g.moveTo(x+n*17,y+26);g.lineTo(x+n*25,y+(cheer?-7:42));g.lineTo(x+n*24,y+(cheer?-41:62));g.stroke();
  }
  oval(x,y+55,19,42,tee);oval(x,y+32,24,16,tee);
  oval(x,y+13,7,10,skin);oval(x,y,12,15,skin);
  oval(x,y-9,13,8,'#292427');
  if(random()<.5){oval(x,y-13,14,8,tee);oval(x+3,y-8,17,2,tee);}
  g.fillStyle='#11182b68';g.fillRect(x-22,y+48,44,18);
  g.restore();
 }
 const map=new T.CanvasTexture(atlas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const mat=new T.MeshBasicMaterial({map,color:0xb6bec7,side:T.DoubleSide,alphaTest:.39,alphaToCoverage:true});
 for(let block=-2;block<4;block++){
  const positions=[],indices=[],uv=[];
  for(let i=block*8;i<block*8+8;i++)for(let j=0;j<11;j++){
   const r=16.4+j*1.03,y=j*.78+1.29;
   const z=Math.floor(random()*4)/4,x=Math.floor(random()*22)/32;
   for(let k=0;k<10;k++){
    const p=gp.section(i*10+k*.94-4.55);
    const X=p.x-r*p.uz,Z=p.z+r*p.ux;
    // Turn each fan slightly towards the start for a three-quarter view.
    const l=positions.length/3;
    for(const n of [-1,1])positions.push(X+n*.41,y,Z-n*.32,X+n*.41,y+1.87,Z-n*.32);
    const u=x+k/32;
    uv.push(u,z,u,z+.25,u+1/32,z,u+1/32,z+.25);
    indices.push(l,l+1,l+2,l+1,l+3,l+2);
   }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);
  const mesh=new T.Mesh(geo,mat);mesh.name='Home straight supporters';mesh.userData.closeDetail=true;
  root.add(mesh);
 }
 return night=>mat.color.setScalar(.49-.24*night);
}
