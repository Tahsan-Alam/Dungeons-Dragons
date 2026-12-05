import {env} from 'cloudflare:workers';
import {body,bearer,handle,json,service,throttle} from '../../../../server/http.ts';
import {aiAccessState} from '../../../../server/ai-access.ts';
import {aiCaps} from '../../../../server/ai-config.ts';
import {BudgetLedger,D1Ledger,MemoryLedger} from '../../../../server/ai-ledger.ts';
import {falAudioAvailable} from '../../../../server/fal-audio.ts';
import {SfxService} from '../../../../server/sfx-service.ts';
import {D1SfxStore,MemorySfxStore,R2SfxMedia} from '../../../../server/sfx-store.ts';
import {parseSoundRecipe,recipeForGame} from '../../../../game/sound-pack.ts';
import {playerBoard} from '../../../../game/travel.ts';
import {voiceOf} from '../../../ui/sound/game-sounds.ts';
import {RoomError} from '../../../../server/rooms.ts';

export const dynamic='force-dynamic';
export async function GET(){
 return json({available:env.FAL_MODE!=='mmaudio'||!!(env.DB&&env.SFX_BUCKET&&falAudioAvailable(env)),fixture:env.FAL_MODE!=='mmaudio'});
}
export async function POST(request:Request){
 return handle(async()=>{
  const input=await body(request);
  if(typeof input.generate!=='boolean')throw new RoomError('Choose whether to prepare new sounds.');
  if(env.DB&&env.FAL_MODE==='mmaudio')await throttle(request,'creator');
  let scope:string,recipe;
  if(input.room!==undefined){
   const token=bearer(request),context=await service().soundContext(input.room,token);
   if(!context.room.game)throw new RoomError('The adventure has not started.');
   const game=playerBoard(context.room.game,context.playerId);
   if(input.generate&&context.playerId!==context.room.hostId)throw new RoomError('Only the host prepares new sounds.',403,'HOST_ONLY');
   scope='room-'+context.room.code;
   recipe=recipeForGame(game,game.actors.filter(a=>a.enemy).map(voiceOf));
  }else{
   if(typeof input.adventure!=='string'||!/^[0-9a-f-]{36}$/i.test(input.adventure))throw new RoomError('Use the saved adventure identifier.');
   scope='solo-'+input.adventure;
   recipe=parseSoundRecipe(input.recipe);
   if(!recipe)throw new RoomError('Check the chapter sound context.');
  }
  // Explicit fixture mode never consults a provider, credential or spending ledger.
  if(env.FAL_MODE==='mmaudio'&&input.generate){
   const access=await aiAccessState(request,env);
   if(!access.enabled)throw new RoomError('Enable AI access before preparing sounds.',403,'AI_DISABLED');
  }
  const store=env.DB?new D1SfxStore(env.DB):new MemorySfxStore();
  const ledger=new BudgetLedger(env.DB?new D1Ledger(env.DB):new MemoryLedger(),aiCaps(env));
  return new SfxService(store,ledger,env.SFX_BUCKET?new R2SfxMedia(env.SFX_BUCKET):null,env).prepare(scope,recipe,input.generate);
 });
}
