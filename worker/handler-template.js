const assets = __EMBEDDED_ASSETS__;

export default {
  async fetch(request){
    const url=new URL(request.url);
    const assetPath=url.pathname==='/'?'/index.html':url.pathname;
    const asset=assets[assetPath];
    if(!asset)return new Response('Not found',{status:404});
    return new Response(asset.body,{headers:{'content-type':asset.type,'cache-control':'no-cache'}});
  }
};
