const assets = __EMBEDDED_ASSETS__;

export default {
  async fetch(request,env){
    const url=new URL(request.url);
    const assetPath=url.pathname==='/'?'/index.html':url.pathname;
    const asset=assets[assetPath];
    if(!asset)return new Response('Not found',{status:404});
    let body=asset.body;
    if(assetPath==='/index.html'){
      const config=JSON.stringify({googleMapsApiKey:env?.GOOGLE_MAPS_API_KEY||''}).replace(/</g,'\\u003c');
      body=body.replace('</head>',`<script>window.YIELD_FORECAST_CONFIG=${config};</script></head>`);
    }
    return new Response(body,{headers:{'content-type':asset.type,'cache-control':'no-cache'}});
  }
};
