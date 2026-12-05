import {hasServiceRoad,serviceCenter,serviceRight,wrapDistance} from './route.js';
export function roadCorridors(s){
 const d=wrapDistance(s),ranges=[[-30,8.8],[-53,-45]];
 if(hasServiceRoad(d))ranges.push([serviceCenter(d)-3.2,serviceRight(d)+.2]);
 if(d>=540&&d<8820)ranges.push([24,32]);
 return ranges;
}
export function clearRoadFootprint(x,s,width,depth,margin=2){
 for(let d=s-depth/2;d<=s+depth/2+.01;d+=Math.min(1,depth||1))
  for(const [left,right] of roadCorridors(d))if(x+width/2+margin>left&&x-width/2-margin<right)return false;
 return true;
}
export function crossingLayout(s){
 let edge=32;for(let d=s-10;d<=s+10;d++)if(hasServiceRoad(d))edge=Math.max(edge,serviceRight(d));
 const supports=[-38,edge+8],left=-62,right=edge+30;
 return {s,supports,left,right,deckBottom:7.8,deckTop:8.7};
}
