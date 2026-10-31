const assets = __EMBEDDED_ASSETS__;

export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname==='/api/soil'){
      if(request.method!=='GET')return new Response(JSON.stringify({error:'method_not_allowed'}),{status:405,headers:{'content-type':'application/json; charset=utf-8','allow':'GET'}});
      const latitude=Number(url.searchParams.get('lat'));
      const longitude=Number(url.searchParams.get('lon'));
      if(!Number.isFinite(latitude)||!Number.isFinite(longitude)||Math.abs(latitude)>90||Math.abs(longitude)>180){
        return new Response(JSON.stringify({error:'invalid_coordinates'}),{status:400,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
      }
      const properties=['sand','silt','clay','soc','phh2o','wv0033','wv1500'];
      const depths=['0-5cm','5-15cm','15-30cm'];
      const soilUrl=new URL('https://rest.isric.org/soilgrids/v2.0/properties/query');
      soilUrl.searchParams.set('lat',String(latitude));
      soilUrl.searchParams.set('lon',String(longitude));
      for(const property of properties)soilUrl.searchParams.append('property',property);
      for(const depth of depths)soilUrl.searchParams.append('depth',depth);
      soilUrl.searchParams.set('value','mean');
      let upstream;
      try{
        upstream=await fetch(soilUrl,{headers:{accept:'application/json'},signal:AbortSignal.timeout(15000)});
      }catch{
        return new Response(JSON.stringify({error:'soil_service_unavailable'}),{status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
      }
      if(upstream.status===429)return new Response(JSON.stringify({error:'soil_rate_limited'}),{status:429,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
      if(!upstream.ok)return new Response(JSON.stringify({error:upstream.status===404?'soil_no_data':'soil_service_unavailable'}),{status:upstream.status===404?404:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
      let payload;
      try{payload=await upstream.json();}catch{return new Response(JSON.stringify({error:'soil_service_unavailable'}),{status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});}
      const feature=payload.features?.[0];
      const layers=feature?.properties?.layers||payload.properties?.layers;
      if(!Array.isArray(layers)||!layers.length)return new Response(JSON.stringify({error:'soil_no_data'}),{status:404,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
      const result={depths,properties:{}};
      for(const property of properties){
        const layer=layers.find(item=>item.name===property);
        const factor=Number(layer?.unit_measure?.d_factor);
        const divisor=Number.isFinite(factor)&&factor>0?factor:10;
        result.properties[property]=depths.map(depth=>{
          const sample=layer?.depths?.find(item=>item.label===depth);
          const rawValue=sample?.values?.mean;
          const value=rawValue===null||rawValue===undefined?NaN:Number(rawValue);
          return Number.isFinite(value)?Math.round(value/divisor*10)/10:null;
        });
      }
      if(!properties.some(property=>result.properties[property].some(Number.isFinite)))return new Response(JSON.stringify({error:'soil_no_data'}),{status:404,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
      return new Response(JSON.stringify(result),{headers:{'content-type':'application/json; charset=utf-8','cache-control':'public, max-age=86400, s-maxage=86400'}});
    }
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
