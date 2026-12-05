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


export function rampSlope(s){const t=Math.max(0,Math.min(1,wrapDistance(s)/420));return -132*t*(1-t)/420;}

export const EXIT_START=8920,EXIT_END=9220;
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export const hasServiceRoad=s=>{s=wrapDistance(s);return s<420||s>=EXIT_START;};
export function serviceCenter(s){s=wrapDistance(s);return s>=EXIT_START?6+22*smooth((s-EXIT_START)/(EXIT_END-EXIT_START)):rampCenter(s);}
export function serviceRight(s){s=wrapDistance(s);if(s>=9240)return 31+31*smooth((s-9240)/60);if(s<70)return 62;if(s<160){const t=smooth((s-70)/90);return 62*(1-t)+(rampCenter(s)+3)*t;}return serviceCenter(s)+3;}
export const separatedService=s=>hasServiceRoad(s)&&serviceCenter(s)>12.9;
export function rampBounds(s,x){s=wrapDistance(s);if(!hasServiceRoad(s))return {left:-8.7,right:8.7};const left=serviceCenter(s)-3,right=serviceRight(s);if(!separatedService(s))return {left:-8.7,right:Math.max(8.7,right)};return x>(8.7+left)/2?{left,right}:{left:-8.7,right:8.7};}
export function meetSpawn(slot=0){return {distance:9300+(slot%10)*5,x:slot<10?38:48};}
