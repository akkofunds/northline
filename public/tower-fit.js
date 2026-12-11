// The seven tower designs of "Low Poly Skyscrapers" by exleute (CC BY 4.0,
// public/assets/skyscrapers.glb) and how one is fitted to a city lot. No
// rendering here, so the tests can check it against the model file.
// size: model units (x, height, z); floors and storey pitch from the model.
// joint: half the narrowest gap between neighbouring panes (across, up). The
// glass is drawn that much larger, so the panes meet and the dark core never
// shows through the joints (the frames cover them up close).
export const TOWER_MODELS=Object.freeze([
 {size:[4.0346,9.4546,4.0213],floors:16,pitch:.5909,joint:[.025,.025]},
 {size:[3.8042,14.7728,3.618],floors:25,pitch:.5909,joint:[.05,.05]},
 {size:[3.8993,10.6364,4],floors:18,pitch:.5909,joint:[0,.05]},
 {size:[3.8993,11.8182,3.9887],floors:20,pitch:.5909,joint:[.05,.05]},
 {size:[4,13.5909,4],floors:23,pitch:.5909,joint:[.0363,.0363]},
 {size:[4.0966,11.0546,4],floors:16,pitch:.6909,joint:[.05,.05]},
 {size:[4.0253,9,4],floors:17,pitch:.5294,joint:[.017,.017]}
].map(m=>Object.freeze(m)));
// Frame colours (dark bronze-black, graphite, silver, bronze).
export const FRAMES=[[.06,.062,.068],[.16,.165,.17],[.42,.43,.44],[.2,.15,.1]];

// Storeys lower than this read as a model, not a building.
export const MIN_STOREY=3.2;
// Design, scale and turn for a tower lot (footprint w x d, wanted height h):
// the model scaled to fill the lot's narrow side, stretched upwards no more
// than 2.3 times, and a design with fewer floors where a short tower would
// squash the storeys.
export function fitTower(b){
 let s=(Math.floor(b.seed*2147483647)^0x5bd1e995)>>>0;const rnd=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
 const side=Math.min(b.w,b.d);let type=0,best=Infinity;
 TOWER_MODELS.forEach((m,i)=>{const sh=side/Math.max(m.size[0],m.size[2]),stretch=b.h/m.size[1]/sh,sv=Math.max(sh*.9,Math.min(sh*2.3,b.h/m.size[1]));
  const score=Math.abs(Math.log(stretch/1.35))+(m.pitch*sv<MIN_STOREY?4:0)+rnd()*.6;if(score<best){best=score;type=i;}});
 const m=TOWER_MODELS[type],sh=side/Math.max(m.size[0],m.size[2]),sv=Math.max(sh*.9,Math.min(sh*2.3,b.h/m.size[1]));
 const turn=Math.floor(rnd()*4);
 return {type,sh,sv,rot:turn*Math.PI/2,w:m.size[0]*sh,d:m.size[2]*sh,h:m.size[1]*sv,frame:Math.floor(rnd()*FRAMES.length)};
}

// The core behind the glass (it fills the gaps between panes) sat only a few
// centimetres behind it, and on one design in front of a recessed face: the
// glass went black there, and far off the depth buffer could not tell them
// apart. Its walls are drawn in towards the middle until every one is at
// least 0.22 model units (about 1-4 m in the city) further back; its cap, a
// hair higher and hidden under the roof deck, stays. positions: flat x, y, z
// array of the core and its cap.
export function sinkCorePositions(a,depth=.22){
 const n=a.length/3;let top=-Infinity;for(let i=0;i<n;i++)top=Math.max(top,a[i*3+1]);
 const wall=[];for(let i=0;i<n;i++)if(a[i*3+1]<top-1e-3)wall.push(i);
 if(wall.length<3)return a;
 // The core's outline (convex), its middle, and the nearest wall to the middle.
 const pts=wall.map(i=>[a[i*3],a[i*3+2]]).sort((p,q)=>p[0]-q[0]||p[1]-q[1]),cross=(o,p,q)=>(p[0]-o[0])*(q[1]-o[1])-(p[1]-o[1])*(q[0]-o[0]),lo=[],up=[];
 for(const p of pts){while(lo.length>1&&cross(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p);}
 for(let k=pts.length-1;k>=0;k--){const p=pts[k];while(up.length>1&&cross(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p);}
 const ring=lo.slice(0,-1).concat(up.slice(0,-1));if(ring.length<3)return a;
 let cx=0,cz=0;for(const [x,z] of ring){cx+=x;cz+=z;}cx/=ring.length;cz/=ring.length;
 let near=Infinity;for(let k=0;k<ring.length;k++){const p=ring[k],q=ring[(k+1)%ring.length],ex=q[0]-p[0],ez=q[1]-p[1],l=Math.hypot(ex,ez);if(l>1e-9)near=Math.min(near,Math.abs((cx-p[0])*ez-(cz-p[1])*ex)/l);}
 // Scaling about the middle moves each wall in by (1-f) times its distance
 // from the middle: at least depth for the nearest one.
 const f=Math.max(.5,1-depth/near);
 for(const i of wall){a[i*3]=cx+(a[i*3]-cx)*f;a[i*3+2]=cz+(a[i*3+2]-cz)*f;}
 return a;
}
