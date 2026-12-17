// Several shader patches on one material. Each patch edits the shader
// source in turn (every patch keeps the chunk it anchors on, so they stack),
// and the program cache key lists them, so three.js compiles one program per
// combination. Kept outside the material (clone() would copy the list).
const lists=new WeakMap();
function install(material){
 const list=lists.get(material);
 if(!list||!list.size){delete material.onBeforeCompile;delete material.customProgramCacheKey;material.needsUpdate=true;return material;}
 material.onBeforeCompile=(shader,renderer)=>{for(const fn of list.values())fn(shader,renderer);};
 const key=[...list.keys()].join('|');material.customProgramCacheKey=()=>key;material.needsUpdate=true;return material;
}
export function patch(material,key,fn){let list=lists.get(material);if(!list){list=new Map();lists.set(material,list);}list.set(key,fn);return install(material);}
export function unpatch(material,key){const list=lists.get(material);if(list&&list.delete(key))install(material);return material;}
export const patched=(material,key)=>!!lists.get(material)?.has(key);

// In the HDR render target, values above one in alpha identify illuminated
// surfaces. Additive vehicle lights already accumulate alpha there.
export function bloomSource(m){
 return patch(m,'lit-sign',shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',
   '#include <opaque_fragment>\n gl_FragColor.a=2.0;');
 });
}
