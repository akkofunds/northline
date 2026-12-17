// Race coins stay in the same browser as paint, plates and car choice.
// The room awards a fixed prize. No Hesi scores never enter this ledger.
export const PRICES=Object.freeze({bmw:0,aventador:4500,p1:6500});
export const prizeFor=place=>2*300+400+(place===1?250:place===2?100:0);
export const walletKey='northline-race-coins-v1';
export const token=()=>Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(16).padStart(8,'0')).join('');
export function browserStore(){
 try{return globalThis.localStorage;}catch{return null;}
}
export function readWallet(storage=browserStore()){
 let data;
 try{data=JSON.parse(storage?.getItem(walletKey)||'null');}catch{}
 const valid=Number.isSafeInteger(data?.coins)&&data.coins>=0;
 return {
  coins:valid?data.coins:0,
  owned:Object.keys(PRICES).filter(id=>!PRICES[id]||valid&&Array.isArray(data.owned)&&data.owned.includes(id)),
  paid:valid&&Array.isArray(data.paid)?data.paid.filter(id=>typeof id==='string'):[]
 };
}
export function mayDrive(id,wallet){
 return Object.hasOwn(PRICES,id)&&(!PRICES[id]||wallet?.owned?.includes(id)===true);
}
export class Wallet{
 constructor(storage=browserStore()){
  this.storage=storage;
  this.balance=readWallet(storage);
  this.profile=token();
  try{
   const key='northline-racer';
   this.profile=storage.getItem(key)||this.profile;
   storage.setItem(key,this.profile);
   storage.removeItem('northline-admin');
  }catch{this.temporary=true;}
 }
 refresh(){
  if(!this.temporary)this.balance=readWallet(this.storage);
  return this.balance;
 }
 save(){
  if(!this.temporary)try{this.storage.setItem(walletKey,JSON.stringify(this.balance));}catch{this.temporary=true;}
 }
 buy(id){
  const wallet=this.refresh();
  if(!Object.hasOwn(PRICES,id)||mayDrive(id,wallet)||wallet.coins<PRICES[id])return false;
  wallet.coins-=PRICES[id];wallet.owned.push(id);this.save();return true;
 }
 collect(mode,heat,driverId){
  if(mode!=='gp'||!heat?.event||heat.rows.length<2)return 0;
  const index=heat.rows.findIndex(r=>r.id===driverId),driver=heat.rows[index];
  if(!driver?.finish||driver.retired||!driver.split||driver.prize!==prizeFor(index+1))return 0;
  const wallet=this.refresh();
  if(wallet.paid.includes(heat.event))return 0;
  wallet.paid.push(heat.event);wallet.coins+=driver.prize;this.save();
  return driver.prize;
 }
}
