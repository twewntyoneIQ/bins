// Bundled with model.js and public assets by cloudflare-build.mjs.
// Private shared-key authentication; the key exists only in a Worker secret.
// D1 stores HMACs of random session tokens, never usable session credentials.
const headers={
 'Cache-Control':'private, no-store',
 'X-Content-Type-Options':'nosniff',
 'Referrer-Policy':'no-referrer',
 'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};
const json=(data,status=200,extra={})=>Response.json(data,{status,headers:{...headers,...extra}});
const owner='shared';
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const cookieName='__Host-bins_session';
const lifetime=365*24*60*60;
const renewalInterval=7*24*60*60;
const cookie=(token,age)=>`${cookieName}=${token}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Strict`;
const digest=s=>crypto.subtle.digest('SHA-256',encoder.encode(s));
async function mac(key,value){
 const k=await crypto.subtle.importKey('raw',encoder.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',k,encoder.encode(value)));
}
async function readJson(request,max){
 if(Number(request.headers.get('content-length'))>max)return {status:413};
 const reader=request.body?.getReader();if(!reader)return {status:400};
 let size=0,body='';const decoder=new TextDecoder();
 for(;;){
  const {value,done}=await reader.read();if(done)break;
  size+=value.byteLength;if(size>max){await reader.cancel();return {status:413}}
  body+=decoder.decode(value,{stream:true});
 }
 body+=decoder.decode();
 try{return {input:JSON.parse(body)}}catch{return {status:400}}
}
export default {
 async fetch(request,env){
  try{
   const url=new URL(request.url), path=url.pathname;
   if(path.startsWith('/api/')){
    if(!['/api/login','/api/logout','/api/records'].includes(path))return json({},404);
    const db=env.DB;
    const secret=env.BINS_KEY;
    if(!db||typeof secret!=='string'||secret.length<12||secret.length>256)return json({error:'Private sign-in is not configured.'},503);
    if(request.method!=='POST'&&(request.method!=='GET'||path!=='/api/records'))return json({},405);
    if(request.method==='POST'&&(request.headers.get('origin')!==url.origin||request.headers.get('content-type')!=='application/json'))return json({},403);
    const now=Math.floor(Date.now()/1000);
    if(path==='/api/login'){
     const parsed=await readJson(request,4096);if(parsed.status)return json({},parsed.status);
     const entered=parsed.input?.key;
     if(typeof entered!=='string'||entered.length>256)return json({},401);
     // Atomic per-client rate limiting. Store no raw client IP address.
     await db.prepare('CREATE TABLE IF NOT EXISTS bin_login_limits (bucket INTEGER NOT NULL, client TEXT NOT NULL, attempts INTEGER NOT NULL, PRIMARY KEY(bucket,client))').run();
     const bucket=Math.floor(now/60),client=await mac(secret,'ip:'+ (request.headers.get('CF-Connecting-IP')||'unknown'));
     await db.prepare('DELETE FROM bin_login_limits WHERE bucket < ?').bind(bucket-2).run();
     const attempt=await db.prepare('INSERT INTO bin_login_limits VALUES(?,?,1) ON CONFLICT(bucket,client) DO UPDATE SET attempts=attempts+1 WHERE attempts < 8 RETURNING attempts').bind(bucket,client).first();
     if(!attempt)return json({error:'Wait a minute before trying again.'},429,{'Retry-After':'60'});
     if(!crypto.subtle.timingSafeEqual(await digest(entered),await digest(secret)))return json({},401);
     await db.prepare('CREATE TABLE IF NOT EXISTS bin_sessions (token TEXT PRIMARY KEY NOT NULL, expires INTEGER NOT NULL)').run();
     await db.prepare('DELETE FROM bin_sessions WHERE expires <= ?').bind(now).run();
     const token=hex(crypto.getRandomValues(new Uint8Array(32)));
     await db.prepare('INSERT INTO bin_sessions VALUES(?,?)').bind(await mac(secret,'session:'+token),now+lifetime).run();
     // Create the shared ledger once; never overwrite already stored data.
     await db.prepare('CREATE TABLE IF NOT EXISTS bin_records (owner TEXT PRIMARY KEY NOT NULL, revision INTEGER NOT NULL, data TEXT NOT NULL)').run();
     await db.prepare('INSERT OR IGNORE INTO bin_records VALUES (?,0,?)').bind(owner,JSON.stringify(Bins.empty())).run();
     return json({},200,{'Set-Cookie':cookie(token,lifetime)});
    }
    const token=request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-bins_session=([a-f0-9]{64})(?:;|$)/)?.[1];
    if(!token)return json({},401);
    const tokenHash=await mac(secret,'session:'+token);
    // Only authenticated sessions may read or edit the customer database.
    const session=await db.prepare('SELECT expires FROM bin_sessions WHERE token=? AND expires>?').bind(tokenHash,now).first();
    if(!session)return json({},401,{'Set-Cookie':cookie('',0)});
    if(path==='/api/logout'){
     await db.prepare('DELETE FROM bin_sessions WHERE token=?').bind(tokenHash).run();
     return json({},200,{'Set-Cookie':cookie('',0)});
    }
    if(request.method==='GET'){
     let extra={};
     if(session.expires<=now+lifetime-renewalInterval){
      const renewed=await db.prepare('UPDATE bin_sessions SET expires=? WHERE token=? AND expires>?').bind(now+lifetime,tokenHash,now).run();
      if(renewed.meta.changes===1)extra={'Set-Cookie':cookie(token,lifetime)};
     }
     const row=await db.prepare('SELECT revision,data FROM bin_records WHERE owner=?').bind(owner).first();
     return row?json({revision:row.revision,data:JSON.parse(row.data)},200,extra):json({},503);
    }
    const parsed=await readJson(request,1500000);if(parsed.status)return json({},parsed.status);
    const input=parsed.input;
    if(!Number.isSafeInteger(input?.revision)||input.revision<0||!Bins.valid(input.data))return json({},400);
    const data=JSON.stringify(input.data);
    if(new TextEncoder().encode(data).length>1500000)return json({},413);
    const saved=await db.prepare('UPDATE bin_records SET revision=revision+1,data=? WHERE owner=? AND revision=?').bind(data,owner,input.revision).run();
    return saved.meta.changes===1?json({revision:input.revision+1}):json({},409);
   }
   const key=path==='/'?'/index.html':path;
   if(!Object.hasOwn(assets,key)||!['GET','HEAD'].includes(request.method))return json({},404);
   const [type,body]=assets[key];
   return new Response(request.method==='HEAD'?null:key.endsWith('.png')?Uint8Array.from(atob(body),c=>c.charCodeAt(0)):body,
    {headers:{...headers,'Content-Type':type}});
  }catch(e){console.error('Bins request failed:',e?.name);return json({error:'Request failed.'},500)}
 }
};
