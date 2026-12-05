import * as THREE from './assets/three.module.js';
import {roadPoint} from './route.js';
// Closed Jersey-barrier section. Every span includes end caps, so merge noses
// cannot reveal the hollow/open triangle left by independent wall ribbons.
export function barrierGeometry(center,begin,end){
 const profile=[[-.35,0],[-.35,.18],[-.14,.65],[-.14,.9],[.14,.9],[.14,.65],[.35,.18],[.35,0]],positions=[],uv=[],indices=[],steps=Math.max(1,Math.ceil((end-begin)/2)),n=profile.length;
 for(let i=0;i<=steps;i++){const s=begin+(end-begin)*i/steps;for(const [dx,y] of profile){const p=roadPoint(s,center(s)+dx);positions.push(p.x,y,p.z);uv.push(s*.15,y);}}
 for(let i=0;i<steps;i++)for(let j=0;j<n;j++){const a=i*n+j,b=i*n+(j+1)%n,c=a+n,d=b+n;indices.push(a,b,c,b,d,c);}
 for(let j=1;j<n-1;j++){indices.push(0,j+1,j);const base=steps*n;indices.push(base,base+j,base+j+1);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();return g;
}
