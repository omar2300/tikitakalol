import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';
const sqlite=new DatabaseSync(process.env.TIKI_DB_PATH||'tikitakalol.sqlite');
sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
if (!sqlite.prepare('PRAGMA user_version').get().user_version) {
  sqlite.exec('BEGIN IMMEDIATE');
  try {sqlite.exec(readFileSync(new URL('../drizzle/0000_match_rooms.sql',import.meta.url),'utf8'));sqlite.exec('PRAGMA user_version=1; COMMIT');}
  catch(error){sqlite.exec('ROLLBACK');throw error;}
}
const db={
  prepare(query) {
    const stmt=sqlite.prepare(query);
    const bind=(...args)=>({
      first:async()=>stmt.get(...args),
      all:async()=>({results:stmt.all(...args)}),
      run:async()=>({meta:stmt.run(...args)}),
      execute:()=>({meta:stmt.run(...args)})
    });
    return {...bind(),bind};
  },
  async batch(statements){
    sqlite.exec('BEGIN IMMEDIATE');
    try {const values=statements.map(x=>x.execute());sqlite.exec('COMMIT');return values;}
    catch(error){sqlite.exec('ROLLBACK');throw error;}
  }
};
const port=Number(process.env.PORT||4176);
const server=createServer(async(req,res)=>{
  try {
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>16384){res.writeHead(413);res.end();return;}chunks.push(chunk);}
    const request=new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,body:chunks.length?Buffer.concat(chunks):undefined});
    const response=await worker.fetch(request,{DB:db});
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.writeHead(500);res.end('Request failed');}
});
server.listen(port,process.env.HOST||'127.0.0.1',()=>console.log('TikiTakaLoL at http://localhost:'+port+'/'));
