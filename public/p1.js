import {rigCar,carLampParts,carTrafficParts} from './car-rig.js';
import {PLATE_MOUNTS} from './plates.js';

// The McLaren P1. p1.glb is the uploaded model prepared for the game: sized
// to the real car (4,588 mm), front to -z, x to the right, standing on y = 0,
// one mesh per part and material, and the moving parts on nodes of their
// own: Wheel_FL/FR/RL/RR and Caliper_FL/FR/RL/RR at their hubs, and the
// SteeringWheel (with its paddles, as in the real car) at its hub
// (extras.axis: the column's direction). Its lamp faces are split by what
// they light (vehicle-lamps.js, P1_LAMPS). The model came without number
// plates, so it gets plates of its own (plates.js).
export const P1_MODEL=Object.freeze({
 // The driver's eyes (left-hand drive), over the seat: the glass roof and
 // the deep windscreen give a view from 9 degrees below the horizon to 30
 // above it.
 eye:Object.freeze([-.32,.99,.12]),
 bonnet:Object.freeze([0,.87,-1.28]),    // the bonnet camera, at the foot of the windscreen
 // The cabin, from the foot of the windscreen to the bulkhead behind the
 // seats, between the door cards and under the roof (for the cockpit's light).
 cabinBox:Object.freeze({center:Object.freeze([0,.65,-.4]),half:Object.freeze([.78,.5,.85])}),
 headlamps:Object.freeze([.72,.58,-1.8]),
 steeringRatio:14                        // steering-wheel turns per road-wheel turn
});
const LAMPS=/^(HeadLamp|Eyebrow|TailLamp|StopLamp|ReverseLamp)$/;
const RIG=Object.freeze({name:'P1',steeringRatio:P1_MODEL.steeringRatio,glass:/^(Windows_alpha|Clear_Glass|Taillights|TailLamp|StopLamp|ReverseLamp)$/,paint:/^Carpaint$/,
 plateMounts:PLATE_MOUNTS.p1,window:'Windows_alpha',tint:'#5d686d'});

// Rigs the loaded model (gltf.scene): see rigCar (car-rig.js).
export const rigP1=scene=>rigCar(scene,RIG);
// The lamp faces in the frame of `frame` (every lamp is lit evenly: no
// lamp texture).
export const p1LampParts=(root,frame)=>carLampParts(root,frame,LAMPS,null);
// The P1 for the traffic renderer (other players' P1s): see carTrafficParts.
export const p1TrafficParts=frame=>carTrafficParts(frame,{paint:RIG.paint,kind:5});
