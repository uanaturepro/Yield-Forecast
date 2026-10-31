const assets = __EMBEDDED_ASSETS__;

export default {
  async fetch(request,env){
    const url=new URL(request.url);
    const adsenseClientId=String(env?.ADSENSE_CLIENT_ID||'').trim();
    const validAdsenseClientId=/^ca-pub-\d{16}$/.test(adsenseClientId);
    const adsenseEnabled=String(env?.ADSENSE_ENABLED||'').toLowerCase()==='true'&&validAdsenseClientId;
    if(url.pathname==='/ads.txt'){
      if(!adsenseEnabled)return new Response('Not found',{status:404});
      const publisherId=adsenseClientId.slice('ca-pub-'.length);
      return new Response(`google.com, pub-${publisherId}, DIRECT, f08c47fec0942fa0\n`,{
        headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-cache'}
      });
    }
    const assetPath=url.pathname==='/'?'/index.html':url.pathname;
    const asset=assets[assetPath];
    if(!asset)return new Response('Not found',{status:404});
    let body=asset.body;
    if(assetPath==='/index.html'){
      const apiKey=String(env?.GOOGLE_MAPS_API_KEY||'').replace(/[&<>"']/g,char=>({
        '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
      })[char]);
      const adsense=adsenseEnabled
        ?`<meta name="google-adsense-account" content="${adsenseClientId}"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsenseClientId}" crossorigin="anonymous"></script>`
        :'';
      body=body.replace('</head>',`<meta name="google-maps-api-key" content="${apiKey}">${adsense}</head>`);
    }
    return new Response(body,{headers:{'content-type':asset.type,'cache-control':'no-cache'}});
  }
};
