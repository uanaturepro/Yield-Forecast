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
      const assets={
        sand:{url:'https://s3.opengeohub.org/global-soil/global_soil_props_v20250523/sand.tot_iso.11277.2020.wpct_m_30m_b0cm..30cm_20200101_20221231_g_epsg.4326_v20250523.tif'},
        silt:{url:'https://s3.opengeohub.org/global-soil/global_soil_props_v20250523/silt.tot_iso.11277.2020.wpct_m_30m_b0cm..30cm_20200101_20221231_g_epsg.4326_v20250523.tif'},
        clay:{url:'https://s3.opengeohub.org/global-soil/global_soil_props_v20250523/clay.tot_iso.11277.2020.wpct_m_30m_b0cm..30cm_20200101_20221231_g_epsg.4326_v20250523.tif'},
        soc:{url:'https://s3.opengeohub.org/global-soil/global_soil_props_v20250204_mosaics/oc_iso.10694.1995.wpml_m_30m_b0cm..30cm_20200101_20221231_g_epsg.4326_v20250204.tif',unscale:true},
        phh2o:{url:'https://s3.opengeohub.org/global-soil/global_soil_props_v20250204_mosaics/ph.h2o_iso.10390.2021.index_m_30m_b0cm..30cm_20200101_20221231_g_epsg.4326_v20250204.tif',unscale:true},
        wv0033:{url:'https://zenodo.org/api/records/2784001/files/sol_watercontent.33kPa_usda.4b1c_m_250m_b10..10cm_1950..2017_v0.1.tif/content'},
        wv1500:{url:'https://zenodo.org/api/records/2784001/files/sol_watercontent.1500kPa_usda.3c2a1a_m_250m_b10..10cm_1950..2017_v0.1.tif/content'}
      };
      const result={depths:['0-30cm'],properties:{}};
      const samples=[];
      for(const [property,asset] of Object.entries(assets)){
        const sampleUrl=new URL(`https://titiler.xyz/cog/point/${longitude},${latitude}`);
        sampleUrl.searchParams.set('url',asset.url);
        if(asset.unscale)sampleUrl.searchParams.set('unscale','true');
        try{
          const response=await fetch(sampleUrl,{headers:{
            accept:'application/json',
            'user-agent':'Mozilla/5.0 (compatible; YieldForecast/1.0)',
            origin:'https://yield-forecast-corn-planner.mysticeft130.chatgpt.site',
            referer:'https://yield-forecast-corn-planner.mysticeft130.chatgpt.site/'
          },signal:AbortSignal.timeout(12000)});
          if(response.status===429){samples.push({property,rateLimited:true,status:429});continue;}
          if(!response.ok){samples.push({property,value:null,unavailable:true,status:response.status});continue;}
          const payload=await response.json();
          const rawValue=payload.values?.[0];
          const value=rawValue===null||rawValue===undefined?NaN:Number(rawValue);
          samples.push({property,value:Number.isFinite(value)?Math.round(value*10)/10:null,status:200});
        }catch{samples.push({property,value:null,unavailable:true,status:0});}
      }
      if(samples.some(sample=>sample.rateLimited))return new Response(JSON.stringify({error:'soil_rate_limited'}),{status:429,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
      for(const sample of samples)result.properties[sample.property]=[sample.value];
      if(!samples.some(sample=>Number.isFinite(sample.value))){
        const unavailable=samples.some(sample=>sample.unavailable);
        return new Response(JSON.stringify({error:unavailable?'soil_service_unavailable':'soil_no_data'}),{status:unavailable?503:404,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
      }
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
