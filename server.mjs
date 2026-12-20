// Optional private sync server. Keep the database outside the public files.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import './model.js';

const M=globalThis.BinsModel;
const files={'/index.html':'text/html; charset=utf-8','/styles.css':'text/css','/app.js':'text/javascript; charset=utf-8','/model.js':'text/javascript; charset=utf-8','/app.webmanifest':'application/manifest+json','/icon.png':'image/png','/icon.svg':'image/svg+xml'};
export function sharedServer({key,file,origin}){
 if(typeof key!=='string'||key.length<24)throw Error('Set BINS_KEY to a private random value of at least 24 characters.');
 const db=new DatabaseSync(file);
 db.exec('CREATE TABLE IF NOT EXISTS records (id INTEGER PRIMARY KEY, revision INTEGER, data TEXT)');
 db.prepare('INSERT OR IGNORE INTO records VALUES(1,0,?)').run(JSON.stringify(M.empty()));
 const latest=db.prepare('SELECT revision,data FROM records WHERE id=1');
 const save=db.prepare('UPDATE records SET revision=revision+1,data=? WHERE id=1 AND revision=?');
 const sessions=new Map();
 const lifetime=30*86400;
 const secure=origin.startsWith('https://')?'; Secure':'';
 const cookie=(value,ttl)=>'bins_session='+value+'; Max-Age='+ttl+'; HttpOnly; SameSite=Strict; Path=/'+secure;
 let failures=0,reset=0;
 const server=createServer(async(req,res)=>{
  const send=(status,obj={})=>{
   res.writeHead(status,{'Content-Type':'application/json'});
   res.end(JSON.stringify(obj));
  };
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  try{
   const path=req.url==='/'?'/index.html':req.url;
   if(req.method==='GET'&&Object.hasOwn(files,path)){
    const bytes=await readFile(new URL('.'+path,import.meta.url));
    res.writeHead(200,{'Content-Type':files[path]});res.end(bytes);return;
   }
   if(!['/api/records','/api/login','/api/logout'].includes(path))return send(404);
   const token=req.headers.cookie?.match(/(?:^|; *)bins_session=([a-f0-9]{64})(?:;|$)/)?.[1];
   const now=Date.now();
   if(path!=='/api/login'&&!(sessions.get(token)>now))return send(401);
   if(path==='/api/records'&&req.method==='GET'){
    const row=latest.get();return send(200,{revision:row.revision,data:JSON.parse(row.data)});
   }
   if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403);
   let size=0;const chunks=[];
   for await(const chunk of req){
    size+=chunk.length;
    if(size>8*1024*1024)return send(413);
    chunks.push(chunk);
   }
   const input=JSON.parse(Buffer.concat(chunks).toString());
   if(path==='/api/login'){
    if(now>reset){failures=0;reset=now+60000}
    if(failures>=12)return send(429);
    const entered=Buffer.from(String(input.key||''));
    if(entered.length!==Buffer.byteLength(key)||!timingSafeEqual(entered,Buffer.from(key))){failures++;return send(401)}
    for(const [id,until] of sessions)if(until<=now)sessions.delete(id);
    const id=randomBytes(32).toString('hex');
    sessions.set(id,now+lifetime*1000);res.setHeader('Set-Cookie',cookie(id,lifetime));return send(200);
   }
   if(path==='/api/logout'){
    sessions.delete(token);res.setHeader('Set-Cookie',cookie('',0));return send(200);
   }
   if(!Number.isSafeInteger(input.revision)||!M.valid(input.data))return send(400);
   const result=save.run(JSON.stringify(input.data),input.revision);
   return result.changes===1?send(200,{revision:input.revision+1}):send(409);
  }catch(e){send(e instanceof SyntaxError?400:500)}
 });
 server.once('close',()=>db.close());
 return server;
}

