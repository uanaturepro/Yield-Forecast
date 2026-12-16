import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
const files={
  '/index.html':['index.html','text/html; charset=utf-8'],
  '/app.js':['app.js','text/javascript; charset=utf-8'],
  '/model.js':['model.js','text/javascript; charset=utf-8'],
  '/data.json':['data.json','application/json; charset=utf-8'],
  '/herbicide-data.json':['herbicide-data.json','application/json; charset=utf-8'],
  '/herbicide-products.json':['herbicide-products.json','application/json; charset=utf-8'],
  '/protection-data.json':['protection-data.json','application/json; charset=utf-8'],
  '/season-strategies.json':['season-strategies.json','application/json; charset=utf-8'],
  '/prototype.html':['prototype.html','text/html; charset=utf-8'],
  '/privacy.html':['privacy.html','text/html; charset=utf-8'],
  '/terms.html':['terms.html','text/html; charset=utf-8']
};
const assets={};
for(const [route,[name,type]] of Object.entries(files)){
  assets[route]={body:await readFile(resolve(root,'site-assets',name),'utf8'),type};
}
const template=await readFile(resolve(root,'worker/handler-template.js'),'utf8');
if(!template.includes('__EMBEDDED_ASSETS__'))throw Error('Worker template is missing the asset placeholder.');
await writeFile(resolve(root,'worker/index.js'),template.replace('__EMBEDDED_ASSETS__',JSON.stringify(assets)));
console.log('Embedded the web app assets in the Worker.');
