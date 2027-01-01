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

// Outer tiles are cheaper to draw, but share their entire border with the
// full-resolution terrain. Split only the cells touching a finer edge.
export function mountainGrid(size,step){
 const index=[],row=size+1;
 for(let z=0;z<size;z+=step)for(let x=0;x<size;x+=step){
  const a=z*row+x,b=a+step,c=a+step*row,d=c+step;
  if(step===1||x&&z&&x+step<size&&z+step<size){
   index.push(a,d,b,a,c,d);
   continue;
  }
  const center=a+(row+1)*step/2;
  function edge(start,end,inc,outer){
   if(outer)for(let v=start;v!==end;v+=inc)index.push(center,v,v+inc);
   else index.push(center,start,end);
  }
  edge(a,c,row,x===0);edge(c,d,1,z+step===size);
  edge(d,b,-row,x+step===size);edge(b,a,-1,z===0);
 }
 return index;
}
