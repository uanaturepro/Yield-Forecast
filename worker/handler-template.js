const assets = __EMBEDDED_ASSETS__;

export default {
  async fetch(request,env){
    const url=new URL(request.url);
    const assetPath=url.pathname==='/'?'/index.html':url.pathname;
    const asset=assets[assetPath];
    if(!asset)return new Response('Not found',{status:404});
    let body=asset.body;
    if(assetPath==='/index.html'){
      const apiKey=String(env?.GOOGLE_MAPS_API_KEY||'').replace(/[&<>"']/g,char=>({
        '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
      })[char]);
      body=body.replace('</head>',`<meta name="google-maps-api-key" content="${apiKey}"></head>`);
    }
    return new Response(body,{headers:{'content-type':asset.type,'cache-control':'no-cache'}});
  }
};
