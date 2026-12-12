// The garage's cars. Anyone drives the BMW M4; the Lamborghini Aventador SVJ
// and the McLaren P1 are for admins for now: the admin password unlocks them
// in this browser. Other drivers see whichever car you drive.
//
// The password is kept as base64 (ADMIN_PASSWORD), which is an encoding,
// not encryption: anyone who reads this file can decode it, and anyone who
// edits the page in their browser can unlock the cars. It keeps them out
// of casual hands, nothing more. A real lock needs the server to check the
// password and to refuse the cars from players it has not unlocked.
export const CARS=Object.freeze({
 bmw:Object.freeze({id:'bmw',name:'BMW M4 Competition',short:'M4',make:'BMW',model:'M4',trim:'Widebody Competition',specs:Object.freeze(['RWD','8-SPEED','3.0L TWIN TURBO']),cockpit:'BMW COCKPIT',admin:false}),
 aventador:Object.freeze({id:'aventador',name:'Lamborghini Aventador SVJ',short:'SVJ',make:'Lamborghini',model:'SVJ',trim:'Aventador LP 770-4',specs:Object.freeze(['AWD','7-SPEED ISR','6.5L V12']),cockpit:'SVJ COCKPIT',admin:true}),
 p1:Object.freeze({id:'p1',name:'McLaren P1',short:'P1',make:'McLaren',model:'P1',trim:'P1 MSO Hybrid',specs:Object.freeze(['RWD','7-SPEED SSG','3.8L V8 HYBRID']),cockpit:'P1 COCKPIT',admin:true})
});
export const CAR_IDS=Object.freeze(Object.keys(CARS));
// Fastest any driver may report to others (m/s): the SVJ's 351 km/h (the P1's 350), with a little over.
export const TOP_SPEED=100;
// A car id from storage or the network: a known car, or the M4.
export const cleanCarId=id=>typeof id==='string'&&Object.hasOwn(CARS,id)?id:'bmw';

const ADMIN_PASSWORD='QWtrbzEyMzA5OA==';
const ADMIN_KEY='northline-admin',CAR_KEY='northline-car';
const base64=text=>{try{return btoa(String(text??''));}catch{return '';}};// btoa refuses characters past U+00FF
export const checkAdmin=password=>base64(password)===ADMIN_PASSWORD;
// Unlocked in this browser: the password's base64 is kept and checked again on load.
export function isAdmin(storage=globalThis.localStorage){try{return storage?.getItem(ADMIN_KEY)===ADMIN_PASSWORD;}catch{return false;}}
export function unlockAdmin(password,storage=globalThis.localStorage){
 if(!checkAdmin(password))return false;try{storage?.setItem(ADMIN_KEY,base64(password));}catch{}return true;
}
export function lockAdmin(storage=globalThis.localStorage){try{storage?.removeItem(ADMIN_KEY);}catch{}}
// Whether this browser may drive a car.
export const mayDrive=(id,admin)=>Object.hasOwn(CARS,id)&&(!CARS[id].admin||admin);
// The car picked in the garage, if this browser may still drive it.
export function loadCar(storage=globalThis.localStorage,admin=isAdmin(storage)){let id='bmw';try{id=cleanCarId(storage?.getItem(CAR_KEY));}catch{}return mayDrive(id,admin)?id:'bmw';}
export function saveCar(id,storage=globalThis.localStorage){id=cleanCarId(id);try{storage?.setItem(CAR_KEY,id);}catch{}return id;}
