import {env} from 'cloudflare:workers';
import {body,handle,throttle} from '../../../../server/http.ts';
import {aiAccessState} from '../../../../server/ai-access.ts';
import {requestLedger} from '../../../../server/player-budget.ts';
import {FalAudio,falAudioAvailable,falAudioFixture,parseFalAudioInput} from '../../../../server/fal-audio.ts';
import {RoomError} from '../../../../server/rooms.ts';

export const dynamic='force-dynamic';
export async function POST(request:Request){
 return handle(async()=>{
  const input=parseFalAudioInput(await body(request,'world'));
  if(!input)throw new RoomError('Provide a sound prompt, scope, enabled choice and duration from 1 to 30 seconds.',400,'INVALID_SOUND');
  if(env.DB)await throttle(request,'creator');
  if(!input.enabled)return falAudioFixture();
  if(!env.DB||!falAudioAvailable(env))throw new RoomError('Sound generation is switched off or not configured on this server.',503,'FAL_UNAVAILABLE');
  // Independent provider opt-in: no OpenAI key or paid text mode is needed.
  // The existing password policy and browser opt-out still apply.
  const access=await aiAccessState(request,env);
  if(!access.enabled)throw new RoomError(access.remembered?'Enable AI in settings before generating a sound.':'Unlock AI in settings before generating a sound.',403,access.remembered?'AI_DISABLED':'AI_PASSWORD_REQUIRED');
  return new FalAudio(env,await requestLedger(request,env,'fal')).generate(input,request.signal);
 });
}
