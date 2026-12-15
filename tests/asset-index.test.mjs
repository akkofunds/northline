import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {assetIndex} from '../asset-index.mjs';

test('only a changed asset gets a new version across builds',t=>{
 const root=mkdtempSync(join(tmpdir(),'northline-index-'));
 t.after(()=>rmSync(root,{recursive:true,force:true}));
 const track=join(root,'assets','track');
 mkdirSync(track,{recursive:true});
 writeFileSync(join(track,'course.bin'),'1234');
 writeFileSync(join(track,'props.glb'),'model');
 writeFileSync(join(root,'assets','bundle.js'),'script');
 const initial=assetIndex(root);
 assert.deepEqual(Object.keys(initial).sort(),['assets/track/course.bin','assets/track/props.glb']);
 const course=initial['assets/track/course.bin'];
 assert.match(course.rev,/^[a-f0-9]{16}$/);
 assert.equal(course.size,4);
 writeFileSync(join(track,'course.bin'),'4321');
 const next=assetIndex(root);
 assert.notEqual(next['assets/track/course.bin'].rev,course.rev);
 assert.deepEqual(next['assets/track/props.glb'],initial['assets/track/props.glb']);
});
