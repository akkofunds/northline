import * as T from 'three';
import {GRAND,deckPoint} from './track.js';
import {BORES,CROSSINGS} from './grand-loop.js';
import {bloomSource} from './material-patch.js';

function at(s,x,y){
 const p=deckPoint(GRAND.start+s,x,y);
 return new T.Vector3(p.x,p.y,p.z);
}

// Batch by location, then by whether the detail lights up at dusk.
// The bridge geometry follows the changing grade and heading of the deck.
export function landmarks(root,random){
 const fixed=new T.MeshStandardMaterial({roughness:.62,metalness:.22});
 const light=new T.MeshBasicMaterial();bloomSource(light);
 const unit=new T.BoxGeometry(),up=new T.Vector3(0,1,0);
 const meshes=[],parts=[[],[]];
 function beam(a,b,w,d,c,glow=false){
  const v=b.clone().sub(a),h=v.length();
  if(h<.001)return;
  const q=new T.Quaternion().setFromUnitVectors(up,v.normalize());
  const m=new T.Matrix4().compose(a.clone().lerp(b,.5),q,new T.Vector3(w,h,d));
  parts[+glow].push({m,c});
 }
 function batch(name){
  for(const [i,list] of parts.entries()){
   if(!list.length)continue;
   const mesh=new T.InstancedMesh(unit,i?light:fixed,list.length);
   mesh.name=name;mesh.layers.enable(1);
   list.forEach(({m,c},k)=>{mesh.setMatrixAt(k,m);mesh.setColorAt(k,new T.Color(c));});
   mesh.computeBoundingSphere();
   meshes.push(mesh);root.add(mesh);list.length=0;
  }
 }
 const ivory=0xdadfdc,red=0xc13722,steel=0x495469;
 const palettes=[[ivory,0x9ce3ff],[red,0xffaa46],[0x718fab,0xbeeaff],[0x268984,0x54fff8],[ivory,0xffb75e]];
 CROSSINGS.forEach(([a,b],i)=>{
  const [paint,led]=palettes[i],h=[66,49,41,54,37][i],count=[8,5,3,5,4][i];
  if(i===2){
   // The ridge bends through five steel through-arches. Generate each
   // rib in road coordinates so the hangers always clear the shoulders.
   const archLength=(b-a)/5;
   for(let k=0;k<5;k++){
    const s=a+k*archLength;
    for(const x of [-9.9,11.4]){
     let previous=at(s,x,-1);
     for(let j=1;j<=24;j++){
      const t=j/24,u=s+t*archLength,y=-1+4*34*t*(1-t);
      const p=at(u,x,y);
      beam(previous,p,1.52,1.52,paint);
      beam(previous.clone().addScaledVector(up,.84),p.clone().addScaledVector(up,.84),.22,.22,led,true);
      if(j<24&&j%2===0)beam(at(u,x,-1),p,.18,.18,ivory);
      if(x<0&&j%2===0&&y>12){
       beam(p,at(u,11.4,y),.74,.74,paint);
       const next=(j+2)/24;
       if(j<=18)beam(p,at(s+next*archLength,11.4,-1+136*next*(1-next)),.39,.39,steel);
      }
      previous=p;
     }
    }
    batch('Kumo arch');
   }
   return;
  }
  const width=11.6,step=(b-a)/count;
  for(let k=0;k<=count;k++){
   const s=a+step*k;
   for(const n of [-1,1]){
    const x=.75+n*width;
    beam(at(s,x,-3),at(s,x,h+3),2.5,3.8,paint);
    beam(at(s,x,-3),at(s,x,-215),4.1,5.6,steel);
    beam(at(s,x,h+3),at(s,x,h+4),1.15,1.15,0xff290b,true);
    beam(at(s,x,h-6),at(s,.75,h+1),1.1,1.3,paint);
    for(let j=0;j<(h<42?1:2);j++){
     const y=h-10-j*15;
     beam(at(s,x,y),at(s,.75,y-7),.52,.62,paint);
     beam(at(s,x,y-7),at(s,.75,y),.52,.62,paint);
    }
    if(k===count)continue;
    let last=at(s,x,h);
    for(let j=1;j<=36;j++){
     const t=j/36,u=s+t*step,y=h-(h-9)*4*t*(1-t),p=at(u,x,y);
     beam(last,p,.53,.53,paint);
     if(j%2===0)beam(at(u,x,-.5),p,.135,.135,ivory);
     beam(p,at(u,x,y+.58),.56,.56,led,true);
     last=p;
    }
   }
   for(const y of [-1.7,h-25,h-10,h]){
    beam(at(s,-11,y),at(s,12.5,y),1.65,2.3,paint);
    if(y>0)beam(at(s-1.45,-10,y),at(s-1.45,11.5,y),.13,.13,led,true);
   }
   batch('Crossing '+i);
  }
 });

 // An orange lattice broadcast tower by Shiba and another beyond Akasaka.
 for(const [s,x] of [[1100,-86],[56950,92]]){
  const corner=(n,r,y)=>at(s+(n&1?r:-r),x+(n&2?r:-r),y);
  let r=32,y=-22;
  for(let k=1;k<=12;k++){
   const Y=k*18,R=3+26*(1-k/12)**2;
   for(let j=0;j<4;j++){
    const next=j^[1,2,2,1][j],a=corner(j,r,y),b=corner(j,R,Y);
    const c=k%5===0?ivory:red;
    beam(a,b,1.65,1.65,c);
    beam(a,corner(next,R,Y),.68,.68,c);
    beam(b,corner(next,r,y),.48,.48,c);
    beam(b,corner(next,R,Y),.64,.64,0xff6722,true);
   }
   if(k===6||k===11)beam(at(s,x,Y),at(s,x,Y+6),R*3,R*3,ivory);
   r=R;y=Y;
  }
  for(let i=0;i<8;i++)beam(at(s,x,y+i*9),at(s,x,y+i*9+9),3-i*.31,3-i*.31,i%2?red:ivory,true);
  batch('Broadcast tower');
 }

 for(const s of [15050,18550,26930,27010,27090,40070,44790,44870,48760]){
  for(const n of [-1,1]){
   const x=.75+n*11.6;
   beam(at(s,x,-2),at(s,x-n*1.6,14),1.45,1.45,red);
   beam(at(s,x,-2),at(s,x,2),1.8,1.8,0x282832);
   beam(at(s,.75+n*12,14),at(s,.75+n*16,14.9),.86,1.6,0x26242d);
  }
  for(const [y,w,c] of [[10,13,red],[13,14,red],[14,12,0x26242d]])
   beam(at(s,.75-w,y),at(s,.75+w,y),1,1.65,c);
  beam(at(s,.75,10),at(s,.75,13),1.6,.94,0x412f2a);
  batch('Mountain gate');
 }
 for(let s=49920;s<53100;s+=195){
  const y=at(s,0,0).y;
  for(const i of [-1,1]){
   const x=-71+i*13;
   beam(at(s,x,-y-2),at(s,x,57-y),2.8,3.5,red);
   beam(at(s,x,56-y),at(s-45,-71,43-y),.49,.49,ivory);
   beam(at(s,x,56-y),at(s+36,-71,43-y),.49,.49,ivory);
  }
  beam(at(s,-87,56-y),at(s,-55,56-y),3,3,red);
  beam(at(s-65,-71,43-y),at(s+40,-71,43-y),3,3,red);
  beam(at(s-49,-71,43-y),at(s-49,-71,24-y),.21,.21,steel);
  beam(at(s-49,-71,24-y),at(s-49,-71,20-y),9,4,0xeab23b);
  beam(at(s-65,-71,43-y),at(s-65,-71,45-y),1.1,1.1,0xff3518,true);
  batch('Container terminal');
 }
 // Observation wheel on a quay at the bend back into town.
 const wheelS=62250,cx=120,hub=66;
 const rim=(angle,r,depth)=>at(wheelS+depth,cx+r*Math.cos(angle),hub+r*Math.sin(angle));
 for(const z of [-4,4]){
  for(const n of [-1,1])beam(at(wheelS+z,cx+n*26,-17),rim(0,0,z),2.5,2.5,ivory);
  for(let j=0;j<72;j++){
   const a=Math.PI*j/36,b=Math.PI*(j+1)/36;
   const c=[0xff728e,0xffac61,0x65e9ff,0xbb89ff][Math.floor(j/18)];
   beam(rim(a,62,z),rim(b,62,z),.93,.93,c,true);
   beam(rim(a,58,z),rim(b,58,z),.46,.46,ivory);
   beam(rim(a,58,z),rim(b,62,z),.44,.44,c,true);
   if(j%3===0){
    beam(rim(a,0,z),rim(a,62,z),.28,.28,c,true);
    if(z<0)beam(rim(a,62,-4),rim(a,62,4),3.4,4.4,red);
   }
  }
 }
 beam(at(wheelS,cx-72,-16),at(wheelS,cx+72,-16),8,51,steel);
 beam(rim(0,0,-7),rim(0,0,7),11,11,0xffcf8a,true);
 batch('Canal observation wheel');
 // Offshore turbines along the cape. Keep each farm in a separate
 // cluster so its narrow white blades fade into the coastal haze.
 for(let base=9900;base<13300;base+=740){
  for(let i=0;i<4;i++){
   const s=base+i*168,x=134+random()*84;
   const centre=at(s,x,0);centre.y=66+random()*17;
   const foot=centre.clone();foot.y=-3;
   beam(foot,centre,3.5,3.5,ivory);
   const yaw=1.3+Math.sin(s*.007)*.37,phase=random()*6.28;
   const blade=(theta,r)=>centre.clone().addScaledVector(
    new T.Vector3(Math.cos(yaw)*Math.sin(theta),Math.cos(theta),Math.sin(yaw)*Math.sin(theta)),r);
   beam(centre,centre.clone().add(new T.Vector3(0,2.5,0)),3.2,3.2,0xef4c22,true);
   for(let j=0;j<3;j++){
    const theta=phase+j*2*Math.PI/3,knee=blade(theta,19);
    beam(centre,knee,2.2,2.5,ivory);
    beam(knee,blade(theta+.041,34),1.2,1.3,ivory);
    beam(blade(theta+.041,34),blade(theta+.043,37),1.25,1.3,red);
   }
  }
  batch('Cape wind farm');
 }
 // Catenary lines alongside the hillside. Re-evaluate the deck at each
 // pole so that the line rises and falls with the bends through the trees.
 for(const [a,b,n] of [[15590,19330,-1],[30000,32430,1],[39500,42140,-1],[44890,48200,1]]){
  for(let s=a;s<=b;s+=58){
   const x=n<0?-11.2:12.3;
   beam(at(s,x,-2),at(s,x,12),.31,.31,0x6b6460);
   for(const h of [9.5,11.3]){
    beam(at(s,x-1.69,h),at(s,x+1.69,h),.16,.16,steel);
    for(const dx of [-1.48,1.48]){
     const insulator=at(s,x+dx,h+.49);
     beam(at(s,x+dx,h),insulator,.15,.15,ivory);
     if(s===a)continue;
     const end=at(s-58,x+dx,h+.49);
     let p=insulator;
     for(let j=1;j<=5;j++){
      const t=j/5,q=insulator.clone().lerp(end,t);
      q.y-=4*t*(1-t)*1.3;
      beam(p,q,.045,.045,0x292631);p=q;
     }
    }
   }
   if((s-a)%580===0||s+58>b)batch('Power lines');
  }
 }
 // Rock and retaining lintels rise over the concrete tunnel lining.
 for(const [a,b] of BORES){
  for(const [s,n] of [[a,1],[b,-1]]){
   for(let i=0;i<7;i++){
    const p=s+n*(3+i*6),h=1.8+i*.4;
    beam(at(p,-16,6+h/2),at(p,16,6+h/2),h,8,0x686d69);
   }
   for(const x of [-11,12.5])beam(at(s,x,-1),at(s,x,8),5,3.6,steel);
   beam(at(s,-13,7),at(s,14.5,7),2.32,2.32,steel);
   batch('Portal');
  }
 }
 const hills=peaks(root);
 return (camera,lamps,lean)=>{
  for(const mesh of hills){
   const b=mesh.geometry.boundingSphere;
   mesh.visible=camera.position.distanceToSquared(b.center)<((lean?2300:3900)+b.radius)**2;
  }
  light.color.setScalar(.76+lamps*3.7);
  for(const mesh of meshes){
   const b=mesh.boundingSphere;
   mesh.visible=camera.position.distanceToSquared(b.center)<((lean?1200:2600)+b.radius)**2;
  }
 };
}

// A single height field keeps the skyline continuous as the road winds
// back on itself. Stamp deck clearance into a grid once at load time.
function peaks(root){
 const pitch=36,tile=24,margin=2400;
 let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
 const path=[];
 for(let s=0;s<GRAND.length;s+=36){
  const {x,z}=at(s,0,0);
  path.push({x,z,s});
  x0=Math.min(x0,x-margin);z0=Math.min(z0,z-margin);
  x1=Math.max(x1,x+margin);z1=Math.max(z1,z+margin);
 }
 const nx=1+Math.ceil((x1-x0)/pitch),nz=1+Math.ceil((z1-z0)/pitch);
 const dist=new Float32Array(nx*nz).fill(Infinity);
 const mountains=new Float32Array(nx*nz).fill(Infinity);
 const radius=Math.floor(margin/pitch);
 for(const {x,z,s} of path){
  const a=Math.round((x-x0)/pitch),b=Math.round((z-z0)/pitch);
  const hind=s>10600&&s<48800;
  for(let j=b-radius;j<=b+radius;j++){
   const dz=(z0+j*pitch-z)**2;
   for(let i=a-radius;i<=a+radius;i++){
    const k=i+j*nx,d=(x0+i*pitch-x)**2+dz;
    if(d<dist[k])dist[k]=d;
    if(hind&&d<mountains[k])mountains[k]=d;
   }
  }
 }
 const {smoothstep,lerp}=T.MathUtils;
 function hash(a,b){
  let n=Math.imul(a,1438257)^Math.imul(b,915791);
  n=Math.imul(n^(n>>>16),0x45d9f3b);
  return ((n^(n>>>16))>>>0)/4294967296;
 }
 function noise(x,z,w){
  const a=Math.floor(x/w),b=Math.floor(z/w);
  const u=smoothstep(x/w-a,0,1),v=smoothstep(z/w-b,0,1);
  return lerp(lerp(hash(a,b),hash(a+1,b),u),lerp(hash(a,b+1),hash(a+1,b+1),u),v);
 }
 const mat=new T.MeshLambertMaterial({vertexColors:true});
 const color=new T.Color();
 const chunks=[];
 for(let a=0;a+tile<nx;a+=tile)for(let b=0;b+tile<nz;b+=tile){
  if(mountains[(b+tile/2)*nx+a+tile/2]>(2300+tile*pitch*.71)**2)continue;
  const pos=[],idx=[],colors=[];
  for(let j=b;j<=b+tile;j++)for(let i=a;i<=a+tile;i++){
   const k=j*nx+i,v=pos.length/3,x=x0+i*pitch,z=z0+j*pitch;
   const d=Math.sqrt(dist[k]),inland=Math.sqrt(mountains[k]);
   const range=smoothstep(d,125,920)*(1-smoothstep(inland,1670,2310));
   const rock=noise(x,z,105),ridge=Math.abs(2*noise(x,z,510)-1);
   const y=-8+range*(100+349*noise(x,z,920)+202*ridge+144*noise(x,z,274)+79*rock+32*noise(x,z,50));
   pos.push(x,y,z);
   const snow=y+rock*67;
   color.setHex(snow>677?0xd9e0e7:snow>555?0x596165:y>310?0x3d5550:0x345443);
   color.multiplyScalar(.66+rock*.5+hash(i,j)*.19);
   colors.push(color.r,color.g,color.b);
   if(i>a&&j>b){
    const w=v-tile-1;idx.push(w-1,v,w,w-1,v-1,v);
   }
  }
  const g=new T.BufferGeometry();g.setIndex(idx);
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new T.Mesh(g,mat);mesh.name='Ridgeline';mesh.layers.enable(1);root.add(mesh);chunks.push(mesh);
 }
 return chunks;
}
