let seed=38127;
export const getRouteSeed=()=>seed;
export function setRouteSeed(value){seed=(Number(value)>>>0)||38127;}
export function hash01(index,salt=0){let n=(Math.imul(index|0,374761393)^Math.imul(seed,668265263)^salt)>>>0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;}
export const LOOP_LENGTH=9360;
export const LOOP_RADIUS=LOOP_LENGTH/(Math.PI*2);
export const wrapDistance=s=>((s%LOOP_LENGTH)+LOOP_LENGTH)%LOOP_LENGTH;
export const loopDelta=(a,b)=>wrapDistance(a-b+LOOP_LENGTH/2)-LOOP_LENGTH/2;
const span=520;
function knot(i){i=((i%18)+18)%18;return i===0?0:(hash01(i,71)-.5)*110;}
export function roadX(s){const i=Math.floor(s/span),t=s/span-i;const smooth=t*t*t*(t*(t*6-15)+10);return knot(i)+(knot(i+1)-knot(i))*smooth;}
export function roadSlope(s){const i=Math.floor(s/span),t=s/span-i;return (knot(i+1)-knot(i))*30*t*t*(t-1)*(t-1)/span;}
export const roadHeading=s=>Math.atan(roadSlope(s));

// Closed planar circuit; render in the current ring tangent frame.
export function roadPoint(s,x=0){const angle=s/LOOP_RADIUS,r=LOOP_RADIUS-roadX(s)-x;return {x:LOOP_RADIUS-r*Math.cos(angle),z:-r*Math.sin(angle)};}
export function relativePoint(s,x,origin){const p=roadPoint(s,x),o=roadPoint(origin),a=origin/LOOP_RADIUS,dx=p.x-o.x,dz=p.z-o.z;return {x:dx*Math.cos(a)+dz*Math.sin(a),z:-dx*Math.sin(a)+dz*Math.cos(a)};}
export function rampCenter(s){s=wrapDistance(s);const t=Math.max(0,Math.min(1,s/420));return 6+22*(1-t*t*(3-2*t));}
export function rampBounds(s,x){s=wrapDistance(s);const c=rampCenter(s);return s<330&&x>10?{left:c-2.8,right:c+2.8}:{left:-8.7,right:s<420?Math.max(8.7,c+2.8):8.7};}

export function rampSlope(s){const t=Math.max(0,Math.min(1,wrapDistance(s)/420));return -132*t*(1-t)/420;}
