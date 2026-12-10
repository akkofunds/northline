import assert from 'node:assert/strict';
import {formatMiles,routeStatus} from '../public/route-map.js';
import {sOnA,sOnB,PARTS,TUNNEL,BRIDGE,DOUBLE_DECK,TRACK_LENGTH} from '../public/track.js';
assert.equal(formatMiles(1609.344*2.345),'2.3 MI');assert.equal(formatMiles(100),'350 FT');assert.equal(formatMiles(-5),'50 FT');
// Where you are and what comes next, all the way round the loop.
assert.equal(routeStatus(sOnA((TUNNEL.from+TUNNEL.to)/2)).area,'AIRPORT TUNNEL');
assert.equal(routeStatus(sOnA((BRIDGE.from+BRIDGE.to)/2)).area,'BAY BRIDGE');
assert.equal(routeStatus(sOnA((DOUBLE_DECK.from+DOUBLE_DECK.to)/2)).area,'LOWER DECK');
assert.equal(routeStatus(sOnB((DOUBLE_DECK.from+DOUBLE_DECK.to)/2)).area,'UPPER DECK');
assert.equal(routeStatus(PARTS.eastLoop+100).area,'EAST LOOP');assert.equal(routeStatus(PARTS.westLoop+100).area,'WEST LOOP');
for(let s=0;s<TRACK_LENGTH;s+=250){const r=routeStatus(s);assert(r.area.length>2,'named at '+s);assert(/ (MI|FT)$/.test(r.next),'a next landmark at '+s+': '+r.next);}
console.log('PASS route readout: area names and the next landmark round the whole loop');
