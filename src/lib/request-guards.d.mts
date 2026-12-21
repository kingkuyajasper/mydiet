export type RateLimitResult = {allowed:boolean;remaining:number;retryAfterSeconds:number};
export function detectImageMime(bytes:Uint8Array):'image/jpeg'|'image/png'|'image/webp'|null;
export function isDeclaredImageMimeValid(declaredMime:string,bytes:Uint8Array):boolean;
export function createMemoryRateLimiter(options?:{limit?:number;windowMs?:number;maxKeys?:number}):{
 consume(key:string,now?:number):RateLimitResult;
 size():number;
};
export function getRequestClientKey(request:{headers:{get(name:string):string|null}}):string;
