declare namespace Cloudflare {
  interface Env {
    FAL_KEY?:string;
    FAL_MODE?:string;
    FAL_ENABLE_PAID?:string;
    OPENAI_API_KEY?:string;
    AI_ACCESS_PASSWORD_HASH?:string;
    AI_ACCESS_MODE?:string;
    AI_MODE?:string;
    AI_ENABLE_PAID?:string;
    AI_ENABLE_AUDIO?:string;
    /** 'personality' gives each Game Master personality its own read-aloud voice (paid speech only). */
    AI_SPEECH_VOICES?:string;
    AI_PLANNER_MODEL?:string;
    AI_CREATE_MAX_OUTPUT_TOKENS?:string;
    AI_PLAN_MAX_OUTPUT_TOKENS?:string;
    AI_STRUCTURE_MAX_OUTPUT_TOKENS?:string;
    AI_NARRATE_MAX_OUTPUT_TOKENS?:string;
    AI_GUIDE_MAX_OUTPUT_TOKENS?:string;
    AI_CHOOSE_MAX_OUTPUT_TOKENS?:string;
    AI_SPEECH_MAX_OUTPUT_TOKENS?:string;
    AI_CAMPAIGN_MICRO_USD?:string;
    AI_DAY_MICRO_USD?:string;
    AI_MONTH_MICRO_USD?:string;
    FAL_LORA_URL?:string;
    AI_ENABLE_IMAGES?:string;
    AI_IMAGE_PROVIDER?:string;
    AI_IMAGES_PER_PLAYER_DAY?:string;
    AI_WORLD_IMAGES_PER_PLAYER_DAY?:string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
    SFX_BUCKET?: R2Bucket;
  }
}
