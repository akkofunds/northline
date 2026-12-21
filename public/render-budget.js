// Only the first count entries in a pooled instance buffer are live.
// Three clears updateRanges after submission. Reuse a descriptor rather
// than allocating another one for every wheel, light and body each frame.
const ranges=new WeakMap();
export function uploadInstances(attribute,count){
 if(!attribute||!count)return;
 let range=ranges.get(attribute);
 if(!range){
  range={start:0,count:0};
  ranges.set(attribute,range);
 }
 range.count=count*attribute.itemSize;
 attribute.updateRanges.length=0;
 attribute.updateRanges.push(range);
 attribute.needsUpdate=true;
}

export function drawRidge(geometry,camera,direction,count,stride){
 // Enclose all four screen corners in a cone. Expand its azimuth as
 // the driver looks up or down, including all angles at either pole.
 const radius=Math.tan(camera.fov*Math.PI/360)*Math.hypot(1,camera.aspect)/camera.zoom;
 const sinHalf=radius/Math.sqrt(1+radius*radius);
 const horizontal=Math.hypot(direction.x,direction.z);
 if(horizontal<=sinHalf){geometry.setDrawRange(0,count*stride);return;}
 const half=Math.asin(sinHalf/horizontal);
 const centre=Math.atan2(direction.x,-direction.z),scale=count/(2*Math.PI);
 const first=Math.floor((centre-half)*scale)-2,last=Math.ceil((centre+half)*scale)+2;
 geometry.setDrawRange(((first+count)%count)*stride,(last-first)*stride);
}
