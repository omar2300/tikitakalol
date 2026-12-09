import {cpSync,existsSync,mkdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const project=fileURLToPath(new URL('../',import.meta.url));
const source=existsSync(path.join(project,'media'))?project:path.join(project,'dist');
const destination=path.join(project,'cloud-dist');
mkdirSync(destination,{recursive:true});
for(const name of ['about','credits','projects','media','fonts','index.html','favicon.ico','ui.js','model.js','style.css','sitemap.xml']) {
  cpSync(path.join(source,name),path.join(destination,name),{recursive:true});
}
