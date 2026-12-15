import {getCache} from '@vercel/functions';
import {createRelay} from '../relay.mjs';

export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');
 try{
  const op=req.query.op;
  if(req.method!==(op==='rooms'?'GET':'POST'))return res.status(405).json({error:'Method not allowed'});
  if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host)return res.status(403).json({error:'Origin denied'});
  if(Number(req.headers['content-length'])>131072)return res.status(413).json({error:'Payload too large'});
  const relay=createRelay(getCache({namespace:'northline-rooms'}));
  const result=await relay(op,op==='rooms'?req.query:req.body);
  return res.status(result.status||200).json(result);
 }catch{
  return res.status(503).json({error:'Room service unavailable. Please reconnect.'});
 }
}
