import {rigCar,carLampParts,carTrafficParts} from './car-rig.js';

// The Lamborghini Aventador SVJ. aventador.glb is the uploaded model prepared
// for the game: sized to the real car (4,943 mm), front to -z, x to the
// right, standing on y = 0, one mesh per part and material, and the moving
// parts on nodes of their own: Wheel_FL/FR/RL/RR and Caliper_FL/FR/RL/RR at
// their hubs, and the SteeringWheel at its hub (extras.axis: the column's
// direction). The column-mounted paddles, the stalks and the column stay
// with the dashboard, as in the real car.
export const SVJ=Object.freeze({
 // The driver's eyes (left-hand drive), a little ahead of the seat's: the
 // cabin is low, and from here the windscreen shows 14 degrees of road and
 // sky between the roof lining and the instrument hood (11 from the seat).
 eye:Object.freeze([-.375,.95,.12]),
 bonnet:Object.freeze([0,.99,-1.08]),   // the bonnet camera, at the foot of the windscreen
 // The cabin, from the foot of the windscreen to the bulkhead behind the
 // seats, between the door cards and under the roof lining (for the cockpit's light).
 cabinBox:Object.freeze({center:Object.freeze([0,.635,-.315]),half:Object.freeze([.8,.485,.935])}),
 headlamps:Object.freeze([.68,.55,-2.05]),
 steeringRatio:11                        // steering-wheel turns per road-wheel turn (Lamborghini Dynamic Steering)
});
const LAMPS=/^(LightA|RED_GLASS|ORANGE_GLASS)$/;
const RIG=Object.freeze({name:'SVJ',steeringRatio:SVJ.steeringRatio,glass:/^(Window|RED_GLASS|ORANGE_GLASS)$/,paint:/^RED_PAINT$/,plate:/^ManufacturerPlateA$/,window:'Window',tint:'#5d686d'});

// Rigs the loaded model (gltf.scene): see rigCar (car-rig.js).
export const rigAventador=scene=>rigCar(scene,RIG);
// The lamp faces (lit glass and lamp LEDs) in the frame of `frame`, and the
// lamp texture.
export const aventadorLampParts=(root,frame)=>carLampParts(root,frame,LAMPS,'LightA');
// The SVJ for the traffic renderer (other players' SVJs): see carTrafficParts.
export const aventadorTrafficParts=frame=>carTrafficParts(frame,{paint:RIG.paint,plate:RIG.plate,kind:4});
