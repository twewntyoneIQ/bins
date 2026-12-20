// Bundle only the public app assets into the Worker, so Cloudflare Access
// can authenticate every request directly (without a static-assets router).
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const types={
 'index.html':'text/html; charset=utf-8',
 'styles.css':'text/css; charset=utf-8',
 'app.js':'text/javascript; charset=utf-8',
 'model.js':'text/javascript; charset=utf-8',
 'icon.png':'image/png',
 'icon.svg':'image/svg+xml',
 'app.webmanifest':'application/manifest+json'
};
const assets={};
for(const [path,type] of Object.entries(types)){
 let body=readFileSync(new URL(path,import.meta.url)).toString(path.endsWith('.png')?'base64':'utf8');
 if(path==='index.html')body=body.replace('<html lang="en">','<html lang="en" data-cloudflare-site>');
 assets['/'+path]=[type,body];
}
mkdirSync(new URL('.cloudflare-build/',import.meta.url),{recursive:true});
writeFileSync(new URL('.cloudflare-build/worker.mjs',import.meta.url),
 assets['/model.js'][1]+'\nconst assets = '+JSON.stringify(assets)+';\n'+readFileSync(new URL('cloudflare-worker.mjs',import.meta.url),'utf8'));
