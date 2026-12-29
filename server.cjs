const http=require('http'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'public');
(async()=>{const {createRooms}=await import('./rooms.mjs');const rooms=createRooms();
const {assetIndex}=await import('./asset-index.mjs');let assets;
const {createRelay}=await import('./relay.mjs');
// Browser-only private codes and an optional local copy of the hosted
// public API. Expire inactive slots even if nobody reopens that room.
const slots=new Map(),relay=createRelay(slots);
setInterval(()=>{for(const [k,v] of slots)if(v.expires<Date.now())slots.delete(k);},15000).unref();
const relayAll=process.env.NORTHLINE_RELAY==='1';
let last=Date.now();const timer=setInterval(()=>{const now=Date.now();rooms.step(Math.min(.1,(now-last)/1000));last=now;},50);timer.unref();
const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/asset-index.json')return json(res,200,assets??=assetIndex(root));
 if(url.pathname.startsWith('/api/')){
 if(req.method==='GET'&&url.pathname==='/api/rooms'){
  const mode=url.searchParams.get('mode')||'hesi';
  const result=relayAll?await relay('rooms',{mode}):rooms.list(mode).map(room=>({...room,privateCodes:true}));
  return json(res,result.status||200,result);
 }
 if(req.method!=='POST')return json(res,405,{error:'Method not allowed'});
 if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return json(res,403,{error:'Origin denied'});
 let body='';for await(const chunk of req){body+=chunk;if(body.length>131072)return json(res,413,{error:'Request too large'});}let data;try{data=JSON.parse(body);}catch{return json(res,400,{error:'Invalid JSON'});}
 let result;
 if((relayAll||data.private===true||String(data.token||'').includes('.'))&&['/api/join','/api/state','/api/leave'].includes(url.pathname)){
   result=await relay(url.pathname.slice(5),data);
  }else if(url.pathname==='/api/join')result=rooms.join(data.room,data.name,data.mode,data.sky);
 else if(url.pathname==='/api/state')result=rooms.state(data.token,data.local||{});
 else if(url.pathname==='/api/leave'){rooms.leave(data.token);result={ok:true};}
 else return json(res,404,{error:'Not found'});
 return json(res,result.status||200,result);
 }
 let file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 fs.readFile(file,(e,b)=>{if(e){res.writeHead(404).end();return;}res.setHeader('Content-Type',({'html':'text/html','js':'text/javascript','css':'text/css','glb':'model/gltf-binary','hdr':'image/vnd.radiance','json':'application/json','webp':'image/webp','png':'image/png','jpg':'image/jpeg','svg':'image/svg+xml','woff2':'font/woff2','txt':'text/plain'})[file.split('.').pop()]||'application/octet-stream');const rev=assets?.[url.pathname.slice(1)]?.rev;res.setHeader('Cache-Control',rev&&url.searchParams.get('v')===rev?'public, max-age=31536000, immutable':'no-cache');res.end(b);});
 }catch{json(res,400,{error:'Invalid request'});}}).listen(Number(process.env.PORT)||4173,process.env.HOST||'127.0.0.1',()=>console.log('http://127.0.0.1:'+(process.env.PORT||4173)));
})();
