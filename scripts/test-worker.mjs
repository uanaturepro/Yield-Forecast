import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../worker/index.js',import.meta.url),'utf8');
const moduleUrl=`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const worker=(await import(moduleUrl)).default;

const page=await worker.fetch(new Request('https://yield-forecast.test/'),{});
assert.equal(page.status,200);
const unconfigured=await page.text();
assert.match(unconfigured,/Field coordinates \(latitude, longitude\)/);
assert.match(unconfigured,/name="google-maps-api-key" content=""/);
assert.doesNotMatch(unconfigured,/window\.YIELD_FORECAST_CONFIG/);
const configured=await worker.fetch(new Request('https://yield-forecast.test/'),{GOOGLE_MAPS_API_KEY:'test&"<key'});
assert.match(await configured.text(),/name="google-maps-api-key" content="test&amp;&quot;&lt;key"/);
assert.equal((await worker.fetch(new Request('https://yield-forecast.test/privacy.html'))).status,200);
assert.equal((await worker.fetch(new Request('https://yield-forecast.test/terms.html'))).status,200);
const obsoleteRoute=await worker.fetch(new Request('https://yield-forecast.test/api/resolve-maps-link',{
  method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:'https://maps.app.goo.gl/example'})
}));
assert.equal(obsoleteRoute.status,404);
console.log('Worker serves the coordinate-entry app and no longer exposes the Maps link resolver.');
