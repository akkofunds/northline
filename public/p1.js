import {rigCar,carLampParts,carTrafficParts} from './car-rig.js';
import {PLATE_MOUNTS} from './plates.js';

// The McLaren P1 MSO. Both scenes in p1.glb keep the raised rear wing.
// They share textures and vertex data, with lighter indices for Traffic.
// The wing hardware and calipers keep their blue accents. Only the
// upholstery and steering wheel trim use the garage's interior colour.
// The garage plate replaces the MSO's blank rear plate.
export const P1_MODEL=Object.freeze({
 // The driver's eyes, centred over the left-hand seat.
 eye:Object.freeze([-.318,.961,.11]),
 bonnet:Object.freeze([0,.87,-1.28]),    // the bonnet camera, at the foot of the windscreen
 // The cabin, from the foot of the windscreen to the bulkhead behind the
 // seats, between the door cards and under the roof (for the cockpit's light).
 cabinBox:Object.freeze({center:Object.freeze([0,.65,-.4]),half:Object.freeze([.78,.5,.85])}),
 headlamps:Object.freeze([.78,.57,-1.75]),
 steeringRatio:14                        // steering-wheel turns per road-wheel turn
});
const LAMPS=/^(HeadLamp|Eyebrow|TailLamp|StopLamp|ReverseLamp)$/;
const RIG=Object.freeze({name:'P1',steeringRatio:P1_MODEL.steeringRatio,glass:/^(Windows_alpha|Clear_Glass)$/,paint:/^Carpaint$/,
 interior:/^CabinTrim$/,plateMounts:PLATE_MOUNTS.p1,window:'Windows_alpha',tint:'#5d686d'});

// Rigs the loaded model (gltf.scene): see rigCar (car-rig.js).
export function rigP1(scene){
 // GLTFLoader makes node names unique across scenes. Use the original
 // names within each scene so the two sets of hubs rig identically.
 for(const part of scene.children)if(part.userData.name)part.name=part.userData.name;
 return rigCar(scene,RIG);
}
// The lamp faces in the frame of `frame` (every lamp is lit evenly: no
// lamp texture).
export const p1LampParts=(root,frame)=>carLampParts(root,frame,LAMPS,null);
// The P1 for the traffic renderer (other players' P1s): see carTrafficParts.
export const p1TrafficParts=frame=>carTrafficParts(frame,{paint:RIG.paint,kind:5});
