import {bearer, body, handle, service, throttle} from '../../../../../server/http.ts';

export const dynamic='force-dynamic';

export async function POST(request:Request,context:{params:Promise<{code:string}>}){
  return handle(async()=>{
    const {code}=await context.params;
    const input=await body(request);
    const token=input.action==='approve'?bearer(request):undefined;
    await throttle(request,token?'command':input.action==='begin'?'join':'read',token);
    return service().transfer(code,input,token);
  });
}
