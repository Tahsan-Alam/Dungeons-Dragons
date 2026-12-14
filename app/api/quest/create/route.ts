import {env} from 'cloudflare:workers';
import {D1AssetLibrary} from '../../../../server/world-art-library';
import {catalogHints} from '../../../../server/world-art-hints';
import {chooseWorldTheme} from '../../../../game/world-theme';
import {body,handle,throttle} from '../../../../server/http';
import {RoomError} from '../../../../server/rooms';
import {aiAccessState,paidAvailable} from '../../../../server/ai-access';
import {aiOutputTokens} from '../../../../server/ai-config';
import {requestLedger} from '../../../../server/player-budget.ts';
import {GameAI,type DraftIssue} from '../../../../server/ai-service';
import {gameMasterPolicy} from '../../../../game/game-master';
import {parseCreationRequest,requestedChapterStructures} from '../../../../game/creation';

const draftErrors:Record<DraftIssue,string>={
 unavailable:'The AI storyteller is unavailable. Try again later or choose the built-in storyteller.',
 incomplete:'The storyteller couldn’t finish this proposal. Try a shorter brief or ask for one change.',
 too_large:'This draft is too large for one request. Shorten the brief or ask for a smaller change.',
 allowance:'The player or site allowance is busy or used up. Try later or choose the built-in storyteller.',
 invalid_draft:'The proposal didn’t pass the game’s checks. Try describing one change at a time.',
 in_progress:'The storyteller is still working on that request.',
};

export async function POST(request:Request){
 return handle(async()=>{
  const input=parseCreationRequest(await body(request,'world'));
  if(!input)throw new RoomError('Check your creation details and keep each world message within 1,600 characters.');
  if((input.action==='story'||input.action==='guide'&&input.focus==='story')&&!gameMasterPolicy(input.guideNarrator??input.narrator))throw new RoomError('Choose the Game Master’s personality in quest setup.');
  if(env.DB)await throttle(request,'creator');
  // Choosing AI must never silently substitute a local draft. A browser
  // preference is intent, not proof that its paid session is still unlocked.
  if(input.enabled){
   if(!paidAvailable(env))throw new RoomError('AI is unavailable on this server. Your message is unchanged. Try again later, or turn AI off to use built-in options.',503,'AI_UNAVAILABLE');
   const access=await aiAccessState(request,env);
   if(!access.enabled)throw new RoomError(access.remembered?'AI is switched off for this device. Enable it in AI settings, then send your message again.':'Unlock AI in settings, then send your message again. Your draft is unchanged.',403,access.remembered?'AI_DISABLED':'AI_PASSWORD_REQUIRED');
  }
  const allowed=input.enabled;
  const ai=new GameAI({mode:env.AI_MODE,enabled:allowed?env.AI_ENABLE_PAID:'DISABLED',key:env.OPENAI_API_KEY,outputTokens:aiOutputTokens(env)},await requestLedger(request,env,'openai'));
  const isWorld=input.action==='story'||input.action==='guide'&&input.focus==='story';
  const brief=input.message||input.prompt;
  const theme=ai.live&&isWorld?chooseWorldTheme(brief,undefined,input.story):undefined;
  const hints=ai.live&&isWorld&&env.DB&&brief?await new D1AssetLibrary(env.DB).catalog(theme)
   .then(rows=>catalogHints(brief,rows,theme)).catch(()=>undefined):undefined;
  let message=draftErrors.unavailable;
  const result=await ai.createDraft(input,issue=>{
   message=issue==='invalid_draft'&&requestedChapterStructures(input).length
    ?'The proposed rooms didn’t match your request. Specify a chapter and up to four rooms, including the entrance.'
    :draftErrors[issue];
  },hints);
  if(allowed&&result.source==='fixture'){
   throw new RoomError(message+' Your draft is unchanged.',503,'CREATION_UNAVAILABLE');
  }
  return result;
 });
}
