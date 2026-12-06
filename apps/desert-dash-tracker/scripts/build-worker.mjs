import fs from 'node:fs/promises';
import path from 'node:path';
const root=process.cwd();
const publicDir=path.join(root,'public');
const types={'.jpg':'image/jpeg','.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.csv':'text/csv; charset=utf-8','.svg':'image/svg+xml','.gpx':'application/gpx+xml','.fit':'application/octet-stream','.pdf':'application/pdf','.zip':'application/zip','.txt':'text/plain; charset=utf-8'};
const assets={};
for(const name of await fs.readdir(publicDir)){const data=await fs.readFile(path.join(publicDir,name));assets['/'+name]={type:types[path.extname(name)]||'application/octet-stream',data:data.toString('base64')};}
const server=await fs.readFile(path.join(root,'worker/server.mjs'),'utf8');
const content=server+'\nconst ASSETS='+JSON.stringify(assets)+';\n'+`
export default {async fetch(request,env){
 try{
  const url=new URL(request.url);
  if(url.pathname.startsWith('/api/'))return await api(request,env);
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const asset=ASSETS[url.pathname==='/'?'/index.html':url.pathname];
  if(!asset)return new Response('Not found',{status:404});
  const bytes=Uint8Array.from(atob(asset.data),c=>c.charCodeAt(0));
  const headers={'Content-Type':asset.type,'Cache-Control':'public, max-age=60','X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'};
  if(/\\.(fit|zip|gpx)$/.test(url.pathname))headers['Content-Disposition']='attachment; filename="'+url.pathname.slice(1)+'"';
  return new Response(request.method==='HEAD'?null:bytes,{headers});
 }catch{return new Response('Service temporarily unavailable',{status:503,headers:{'Cache-Control':'no-store'}});}
}};
`;
await fs.mkdir(path.join(root,'dist/server'),{recursive:true});
await fs.writeFile(path.join(root,'dist/server/index.js'),content);
console.log('Built server and embedded '+Object.keys(assets).length+' public assets.');
