import {body,bearer,handle,playerService,throttle} from '../../../../../server/http';
export async function POST(request:Request,{params}:{params:Promise<{code:string}>}){
 return handle(async()=>{const token=bearer(request);await throttle(request,'command',token);const input=await body(request,'world');return (await playerService(request)).assist((await params).code,token,{version:input.version,text:input.text,audio:input.audio,guidance:input.guidance,idea:input.idea},request.signal);});
}
