// In the browser the import map turns the bare 'three' into the bundled
// copy; this module hook does the same in Node, for the modules that import
// it that way (BufferGeometryUtils). Register it, then import those modules
// dynamically:
//   register('./three-hooks.mjs', import.meta.url);
//   const {...} = await import('../public/aventador.js');
const three=new URL('../public/assets/three.module.js',import.meta.url).href;
export async function resolve(specifier,context,next){return next(specifier==='three'?three:specifier,context);}
