// Sample the actual drainage and crater rim of Mt Fuji from a 4 x 4
// Terrarium mosaic. Fit its base to the existing fictional circuit bowl.
export function volcanicRelief(pixels){
 const n=1024,pitch=7.18,x0=5480-469*pitch,z0=-606-456*pitch;
 const heights=new Int16Array(n*n);
 const at=(i,j)=>heights[i+n*j];
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=i+j*n;
  const r2=(i-469)**2+(j-456)**2;
  const fade=Math.max(0,Math.min(1,(r2-315**2)/(444**2-315**2)));
  const skirt=fade*fade*(3-2*fade);
  const elevation=(pixels[k*4]*32+pixels[k*4+1]-1300)*.548;
  heights[k]=Math.round(elevation*(1-skirt)-106*skirt);
 }
 const positions=[],faces=[],cells=304;
 for(let b=0;b<=cells;b++){
  for(let a=0;a<=cells;a++){
   const i=13+3*a,j=3*b;
   positions.push(x0+i*pitch,at(i,j),z0+j*pitch);
   if(!a||!b)continue;
   const d=b*(cells+1)+a,c=d-1,t=d-cells-1;
   faces.push(t-1,c,d,t-1,d,t);
  }
 }
 return {positions,faces,survey:{n,x0,z0,pitch,extent:n-1,heights}};
}
