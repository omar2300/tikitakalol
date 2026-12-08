import {readFileSync, readdirSync, mkdirSync, writeFileSync, cpSync, existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=(p,encoding)=>readFileSync(path.join(root,p),encoding);
const types={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',json:'application/json',jpg:'image/jpeg',png:'image/png',ico:'image/x-icon'};
const catalogue=JSON.parse(read('public/championData.json','utf8'));
const assets={};
for(const name of [...readdirSync(path.join(root,'public'),{withFileTypes:true}).filter(x=>x.isFile()&&x.name!=='package.json').map(x=>x.name),...readdirSync(path.join(root,'public/ChampionIMG')).map(n=>'ChampionIMG/'+n)]) {
  const type=types[name.split('.').pop().toLowerCase()];
  if(!type)continue;
  assets['/'+name]=[type,read('public/'+name).toString('base64')];
}
const folder=path.join(root,'dist/server');mkdirSync(folder,{recursive:true});
const source=read('server/match-api.mjs','utf8')+'\nconst matchApi=makeMatchApi('+JSON.stringify(catalogue)+');\nconst assets='+JSON.stringify(assets)+';\n'+read('server/serve-worker.js','utf8');
writeFileSync(path.join(folder,'index.js'),source);
if(existsSync(path.join(root,'.openai/hosting.json'))) {
  mkdirSync(path.join(root,'dist/.openai'),{recursive:true});
  cpSync(path.join(root,'.openai/hosting.json'),path.join(root,'dist/.openai/hosting.json'));
  cpSync(path.join(root,'drizzle'),path.join(root,'dist/.openai/drizzle'),{recursive:true});
}
