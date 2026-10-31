import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../worker/index.js',import.meta.url),'utf8');
const moduleUrl=`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const worker=(await import(moduleUrl)).default;

const page=await worker.fetch(new Request('https://yield-forecast.test/'),{});
assert.equal(page.status,200);
const unconfigured=await page.text();
assert.match(unconfigured,/id="location-query"/);
assert.match(unconfigured,/Введіть широту й довготу з Google Maps/);
assert.match(unconfigured,/name="google-maps-api-key" content=""/);
assert.doesNotMatch(unconfigured,/window\.YIELD_FORECAST_CONFIG/);
const configured=await worker.fetch(new Request('https://yield-forecast.test/'),{GOOGLE_MAPS_API_KEY:'test&"<key'});
assert.match(await configured.text(),/name="google-maps-api-key" content="test&amp;&quot;&lt;key"/);
assert.doesNotMatch(unconfigured,/adsbygoogle\.js/);
const adsConfigured=await worker.fetch(new Request('https://yield-forecast.test/'),{
  ADSENSE_CLIENT_ID:'ca-pub-1234567890123456',ADSENSE_ENABLED:'true'
});
const adsConfiguredHtml=await adsConfigured.text();
assert.match(adsConfiguredHtml,/name="google-adsense-account" content="ca-pub-1234567890123456"/);
assert.match(adsConfiguredHtml,/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-1234567890123456/);
const adsTxt=await worker.fetch(new Request('https://yield-forecast.test/ads.txt'),{
  ADSENSE_CLIENT_ID:'ca-pub-1234567890123456',ADSENSE_ENABLED:'true'
});
assert.equal(adsTxt.status,200);
assert.equal(await adsTxt.text(),'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n');
assert.equal((await worker.fetch(new Request('https://yield-forecast.test/ads.txt'))).status,404);
const notEnabled=await worker.fetch(new Request('https://yield-forecast.test/'),{
  ADSENSE_CLIENT_ID:'ca-pub-1234567890123456'
});
assert.doesNotMatch(await notEnabled.text(),/adsbygoogle\.js/);
const invalidAdsConfig=await worker.fetch(new Request('https://yield-forecast.test/'),{
  ADSENSE_CLIENT_ID:'not-a-publisher-id',ADSENSE_ENABLED:'true'
});
assert.doesNotMatch(await invalidAdsConfig.text(),/adsbygoogle\.js/);
assert.equal((await worker.fetch(new Request('https://yield-forecast.test/privacy.html'))).status,200);
assert.equal((await worker.fetch(new Request('https://yield-forecast.test/terms.html'))).status,200);
assert.equal((await worker.fetch(new Request('https://yield-forecast.test/api/soil?lat=91&lon=0'))).status,400);
const previousFetch=globalThis.fetch;
const properties=['sand','silt','clay','soc','phh2o','wv0033','wv1500'];
const depths=['0-5cm','5-15cm','15-30cm'];
globalThis.fetch=async(url)=>{
  assert.match(String(url),/^https:\/\/rest\.isric\.org\/soilgrids\/v2\.0\/properties\/query\?/);
  return new Response(JSON.stringify({features:[{properties:{layers:properties.map((name,index)=>({
    name,unit_measure:{d_factor:10},depths:depths.map((label,depthIndex)=>({label,values:{mean:name==='soc'&&depthIndex===1?null:(index+1)*100+depthIndex*10}}))
  }))}}]}),{status:200,headers:{'content-type':'application/json'}});
};
const soilResponse=await worker.fetch(new Request('https://yield-forecast.test/api/soil?lat=50.2&lon=34.1'));
assert.equal(soilResponse.status,200);
const soil=await soilResponse.json();
assert.deepEqual(soil.depths,depths);
assert.deepEqual(soil.properties.sand,[10,11,12]);
assert.deepEqual(soil.properties.soc,[40,null,42]);
assert.deepEqual(soil.properties.phh2o,[50,51,52]);
assert.deepEqual(soil.properties.wv0033,[60,61,62]);
globalThis.fetch=async()=>new Response('REST API temporarily unavailable',{status:503});
const unavailableSoil=await worker.fetch(new Request('https://yield-forecast.test/api/soil?lat=50.2&lon=34.1'));
assert.equal(unavailableSoil.status,503);
assert.equal((await unavailableSoil.json()).error,'soil_service_unavailable');
globalThis.fetch=async()=>new Response('Rate limit',{status:429});
const limitedSoil=await worker.fetch(new Request('https://yield-forecast.test/api/soil?lat=50.2&lon=34.1'));
assert.equal(limitedSoil.status,429);
assert.equal((await limitedSoil.json()).error,'soil_rate_limited');
globalThis.fetch=previousFetch;
const obsoleteRoute=await worker.fetch(new Request('https://yield-forecast.test/api/resolve-maps-link',{
  method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:'https://maps.app.goo.gl/example'})
}));
assert.equal(obsoleteRoute.status,404);
console.log('Worker serves the coordinate-entry app and no longer exposes the Maps link resolver.');
