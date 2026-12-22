// Browser integration check. After launch in each mode, a Playwright
// runner can use page.evaluate(surveyRoad). This function has no closures.
// Sample five tracks across the pavement. Bucket samples by cell, then
// intersect them with the actual scene triangles in world coordinates.
// Includes culled terrain and structures, not moving cars. It cannot detect
// vertical faces, geometry between samples or shader-only displacement.
export async function surveyRoad(){
 const {scene,course}=gameDebug,track=await import('/track.js'),T=await import('/assets/three.module.js');
 const points=[],grid=new Map(),key=(x,z)=>x+z*10000,cell=30;
 const length=course?course.length:track.GRAND.length;
 const widths=course?[-8.5,-4,0,4,8.5]:[-6.75,-3,0,3.75,8.15];
 const roots=(course?['Kaze Grand Prix']:['expressway','Alpenpass']).map(n=>scene.getObjectByName(n));
 for(let s=0;s<length;s+=5)for(const offset of widths){
  const p=course?course.section(s):track.deckPoint(track.GRAND.start+s,offset);
  const point={x:course?p.x-offset*p.uz:p.x,y:p.y,z:course?p.z+offset*p.ux:p.z,s,offset,support:false};
  points.push(point);
  const k=key(Math.floor(point.x/cell),Math.floor(point.z/cell));if(!grid.has(k))grid.set(k,[]);
  grid.get(k).push(point);
 }
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),M=new T.Matrix4();
 const hits=Object.create(null),misses=[],log=[];
 let triangles=0;
 for(const root of roots){
  root.updateWorldMatrix(true,true);
  root.traverse(mesh=>{
   if(!mesh.isMesh)return;
   const geom=mesh.geometry,index=geom.index,position=geom.attributes.position;
   if(!position||geom.isInstancedBufferGeometry)return;
   const n=mesh.isInstancedMesh?mesh.count:1;
   const name=mesh.name||mesh.parent?.name||mesh.material.type;
   for(let j=0;j<n;j++){
    if(mesh.isInstancedMesh){mesh.getMatrixAt(j,M);M.premultiply(mesh.matrixWorld);}
    else M.copy(mesh.matrixWorld);
    const count=index?index.count:position.count;
    for(let i=0;i<count;i+=3){
     triangles++;
     a.fromBufferAttribute(position,index?index.array[i]:i).applyMatrix4(M);
     b.fromBufferAttribute(position,index?index.array[i+1]:i+1).applyMatrix4(M);
     c.fromBufferAttribute(position,index?index.array[i+2]:i+2).applyMatrix4(M);
     const ux=b.x-a.x,uz=b.z-a.z,vx=c.x-a.x,vz=c.z-a.z,det=ux*vz-uz*vx;
     if(Math.abs(det)<1e-8)continue;
     const x0=Math.floor(Math.min(a.x,b.x,c.x)/cell),x1=Math.floor(Math.max(a.x,b.x,c.x)/cell);
     const z0=Math.floor(Math.min(a.z,b.z,c.z)/cell),z1=Math.floor(Math.max(a.z,b.z,c.z)/cell);
     for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
      const bucket=grid.get(key(x,z));if(!bucket)continue;
      for(const p of bucket){
       const dx=p.x-a.x,dz=p.z-a.z;
       const u=(dx*vz-dz*vx)/det;if(u< -1e-6||u>1.000001)continue;
       const v=(dz*ux-dx*uz)/det;if(v< -1e-6||u+v>1.000001)continue;
       const h=a.y+(b.y-a.y)*u+(c.y-a.y)*v-p.y;
       if(Math.abs(h)<.12)p.support=true;
       if(h>.13&&h<5){
         hits[name]=(hits[name]||0)+1;
         if(hits[name]<8)log.push([p.s,p.offset,+h.toFixed(3),name,mesh.material.type]);
       }
      }
     }
    }
   }
  });
 }
 for(const p of points)if(!p.support)misses.push([p.s,p.offset]);
 return {length,points:points.length,triangles,hits,log,gaps:misses.length,missing:misses.slice(0,12)};
}
