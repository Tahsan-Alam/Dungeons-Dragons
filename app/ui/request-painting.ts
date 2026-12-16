import {isPortraitId} from '../../game/creation';
import {borrowedName} from '../../game/paint-words';
import type {Presentation} from '../../game/hero-look';
import type {HeroClass} from '../../game/types';

type Subject={kind:'master'}|{kind:'hero';heroClass:HeroClass;presentation?:Presentation};

export async function requestPainting(subject:Subject,description:string,signal:AbortSignal){
 if(borrowedName(description))throw new Error('Describe an original character in your own words.');
 const response=await fetch('/api/ai/paint',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({...subject,description,requestId:crypto.randomUUID()}),
  signal:AbortSignal.any([signal,AbortSignal.timeout(90_000)])});
 const data=await response.json() as {images?:string[];error?:string};
 const id=data.images?.[0];
 if(!response.ok||!isPortraitId(id))throw new Error(data.error??'The painter could not finish.');
 return id;
}
