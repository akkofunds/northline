// Each car keeps its own garage in this browser. The paint and plate also
// travel to other drivers. The finish and P1 interior are local.
export const FACTORY_PAINT='#073e3d';
export const PAINTS=Object.freeze([
 ['#073e3d','Factory teal'],['#e8e8e3','Pearl white'],['#0c0d0f','Gloss black'],['#8e9396','Cement grey'],
 ['#4b5056','Gunmetal'],['#c3c9cc','Liquid silver'],['#a8121a','Torch red'],['#f2b705','Signal yellow'],
 ['#ff6a13','Sunset orange'],['#1747b8','Electric blue'],['#3c2a6e','Royal violet'],['#2f6b3a','Racing green']
]);
export const P1_INTERIORS=Object.freeze([
 ['#202124','Graphite'],['#d9c9ac','Ivory'],['#93451c','Saddle'],['#a8121a','Carmine'],['#ff6a13','McLaren orange'],['#0a5097','MSO blue']
]);
// Finishes: metallic is the model's own paint; gloss is solid colour under
// clear coat; matte is satin, with a soft sheen.
export const FINISHES=Object.freeze({
 metallic:Object.freeze({label:'Metallic',roughness:.2,metalness:.665,coat:.81,topRoughness:.14}),
 gloss:Object.freeze({label:'Gloss',roughness:.1,metalness:.08,coat:1,topRoughness:.065}),
 matte:Object.freeze({label:'Matte',roughness:.58,metalness:.25,coat:.14,topRoughness:.54})
});
export const PLATE_STYLES=Object.freeze({
 white:Object.freeze({label:'White',ground:'#f1f1ec',ink:'#17191c',edge:'#2b2e33',header:'#5d6168'}),
 black:Object.freeze({label:'Black',ground:'#101113',ink:'#f2f2ee',edge:'#62666d',header:'#9a9ea5'})
});
export const PLATE_LENGTH=8;
export const DEFAULT_GARAGE=Object.freeze({paint:FACTORY_PAINT,finish:'metallic',plate:'NORTH 4',plateStyle:'white'});
// Each car's own garage starts from its factory paint: the M4 in its teal,
// the SVJ in red gloss (Rosso Mars is a solid red), the P1 in McLaren orange.
export const GARAGE_DEFAULTS=Object.freeze({
 bmw:DEFAULT_GARAGE,
 aventador:Object.freeze({...DEFAULT_GARAGE,paint:'#a8121a',finish:'gloss'}),
 p1:Object.freeze({...DEFAULT_GARAGE,paint:'#ff6a13',finish:'gloss',interior:'#202124'})
});
const defaultsOf=car=>GARAGE_DEFAULTS[car]||DEFAULT_GARAGE;
const KEY='northline-garage',keyOf=car=>car&&car!=='bmw'&&Object.hasOwn(GARAGE_DEFAULTS,car)?KEY+'-'+car:KEY;

// '#rrggbb' (any case, with or without '#') or null.
export function cleanPaint(value){const m=/^#?([0-9a-f]{6})$/i.exec(String(value??'').trim());return m?'#'+m[1].toLowerCase():null;}
// Plate text: capitals, digits, spaces and dashes, single spaces, at most eight characters.
export function cleanPlate(value){return String(value??'').toUpperCase().replace(/[^A-Z0-9 -]/g,'').replace(/\s+/g,' ').trimStart().slice(0,PLATE_LENGTH);}
// A driver's plate as other drivers see it (it travels with their car): the
// text (null when blank, so they get a made-up plate) and its style.
export const cleanSharedPlate=value=>typeof value==='string'&&cleanPlate(value).trim()||null;
export const cleanPlateStyle=value=>typeof value==='string'&&Object.hasOwn(PLATE_STYLES,value)?value:'white';
export function cleanGarage(g={},defaults=DEFAULT_GARAGE){
 g=g&&typeof g==='object'?g:{};
 return {paint:cleanPaint(g.paint)||defaults.paint,finish:Object.hasOwn(FINISHES,g.finish)?g.finish:defaults.finish,
  ...(defaults.interior?{interior:cleanPaint(g.interior)||defaults.interior}:{}),
  plate:typeof g.plate==='string'?cleanPlate(g.plate).trim():defaults.plate,plateStyle:Object.hasOwn(PLATE_STYLES,g.plateStyle)?g.plateStyle:defaults.plateStyle};
}
// car: whose garage. A car's first garage keeps the plates already on the M4.
export function loadGarage(storage=globalThis.localStorage,car='bmw'){
 const defaults=defaultsOf(car);
 try{const raw=storage?.getItem(keyOf(car));if(raw)return cleanGarage(JSON.parse(raw),defaults);
  if(keyOf(car)!==KEY){const m4=loadGarage(storage);return cleanGarage({plate:m4.plate,plateStyle:m4.plateStyle},defaults);}
  return cleanGarage({},defaults);}
 catch{return cleanGarage({},defaults);}
}
export function saveGarage(garage,storage=globalThis.localStorage,car='bmw'){const g=cleanGarage(garage,defaultsOf(car));try{storage?.setItem(keyOf(car),JSON.stringify(g));}catch{}return g;}
export const paintName=(hex,palette=PAINTS)=>palette.find(([h])=>h===cleanPaint(hex))?.[1]||'Custom';

// Draws a plate into the rectangle (x, y, w, h) of a 2D canvas context: a
// rounded plate with a stamped border, NORTHLINE across the top of the tall
// (rear) plate and the text as large as fits. The narrow front plate has no
// header.
export function drawPlate(ctx,{x=0,y=0,w,h,text,style='white',font='Barlow, system-ui, sans-serif'}){
 const s=PLATE_STYLES[style]||PLATE_STYLES.white,tall=w/h<3,r=Math.min(w,h)*.1,line=Math.max(1,h*(tall?.035:.05)),inset=line*1.6;
 const rounded=(x0,y0,w0,h0,r0)=>{ctx.beginPath();ctx.moveTo(x0+r0,y0);ctx.arcTo(x0+w0,y0,x0+w0,y0+h0,r0);ctx.arcTo(x0+w0,y0+h0,x0,y0+h0,r0);ctx.arcTo(x0,y0+h0,x0,y0,r0);ctx.arcTo(x0,y0,x0+w0,y0,r0);ctx.closePath();};
 ctx.save();ctx.fillStyle=s.ground;ctx.fillRect(x,y,w,h);
 rounded(x+inset,y+inset,w-2*inset,h-2*inset,r);ctx.lineWidth=line;ctx.strokeStyle=s.edge;ctx.stroke();
 ctx.textAlign='center';ctx.textBaseline='middle';
 if(tall){ctx.fillStyle=s.header;ctx.font=`600 ${Math.round(h*.13)}px ${font}`;ctx.fillText('N O R T H L I N E',x+w/2,y+h*.2);}
 const label=cleanPlate(text).trim();
 if(label){let size=h*(tall?.5:.62);ctx.font=`600 ${Math.round(size)}px ${font}`;const room=w-6*inset;const width=ctx.measureText(label).width;
  if(width>room){size*=room/width;ctx.font=`600 ${Math.round(size)}px ${font}`;}
  ctx.fillStyle=s.ink;ctx.fillText(label,x+w/2,y+h*(tall?.6:.53));}
 ctx.restore();
}

// Applies a garage to a car: the body paint's colour and finish, and the
// plates. paints: the body paint materials. plates: [{material, size, uv}]:
// a canvas of size [w, h] is drawn for each and covers the band uv
// [u0, v0, u1, v1] of the material's texture coordinates (top-left origin,
// as glTF has them), which is where that plate's face sits. Plates are
// matte, with a faint glow from their lamp so they read at night.
// makeCanvas(w, h) returns a canvas, makeTexture(canvas, plate) a texture
// for it. Returns apply(garage, redraw), which returns the cleaned garage.
// The plates are drawn again only when their text or style changes (a paint
// change, say while dragging the colour picker, leaves them alone), or with
// redraw (once the plate font has loaded).
export function garageRig({paints,interior=[],plates,makeCanvas,makeTexture,defaults=DEFAULT_GARAGE}){
 const boards=plates.map(p=>{const [w,h]=p.size,canvas=makeCanvas(w,h),texture=makeTexture(canvas,p),[u0,v0,u1,v1]=p.uv;
  // Texture coordinate (u, v) reads the canvas at ((u-u0)/(u1-u0), (v-v0)/(v1-v0)).
  texture.repeat?.set(1/(u1-u0),1/(v1-v0));texture.offset?.set(-u0/(u1-u0),-v0/(v1-v0));
  return {...p,canvas,texture};});
 let drawn=null;
 return (garage,redraw=false)=>{
  const g=cleanGarage(garage,defaults),finish=FINISHES[g.finish],plate=g.plate+'\n'+g.plateStyle;
  for(const m of paints){m.color.set(g.paint);m.roughness=finish.roughness;m.metalness=finish.metalness;}
  for(const m of interior)m.color.set(g.interior);
  if(plate===drawn&&!redraw)return g;drawn=plate;
  for(const b of boards){
   const ctx=b.canvas.getContext('2d');drawPlate(ctx,{w:b.canvas.width,h:b.canvas.height,text:g.plate,style:g.plateStyle});b.texture.needsUpdate=true;
   const m=b.material;if(m.map!==b.texture){m.map=b.texture;m.emissiveMap=b.texture;m.emissive?.set('#ffffff');m.emissiveIntensity=.12;m.roughness=.5;m.metalness=0;m.needsUpdate=true;}
  }
  return g;
 };
}
