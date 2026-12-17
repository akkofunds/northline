import {centralClock} from './daylight.js';
// Interface glue that needs no game state: the loading screen, transition
// fade, notice pop-in, menu clock and keyboard navigation of the menus.
const $=id=>document.getElementById(id),body=document.body;

$('map-name').onclick=()=>$('map-toggle').click();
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
 const items=[...scope.querySelectorAll('.menu-list button:not(:disabled):not([hidden])')];if(!items.length)return;
 let i=items.indexOf(document.activeElement);i=i<0?0:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;items[i].focus();
});
// Focus the first pause item when the pause screen opens.
const pausePanel=$('pause-panel');
new MutationObserver(()=>{body.classList.toggle('paused',!pausePanel.hidden);if(!pausePanel.hidden)$('resume').focus({preventScroll:true});else blurInside('pause-panel');}).observe(pausePanel,{attributes:true,attributeFilter:['hidden']});
