const assert = require('node:assert/strict');
const { test } = require('node:test');
require('../campaign.js');
require('../collision.js');
const C = globalThis.Songgufeng;

test('the collision footprint includes angled rock faces without filling the whole bounding box', () => {
  const rock = C.footprint([
    {x:-2,s:0},{x:0,s:-1},{x:2,s:0},{x:0,s:1},{x:0,s:0},{x:2,s:0},
  ]);
  assert.equal(C.footprintEntry(rock,1.5,0,1.5,0),0);
  assert.equal(C.footprintEntry(rock,1.5,.8,1.5,.8),Infinity);
  assert(Math.abs(C.footprintEntry(rock,-3,0,3,0)-1/6)<1e-10);
});

test('a sprint cannot cross a thin trunk between two clear endpoints', () => {
  const trunk=C.footprint([
    {x:-.12,s:-.12},{x:.12,s:-.12},{x:.12,s:.12},{x:-.12,s:.12},
  ]);
  const radius=C.bodyRadius;
  assert.equal(C.footprintEntry(trunk,-.8,0,-.8,0,radius),Infinity);
  assert.equal(C.footprintEntry(trunk,.8,0,.8,0,radius),Infinity);
  assert(Number.isFinite(C.footprintEntry(trunk,-.8,0,.8,0,radius)));
  assert(Number.isFinite(C.footprintEntry(trunk,-.8,.47,.8,.47,radius)));
  assert.equal(C.footprintEntry(trunk,-.8,.55,.8,.55,radius),Infinity);
});
