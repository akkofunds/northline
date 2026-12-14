import * as THREE from 'three';

// Draw once, in sign space. Each texture is shared by every instance.
// Paired albedo and emissive maps let the manual sun settings work too.
function artwork(w,h,draw){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const c=canvas.getContext('2d');
 function rect(color,...p){c.fillStyle=color;c.fillRect(...p);}
 function type(word,color,x,y,size,width=w*.88,font='"Yu Gothic","Hiragino Sans",sans-serif'){
  c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.font='900 '+size+'px '+font;
  c.fillText(word,x,y,width);
 }
 function gradient(a,b,x=0,y=h){
  const g=c.createLinearGradient(0,0,x,y);g.addColorStop(0,a);g.addColorStop(1,b);return g;
 }
 draw(c,rect,type,gradient);
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
 return new THREE.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,roughness:.55});
}

const flags=[
 ['居酒屋','#fc1636','#fffce6'],['カラオケ','#2547ef','#fffcee'],['大衆酒場','#fff9d5','#e41618'],
 ['ラーメン','#ffac11','#331022'],['不動産','#1a267c','#8aefff'],['焼肉','#cb0721','#ffffd0'],
 ['ゲーム','#ef1788','#fff'],['音楽館','#08abc0','#fff'],['寿司','#ffeded','#1e183d'],
 ['漫画喫茶','#6010c6','#fcdeff'],['たこ焼き','#ff5126','#fffee0'],['免税店','#014a98','#fff']
];
const shops=[
 ['夜 光','YAKO  /  SOUND','#ff326d'],['珈琲館','KISSA COFFEE','#efba6c'],['本屋','BOOKS','#46adc3'],
 ['すし市場','SUSHI','#ff503b'],['電気館','ELECTRIC','#2b7bff'],['中華そば','RAMEN','#ffc935'],
 ['コンビニ','24 HOUR','#00d79f'],['ガレージ','MOTOR WORKS','#ebedf5']
];
export function art(models,box,rand){
 const lightmaps=[];
 function model(key,map,range,power){
  models[key]=[box,map,range];lightmaps.push([map,power]);
 }
 flags.forEach(([name,bg,ink],i)=>{
  model('flag'+i,artwork(160,768,(c,r,t,g)=>{
   r('#222338',0,0,160,768);r(g(bg,'#101638',-290,1780),6,6,148,756);
   const len=name.length;
   c.shadowColor=ink;c.shadowBlur=10;
   for(let j=0;j<len;j++)t(name[j],ink,80,65+(j+.5)*555/len,126,128);
   c.shadowBlur=0;r(ink,19,636,122,3);t((1+i%5)+'F',ink,80,696,68);
  }),330,1.22);
 });
 shops.forEach(([name,label,color],i)=>{
  model('shop'+i,artwork(1024,512,(c,r,t,g)=>{
   r('#141825',0,0,1024,512);
   const bg=i%3===0?color:'#172032';
   r(bg,6,6,1012,126);r(color,0,132,1024,8);r('#fff6ec',0,146,1024,4);
   r(color,42,29,66,66);t(name[0],'#121728',75,65,53,62);
   t(name,'#fffcf2',360,72,85,425);t(label,i%3?color:'#fffceb',780,73,40,387);
   if([1,3,5].includes(i)){
    // Timber lattice, paper lanterns and a split noren over the doorway.
    r(g('#321f1d','#6b3a21'),0,158,1024,354);
    for(let j=0;j<14;j++){
     const x=j*72+15;
     r(g('#ffc979','#693820'),x,208,63,236);
     for(let m=0;m<4;m++)r('#321f1c',x+m*18,208,5,236);
    }
    for(const y of [249,309,367,403,429])r('#41231f',0,y,1024,6);
    r('#180e13',358,164,308,348);
    for(let j=0;j<4;j++){
     const x=362+j*76;
     r(i===3?'#961e18':'#232b45',x,165,73,175);
     t(name[j]||'◯','#fff4d3',x+36,266,58,62);
    }
    for(const x of [70,269,754,951]){
     r('#11111a',x-22,157,44,143);
     c.fillStyle=i===3?'#ffc357':'#eb5614';c.beginPath();c.ellipse(x,230,40,59,0,0,7);c.fill();
     for(let y=190;y<273;y+=8)r('#78290d87',x-34,y,68,2);
     t(name[0],'#421c15',x,234,44,59);
    }
    return;
   }
   if(i===7||i===0){
    for(const x of [24,656]){
     r(g('#696577','#151627'),x,180,336,315);
     for(let j=0;j<32;j++)r('#00001a80',x,180+j*10,336,3);
     r(color,x,288,336,9);t(i?'WORKS':'Y A K O','#f4edef',x+168,334,48,268);
    }
    r(g('#222830',color),382,174,254,334);
    r('#18151f',506,174,9,334);r('#d6edf7',471,366,79,6);
    return;
   }
   for(let j=0;j<8;j++){
    const x=j*128+6;
    r(g('#ffdfa4','#282132'),x,171,116,322);
    for(let k=0;k<4;k++){
     r('#2b2529',x,266+k*47,116,8);
     for(let m=0;m<9;m++)r(['#c37a34','#855049','#e7cd9e','#524343'][rand()*4|0],x+13*m,236+k*47,10,rand()*19+10);
    }
    r(g('#97e4ff3a','#092846c7'),x,171,116,336);
    r('#fff2d3',x+10,186,94,7);
    if(j===1||j===6){
     r('#ffecd1',x+5,242,106,128);r(color,x+10,249,96,24);
     t('新作','#311826',x+57,307,37,80);t('SALE',color,x+57,346,25,80);
    }
   }
   r('#181923',0,472,1024,40);
  }),285,.85);
 });
 const boards=[
  ['深 夜','MIDNIGHT','#110b26','#fc2463'],['東京','TOKYO','#022370','#18e6ff'],['熱 狂','SOUND  /  09','#ff381b','#ffbd53'],
  ['空','S O R A','#4228aa','#f487fc'],['光 速','NORTHLINE','#092836','#3beecd'],['新世界','SHINSEKAI','#55071b','#fb202a']
 ];
 boards.forEach(([name,label,base,accent],i)=>{
  model('board'+i,artwork(640,768,(c,r,t,g)=>{
   r(g(base,accent,640,768),0,0,640,768);
   c.save();c.translate(320,306);c.rotate(i*.18);
   for(let j=0;j<12;j++){
    c.beginPath();c.arc(0,0,82+19*j,.1*j,4.8+.1*j);
    c.strokeStyle=j%3?accent:'#fff6ea';c.lineWidth=j%3?10:3;c.stroke();
   }
   c.restore();
   r(base,0,549,640,219);t(name,'#fff',320,308,190,554);
   t(label,'#fff',320,632,83,551,'Impact, sans-serif');
   t('T O K Y O   /   J P N',accent,320,724,28,560);
   for(let j=0;j<768;j+=5)r('#03072b26',0,j,640,1);
  }),580,1.08);
 });
 // Glass, dark steel, residential balconies and pale ceramic office façades.
 for(let i=0;i<8;i++){
  const cols=[6,10,8,4,8,6,12,6][i],rows=[8,13,10,7,12,8,17,10][i];
  model('wall'+i,artwork(768,1024,(c,r,t,g)=>{
   const w=768/cols,h=1024/rows;
   r(g(['#3f5368','#113258','#4b4247','#526077'][i%4],'#151a26'),0,0,768,1024);
   const glass=i%4===1,balcony=i%4===2,size=h*(glass?.95:.71);
   for(let y=0;y<rows;y++){
    const on=rand()<.47;
    for(let x=0;x<cols;x++){
     const a=x*w,b=h*y;
     const lit=rand()<(on?.63:.14);
     const tint=glass?'#aae4ff':i%3?'#ffe4b6':'#e1ebff';
     r('#101521',a+1,b+1,w-2,size+2);
     const color=lit?tint:rand()<.3?'#314559':'#19293d';
     r(color,a+5,b+3,w-9,size-6);
     r(lit?'#fff5e1':'#54677a',a+7,b+5,w-14,2);
     r('#12132856',a+4,b+size*.36,w-8,size*.58);
     if(lit){
      r('#131b325e',a+6,b+3,w*.12,size*.84);
      if(rand()<.46)for(let l=0;l<size*.53;l+=4)r('#0a203d6c',a+4,b+6+l,w-9,2);
      r('#13182b',a+w*.62,b+size*.54,w*.26,size*.44);
     }
     r('#1f2b3a',a+w*.48,b,3,size);
     r('#8b97ab55',a+w-2,b,2,h);
     if(balcony){r('#1f222d',a,b+size-15,w,3);r('#65636a',a,b+size-9,w,11);}
    }
    r('#081324',0,y*h+size+4,768,3);
   }
  }),920,.75);
 }
 model('gate',artwork(1024,178,(c,r,t)=>{
  r('#990c1b',0,0,1024,178);r('#de2627',5,5,1014,168);
  r('#180d24',14,18,996,142);
  for(let x=30;x<1024;x+=32)for(const y of [9,169])r('#ffd8a6',x,y-3,9,6);
  t('歌 舞 伎 町 一 番 街','#fff0d0',512,96,106);
 }),460,1.45);
 model('guide',artwork(768,288,(c,r,t)=>{
  r('#0d469a',0,0,768,288);c.strokeStyle='white';c.lineWidth=5;c.strokeRect(9,9,750,270);
  t('↑   新 宿','#fff',384,61,63);t('Shinjuku','#fff',401,117,33);
  t('←  原宿　　 六本木  →','#fff',384,187,54);
  t('Harajuku                Roppongi','#fff',384,237,32);
 }),260,.88);
 return lamps=>{for(const [map,power] of lightmaps)map.emissiveIntensity=power*(.11+.89*lamps);};
}
