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
const appScript=await (await worker.fetch(new Request('https://yield-forecast.test/app.js'))).text();
assert.match(appScript,/fetch\(`\/api\/soil\?/);
assert.doesNotMatch(appScript,/https:\/\/titiler\.xyz\/cog\/point/);
assert.match(appScript,/uiMessage\('soilPhInterpretation'/);
assert.doesNotMatch(appScript,/message\('soilPhInterpretation'/);
for(const path of ['/herbicide-products.json','/protection-data.json','/season-strategies.json']){
  const response=await worker.fetch(new Request(`https://yield-forecast.test${path}`));
  assert.equal(response.status,200,`${path} should be embedded in the Worker`);
  assert.match(response.headers.get('content-type'),/application\/json/);
  const content=await response.text();
  assert.doesNotThrow(()=>JSON.parse(content));
}
const pageHtml=await (await worker.fetch(new Request('https://yield-forecast.test/'))).text();
assert.match(pageHtml,/soil-ph-interpretation/);
assert.doesNotMatch(pageHtml,/<th[^>]*>Пісок<\/th>|<th[^>]*>Мул<\/th>|<th[^>]*>Глина<\/th>/);
assert.equal((await worker.fetch(new Request('https://yield-forecast.test/api/soil?lat=91&lon=0'))).status,400);
const obsoleteRoute=await worker.fetch(new Request('https://yield-forecast.test/api/resolve-maps-link',{
  method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:'https://maps.app.goo.gl/example'})
}));
assert.equal(obsoleteRoute.status,404);
console.log('Worker serves the coordinate-entry app and no longer exposes the Maps link resolver.');
