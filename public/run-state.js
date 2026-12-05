export class RunState {
  constructor(){this.reset();}
  reset(){this.contacts=new Set();this.cooldown=0;}
  step(dt,contacts){
    this.cooldown=Math.max(0,this.cooldown-dt);
    const fresh=contacts.some(c=>!this.contacts.has(c.id)&&c.impact>2);
    this.contacts=new Set(contacts.map(c=>c.id));
    if(!fresh||this.cooldown>0)return false;
    this.cooldown=.8;
    return true;
  }
}
