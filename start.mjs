import {sharedServer} from './server.mjs';
import {env} from 'node:process';
const port=Number(env.PORT||8787);
const local='http://127.0.0.1:'+port;
const origin=env.BINS_ORIGIN||local;
if(origin!==local&&(!origin.startsWith('https://')||new URL(origin).origin!==origin))
 throw Error('BINS_ORIGIN must be an HTTPS origin without a trailing slash.');
const server=sharedServer({key:env.BINS_KEY,file:env.BINS_DB||'bins.sqlite',origin});
server.listen(port,'127.0.0.1',()=>console.log('Bins is listening at '+local));

