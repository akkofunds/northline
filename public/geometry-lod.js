import * as THREE from './assets/three.module.js';
// Vertex clustering is used only for distant silhouettes. Keep original meshes
// nearby; preserve UV seams and normal directions rather than deleting faces.
export function clusterGeometry(source,cell,coarse=false){
 const p=source.attributes.position,n=source.attributes.normal,uv=source.attributes.uv,col=source.attributes.color;
 const groups=new Map(),remap=new Uint32Array(p.count),positions=[],normals=[],uvs=[],colors=[];
 for(let i=0;i<p.count;i++){
  const key=[Math.round(p.getX(i)/cell),Math.round(p.getY(i)/cell),Math.round(p.getZ(i)/cell),...(n&&!coarse?[Math.round(n.getX(i)*2),Math.round(n.getY(i)*2),Math.round(n.getZ(i)*2)]:[]),...(uv&&!coarse?[Math.floor(uv.getX(i)*16),Math.floor(uv.getY(i)*16)]:[])].join(',');
  let id=groups.get(key);if(id===undefined){id=positions.length/3;groups.set(key,id);positions.push(p.getX(i),p.getY(i),p.getZ(i));if(n)normals.push(n.getX(i),n.getY(i),n.getZ(i));if(uv)uvs.push(uv.getX(i),uv.getY(i));if(col)colors.push(col.getX(i),col.getY(i),col.getZ(i));}remap[i]=id;
 }
 const indices=[],seen=new Set(),index=source.index,count=index?index.count:p.count;
 for(let i=0;i<count;i+=3){const a=remap[index?index.getX(i):i],b=remap[index?index.getX(i+1):i+1],c=remap[index?index.getX(i+2):i+2];if(a===b||b===c||a===c)continue;const key=[a,b,c].sort((a,b)=>a-b).join(',');if(seen.has(key))continue;seen.add(key);indices.push(a,b,c);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));if(n)g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));if(col)g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeBoundingSphere();return g;
}

// Low preset: weld on a coarse grid across UV seams and hard edges, then smooth
// the normals again. Tyre treads, brake discs and cabin detail collapse to a
// clean shape that reads the same from the chase camera. Thin double-sided
// shells (glass) keep their source normals.
export function coarseGeometry(source,cell,smoothNormals=true){
 const g=clusterGeometry(source,cell,true);
 if(smoothNormals&&g.index.count&&g.attributes.normal){
  const before=g.attributes.normal.clone();g.computeVertexNormals();
  const n=g.attributes.normal;for(let i=0;i<n.count;i++)if(n.getX(i)===0&&n.getY(i)===0&&n.getZ(i)===0)n.setXYZ(i,before.getX(i),before.getY(i),before.getZ(i));
 }
 return g;
}

// The source geometry of a mesh whose geometry is swapped for a LOD, so code
// that extracts parts (traffic BMWs) always starts from full detail.
export const sourceGeometry=new WeakMap();

// Parts of the BMW that are dense but small on screen outside the cockpit:
// tyres, brake discs, the axle assemblies and the cabin.
const HEAVY=/Material\.002|InteriorA|Coloured_|^(main|disk\.001|Material\.001|metalblack|sidetyre)$/;
const SEEN_FROM_SEAT=/Interior|Glass|glass|Coloured_|Carbon|phong2|Grille|^dark$|PaintTNR/;
// Never seen from the driver's seat, even at the widest field of view (they
// change no pixel of the cockpit view): the wheels and brakes, the lamps'
// insides and the tail lamps, the exhausts, a few grilles and the number
// plate. Hidden in the Low cockpit.
const UNSEEN_FROM_SEAT=/^(main|disk\.001|sidetyre|Material\.001|metalblack|Material\.002|Material|Base_Material1|red_glass|wmit_red|emit)$|(LightA|ManufacturerPlateA|GrilleNoAlpha[56]A)_/;
export function prepareCarLOD(player){
 const entries=[];player.updateMatrixWorld(true);
 const playerScale=player.getWorldScale(new THREE.Vector3()).x||1;
 player.traverse(mesh=>{
  if(!mesh.isMesh)return;
  let wheel=false;for(let o=mesh;o&&o!==player;o=o.parent)if(o.name==='BMW steering wheel')wheel=true;
  if(wheel)return;const full=mesh.geometry;
  // Everything seen from the driver's seat keeps its source geometry in the
  // cockpit: cabin, door trim and mirrors (Coloured_), carbon trim, vents,
  // seals, the screen and the bonnet. Outside, small badges and hidden
  // interior detail do not need hundreds of thousands of triangles.
  const tags=mesh.material?.name||'',cabin=SEEN_FROM_SEAT.test(tags);
  const engine=/EngineA/.test(tags),heavy=HEAVY.test(tags),unseen=UNSEEN_FROM_SEAT.test(tags),scale=mesh.getWorldScale(new THREE.Vector3()).x/playerScale||1;
  sourceGeometry.set(mesh,full);
  entries.push({mesh,full,reduced:null,cabin,engine,unseen,heavy,scale,visible:mesh.visible});
 });
 // Built on first use, so presets that never need it pay nothing at load.
 const reduce=e=>{const g=e.full;g.computeBoundingBox();const size=g.boundingBox.getSize(new THREE.Vector3());
  return e.heavy?coarseGeometry(g,.02/e.scale):clusterGeometry(g,Math.max(size.x,size.y,size.z)/100);};
 let previous='';return (low,cockpit)=>{const key=low+':'+cockpit;if(key===previous)return;previous=key;for(const e of entries){const use=low&&!(cockpit&&e.cabin);if(use)e.reduced??=reduce(e);e.mesh.geometry=use?e.reduced:e.full;
  // The engine bay is closed in by the bonnet, so it cannot be seen from the
  // cockpit either: skip it on Low.
  if(e.engine)e.mesh.visible=e.visible&&!low;else if(e.unseen)e.mesh.visible=e.visible&&!(low&&cockpit);}};
}
