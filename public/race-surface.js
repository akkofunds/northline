// The collision strip is a polyline. Its closest segment can change
// abruptly at a join, especially beside the centreline on a banked hill.
// For tyre loads and rendered poses use one periodic cubic B-spline in
// distance along the lap. Equal spacing keeps short edges from carrying
// extra weight. The grid, contacts and race clock still use the strip.
export function raceSurface(track){
 const count=Math.ceil(track.length/1.25),spacing=track.length/count;
 const nodes=Array.from({length:count},(_,i)=>track.sample(i*spacing));
 const index=i=>(i%count+count)%count;
 function spline(field,passes){
  let v=nodes.map(p=>p[field]);
  for(let k=0;k<passes;k++){
   v=v.map((x,i)=>(v[index(i-1)]+2*x+v[index(i+1)])*.25);
  }
  // Precompute the polynomial for each interval. Evaluating the surface
  // at physics frequency needs neither temporary vectors nor mesh queries.
  const c=new Float64Array(count*4);
  for(let i=0;i<count;i++){
   const a=v[index(i-1)],b=v[i],d=v[index(i+1)],e=v[index(i+2)];
   c[i*4]=(a+4*b+d)/6;
   c[i*4+1]=(d-a)/2;
   c[i*4+2]=(a-2*b+d)/2;
   c[i*4+3]=(-a+3*b-3*d+e)/6;
  }
  return c;
 }
 const X=spline('x',3),Z=spline('z',3),Y=spline('y',4),B=spline('bank',5);
 const value=(c,i,t)=>c[i]+t*(c[i+1]+t*(c[i+2]+t*c[i+3]));
 const rate=(c,i,t)=>c[i+1]+t*(2*c[i+2]+t*3*c[i+3]);
 const second=(c,i,t)=>2*c[i+2]+6*t*c[i+3];

 function section(s,out={}){
  const u=s/spacing,k=Math.floor(u),i=index(k)*4,t=u-k;
  const dx=rate(X,i,t),dz=rate(Z,i,t),len=Math.hypot(dx,dz);
  out.x=value(X,i,t);out.z=value(Z,i,t);out.y=value(Y,i,t);out.bank=value(B,i,t);
  out.ux=dx/len;out.uz=dz/len;return out;
 }

 // Flat circuits need no closest-point search at the four tyre patches
 // or at each 240 Hz physics step. Keep the spline for position and yaw.
 if(nodes.every(p=>p.y===0&&p.bank===0))return {
  section,height:()=>0,slope(x,z,out){out.b=out.g=0;return out;}
 };
 const hit={};
 function height(x,z,out){
  track.near(x,z,hit);
  if(!hit.edge){
   if(out)out.g=out.b=0;
   return 0;
  }
  // Project onto the smooth centreline. Using the polyline's distance
  // directly would reintroduce steps at joins and changes in road width.
  let u=hit.s/spacing;
  for(let n=0;n<4;n++){
   const k=Math.floor(u),i=index(k)*4,t=u-k;
   const rx=x-value(X,i,t),rz=z-value(Z,i,t);
   const dx=rate(X,i,t),dz=rate(Z,i,t),len2=dx*dx+dz*dz;
   const denom=Math.max(.25*len2,len2-rx*second(X,i,t)-rz*second(Z,i,t));
   const du=(rx*dx+rz*dz)/denom;
   if(n<3&&Math.abs(du)>1e-7){u+=du;continue;}
   const len=Math.sqrt(len2),rightX=-dz/len,rightZ=dx/len;
   const offset=rx*rightX+rz*rightZ,bank=value(B,i,t);
   if(out){
    // Differentiate height along and across the deck, including the
    // change of bank with distance. In the city frame forward is -Z.
    const grade=(rate(Y,i,t)+offset*rate(B,i,t))/denom;
    out.g=-(grade*dz+bank*rightZ);
    out.b=-Math.atan(grade*dx+bank*rightX);
   }
   return value(Y,i,t)+offset*bank;
  }
 }
 function slope(x,z,out){height(x,z,out);return out;}
 return {height,slope,section};
}
