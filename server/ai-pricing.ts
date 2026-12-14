// Standard prices in microdollars per token, checked 2026-12-13
// https://developers.openai.com/api/docs/pricing
// Assume a cache write for every text input token, audio for every Realtime
// output token (text input only), and image pricing for mixed art inputs.
const rates={
 'gpt-6-luna':[.125,.5],
 'gpt-6.1-terra':[1.25,5],
 'gpt-realtime-2.1-mini':[.6,20],
 'gpt-image-2.6-flare':[8,30],
} as const;
export type MeteredModel=keyof typeof rates;

/** Some endpoints omit the aggregate. If present, it must agree with both
 * counts before the receipt can release any part of the original hold. */
export function reportedUsage(value:unknown){
 if(!value||typeof value!=='object')return;
 const {input_tokens:input,output_tokens:output,total_tokens:total}=value as Record<string,unknown>;
 if(typeof input!=='number'||typeof output!=='number'||!Number.isSafeInteger(input)||input<0||!Number.isSafeInteger(output)||output<0)return;
 if(total!==undefined&&total!==input+output)return;
 return {input,output};
}

/** Reserve for the maximum request, then use the same 2x margin on the
 * provider's verified token counts. Always round up to a whole microdollar. */
export function tokenEstimate(model:MeteredModel,input:number,output:number){
 const [inRate,outRate]=rates[model];
 return Math.ceil((input*inRate+output*outRate)*2);
}
