import {env} from 'cloudflare:workers';
import {handle,throttle} from '../../../../server/http.ts';
import {aiAccessState,teamAIAvailable} from '../../../../server/ai-access.ts';
import {aiCaps} from '../../../../server/ai-config.ts';
import {D1Ledger} from '../../../../server/ai-ledger.ts';
import {playerCookie,playerUsage} from '../../../../server/player-budget.ts';

export const dynamic='force-dynamic';

/** Settings only. Keep the ledger read out of frequent availability checks. */
export async function GET(request:Request){
 const cookie=playerCookie(request);
 const response=await handle(async()=>{
  await throttle(request,'read');
  if(!(await aiAccessState(request,env)).remembered)return {locked:true};
  if(cookie)return {needsCookie:true};
  const usage=await playerUsage(request,new D1Ledger(env.DB!),aiCaps(env));
  return {...usage,available:teamAIAvailable(env)};
 });
 if(response.ok&&cookie)response.headers.set('Set-Cookie',cookie);
 return response;
}
