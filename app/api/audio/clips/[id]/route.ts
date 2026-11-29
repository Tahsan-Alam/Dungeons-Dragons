import {env} from 'cloudflare:workers';
import {R2SfxMedia,D1SfxStore} from '../../../../../server/sfx-store.ts';
import {handle,json,throttle} from '../../../../../server/http.ts';

export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!/^[a-f0-9]{64}$/.test(id)||!env.DB||!env.SFX_BUCKET)return json({error:'Sound not found.'},404);
 let response:Response|undefined;
 const checked=await handle(async()=>{
  await throttle(request,'read');
  const asset=await new D1SfxStore(env.DB!).asset(id);
  const file=asset?.state==='ready'?await new R2SfxMedia(env.SFX_BUCKET!).get(id):null;
  if(!file){response=json({error:'Sound not found.'},404);return;}
  response=new Response(file.bytes,{headers:{'Content-Type':file.contentType,'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'"}});
 });
 return response??checked;
}
