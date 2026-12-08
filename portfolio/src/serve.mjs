import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL(existsSync(new URL('../media/',import.meta.url))?'../':'../dist/',import.meta.url));
const types={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',webp:'image/webp',jpg:'image/jpeg',webm:'video/webm',ico:'image/x-icon',ttf:'font/ttf',xml:'application/xml',txt:'text/plain'};
const port=Number(process.env.PORT||4175);
createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost'),name=decodeURIComponent(url.pathname);
    let dest=path.resolve(root,'.'+name);
    if(!dest.startsWith(root)&&dest!==root.slice(0,-1)){res.writeHead(404);res.end();return;}
    if((await stat(dest)).isDirectory())dest=path.join(dest,'index.html');
    const data=await readFile(dest);res.writeHead(200,{'Content-Type':types[path.extname(dest).slice(1)]||'application/octet-stream'});res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log('Portfolio at http://localhost:'+port+'/'));
