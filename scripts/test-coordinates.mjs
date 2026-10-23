import assert from 'node:assert/strict';
import {parseCoordinates} from '../site-assets/model.js';

assert.deepEqual(parseCoordinates('48.178259, 33.121462'),{
  latitude:48.178259,
  longitude:33.121462
});
assert.deepEqual(parseCoordinates('-90; -180'),{latitude:-90,longitude:-180});
assert.deepEqual(parseCoordinates('90.0001, 0'),null);
assert.deepEqual(parseCoordinates('0, 180.0001'),null);
assert.deepEqual(parseCoordinates('https://maps.app.goo.gl/example'),null);
console.log('Coordinate entry accepts valid latitude/longitude pairs and rejects invalid input.');
