import {RoomError} from './rooms.ts';
import {reportedUsage} from './ai-pricing.ts';

type Subject='master'|'hero'|'scene'|'creature'|'sheet';
declare const __PAINT_STYLES__:Record<Subject,string>;
export const PAINT_MODEL='gpt-image-2.6-flare';
const sizes:Record<Subject,string>={master:'896x896',hero:'768x1024',scene:'1280x720',creature:'832x832',sheet:'1024x1024'};
const directions:Record<Subject,string>={
 master:'One expressive head-and-shoulders portrait. Painterly brushwork, eyes near the center, keep the face within a circular crop. No actual circle.',
 hero:'One outlined game piece with generous pure white margins on all sides. No scenery, shadow, base or floor.',
 creature:'One outlined creature token with generous pure white margins on all sides. No scenery, shadow, base or floor.',
 scene:'One borderless landscape. Use the time, place and features of the new setting.',
 sheet:'Use the four centers at 25% and 75% across and down. Leave at least 10% of each quadrant blank at every edge. No object crosses the center gutters.',
};

export async function openAIPaint(kind:Subject,prompt:string,key:string,fetcher:typeof fetch,maxBytes:number,signal?:AbortSignal){
 const form=new FormData();
 const reference=Uint8Array.from(atob(__PAINT_STYLES__[kind]),c=>c.charCodeAt(0));
 form.set('image',new Blob([reference],{type:'image/webp'}),'style.webp');
 form.set('model',PAINT_MODEL);
 form.set('size',sizes[kind]);
 form.set('quality','low');
 form.set('output_format','jpeg');
 form.set('output_compression','88');
 form.set('n','1');
 form.set('prompt',[
  kind==='sheet'
   ?'Preserve this 2x2 sprite layout and graphic style. Redesign all four objects in the requested theme, replacing the sample colors, silhouettes and materials.'
   :'Create a new original fantasy game illustration. Use the sample only for brushwork, line weight and color treatment. Do not copy its subjects, layout or details.',
  'Follow the new subject closely, especially specified colors, anatomy, clothing and exclusions. Invent distinctive details only where unspecified.',
  directions[kind],prompt.replace(/^PRSTYLE, /,''),
 ].join('\n'));
 const response=await fetcher('https://api.openai.com/v1/images/edits',{method:'POST',redirect:'manual',
  headers:{authorization:`Bearer ${key}`},body:form,signal});
 if(!response.ok){
  const status=response.status;
  const error=await response.json().catch(()=>null) as {error?:{code?:string}}|null;
  const code=error?.error?.code;
  if(code==='moderation_blocked'||code==='content_policy_violation')throw new RoomError('That description can’t be painted. Try different words.',400,'PAINT_REJECTED');
  const reason=status===401||status===403||status===404?'The site needs access to the OpenAI image model.'
   :code==='insufficient_quota'?'The site’s OpenAI image allowance is unavailable.'
   :status===429?'The painter is busy. Try again later.':'OpenAI could not finish the painting. Try again later.';
  throw new RoomError(reason,503,'PAINT_UNAVAILABLE');
 }
 const result=await response.json() as {data?:{b64_json?:string}[];usage?:{input_tokens:number;output_tokens:number}};
 const data=result.data?.[0]?.b64_json;
 const invalid=new RoomError('The painter returned an unusable picture.',503,'PAINT_EMPTY');
 if(typeof data!=='string'||data.length>4*Math.ceil(maxBytes/3)||!data.startsWith('/9j/'))throw invalid;
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
 if(bytes.length>maxBytes||bytes.at(-2)!==255||bytes.at(-1)!==217)throw invalid;
 return {bytes,type:'image/jpeg',usage:reportedUsage(result.usage)};
}
