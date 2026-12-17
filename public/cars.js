import {browserStore,mayDrive,readWallet} from './wallet.js';
export const CARS=Object.freeze({
 bmw:Object.freeze({id:'bmw',name:'BMW M4 Competition',short:'M4',make:'BMW',model:'M4',trim:'Widebody Competition',specs:Object.freeze(['RWD','8-SPEED','3.0L TWIN TURBO']),cockpit:'BMW COCKPIT'}),
 aventador:Object.freeze({id:'aventador',name:'Lamborghini Aventador SVJ',short:'SVJ',make:'Lamborghini',model:'SVJ',trim:'Aventador LP 770-4',specs:Object.freeze(['AWD','7-SPEED ISR','6.5L V12']),cockpit:'SVJ COCKPIT'}),
 p1:Object.freeze({id:'p1',name:'McLaren P1',short:'P1',make:'McLaren',model:'P1',trim:'P1 MSO Hybrid',specs:Object.freeze(['RWD','7-SPEED SSG','3.8L V8 HYBRID']),cockpit:'P1 COCKPIT'})
});
export const CAR_IDS=Object.freeze(Object.keys(CARS));
// Fastest any driver may report to others (m/s): SVJ on nitro plus a small margin.
export const TOP_SPEED=108;
// A car id from storage or the network: a known car, or the M4.
export const cleanCarId=id=>typeof id==='string'&&Object.hasOwn(CARS,id)?id:'bmw';

const CAR_KEY='northline-car';
export function loadCar(storage=browserStore(),wallet=readWallet(storage)){
 let id='bmw';try{id=cleanCarId(storage?.getItem(CAR_KEY));}catch{}
 return mayDrive(id,wallet)?id:'bmw';
}
export function saveCar(id,storage=browserStore()){id=cleanCarId(id);try{storage?.setItem(CAR_KEY,id);}catch{}return id;}
