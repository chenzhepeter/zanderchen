import test from 'node:test';
import assert from 'node:assert/strict';
import {groundHeight, lakeRadius, rayTerrain, terrainNormal} from '../polar-terrain.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} vs ${b}`);
const flags=[[43,1.6,66,18],[88,6.4,16,8],[96,0,101,8],[141,1.6,50,18]];

test('snow shelves are level across each full footprint, including off-grid edges',()=>{
  for(const [x,y,z,r] of [...flags,[88,6.4,7,5]]){
    for(let angle=0;angle<Math.PI*2;angle+=.061)for(const d of [0,r*.7,r]){
      assert.equal(groundHeight(x+d*Math.cos(angle),z+d*Math.sin(angle)),y);
    }
  }
  for(let x=0;x<=184;x++)for(let z=0;z<=116;z++){
    const y=groundHeight(x,z);
    assert.ok(y>=0&&y<=6.4);
    if(x<=13||x>=171)assert.equal(y,0);
    if(lakeRadius(x,z)<=1)assert.equal(y,.48);
  }
});

test('both triangles in every metre of snow support navigation and exact surface normals',()=>{
  let maxSlope=0;
  for(let x=0;x<184;x++)for(let z=0;z<116;z++){
    const b=groundHeight(x+1,z),c=groundHeight(x,z+1);
    for(const k of [0,1]){
      const a=groundHeight(x+k,z+k),d=k?.75:.25;
      near(groundHeight(x+d,z+d),(a*2+b+c)/4);
      const [nx,ny,nz]=terrainNormal(x+d,z+d);
      near(Math.hypot(nx,ny,nz),1);
      near(nx/ny,k?c-a:a-b);
      near(nz/ny,k?b-a:a-c);
      maxSlope=Math.max(maxSlope,Math.hypot(nx,nz)/ny);
    }
  }
  // Adjacent diagonal navigation nodes are 1.12 * sqrt(2) m apart.
  assert.ok(maxSlope<.39&&maxSlope>.27);
});

test('wind ridges break direct eye contact between poles but leave the sky open',()=>{
  for(const [x,y,z] of flags)for(const [u,v,w] of flags){
    if(x===u)continue;
    const d=[u-x,v-y,w-z],t=rayTerrain([x,y+1.64,z],d,1);
    assert.ok(t>0&&t<1);
    near(y+1.64+t*d[1],groundHeight(x+t*d[0],z+t*d[2]));
    assert.equal(rayTerrain([x,y+8,z],d,1),1);
  }
});

test('rays handle vertical shots, negative steps, parallel grid lines and field edges',()=>{
  near(rayTerrain([88,12,16],[0,-1,0],Infinity),5.6);
  near(rayTerrain([184,1.5,0],[0,-1,0],2),1.5);
  assert.equal(rayTerrain([190,1.5,0],[0,-1,0],2),2);
  assert.equal(rayTerrain([0,1.5,0],[-1,-1,0],2),2);
  near(rayTerrain([-1,3,12],[1,-1,0],10),3);
  near(rayTerrain([47,2.6,63],[-1,-.5,1],8),2);
  near(rayTerrain([141,2.6,53],[0,-.5,-1],8),2);
  near(rayTerrain([43,2.6,66],[1,-.5,0],8),2);
  assert.equal(rayTerrain([43,2.6,66],[1,-.5,0],1),1);
});

test('a grazing trace can hit the diagonal crest even with both endpoints above the snow',()=>{
  const x=83,z=2;
  const a=groundHeight(x,z),b=groundHeight(x+1,z+1);
  const crest=groundHeight(x+.5,z+.5)-(a+b)/2;
  assert.ok(crest>.05);
  near(rayTerrain([x,a+crest/2,z],[1,b-a,1],1),.25);
  near(rayTerrain([x+1,b+crest/2,z+1],[-1,a-b,-1],1),.25);
});
