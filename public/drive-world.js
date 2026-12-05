import {createCircuitTraffic} from './circuit-traffic.js';
// Car reset preserves the live simulation; only a different shared world replaces it.
export function selectWorld(current,seed){
 if(current&&(!Number.isInteger(seed)||current.seed===seed))return current;
 if(!Number.isInteger(seed))throw Error('Initial world seed required');
 return {seed,fleet:createCircuitTraffic(seed)};
}
