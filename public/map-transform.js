import {roadPoint,LOOP_RADIUS} from './route.js';
export function mapProjection(distance,x,heading,expanded=false,size=640){
 const origin=expanded?{x:LOOP_RADIUS,z:0}:roadPoint(distance,x),scale=expanded?.175:1.45;
 // Forward is -Z in road space. Rotate world into the driver's heading frame.
 const angle=expanded?0:distance/LOOP_RADIUS+heading,cs=Math.cos(angle),sn=Math.sin(angle);
 return (s,lateral=0)=>{const p=roadPoint(s,lateral),dx=p.x-origin.x,dz=p.z-origin.z;return [size/2+(dx*cs+dz*sn)*scale,size/2+(-dx*sn+dz*cs)*scale];};
}
