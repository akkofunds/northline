let seed=38127;
export const getRouteSeed=()=>seed;
export function setRouteSeed(value){seed=(Number(value)>>>0)||38127;}
export function hash01(index,salt=0){let n=(Math.imul(index|0,374761393)^Math.imul(seed,668265263)^salt)>>>0;n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;}
const span=650;
function knot(i){return i===0?0:(hash01(i,71)-.5)*150;}
export function roadX(s){const i=Math.floor(s/span),t=s/span-i;const smooth=t*t*t*(t*(t*6-15)+10);return knot(i)+(knot(i+1)-knot(i))*smooth;}
export function roadSlope(s){const i=Math.floor(s/span),t=s/span-i;return (knot(i+1)-knot(i))*30*t*t*(t-1)*(t-1)/span;}
export const roadHeading=s=>Math.atan(roadSlope(s));
