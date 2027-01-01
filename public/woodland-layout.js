// Repeatable distance rejection. Let saplings fill gaps between large
// crowns but never place two trunks in the same spot. Discard this index
// after planting, it is independent of the graphics preset and camera.
export function treeSites(onPlant){
 const cells=new Map(),key=(x,z)=>x*65536+z;
 return (x,z,height,y=0,broad=false)=>{
  const i=Math.floor(x/7),j=Math.floor(z/7);
  const radius=Math.min(3.45,.71+height*.121);
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
   const sites=cells.get(key(a,b));
   if(!sites)continue;
   for(const p of sites)if((x-p.x)**2+(z-p.z)**2<(p.radius+radius)**2)return false;
  }
  const k=key(i,j);
  if(!cells.has(k))cells.set(k,[]);
  cells.get(k).push({x,z,radius});
  onPlant?.(x,z,height,y,broad);
  return true;
 };
}

// Continuous, position-keyed growth. Nearby and distant geometry use
// the same lean and taper. No per-frame random calls or new draw calls.
export const growth=`
 vec2 rootSite=instanceMatrix[3].xz;
 vec3 code=fract(vec3(rootSite.xyx)*vec3(.1031,.1137,.0973));
 code+=dot(code,code.yzx+33.33);
 vec3 habit=fract((code.xxy+code.yzz)*code.zyx)-.5;
 float elevation=clamp(transformed.y/treeHeight,0.,1.);
 float fork=elevation*elevation;
 vec2 bend=habit.xz*(.034*elevation+.17*fork);
 transformed.xz+=bend*treeHeight;
 transformed.xz*=1.+habit.zx*(elevation-.31)*.37;
`;

// Pull individual branch groups outward or up, keeping the attachment
// points of the needles and stems together. Roots remain planted.
export const branching=`
 vec3 localTree=position/treeHeight;
 float sway=dot(localTree.xz,vec2(9.3,7.1))+.4*elevation;
 float branch=sin(sway+habit.x*7.)*cos(elevation*8.4+habit.z*5.);
 float asymmetry=dot(localTree.xz,habit.zx)*elevation;
 transformed.y+=treeHeight*(.079*branch*elevation+.25*asymmetry);
 transformed.xz*=1.+branch*.24+habit.y*.2;
`;
