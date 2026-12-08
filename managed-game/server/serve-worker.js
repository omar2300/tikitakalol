// The build supplies matchApi and the immutable asset table before this module.
export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if(url.pathname.startsWith('/api/'))return matchApi(request,env);
    if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
    const entry=assets[url.pathname==='/'?'/index.html':url.pathname];
    if(!Array.isArray(entry))return new Response('Not found',{status:404});
    const [mime,base64]=entry;
    const body=request.method==='HEAD'?null:Uint8Array.from(atob(base64),c=>c.charCodeAt(0));
    return new Response(body,{headers:{'Content-Type':mime,'Cache-Control':mime.startsWith('image/')?'public, max-age=86400':'no-cache','X-Content-Type-Options':'nosniff'}});
  }
};
