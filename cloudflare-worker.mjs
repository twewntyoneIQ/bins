// Bundled with model.js and public assets by cloudflare-build.mjs.
// Never trust caller-provided authentication headers. ctx.access is supplied
// by Cloudflare only after Access authenticates this Worker invocation.
const headers={
 'Cache-Control':'private, no-store',
 'X-Content-Type-Options':'nosniff',
 'Referrer-Policy':'no-referrer',
 'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};
const json=(data,status=200)=>Response.json(data,{status,headers});
const owner='shared';
export default {
 async fetch(request,env,ctx){
  try{
   if(!ctx?.access)return json({error:'Cloudflare Access is required.'},401);
   const identity=await ctx.access.getIdentity();
   const email=identity?.email?.trim().toLowerCase();
   const allowed=(env.BINS_ALLOWED_EMAILS||'').split(',').map(e=>e.trim().toLowerCase()).filter(Boolean);
   if(!email||!allowed.includes(email))return json({error:'Email is not authorized.'},403);
   const url=new URL(request.url), path=url.pathname;
   if(path==='/api/records'){
    const db=env.DB;
    if(!db)return json({error:'Database is not connected.'},503);
    if(request.method!=='GET'&&request.method!=='POST')return json({},405);
    if(request.method==='POST'&&(request.headers.get('origin')!==url.origin||request.headers.get('content-type')!=='application/json'))return json({},403);
    // Initialize the single shared ledger idempotently after authentication.
    await db.prepare('CREATE TABLE IF NOT EXISTS bin_records (owner TEXT PRIMARY KEY NOT NULL, revision INTEGER NOT NULL, data TEXT NOT NULL)').run();
    await db.prepare('INSERT OR IGNORE INTO bin_records VALUES (?,0,?)').bind(owner,JSON.stringify(Bins.empty())).run();
    if(request.method==='GET'){
     const row=await db.prepare('SELECT revision,data FROM bin_records WHERE owner=?').bind(owner).first();
     return row?json({revision:row.revision,data:JSON.parse(row.data)}):json({},503);
    }
    if(Number(request.headers.get('content-length'))>1500000)return json({},413);
    // Bound the request even if the client omits Content-Length.
    const reader=request.body?.getReader();
    if(!reader)return json({},400);
    let size=0,body='';const decoder=new TextDecoder();
    for(;;){
     const {value,done}=await reader.read();if(done)break;
     size+=value.byteLength;if(size>1500000){await reader.cancel();return json({},413)}
     body+=decoder.decode(value,{stream:true});
    }
    body+=decoder.decode();
    let input;try{input=JSON.parse(body)}catch{return json({},400)}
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
