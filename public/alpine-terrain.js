import * as THREE from './assets/three.module.js';
import {LOOP_RADIUS,LOOP_LENGTH,roadX,roadPoint,wrapDistance,loopDelta} from './route.js';
import {groundHeight,bandRight,shoreX,BAND_LEFT,COLUMN,COLUMNS,TUNNELS,WATER_LEVEL,smooth} from './freeway-layout.js';
import {MeshData,toGeometry} from './freeway-mesh.js';
import {waterMaterial} from './scenery-materials.js';

// Ground height for a point given as loop radius and angle (legacy API).
export function alpineHeight(r,a){const s=wrapDistance(a*LOOP_RADIUS);return groundHeight(s,LOOP_RADIUS-roadX(s)-r);}

// Rows of the terrain grid as lateral road offsets. Rows near the road follow
// the slip roads (band edge) and the lake shore, so the grid stays regular.
const LEFT=[-6200,-4900,-3900,-3150,-2550,-2080,-1700,-1400,-1160,-960,-800,-665,-555,-465,-390,-328,-276,-232,-195,-163,-136,-113,-94,-79,-67,-58,-52,BAND_LEFT];
function rightRows(s){const b=bandRight(s),sh=shoreX(s),out=[b,b+8,b+18,b+32,b+50,sh-24,sh,sh+22,sh+48,sh+85,sh+150];for(let i=1;i<out.length;i++)out[i]=Math.max(out[i],out[i-1]+4);return out;}
const lerp=(a,b,t)=>a+(b-a)*t;
const PAL={meadow:[118,136,72],meadowDry:[146,146,88],forest:[70,90,52],slope:[104,112,72],rock:[128,120,110],rockDark:[96,92,88],snow:[234,238,244],sand:[160,148,118],mud:[92,88,72]};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*Math.max(0,Math.min(1,t)));

export function alpineGeometry(){
 const columns=COLUMNS+1,rows=LEFT.length+11,grid=[];
 for(let k=0;k<columns;k++){const s=k*COLUMN,xs=[...LEFT,...rightRows(s)];grid.push(xs.map(x=>({s,x,y:groundHeight(s,x)})));}
 const m=new MeshData(columns*rows+16);
 // positions first, normals from the height field afterwards
 const id=[];
 for(let k=0;k<columns;k++)for(let j=0;j<rows;j++){const q=grid[k][j],p=roadPoint(q.s,q.x);id.push(m.vertex(p.x,q.y,p.z,0,1,0,q.s/8,q.x/8,[255,255,255,0]));}
 const at=(k,j)=>k*rows+j,coverBand=s=>TUNNELS.some(t=>s>=t.start&&s<t.end);
 for(let k=0;k<COLUMNS;k++)for(let j=0;j+1<rows;j++){
  if(j===LEFT.length-1&&!coverBand(k*COLUMN+COLUMN/2))continue; // road band hole (sections draw it)
  const a=at(k,j),b=at(k,j+1),c=at(k+1,j+1),d=at(k+1,j);m.quad(a,b,c,d);
 }
 const g=toGeometry([m]);g.clearGroups();g.deleteAttribute('normal');g.computeVertexNormals();
 // tint by height, slope and setting
 const tint=g.attributes.tint,normal=g.attributes.normal;
 for(let k=0;k<columns;k++)for(let j=0;j<rows;j++){
  const q=grid[k][j],i=at(k,j),ny=normal.getY(i),steep=smooth(.9,.68,ny),s=q.s,x=q.x;let c;
  if(x>bandRight(s)+.5){const sh=shoreX(s);c=mix(PAL.meadow,PAL.meadowDry,.5+.5*Math.sin(s*.004+x*.02));c=mix(c,PAL.sand,smooth(sh-12,sh+10,x));c=mix(c,PAL.mud,smooth(sh+30,sh+80,x));c=mix(c,PAL.rock,steep*.8);}
  else{const d=BAND_LEFT-x,snowLine=760+120*Math.sin(s*.0019)+80*Math.sin(x*.004);c=mix(PAL.meadow,PAL.forest,smooth(4,30,d));c=mix(c,PAL.slope,smooth(300,700,d));c=mix(c,PAL.rock,Math.max(steep,smooth(260,520,q.y)));c=mix(c,PAL.rockDark,smooth(500,900,q.y)*.5);c=mix(c,PAL.snow,smooth(snowLine,snowLine+160,q.y)*smooth(.55,.8,ny));}
  // rock cuts around the tunnel portals
  for(const t of TUNNELS){const dp=Math.min(Math.abs(loopDelta(s,t.start)),Math.abs(loopDelta(s,t.end)));if(dp<56)c=mix(c,PAL.rock,smooth(56,8,dp)*smooth(2,9,q.y)*smooth(260,60,Math.abs(x+10))*.95);}
  const n=.9+.1*Math.sin(s*.021+x*.031)*Math.sin(x*.013-s*.007);tint.setXYZW(i,Math.min(1,c[0]*n/255),Math.min(1,c[1]*n/255),Math.min(1,c[2]*n/255),0);
 }
 // normals were recomputed as float32; keep them (terrain is a single mesh)
 g.computeBoundingSphere();return g;
}

// Lake surface: rows from just under the shore out to the loop centre.
function waterGeometry(){
 const cols=Math.round(LOOP_LENGTH/60),m=new MeshData(4096),rows=[];
 for(let k=0;k<=cols;k++){const s=k*60,rx=roadX(s),xs=[shoreX(s)+18,shoreX(s)+90,shoreX(s)+260,...[900,600,320,120].map(r=>LOOP_RADIUS-rx-r)];for(let i=1;i<xs.length;i++)xs[i]=Math.max(xs[i],xs[i-1]+10);rows.push(xs.map(x=>{const p=roadPoint(s,x);return m.vertex(p.x,WATER_LEVEL,p.z,0,1,0,0,0,[255,255,255,0]);}));}
 const centre=m.vertex(LOOP_RADIUS,WATER_LEVEL,0,0,1,0,0,0,[255,255,255,0]),n=rows[0].length;
 for(let k=0;k<cols;k++){for(let j=0;j+1<n;j++)m.quad(rows[k][j],rows[k][j+1],rows[k+1][j+1],rows[k+1][j]);m.tri(rows[k][n-1],centre,rows[k+1][n-1]);}
 const g=toGeometry([m]);g.clearGroups();return g;
}

export function alpineLandscape(root,groundMaterial){
 const terrain=new THREE.Mesh(alpineGeometry(),groundMaterial);terrain.frustumCulled=false;terrain.renderOrder=1;terrain.receiveShadow=true;root.add(terrain);
 const water=new THREE.Mesh(waterGeometry(),waterMaterial());water.frustumCulled=false;water.renderOrder=2;root.add(water);
 return {terrain,water,
  rebuild(){terrain.geometry.dispose();terrain.geometry=alpineGeometry();water.geometry.dispose();water.geometry=waterGeometry();},
  update(time){water.material.uniforms.time.value=time;}};
}
