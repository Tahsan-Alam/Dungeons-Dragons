import { body, handle, service, throttle } from '../../../../server/http.ts';
export const dynamic='force-dynamic';
export async function POST(request:Request) {
  return handle(async()=>{const data=await body(request,'world');await throttle(request,'join');return service().join({code:data.code,name:data.name,heroClass:data.heroClass,heroId:data.heroId,customHero:data.customHero,requestId:data.requestId});});
}
