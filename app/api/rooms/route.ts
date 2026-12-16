import { body, handle, service, throttle } from '../../../server/http.ts';
export const dynamic='force-dynamic';
export async function POST(request:Request) {
  return handle(async()=>{const data=await body(request,'setup');await throttle(request,'create');return service().create({draft:data.draft,name:data.name,heroClass:data.heroClass,heroId:data.heroId,options:data.options,requestId:data.requestId});});
}
