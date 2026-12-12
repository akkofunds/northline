import {centralClock} from './daylight.js';
// Interface glue that needs no game state: the loading screen, transition
// fade, notice pop-in, menu clock and keyboard navigation of the menus.
const $=id=>document.getElementById(id),body=document.body;

// Loading screen mirrors the menu status and lifts once the car can drive.
const start=$('start'),status=$('load-status'),loaderStatus=$('loader-status');
// Once faded out the loader leaves the layout so its animations stop.
const loader=$('loader');loader.addEventListener('transitionend',e=>{if(e.target===loader&&body.classList.contains('ready'))loader.hidden=true;});
function syncLoader(){
 loaderStatus.textContent=status.textContent;
 body.classList.toggle('load-error',/could not|failed|error/i.test(status.textContent));
 if(!start.disabled&&!body.classList.contains('ready')){body.classList.add('ready');start.focus({preventScroll:true});setTimeout(()=>{loader.hidden=true;},900);}
}
new MutationObserver(syncLoader).observe(status,{childList:true,characterData:true,subtree:true});
new MutationObserver(syncLoader).observe(start,{attributes:true,attributeFilter:['disabled']});
syncLoader();
const tips=['Low runs without effects and suits older laptops. MAX is for a fast desktop graphics card.','Pass traffic close — but not too close — above 70 mph to build your combo.','Press T at speed on the Bayshore Line or the Inner Ring for a roll race to a line up the road.','At each end of the Bayshore Line a wide loop turns you round onto the other carriageway.','Keep right into the extra lane under an exit sign to take the ramp to the Inner Ring and back.','Press M to fly the map out over the whole network.','Press C for the cockpit and bonnet views.','Meet friends in the parking area off the Bayshore Line, then roll out onto the expressway.','Stuck against a barrier? B recovers your car.'];
let tip=0;const tipTimer=setInterval(()=>{if(body.classList.contains('ready')){clearInterval(tipTimer);return;}tip=(tip+1)%tips.length;$('loader-tip').textContent=tips[tip];},3600);

// A short fade in from dark whenever driving starts or resumes.
const wipe=$('wipe');let playing=body.classList.contains('playing');
function sweep(){wipe.classList.remove('go');void wipe.offsetWidth;wipe.classList.add('go');}
wipe.addEventListener('animationend',()=>wipe.classList.remove('go'));
new MutationObserver(()=>{const now=body.classList.contains('playing');if(now&&!playing){sweep();blurInside('menu');}playing=now;}).observe(body,{attributes:true,attributeFilter:['class']});
// A hidden menu button must not keep focus while driving: Enter would press it.
function blurInside(id){const el=document.activeElement;if(el&&el!==body&&$(id).contains(el))el.blur();}

// Notices slide in each time their text changes.
const notice=$('notice');
new MutationObserver(()=>{if(!notice.textContent)return;notice.classList.remove('pop');void notice.offsetWidth;notice.classList.add('pop');}).observe(notice,{childList:true,characterData:true,subtree:true});

// Menu clock: the time in Chicago (US Central Time), which the sky follows.
const pad=n=>String(n).padStart(2,'0');
function clock(){const c=centralClock();$('clock-date').textContent=`${c.month}/${pad(c.day)}`;$('clock-day').textContent=c.weekday.toUpperCase();$('clock-time').textContent=`${c.hour%12||12}:${pad(c.minute)} ${c.hour<12?'AM':'PM'} ${c.zone}`;}
clock();setInterval(()=>{if(!body.classList.contains('playing'))clock();},15000);

// Arrow keys move through the big menu lists (main menu and pause).
addEventListener('keydown',e=>{
 if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
 if(e.target.matches?.('input,select,textarea'))return;
 const pause=$('pause-panel'),scope=!pause.hidden?pause:!body.classList.contains('playing')&&body.classList.contains('ready')?$('menu'):null;
 if(!scope)return;
 const items=[...scope.querySelectorAll('.menu-list button:not(:disabled)')];if(!items.length)return;
 let i=items.indexOf(document.activeElement);i=i<0?0:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;items[i].focus();
});
// Focus the first pause item when the pause screen opens.
const pausePanel=$('pause-panel');
new MutationObserver(()=>{body.classList.toggle('paused',!pausePanel.hidden);if(!pausePanel.hidden)$('resume').focus({preventScroll:true});else blurInside('pause-panel');}).observe(pausePanel,{attributes:true,attributeFilter:['hidden']});
