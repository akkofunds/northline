// The first driver chooses the sky for the lifetime of a room. Keep the
// start time with the selection, so a later arrival can seek to the front.
export function roomSky(preference,since){
 const time=['live','day','sunset','night'].includes(preference?.time)?preference.time:'day';
 const modes=['changing','clear','overcast','rain','storm','mist','snow'];
 const weather=modes.includes(preference?.weather)?preference.weather:'changing';
 return {time,weather,since};
}

// Interpolate between snapshots with a monotonic clock. Prefer fast samples
// and slew small errors so a slow packet cannot reverse wind or cable cars.
export class RoomClock{
 constructor(){this.clear();}
 clear(){this.sky=null;this.offset=0;this.best=Infinity;}
 observe(sky,now,sent,received){
  if(!Number.isFinite(now)||now<0||now>8.64e15)return;
  const rtt=Math.max(0,received-sent),offset=now-received+rtt*.5;
  if(sky&&Number.isFinite(sky.since)&&sky.since>=0&&sky.since<=now){
   if(!this.sky||sky.since!==this.sky.since||sky.weather!==this.sky.weather||sky.time!==this.sky.time){
    this.sky=roomSky(sky,sky.since);
    this.best=Infinity;
   }
  }
  if(!this.sky)return;
  if(this.best===Infinity||Math.abs(offset-this.offset)>2000)this.offset=offset;
  else if(rtt<=this.best+60)this.offset+=Math.min(2,Math.max(-2,(offset-this.offset)*.12));
  this.best=Math.min(rtt,this.best+1);
 }
 now(local){return local+this.offset;}
 elapsed(local){return Math.max(0,(this.now(local)-this.sky.since)*.001);}
}
