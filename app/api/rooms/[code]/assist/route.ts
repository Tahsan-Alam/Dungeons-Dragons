import {body,bearer,handle,service,throttle} from '../../../../../server/http';
import {env} from 'cloudflare:workers';
import {aiAccessAllowed,aiFeatureEnabled} from '../../../../../server/ai-access.ts';
export async function POST(request:Request,{params}:{params:Promise<{code:string}>}){
 return handle(async()=>{const token=bearer(request);await throttle(request,'command',token);const input=await body(request);return service(await aiAccessAllowed(request,env),aiFeatureEnabled(request,'voice')).assist((await params).code,token,{version:input.version,text:input.text,audio:input.audio,guidance:input.guidance,idea:input.idea},request.signal);});
}
