import {env} from 'cloudflare:workers';
import {body,handle,throttle} from '../../../../server/http.ts';
import {accessConfigured,aiAccessState,aiFeatureCookie,aiFeatureEnabled,paidAvailable,passwordRequired,teamAIAvailable,unlockAI,lockAI,setAIEnabled,type AIFeature} from '../../../../server/ai-access.ts';
import {RoomError} from '../../../../server/rooms.ts';
import {aiCaps} from '../../../../server/ai-config.ts';
import {imagesConfigured,imagesPerPlayerDay,worldImagesPerPlayerDay} from '../../../../server/ai-image.ts';
export const dynamic='force-dynamic';
function status(request:Request,state:{remembered:boolean;enabled:boolean},change?:{feature:AIFeature;enabled:boolean}){
 const voiceEnabled=change?.feature==='voice'?change.enabled:aiFeatureEnabled(request,'voice');
 const paintEnabled=change?.feature==='paint'?change.enabled:aiFeatureEnabled(request,'paint');
 const worldArtEnabled=change?.feature==='world'?change.enabled:aiFeatureEnabled(request,'world');
 const unlocked=paidAvailable(env)&&state.enabled;
 return {available:teamAIAvailable(env),passwordRequired:passwordRequired(env),...state,unlocked,voiceEnabled,paintEnabled,worldArtEnabled,
  audioAvailable:unlocked&&env.AI_ENABLE_AUDIO==='I_ACCEPT_PAID_AUDIO'&&voiceEnabled,
  imagesAvailable:accessConfigured(env)&&imagesConfigured(env)&&state.enabled&&paintEnabled,
  imagesPerDay:imagesPerPlayerDay(env),
  // Paid world art: the owner configured painting, AI is on for this device, and the player switched World art on.
  worldArtAvailable:accessConfigured(env)&&imagesConfigured(env)&&state.enabled&&worldArtEnabled,worldImagesPerDay:worldImagesPerPlayerDay(env),
  limits:aiCaps(env)};
}
export async function GET(request:Request){return handle(async()=>{await throttle(request,'read');return status(request,await aiAccessState(request,env));});}
export async function POST(request:Request){
 let setCookie:string|undefined;
 const response=await handle(async()=>{
  const input=await body(request);
  if(input.action==='feature'){
   const {feature,enabled}=input;
   if((feature!=='voice'&&feature!=='paint'&&feature!=='world')||typeof enabled!=='boolean')throw new RoomError('Choose a feature and whether to enable it.');
   await throttle(request,'command');
   const state=await aiAccessState(request,env);
   setCookie=aiFeatureCookie(request,feature,enabled);
   return status(request,state,{feature,enabled});
  }
  if(input.action==='forget'){await throttle(request,'command');if(!passwordRequired(env))throw new RoomError('No password is saved. Choose Disable AI to turn it off.');setCookie=await lockAI(request,env);return status(request,{remembered:false,enabled:false});}
  if(input.action==='enable'||input.action==='disable'){await throttle(request,'command');setCookie=await setAIEnabled(request,env,input.action==='enable');return status(request,setCookie?{remembered:true,enabled:input.action==='enable'}:await aiAccessState(request,env));}
  if(input.action!=='unlock')throw new RoomError('Choose an AI access action.');
  await throttle(request,'unlock');
  setCookie=await unlockAI(request,env,input.password);return status(request,{remembered:true,enabled:true});
 });
 if(setCookie)response.headers.set('Set-Cookie',setCookie);
 return response;
}
