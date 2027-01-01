import {groundCover} from './understory.js';
import {uploadInstances} from './render-budget.js';
import {startWoodland} from './forest-light.js';
import * as T from 'three';
import {treeSites} from './woodland-layout.js';
import {firs} from './trees.js';
import {GRAND,frame} from './track.js';
import {uphill,inside,VILLAGES,BORES,CROSSINGS,GALLERIES,sectorAt,waterLevel} from './grand-loop.js';
import {groundAt,point} from './alpine-terrain.js';
import {forest,meadow} from './gp-forest.js';

// Refill a small fixed window of meadow patches as the driver moves.
// Align the long edge with the grade and slope across the verge.
function alpineMeadows(root){
 const grass=meadow(true),tufts=groundCover();root.add(grass,tufts);
 const scale=new T.Vector3(),matrix=new T.Matrix4(),p={};
 const from=new T.Vector3(),across=new T.Vector3(),up=new T.Vector3();
 const count=Math.round(GRAND.length/6.9),step=GRAND.length/count;
 let last=-1,low;
 return (s,lean)=>{
  grass.visible=!lean;
  const id=Math.floor((s-GRAND.start)/step);
  if(id===last&&lean===low)return;
  last=id;low=lean;grass.count=0;tufts.count=0;
  for(let j=id-14;j<=id+14;j++){
   const t=((j%count)+count)%count*step;
   if(inside(t,BORES)>-20||inside(t,CROSSINGS)>-128||inside(t,GALLERIES)>-8)continue;
   frame(GRAND.start+t,p);
   if(p.y>589)continue;
   const x=Math.cos(p.h),z=Math.sin(p.h);
   from.set(z,p.g,-x).normalize();
   for(const n of [-1,1]){
    const d=n>0?9.91:8.43,y=groundAt(t,p,n,d);
    if(y<waterLevel(t))continue;
    across.set(x,(groundAt(t,p,n,d+1)-y)*n,z);
    up.crossVectors(across,from).normalize();
    across.crossVectors(from,up);
    const h=1.26+.34*Math.cos(t*.19+n);
    matrix.makeBasis(from,up,across).scale(scale.set(1.02,h,1.34));
    matrix.setPosition(p.x+n*d*x,y-.062,p.z+n*d*z);
    if(!lean)grass.setMatrixAt(grass.count++,matrix);
    // Regenerate a bounded, deterministic window of understory. Use a
    // separate stream so quality never changes the tree or boulder sets.
    if(lean&&Math.abs(j-id)>8)continue;
    let seed=Math.imul(((j%count)+count)%count+1297*n,16777619)>>>0;
    const slope=uphill(t)*n>0&&Math.abs(j-id)<(lean?6:12);
    const limit=lean?6:11;
    const colony=15.5+6*(1+Math.cos(t*.241));
    for(let k=0;k<limit+(slope?(lean?6:18):0);k++){
     seed=(Math.imul(seed,1664525)+1013904223)>>>0;
     const a=(seed/4294967296-.5)*step;
     const bank=k>=limit;
     const r=bank?colony+(seed&1023)*.009:(n>0?9.6:8.09)+(seed&1023)*.0062;
     const elevation=groundAt(t,p,n,r,a);
     if(elevation<waterLevel(t)||Math.abs(elevation-p.y)>(bank?37:4.7))continue;
     const size=(bank?1.42:1)*(.56+.95*((seed>>>10)&255)/255);
     matrix.makeRotationY(seed*.000031).scale(scale.set(size*1.23,size*(.73+.32*Math.sin(t*.21+n)),size));
     matrix.setPosition(p.x+n*r*x-a*z,elevation-(bank?.13:.037),p.z+n*r*z+a*x);
     tufts.setMatrixAt(tufts.count++,matrix);
    }
   }
  }
  uploadInstances(grass.instanceMatrix,grass.count);
  uploadInstances(tufts.instanceMatrix,tufts.count);
 };
}

export async function woodlands(root,hills,kit){
 let seed=3003;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const {g,mat,update:near}=firs(root,kit);
 const cells=new Map(),key=(x,z)=>Math.floor(x/260)*2048+Math.floor(z/260);
 const reserve=treeSites(startWoodland(kit.canopy));
 function tree(x,y,z,h,s,p,n,d){
  if(!reserve(x,z,h,y))return;
  const k=key(x,z);
  if(!cells.has(k))cells.set(k,[]);
  const w=h*(.8+random()*.77);
  // Only sites on the detailed strip need a root plane. Estimate the
  // grade across one root span along the road and across the bank.
  let gradeX=0,gradeZ=0;
  if(p){
   const cross=n*(groundAt(s,p,n,d+.5)-groundAt(s,p,n,d-.5));
   const along=groundAt(s,p,n,d,.5)-groundAt(s,p,n,d,-.5);
   const rx=Math.cos(p.h),rz=Math.sin(p.h);
   gradeX=cross*rx-along*rz;
   gradeZ=cross*rz+along*rx;
  }
  cells.get(k).push({x,z,y,h,w,gradeX,gradeZ,rotation:random()*Math.PI*2,tint:.52+random()*.87});
  return true;
 }
 for(const mesh of hills){
  const v=mesh.geometry.attributes.position.array;
  // Use barycentric coordinates on the drawn triangles to avoid
  // regular planting rows. Leave clearance for the entire road corridor.
  const index=mesh.geometry.index.array,dist=mesh.userData.clearance;
  for(let i=0;i<index.length;i+=3){
   const a=index[i],b=index[i+1],c=index[i+2];
   if(dist[a]<118||dist[a]>1450||!dist[b]||!dist[c]||random()<.3)continue;
   const u=random(),w=(1-u)*random(),t=1-u-w;
   const y=u*v[a*3+1]+w*v[b*3+1]+t*v[c*3+1];
   if(y<35||y>620)continue;
   const x=u*v[a*3]+w*v[b*3]+t*v[c*3],z=u*v[a*3+2]+w*v[b*3+2]+t*v[c*3+2];
   if(Math.sin(.006*x+Math.cos(.008*z)*2)+Math.sin(.013*z-.002*x)<-.38)continue;
   tree(x,y-2,z,14+random()*13);
  }
  delete mesh.userData.clearance;
 }
 const shrubs=await forest(root,kit,plant=>{
  const understory=[];
  for(let s=0;s<GRAND.length;s+=3+random()*2.5){
   if(inside(s,BORES)>-18||inside(s,CROSSINGS)>-130||inside(s,GALLERIES)>-8)continue;
   const p=point(s),style=sectorAt(s).style;
   if(p.y>694)continue;
   for(const n of [-1,1]){
    const high=uphill(s)*n>0;
    if(!high&&style==='lake'&&Math.sin(.023*s)>.04)continue;
    const offset=high?VILLAGES.find(c=>s>=c-27&&s<c+249):undefined;
    if(offset!==undefined){
     const d=15.75;
     if(Math.cos(s*.079)>.02)plant({x:p.x,z:p.z,y:groundAt(s,p,n,d),ux:Math.sin(p.h),uz:-Math.cos(p.h)},n*d,1.32,'bush',false);
     if(Math.abs(((s-offset+24)%24)-12)<2.32){
      const x=17.5+random()*3;
      tree(p.x+n*x*Math.cos(p.h),groundAt(s,p,n,x)-.082,p.z+n*x*Math.sin(p.h),8+4*Math.sin(s*.42),s,p,n,x);
     }
     continue;
    }
    const cluster=Math.sin(s*.015)+.5*Math.sin(s*.032+n);
    // Bare windbreaks break the skyline in small groups between
    // open meadows. Vary the spacing and follow the actual cut bank.
    const meadow=style==='pasture'||style==='village';
    const fringe=Math.sin(.018*s+1.6*n)+.47*Math.cos(.053*s);
    if((meadow||!high)&&fringe>-.04&&p.y<540&&Math.cos(.41*s+n)>.11){
     const d=15.8+2.3*Math.sin(.152*s)+.9*Math.cos(.49*s);
     const y=groundAt(s,p,n,d);
     if(y>waterLevel(s)+.7)plant({x:p.x,z:p.z,y,ux:Math.sin(p.h),uz:-Math.cos(p.h)},n*d,
      1.68+.42*Math.sin(s*.227)+.21*Math.cos(s*.035),'bare',false);
    }
    if(meadow&&cluster<.35)continue;
    const density=style==='woods'?1:.53+cluster*.35;
    if(random()<density){
     const count=high?4:2;
     for(let j=0;j<count;j++){
      const at=s+(random()-.5)*5,q=point(at);
      const d=15+random()*(high?38:17),y=groundAt(at,q,n,d);
      if(y<waterLevel(at)+2)continue;
      const height=(8+random()*15)*(1-.31*T.MathUtils.smoothstep(y,482,685));
      const placed=tree(q.x+n*d*Math.cos(q.h),y-.082,q.z+n*d*Math.sin(q.h),height,at,q,n,d);
      if(placed&&high&&d<41&&y<580&&Math.sin(at*2.83+d)>.02){
       const dist=d-.98-.36*Math.cos(d*3);
       understory.push({x:q.x,z:q.z,y:groundAt(at,q,n,dist),ux:Math.sin(q.h),uz:-Math.cos(q.h),
        offset:n*dist,size:1.73+.71*Math.sin(.952*at)});
      }
     }
    }
    // Scrub beneath the tree line breaks up exposed slopes. Keep the
    // roots on the same terrain function as the verges and firs.
    if(p.y<575&&cluster>-.34&&random()<.68){
     const d=11.9+random()*4.7,y=groundAt(s,p,n,d);
     if(y>waterLevel(s))plant({x:p.x,z:p.z,y,ux:Math.sin(p.h),uz:-Math.cos(p.h)},n*d,1.31+random()*2.7,'bush',false);
    }
    // Mountain ash and broadleaf trees form lighter patches at
    // the forest edge. Use the grove LOD already shared with Kaze.
    if(p.y<512&&random()<(high?.68:.33)&&Math.sin(.029*s+n)>-.4){
     const d=14+random()*5;
     const kind=random()<.81?'oak':'maple';
     plant({x:p.x,z:p.z,y:groundAt(s,p,n,d),ux:Math.sin(p.h),uz:-Math.cos(p.h)},n*d,
      .63+random()*.87,kind,(style==='pasture'||Math.cos(s*.014)>.67)&&random()<.47);
    }
   }
  }
  // Seed low shrubs last so they cannot change an existing tree's
  // species, tint or rotation through the shared planting stream.
  for(const site of understory)plant(site,site.offset,site.size,'bush',false);
 },reserve);
 const m=new T.Matrix4(),scale=new T.Vector3(),tint=new T.Color(),sets=[];
 for(const trees of cells.values()){
  const mesh=new T.InstancedMesh(g,mat,trees.length);
  mesh.name='Alpine tree line';mesh.layers.enable(2);
  trees.forEach((t,i)=>{
   m.makeRotationY(t.rotation).scale(scale.set(t.w,t.h,t.w)).setPosition(t.x,t.y,t.z);
   mesh.setMatrixAt(i,m);mesh.setColorAt(i,tint.setScalar(1.23*t.tint));
  });
  mesh.computeBoundingSphere();sets.push(mesh);root.add(mesh);
 }
 const verge=alpineMeadows(root);
 return (camera,lean,s,max)=>{
  shrubs(camera,lean,max);verge(s,lean);near(camera,lean,cells,key,max);
  for(const mesh of sets){
   const b=mesh.boundingSphere;
   const dist=camera.position.distanceToSquared(b.center);
   mesh.visible=dist<((lean?680:1440)+b.radius)**2;
   mesh.receiveShadow=!lean&&dist<(b.radius+85)**2;
  }
 };
}
