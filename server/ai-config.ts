import {DEFAULT_CAPS} from './ai-ledger.ts';
import {SPEECH_TOKENS} from './ai-speech.ts';

export const MAX_CONFIGURED_CAPS={campaign:2_000_000,day:8_000_000,month:25_000_000};
export const DEFAULT_OUTPUT_TOKENS={create:6400,plan:6400,structure:4500,narrate:2000,guide:2000,choose:2000,speech:SPEECH_TOKENS};
export type AIOutputTokens=typeof DEFAULT_OUTPUT_TOKENS;
type TokenSettings=Partial<Record<`AI_${Uppercase<keyof AIOutputTokens>}_MAX_OUTPUT_TOKENS`,string>>;
type Config={AI_CAMPAIGN_MICRO_USD?:string;AI_DAY_MICRO_USD?:string;AI_MONTH_MICRO_USD?:string};

function boundedInteger(value:string|undefined,fallback:number,maximum:number){
 if(value===undefined)return fallback;
 return /^\d+$/.test(value)&&Number.isSafeInteger(Number(value))?Math.min(Number(value),maximum):0;
}

export function aiCaps(env:Config){
 return {...DEFAULT_CAPS,
  campaign:boundedInteger(env.AI_CAMPAIGN_MICRO_USD,DEFAULT_CAPS.campaign,MAX_CONFIGURED_CAPS.campaign),
  day:boundedInteger(env.AI_DAY_MICRO_USD,DEFAULT_CAPS.day,MAX_CONFIGURED_CAPS.day),
  month:boundedInteger(env.AI_MONTH_MICRO_USD,DEFAULT_CAPS.month,MAX_CONFIGURED_CAPS.month)};
}

export function aiOutputTokens(env:TokenSettings):AIOutputTokens {
 const textLimit=16_384;
 return {
  create:boundedInteger(env.AI_CREATE_MAX_OUTPUT_TOKENS,DEFAULT_OUTPUT_TOKENS.create,textLimit),
  plan:boundedInteger(env.AI_PLAN_MAX_OUTPUT_TOKENS,DEFAULT_OUTPUT_TOKENS.plan,textLimit),
  structure:boundedInteger(env.AI_STRUCTURE_MAX_OUTPUT_TOKENS,DEFAULT_OUTPUT_TOKENS.structure,textLimit),
  narrate:boundedInteger(env.AI_NARRATE_MAX_OUTPUT_TOKENS,DEFAULT_OUTPUT_TOKENS.narrate,textLimit),
  guide:boundedInteger(env.AI_GUIDE_MAX_OUTPUT_TOKENS,DEFAULT_OUTPUT_TOKENS.guide,textLimit),
  choose:boundedInteger(env.AI_CHOOSE_MAX_OUTPUT_TOKENS,DEFAULT_OUTPUT_TOKENS.choose,textLimit),
  speech:boundedInteger(env.AI_SPEECH_MAX_OUTPUT_TOKENS,DEFAULT_OUTPUT_TOKENS.speech,SPEECH_TOKENS),
 };
}
