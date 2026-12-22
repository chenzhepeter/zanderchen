import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import {districts} from '../districts.js';
import polar from '../polar.js';

runInThisContext(readFileSync(new URL('../../twowaters/vendor/three.min.js',import.meta.url),'utf8'));
const {structure}=await import('../district-scene.js');

// Inspect the authored boxes before batching, so the failure identifies
// the individual wall or stair without depending on a GPU depth buffer.
function parts(map,section){
  const boxes=[];
  const batch=material=>({
    box(tint,x,y,z,w,h,d,rx=0,yaw=0,rz=0){
      assert.ok(w>0&&h>0&&d>0);
      boxes.push({material,x,z,w,d,rx,yaw,rz,bottom:y-h/2,top:y+h/2});
    },
  });
  structure({map:{id:map.id,UPPER:map.UPPER,colors:map.colors,shell:[],
    SLAB_SOLIDS:[],bridges:[],RAILS:[],ROUTES:[],...section},
    body:batch('body'),metal:batch('metal'),glow:batch('glow'),sign(){}},
    {trim:1,accent:2});
  return boxes;
}

for(const map of [...Object.values(districts),polar]){
  test(map.name+' · each wall cap and doorway soffit has just one surface',()=>{
    for(const b of map.shell){
      if(b.custom||!['wall','edge','lintel'].includes(b.kind))continue;
      // Full-height walls replace the low outside fence here.
      if(map.id==='power'&&b.kind==='edge')continue;
      const stack=parts(map,{shell:[b]}).filter(p=>p.material!=='glow')
        .sort((a,b)=>a.bottom-b.bottom);
      const label=map.name+' '+b.kind+' at '+[b.x,b.y,b.z];
      let y=b.y;
      for(const p of stack){
        assert.ok(Math.abs(p.bottom-y)<1e-6,label);
        assert.equal(p.yaw,b.yaw??0,label);
        assert.ok(p.w>=b.w&&p.d>=b.d,label);
        y=p.top;
      }
      assert.ok(Math.abs(y-b.y-b.h)<1e-6,label);
      if(b.kind==='lintel')assert.equal(stack[0].material,'metal',label);
      else if(map.id!=='observatory')assert.equal(stack.at(-1).material,'metal',label);
    }
  });
}

test('stair treads meet the landing without covering it and the sloped rails have distinct sides',()=>{
  for(const map of Object.values(districts))for(const r of map.ROUTES){
    const boxes=parts(map,{ROUTES:[r]});
    const step=r.steps.at(-1);
    const cap=boxes.find(p=>p.material==='metal'&&p.x===step.x&&p.z===step.z);
    assert.ok(Math.abs(cap.top-map.UPPER)<1e-6);
    assert.equal(cap.w,step.w);
    assert.equal(cap.d,step.d);
    const slopes=boxes.filter(p=>p.rx||p.rz);
    for(const a of slopes){
      for(const b of slopes){
        if(a===b||a.x!==b.x||a.z!==b.z)continue;
        assert.ok(Math.abs(r.dx?a.d-b.d:a.w-b.w)>.01,r.name);
      }
    }
  }
});

test('the hospital roof sections have disjoint footprints',()=>{
  const roofs=districts.hospital.blocks.filter(b=>b.kind==='roof');
  for(const [i,a] of roofs.entries())for(const b of roofs.slice(i+1)){
    assert.ok(Math.abs(a.x-b.x)>=(a.w+b.w)/2-1e-6||
      Math.abs(a.z-b.z)>=(a.d+b.d)/2-1e-6);
  }
});
