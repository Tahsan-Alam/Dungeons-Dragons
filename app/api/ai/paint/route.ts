import {env} from 'cloudflare:workers';
import {body,handle,throttle} from '../../../../server/http';
import {RoomError} from '../../../../server/rooms';
import {aiAccessState,aiFeatureEnabled,accessConfigured} from '../../../../server/ai-access';
import {aiCaps} from '../../../../server/ai-config';
import {BudgetLedger,D1Ledger} from '../../../../server/ai-ledger';
import {D1RateLimiter} from '../../../../server/rate-limit';
import {D1ImageStore,IMAGES_PER_PAINT,PAINT_DESCRIPTION_MAX,imagesConfigured,imagesPerPlayerDay,paintPicture,parsePaintRequest} from '../../../../server/ai-image';

/** Paint a hero or a Game Master. The image is stored and returned by id. */
export async function POST(request:Request){
 return handle(async()=>{
  const data=await body(request),input=parsePaintRequest(data);
  if(!input)throw new RoomError(`Choose a character and describe them in 3 to ${data.kind==='master'?200:PAINT_DESCRIPTION_MAX} characters.`);
  if(!aiFeatureEnabled(request,'paint'))throw new RoomError('Character painting is switched off on this device. Enable it in AI Features to paint.',403,'AI_PAINT_DISABLED');
  await throttle(request,'creator');
  if(!accessConfigured(env)||!imagesConfigured(env))throw new RoomError('Painting is unavailable here. You can still use built-in art.',503,'PAINT_UNAVAILABLE');
  const access=await aiAccessState(request,env);
  if(!access.enabled)throw new RoomError('AI is switched off for this device. Turn it on in settings to paint.',403,'AI_DISABLED');
  // Each player (by connection) gets a few paintings per UTC day, on top of the site-wide ledger caps.
  const paints=Math.floor(imagesPerPlayerDay(env)/IMAGES_PER_PAINT);
  const identity=request.headers.get('cf-connecting-ip')??'local-preview';
  if(paints<1||!await new D1RateLimiter(env.DB!).consume('paint-hero',identity,Date.now(),paints,86_400_000))
   throw new RoomError(`You’ve used today’s character paintings. Use a saved portrait or built-in art, or paint again tomorrow.`,429,'PAINT_DAILY_LIMIT');
  return paintPicture(input,{env,ledger:new BudgetLedger(new D1Ledger(env.DB!),aiCaps(env)),store:new D1ImageStore(env.DB!),signal:request.signal});
 });
}
