export type Allowance={used:number;held:number;limit:number};
export type AIUsage={
 asOf:number;available?:boolean;
 openai:Allowance;fal:Allowance;
 shared:{day:Allowance;month:Allowance};
};
type UsageResult=AIUsage|'cookies'|'locked'|'unavailable';
const amount=(n:unknown)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const bucket=(v:Allowance|undefined)=>!!v&&amount(v.held)&&amount(v.used)&&amount(v.limit)&&amount(v.held+v.used);

export async function readAIUsage(signal:AbortSignal,request=fetch):Promise<UsageResult>{
 try{
  const options={cache:'no-store' as const,signal:AbortSignal.any([signal,AbortSignal.timeout(6000)])};
  for(let attempt=0;attempt<2;attempt++){
   const response=await request('/api/ai/usage',options);
   if(!response.ok)return 'unavailable';
   const data=await response.json() as AIUsage&{needsCookie?:boolean;locked?:boolean};
   if(data?.locked===true)return 'locked';
   // First visit sets the same guest cookie as the access route. A second
   // missing cookie means the browser cannot retain a private allowance.
   if(data?.needsCookie===true)continue;
   if(!amount(data?.asOf)||!bucket(data.openai)||!bucket(data.fal)||!bucket(data.shared?.day)||!bucket(data.shared?.month))return 'unavailable';
   return data;
  }
  return 'cookies';
 }catch{return 'unavailable';}
}

/** Never round a tiny request down to zero or show a full meter early. */
export function usageDollars(micro:number){
 if(micro>0&&micro<10_000)return '<$0.01';
 return '$'+(Math.floor(micro/10_000)/100).toFixed(2);
}
export const remaining=(bucket:Allowance)=>Math.max(0,bucket.limit-bucket.used-bucket.held);
