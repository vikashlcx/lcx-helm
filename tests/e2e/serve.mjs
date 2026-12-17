import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
// serves the built site with the same security headers as production
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../dist');
const hdr=Object.fromEntries(fs.readFileSync(root+'/_headers','utf8').split('\n').slice(1).filter(Boolean).map(l=>{const i=l.indexOf(':');return [l.slice(0,i).trim(),l.slice(i+1).trim()]}));
const types={'.html':'text/html','.js':'text/javascript','.svg':'image/svg+xml','.txt':'text/plain'};
http.createServer((q,r)=>{let p=decodeURIComponent(new URL(q.url,'http://x').pathname);if(p==='/'||p.startsWith('/oauth/')||/^\/i\/[\w-]+$/.test(p))p='/index.html';const f=path.join(root,p);
 if(!f.startsWith(root)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{...hdr,'Content-Type':types[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(+process.env.PORT||5180,()=>console.log('serving dist on '+(process.env.PORT||5180)));
