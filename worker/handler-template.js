const assets = __EMBEDDED_ASSETS__;

const jsonResponse=(body,status=200)=>new Response(JSON.stringify(body),{
  status,
  headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}
});

function isGoogleMapsHost(host){
  return host==='maps.app.goo.gl'||host==='goo.gl'||host==='google.com'||host.endsWith('.google.com');
}

function decode(value){
  try{return decodeURIComponent(value.replace(/\+/g,' '));}
  catch{return value.replace(/\+/g,' ');}
}

function findCoordinates(url){
  const text=decode(url.href);
  const patterns=[
    /@(-?\d{1,2}(?:\.\d+)?),\s*(-?\d{1,3}(?:\.\d+)?)/,
    /!3d(-?\d{1,2}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/,
    /[?&](?:q|query|destination|center)=(-?\d{1,2}(?:\.\d+)?)[,%20+]+(-?\d{1,3}(?:\.\d+)?)/i
  ];
  for(const pattern of patterns){
    const match=text.match(pattern);
    if(!match)continue;
    const latitude=Number(match[1]),longitude=Number(match[2]);
    if(Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180){
      return {latitude,longitude};
    }
  }
  return null;
}

function findLabel(url,coordinates){
  const pathname=decode(url.pathname);
  const place=pathname.match(/\/maps\/place\/([^/]+)/i)?.[1];
  const query=url.searchParams.get('query')||url.searchParams.get('q')||url.searchParams.get('destination');
  const candidate=(place||query||'').replace(/\+/g,' ').replace(/\s+/g,' ').trim();
  if(!candidate)return '';
  const numbers=candidate.match(/-?\d{1,2}(?:\.\d+)?\s*[, ]\s*-?\d{1,3}(?:\.\d+)?/);
  if(numbers)return '';
  return candidate;
}

async function expandGoogleMapsLink(input){
  let target;
  try{target=new URL(input);}
  catch{return {error:'Enter a valid Google Maps link.'};}
  if(target.protocol!=='https:'||!isGoogleMapsHost(target.hostname)){
    return {error:'Use an https Google Maps link, such as maps.app.goo.gl.'};
  }

  const directCoordinates=findCoordinates(target);
  if(directCoordinates){
    return {...directCoordinates,label:findLabel(target,directCoordinates),url:target.href};
  }

  for(let redirects=0;redirects<7;redirects++){
    if(!isGoogleMapsHost(target.hostname))return {error:'The link redirected outside Google Maps.'};
    let response;
    try{
      response=await fetch(target.href,{redirect:'manual',headers:{'user-agent':'Mozilla/5.0 YieldForecast/1.0'}});
    }catch{return {error:'Google Maps could not be reached. Check your connection and try again.'};}
    if(response.status>=300&&response.status<400){
      const location=response.headers.get('location');
      if(!location)return {error:'Google Maps did not provide a share-link destination.'};
      try{target=new URL(location,target);}
      catch{return {error:'Google Maps returned an invalid share-link destination.'};}
      continue;
    }
    if(response.status===429){
      return {error:'Google is rate-limiting this short link. Open it in Google Maps, copy the full map URL from your browser address bar, and paste that URL here.'};
    }
    if(!response.ok)return {error:`Google Maps could not open this link (HTTP ${response.status}).`};
    break;
  }

  const coordinates=findCoordinates(target);
  if(!coordinates)return {error:'This link does not include a precise map pin. In Google Maps, use Share on a dropped pin or field point.'};
  return {...coordinates,label:findLabel(target,coordinates),url:target.href};
}

export default {
  async fetch(request){
    const url=new URL(request.url);
    if(url.pathname==='/api/resolve-maps-link'){
      if(request.method!=='POST')return jsonResponse({error:'Use POST for a Maps share link.'},405);
      let body;
      try{body=await request.json();}
      catch{return jsonResponse({error:'Request must contain a Google Maps link.'},400);}
      if(typeof body.url!=='string'||body.url.length>2048)return jsonResponse({error:'Google Maps link is missing or too long.'},400);
      const result=await expandGoogleMapsLink(body.url);
      return result.error?jsonResponse(result,400):jsonResponse(result);
    }

    const assetPath=url.pathname==='/'?'/index.html':url.pathname;
    const asset=assets[assetPath];
    if(!asset)return new Response('Not found',{status:404});
    return new Response(asset.body,{headers:{'content-type':asset.type,'cache-control':'no-cache'}});
  }
};
