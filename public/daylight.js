// Real time of day over Northline. The city keeps Chicago's sky: the sun and
// moon are placed where they really are over Chicago at this moment, the
// clock reads US Central Time (CST in winter, CDT in summer), and the share
// of office and home windows lit follows the hour there. Pure functions, no
// rendering, so the tests can check them.
export const CHICAGO=Object.freeze({lat:41.8781,lon:-87.6298,zone:'America/Chicago'});
const RAD=Math.PI/180,DEG=180/Math.PI;
const julian=date=>date.getTime()/86400000+2440587.5;

// Sun position (NOAA solar calculator equations, good to a small fraction of a
// degree this century). Elevation includes atmospheric refraction; azimuth is
// measured from north, clockwise (east 90°). Degrees.
export function sunPosition(date,lat=CHICAGO.lat,lon=CHICAGO.lon){
 const T=(julian(date)-2451545)/36525;
 const L0=((280.46646+T*(36000.76983+T*.0003032))%360+360)%360,M=357.52911+T*(35999.05029-.0001537*T),e=.016708634-T*(.000042037+.0000001267*T);
 const C=Math.sin(M*RAD)*(1.914602-T*(.004817+.000014*T))+Math.sin(2*M*RAD)*(.019993-.000101*T)+Math.sin(3*M*RAD)*.000289;
 const omega=125.04-1934.136*T,lambda=L0+C-.00569-.00478*Math.sin(omega*RAD);
 const eps=23+(26+(21.448-T*(46.815+T*(.00059-T*.001813)))/60)/60+.00256*Math.cos(omega*RAD);
 const decl=Math.asin(Math.sin(eps*RAD)*Math.sin(lambda*RAD));
 const y=Math.tan(eps*RAD/2)**2;
 const eot=4*DEG*(y*Math.sin(2*L0*RAD)-2*e*Math.sin(M*RAD)+4*e*y*Math.sin(M*RAD)*Math.cos(2*L0*RAD)-.5*y*y*Math.sin(4*L0*RAD)-1.25*e*e*Math.sin(2*M*RAD));
 const minutes=date.getUTCHours()*60+date.getUTCMinutes()+date.getUTCSeconds()/60+date.getUTCMilliseconds()/60000;
 const solar=((minutes+eot+4*lon)%1440+1440)%1440,hour=solar/4<0?solar/4+180:solar/4-180;
 const phi=lat*RAD,cosZ=Math.max(-1,Math.min(1,Math.sin(phi)*Math.sin(decl)+Math.cos(phi)*Math.cos(decl)*Math.cos(hour*RAD))),zenith=Math.acos(cosZ);
 let elevation=90-zenith*DEG;
 // Refraction lifts the sun near the horizon (about half a degree at sunset).
 const t=Math.tan(elevation*RAD);
 const refraction=elevation>85?0:elevation>5?58.1/t-.07/t**3+.000086/t**5:elevation>-.575?1735+elevation*(-518.2+elevation*(103.4+elevation*(-12.79+elevation*.711))):-20.772/t;
 elevation+=refraction/3600;
 const a=Math.acos(Math.max(-1,Math.min(1,(Math.sin(phi)*Math.cos(zenith)-Math.sin(decl))/(Math.cos(phi)*Math.sin(zenith)||1e-9))))*DEG;
 const azimuth=hour>0?(a+180)%360:(540-a)%360;
 return {elevation,azimuth,declination:decl*DEG};
}

// Moon position and phase (low-precision lunar theory, about a degree).
// illumination: lit share of the disc; phase: 0 new, .5 full; angle: the
// position angle of the lit limb.
const OBLIQUITY=23.4397*RAD;
function sunCoords(d){const M=(357.5291+.98560028*d)*RAD,C=(1.9148*Math.sin(M)+.02*Math.sin(2*M)+.0003*Math.sin(3*M))*RAD,L=M+C+102.9372*RAD+Math.PI;
 return {ra:Math.atan2(Math.sin(L)*Math.cos(OBLIQUITY),Math.cos(L)),dec:Math.asin(Math.sin(L)*Math.sin(OBLIQUITY))};}
function moonCoords(d){const L=(218.316+13.176396*d)*RAD,M=(134.963+13.064993*d)*RAD,F=(93.272+13.22935*d)*RAD,l=L+6.289*RAD*Math.sin(M),b=5.128*RAD*Math.sin(F),dist=385001-20905*Math.cos(M);
 return {ra:Math.atan2(Math.sin(l)*Math.cos(OBLIQUITY)-Math.tan(b)*Math.sin(OBLIQUITY),Math.cos(l)),dec:Math.asin(Math.sin(b)*Math.cos(OBLIQUITY)+Math.cos(b)*Math.sin(OBLIQUITY)*Math.sin(l)),dist};}
export function moonPosition(date,lat=CHICAGO.lat,lon=CHICAGO.lon){
 const d=julian(date)-2451545,m=moonCoords(d),s=sunCoords(d),phi=lat*RAD;
 const H=(280.16+360.9856235*d)*RAD+lon*RAD-m.ra;
 const elevation=Math.asin(Math.sin(phi)*Math.sin(m.dec)+Math.cos(phi)*Math.cos(m.dec)*Math.cos(H))*DEG;
 const azimuth=((Math.atan2(Math.sin(H),Math.cos(H)*Math.sin(phi)-Math.tan(m.dec)*Math.cos(phi))*DEG+180)%360+360)%360;
 const sdist=149598000,elong=Math.acos(Math.max(-1,Math.min(1,Math.sin(s.dec)*Math.sin(m.dec)+Math.cos(s.dec)*Math.cos(m.dec)*Math.cos(s.ra-m.ra))));
 const inc=Math.atan2(sdist*Math.sin(elong),m.dist-sdist*Math.cos(elong));
 const angle=Math.atan2(Math.cos(s.dec)*Math.sin(s.ra-m.ra),Math.sin(s.dec)*Math.cos(m.dec)-Math.cos(s.dec)*Math.sin(m.dec)*Math.cos(s.ra-m.ra));
 return {elevation,azimuth,illumination:(1+Math.cos(inc))/2,phase:.5+.5*inc*Math.sign(angle)/Math.PI,angle};
}

// The time in Chicago: hour (0-24, with minutes as a fraction), weekday and
// the zone's short name, CST or CDT as the date has it.
const FORMAT=(()=>{try{return new Intl.DateTimeFormat('en-US',{timeZone:CHICAGO.zone,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit',weekday:'short',timeZoneName:'short'});}catch{return null;}})();
export function centralClock(date=new Date()){
 const parts={};
 if(FORMAT)for(const p of FORMAT.formatToParts(date))parts[p.type]=p.value;
 else{// No time zone data: the US rule (second Sunday in March to the first Sunday in November).
  const y=date.getUTCFullYear(),sunday=(month,n)=>{const first=new Date(Date.UTC(y,month,1)).getUTCDay();return 1+(7-first)%7+(n-1)*7;};
  const start=Date.UTC(y,2,sunday(2,2),8),end=Date.UTC(y,10,sunday(10,1),7),dst=date.getTime()>=start&&date.getTime()<end,local=new Date(date.getTime()-(dst?5:6)*3600000);
  Object.assign(parts,{year:String(local.getUTCFullYear()),month:String(local.getUTCMonth()+1),day:String(local.getUTCDate()),hour:String(local.getUTCHours()),minute:String(local.getUTCMinutes()).padStart(2,'0'),weekday:['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][local.getUTCDay()],timeZoneName:dst?'CDT':'CST'});}
 const hour=Number(parts.hour)%24,minute=Number(parts.minute);
 return {year:Number(parts.year),month:Number(parts.month),day:Number(parts.day),hour,minute,time:hour+minute/60,weekday:parts.weekday,zone:/CDT|GMT-5|UTC-5/.test(parts.timeZoneName)?'CDT':'CST',
  text:`${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`};
}

// Share of windows lit by the hour in Chicago: offices fill up through the
// morning and empty after six; homes light up in the evening.
const OFFICE=[.13,.11,.1,.1,.11,.15,.26,.46,.72,.86,.88,.88,.86,.88,.88,.86,.8,.68,.54,.44,.36,.29,.22,.17];
const HOME=[.3,.2,.13,.1,.1,.14,.3,.42,.34,.24,.2,.2,.22,.22,.22,.25,.33,.5,.66,.74,.76,.72,.6,.44];
const curve=(table,hour)=>{const h=((hour%24)+24)%24,i=Math.floor(h),f=h-i,a=table[i],b=table[(i+1)%24];return a+(b-a)*f*f*(3-2*f);};
export function windowShare(hour,weekday='Wed'){
 const weekend=weekday==='Sat'||weekday==='Sun';
 let office=curve(OFFICE,hour);if(weekend)office=Math.min(office,.13+.25*(office-.13));
 return {office,home:curve(HOME,hour)*(weekend?1.08:1)};
}

// Fixed skies for the time-of-day setting; 'live' follows the real clock.
export const TIME_MODES=Object.freeze(['live','day','sunset','night']);
const FIXED={
 day:{sun:{elevation:31.5,azimuth:161},moon:{elevation:-30,azimuth:40,illumination:.5,phase:.25,angle:0},hour:14.5,weekday:'Wed'},
 sunset:{sun:{elevation:2.2,azimuth:241},moon:{elevation:24,azimuth:118,illumination:.92,phase:.46,angle:0},hour:16.4,weekday:'Fri'},
 night:{sun:{elevation:-48,azimuth:20},moon:{elevation:34,azimuth:332,illumination:.82,phase:.4,angle:0},hour:22.4,weekday:'Fri'}
};
// Everything the renderer needs about the sky at one moment.
export function skyAt(mode='live',date=new Date()){
 const f=FIXED[mode];
 if(f)return {mode,sun:{...f.sun},moon:{...f.moon},clock:centralClock(date),hour:f.hour,windows:windowShare(f.hour,f.weekday)};
 const clock=centralClock(date);
 return {mode:'live',sun:sunPosition(date),moon:moonPosition(date),clock,hour:clock.time,windows:windowShare(clock.time,clock.weekday)};
}

// How the light changes with the sun's elevation (degrees): day (direct
// sun), twilight glow, street lamps on (they switch on around sunset and
// off around sunrise) and stars.
const step=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
export function lightLevels(elevation){
 return {day:step(-3,12,elevation),sun:step(-1.5,4,elevation),lamps:1-step(-4,3.5,elevation),stars:1-step(-13,-5,elevation),twilight:Math.max(0,1-Math.abs(elevation-1)/9)};
}
// A direction in the world (x east, y up, -z north) for elevation/azimuth in degrees.
export function skyDirection(elevation,azimuth,out=[0,0,0]){
 const e=elevation*RAD,a=azimuth*RAD;out[0]=Math.sin(a)*Math.cos(e);out[1]=Math.sin(e);out[2]=-Math.cos(a)*Math.cos(e);return out;
}
