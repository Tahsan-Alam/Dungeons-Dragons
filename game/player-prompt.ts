// Player-authored directions. Model replies, names, and generated cue templates
// have their own, smaller limits.
export const PLAYER_PROMPT_LIMIT = 3000;
export const promptLength = (text:string) => Array.from(text).length;
