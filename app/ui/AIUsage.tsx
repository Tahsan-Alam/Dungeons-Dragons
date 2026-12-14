'use client';
import {useEffect,useState} from 'react';
import {AI_ACCESS_CHANGE} from './ai-preferences';
import {readAIUsage,remaining,usageDollars as dollars,type Allowance} from './ai-usage';

const detail=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:6});
function UsageMeter({name,bucket}:{name:'OpenAI'|'FAL';bucket:Allowance}){
 const {limit,used,held}=bucket,total=used+held;
 const width=(value:number)=>limit?Math.min(100,100*value/limit)+'%':'0%';
 const description=`${detail.format(used/1_000_000)} used, ${detail.format(held/1_000_000)} pending, ${dollars(limit)} daily limit in this browser`;
 return <div className="usage-meter" data-provider={name.toLowerCase()} data-full={total>=limit}
  role="meter" aria-label={name+' daily usage'} aria-valuemin={0} aria-valuemax={limit/1_000_000}
  aria-valuenow={Math.min(total,limit)/1_000_000} aria-valuetext={description} title={description}>
  <div className="usage-label"><strong>{name}</strong><span>{dollars(total)} / {dollars(limit)}</span></div>
  <div className="usage-track"><span style={{width:width(used)}}/><span style={{width:width(held)}}/></div>
  {held>0?<span className="usage-pending">{dollars(held)} pending</span>:total>=limit?<span className="usage-pending">Daily limit reached</span>:null}
 </div>;
}

export default function AIUsage(){
 const [result,setResult]=useState<Awaited<ReturnType<typeof readAIUsage>>>();
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  let controller:AbortController|undefined,timer:ReturnType<typeof setTimeout>;
  function refresh(){
   controller?.abort();clearTimeout(timer);
   if(document.hidden)return;
   const current=new AbortController();controller=current;
   void readAIUsage(current.signal).then(next=>{
    if(current.signal.aborted)return;
    setResult(next);
    if(typeof next==='string')return;
    // Refresh while the dialog is visible, sooner for in-flight work or a
    // UTC rollover. Use the server clock to avoid device timezone skew.
    const untilReset=86_400_000-next.asOf%86_400_000;
    timer=setTimeout(refresh,Math.min(next.openai.held||next.fal.held?5000:30000,untilReset+100));
   });
  }
  const events=[AI_ACCESS_CHANGE,'focus','online'];
  refresh();events.forEach(event=>window.addEventListener(event,refresh));
  document.addEventListener('visibilitychange',refresh);
  return()=>{controller?.abort();clearTimeout(timer);events.forEach(event=>window.removeEventListener(event,refresh));document.removeEventListener('visibilitychange',refresh);};
 },[retry]);
 const data=typeof result==='object'?result:null;
 const day=data?remaining(data.shared.day):0,month=data?remaining(data.shared.month):0;
 return <section className="ai-usage" aria-label="Your daily AI usage">
  <div className="usage-heading"><strong>Your AI usage</strong><span>Resets at midnight UTC</span></div>
  {data?<>
   <UsageMeter name="OpenAI" bucket={data.openai}/>
   <UsageMeter name="FAL" bucket={data.fal}/>
   <span className="ai-usage-shared" data-empty={!day||!month}>
    {data.available===false?'Paid features unavailable here':!month?'Shared monthly limit reached':!day?'Shared daily limit reached':
     `Site balance · ${dollars(day)} left today · ${dollars(month)} this month`}
   </span>
  </>:<div className="usage-message" role="status">
   {result==='locked'?'Unlock Team AI to see usage.':result==='cookies'?'Allow cookies to see your usage.':result==='unavailable'?'Usage unavailable.':'Checking your allowance…'}
   {result==='unavailable'||result==='cookies'?<button className="mk-link" type="button" onClick={()=>{setResult(undefined);setRetry(n=>n+1);}}>Refresh usage</button>:null}
  </div>}
 </section>;
}
