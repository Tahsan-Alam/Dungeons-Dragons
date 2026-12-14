import {env} from 'cloudflare:workers';
import {body,handle,throttle} from '../../../../server/http';
import {RoomError} from '../../../../server/rooms';
import {aiAccessState,aiFeatureEnabled,accessConfigured} from '../../../../server/ai-access';
import {payerKey,requestLedger} from '../../../../server/player-budget.ts';
import {D1RateLimiter} from '../../../../server/rate-limit';
import {D1ImageStore,IMAGES_PER_PAINT,PAINT_DESCRIPTION_MAX,imageProvider,imagesPerPlayerDay,paintPicture,parsePaintRequest} from '../../../../server/ai-image';

/** Paint a hero or a Game Master. The image is stored and returned by id. */
export async function POST(request:Request){
 return handle(async()=>{
  const data=await body(request),input=parsePaintRequest(data);
  if(!input)throw new RoomError(`Choose a character and describe them in 3 to ${data.kind==='master'?200:PAINT_DESCRIPTION_MAX} characters.`);
  if(!aiFeatureEnabled(request,'paint'))throw new RoomError('Character painting is switched off on this device. Enable it in AI Features to paint.',403,'AI_PAINT_DISABLED');
  await throttle(request,'creator');
  const provider=imageProvider(env);
  if(!accessConfigured(env)||!provider)throw new RoomError('Painting is unavailable here. You can still use built-in art.',503,'PAINT_UNAVAILABLE');
  const access=await aiAccessState(request,env);
  if(!access.enabled)throw new RoomError('AI is switched off for this device. Turn it on in settings to paint.',403,'AI_DISABLED');
  const perDay=imagesPerPlayerDay(env);
  if(perDay!==null&&(perDay<IMAGES_PER_PAINT||!await new D1RateLimiter(env.DB!).consume('paint-hero',
   await payerKey(request,provider),Date.now(),Math.floor(perDay/IMAGES_PER_PAINT),86_400_000)))
   throw new RoomError(`You’ve used today’s character paintings. Use a saved portrait or built-in art, or paint again tomorrow.`,429,'PAINT_DAILY_LIMIT');
  return paintPicture(input,{env,ledger:await requestLedger(request,env,provider),store:new D1ImageStore(env.DB!),signal:request.signal});
 });
}
