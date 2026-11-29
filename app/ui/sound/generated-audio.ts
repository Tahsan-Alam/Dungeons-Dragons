/** Stable application URLs only; provider URLs and arbitrary browser requests are excluded. */
export function validGeneratedUrl(url:unknown):url is string {
 return typeof url==='string'&&(/^\/api\/audio\/clips\/[a-f0-9]{64}$/.test(url)||/^\/audio\/sfx\/[a-z0-9-]+\.mp3$/.test(url));
}
/** In-place peak limiting only lowers loud clips; quiet or empty audio is not amplified. */
export function limitAudio(channels:Float32Array[]){
 let peak=0;
 for(const channel of channels)for(const sample of channel){if(!Number.isFinite(sample))return false;peak=Math.max(peak,Math.abs(sample));}
 if(peak<.0001)return false;
 if(peak>.8){const scale=.8/peak;for(const channel of channels)for(let i=0;i<channel.length;i++)channel[i]*=scale;}
 return true;
}
