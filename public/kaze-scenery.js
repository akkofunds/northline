import * as T from 'three';
import {terraces} from './kaze-venue.js';
import {mountainSurface} from './mountain.js';

// A stratovolcano beyond the first straight. Concentrate samples on
// its crest, keeping the long lower slopes and wooded foothills cheaper.
export async function highlands(root){
 const stone=await mountainSurface(true);
 const count=640,rows=56,stride=rows+1;
 for(let start=0;start<count;start+=80){
  const positions=[],faces=[];
  for(let i=start;i<=start+80;i++){
   const theta=i/count*Math.PI*2,c=Math.cos(theta),s=Math.sin(theta);
   for(let j=0;j<=rows;j++){
    const t=j/rows,r=2530+5020*t;
    const x=r*c,z=r*s-820;
    const folds=78*Math.sin(.0023*x+.002*z)+56*Math.cos(.004*z-.0032*x)
     +29*Math.sin(.012*x+.008*z)+14*Math.sin(.019*x-.039*z);
    const peak=174+116*Math.sin(theta*6)+115*Math.cos(theta*9)+folds+195*t;
    const y=-18+Math.max(18,peak)*T.MathUtils.smoothstep(t,0,.14);
    const k=positions.length/3;
    positions.push(x,y,z);
    if(i>start&&j>0)faces.push(k-stride-1,k-1,k,k-stride-1,k,k-stride);
   }
  }
  add(positions,faces);
 }
 const positions=[],faces=[],rays=384,bands=78;
 for(let i=0;i<rays;i++){
  const a=i*Math.PI*2/rays;
  for(let j=0;j<=bands;j++){
   const f=j/bands,r=1+3330*f**1.35;
   const phase=a+.000088*r+.011*Math.sin(a*9+r*.003);
   const rib=16*Math.cos(19*phase)+12*Math.sin(37*phase+.65)+7*Math.sin(83*phase);
   const bend=1+.048*Math.cos(3*phase)+.024*Math.sin(8*phase);
   const distance=Math.max(0,r*bend-182);
   const cap=1360+14*Math.cos(5*a)+5*Math.sin(a*17);
   const shelf=Math.max(0,1-distance/3640);
   const lift=cap*shelf**2.05;
   const apron=T.MathUtils.smoothstep(r,86,553);
   const y=lift-65*(1-T.MathUtils.smoothstep(r,0,182))
      +apron*(rib+27*Math.sin(7*phase)+5*Math.cos(r*.025+phase*12))
      -140*T.MathUtils.smoothstep(r,2540,3170);
   positions.push(5480+r*Math.cos(a),y,-606+r*Math.sin(a));
   if(!j)continue;
   const k=i*(bands+1)+j,l=((i+1)%rays)*(bands+1)+j;
   faces.push(k-1,l-1,k,k,l-1,l);
  }
 }
 add(positions,faces);
 function add(positions,faces){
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
export async function spectators(root,gp){
 const {assetURL}=await import('./load-screen.js');
 let seed=453;
 const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
 const map=await new T.TextureLoader().loadAsync(assetURL('./assets/supporters.webp'));
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const mat=new T.MeshBasicMaterial({map,vertexColors:true,color:0xb6bec7,side:T.DoubleSide,alphaTest:.39,alphaToCoverage:true});
 const sections=terraces.map(([s,side,count])=>({s,side,count,tiers:8,step:7}));
 for(let b=-2;b<4;b++)sections.push({s:b*80,side:1,count:8,tiers:11,step:10});
 for(const {s,side,count,tiers,step} of sections){
  const positions=[],indices=[],uv=[],colors=[];
  for(let i=0;i<count;i++)for(let j=0;j<tiers;j++){
   const r=side*(16.4+j*1.03),y=j*.78+1.29;

   for(let k=0;k<step;k++){
    if(random()<.105)continue;
    const z=Math.floor(random()*4)/4,u=Math.floor(random()*16)/16;
    const p=gp.section(s+i*step+k*.98-step*.465);
    const X=p.x-r*p.uz,Z=p.z+r*p.ux;
    // Turn each fan slightly towards the start for a three-quarter view.
    const l=positions.length/3;
    const dx=.41*p.ux+.32*p.uz*side,dz=.41*p.uz-.32*p.ux*side;
    for(const n of [-1,1])positions.push(X+n*dx,y,Z+n*dz,X+n*dx,y+1.87,Z+n*dz);
    const light=(1-.51*j/tiers)*(.7+.39*random());
    for(const m of [.44,1,.44,1])colors.push(m*light,m*light,m*light*1.05);

    uv.push(u+.001,z+.002,u+.001,z+.248,u+.061,z+.002,u+.061,z+.248);
    indices.push(l,l+1,l+2,l+1,l+3,l+2);
   }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);
  const mesh=new T.Mesh(geo,mat);mesh.name=step===10?'Home straight supporters':'Trackside supporters';mesh.userData.closeDetail=true;
  root.add(mesh);
 }
 return night=>mat.color.setScalar(.64-.29*night);
}
