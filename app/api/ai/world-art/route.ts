import {env} from 'cloudflare:workers';
import {body,handle,throttle} from '../../../../server/http';
import {RoomError} from '../../../../server/rooms';
import {aiAccessState,aiFeatureEnabled,accessConfigured} from '../../../../server/ai-access';
import {payerKey,requestLedger} from '../../../../server/player-budget.ts';
import {D1RateLimiter} from '../../../../server/rate-limit';
import {D1ImageStore,imageProvider,worldImagesPerPlayerDay} from '../../../../server/ai-image';
import {D1AssetLibrary,parseWorldArtRequest,prepareWorldArt,rejectWorldAsset} from '../../../../server/world-art';

/** World art for an approved world: chosen from the library and curated art, and painted only when the player
    switched on World art, AI is on for this device, and the owner configured painting (server/world-art.ts). */
export async function POST(request:Request){
 return handle(async()=>{
  const input=await body(request,'setup');
  const library=new D1AssetLibrary(env.DB!);
  if(input.action==='reject'){await throttle(request,'command');return rejectWorldAsset(input.id,library);}
  if(input.action!=='prepare')throw new RoomError('Choose prepare or reject.');
  const parsed=parseWorldArtRequest(input);
  if(!parsed)throw new RoomError('Send an approved world, the Game Master’s personality and a request id.');
  await throttle(request,'creator');
  // Painting needs every switch on; otherwise the same request only selects, which costs nothing.
  const provider=imageProvider(env);
  let generate=false;
  if(parsed.generate&&aiFeatureEnabled(request,'world')&&accessConfigured(env)&&provider)generate=(await aiAccessState(request,env)).enabled;
  const limiter=new D1RateLimiter(env.DB!),perDay=worldImagesPerPlayerDay(env);
  return prepareWorldArt({...parsed,generate},{
   env,ledger:await requestLedger(request,env,provider),store:new D1ImageStore(env.DB!),library,signal:request.signal,
   allow:async()=>perDay===null||!!provider&&perDay>0&&await limiter.consume('paint-world',await payerKey(request,provider),Date.now(),perDay,86_400_000),
  });
 });
}
