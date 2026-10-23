import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('../worker/index.js',import.meta.url),'utf8');
const moduleUrl=`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const worker=(await import(moduleUrl)).default;
const originalFetch=globalThis.fetch;
try{
  globalThis.fetch=async(url,options)=>{
    assert.equal(options.redirect,'manual');
    if(String(url)==='https://maps.app.goo.gl/example'){
      return new Response(null,{status:302,headers:{location:'https://www.google.com/maps/place/Dolyns%27kyi+district,+Kirovohrad+Oblast,+Ukraine/@48.16458,33.109277,12z'}});
    }
    if(String(url).startsWith('https://www.google.com/maps/place/'))return new Response('ok');
    throw Error('Unexpected external request');
  };
  const response=await worker.fetch(new Request('https://yield-forecast.test/api/resolve-maps-link',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:'https://maps.app.goo.gl/example'})
  }));
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{
    latitude:48.16458,
    longitude:33.109277,
    label:"Dolyns'kyi district, Kirovohrad Oblast, Ukraine",
    url:'https://www.google.com/maps/place/Dolyns%27kyi+district,+Kirovohrad+Oblast,+Ukraine/@48.16458,33.109277,12z'
  });
  const direct=await worker.fetch(new Request('https://yield-forecast.test/api/resolve-maps-link',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
      url:'https://www.google.com/maps/place/Test+Field,+Ukraine/@48.178259,33.121462,14z'
    })
  }));
  assert.equal(direct.status,200);
  assert.deepEqual(await direct.json(),{
    latitude:48.178259,
    longitude:33.121462,
    label:'Test Field, Ukraine',
    url:'https://www.google.com/maps/place/Test+Field,+Ukraine/@48.178259,33.121462,14z'
  });
  const invalid=await worker.fetch(new Request('https://yield-forecast.test/api/resolve-maps-link',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:'https://example.com'})
  }));
  assert.equal(invalid.status,400);
  console.log('Worker resolves a Google Maps short link and rejects unrelated domains.');
}finally{
  globalThis.fetch=originalFetch;
}
