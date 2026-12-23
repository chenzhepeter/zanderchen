import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { sourceStamp } from '../tools/build-offline.mjs';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const source=html.match(/<script id="startup">([\s\S]*?)<\/script>/)[1];
const loader=new Script(source);

function page(protocol='file:',startup=loader){
  const scripts=[];
  const start={disabled:true,hidden:false},support={dataset:{}},retry={hidden:true,addEventListener(_,fn){this.click=fn;}};
  const state={start,support,retry,scripts,reloads:0};
  const context={
    location:{protocol,search:'',reload(){state.reloads++;}},
    console:{error(){}},URLSearchParams,THREE:{},
    setTimeout(fn){state.slow=fn;return 1;},
    clearTimeout(){state.slow=null;},
    document:{
      addEventListener(type,fn){if(type==='DOMContentLoaded')state.ready=fn;},
      createElement(){return {};},
      getElementById(id){return state[id];},
      head:{appendChild(script){scripts.push(script);}},
    },
  };
  startup.runInNewContext(context);
  return state;
}

test('a failed module request retries the complete bundle, a runtime error does not',async()=>{
  for(const message of ['Failed to fetch dynamically imported module','Cannot read properties of null']){
    const script=new Script(source.replace("await import('./main.js');","throw new TypeError('"+message+"');"));
    const p=page('http:',script);
    const loading=p.ready();
    p.scripts.at(-1).onload();
    await new Promise(resolve=>setImmediate(resolve));
    if(message.startsWith('Failed')){
      assert.match(p.scripts.at(-1).src,/game\.local\.js\?v=/);
      p.start.disabled=false;
      p.scripts.at(-1).onload();
    }else{
      assert.match(p.scripts.at(-1).src,/three\.min\.js$/);
    }
    await loading;
    assert.equal(p.retry.hidden,message.startsWith('Failed'));
  }
});

test('double-click entry loads a classic script without importing modules and can recover from a slow load',async()=>{
  const p=page(),loading=p.ready();
  assert.equal(p.scripts.length,1);
  const [script]=p.scripts;
  assert.equal(script.src,'./assets/game.local.js');
  assert.notEqual(script.type,'module');
  p.slow();
  assert.equal(p.retry.hidden,false);
  p.start.disabled=false;
  script.onload();
  await loading;
  assert.equal(p.start.hidden,false);
  assert.equal(p.retry.hidden,true);
  assert.equal(p.slow,null);
});

test('missing game or engine files replace the indefinite loading state with a working retry',async()=>{
  for(const [protocol,file] of [['file:','game.local.js'],['https:','three.min.js']]){
    const p=page(protocol),loading=p.ready();
    const script=p.scripts.at(-1);
    assert.ok(script.src.endsWith(file));
    script.onerror();
    await loading;
    assert.ok(p.support.textContent.includes(file));
    assert.equal(p.start.hidden,true);
    assert.equal(p.retry.hidden,false);
    p.retry.click();
    assert.equal(p.reloads,1);
    assert.equal(p.slow,null);
  }
});

test('a script load event alone does not count as successful WebGL initialization',async()=>{
  const p=page(),loading=p.ready();
  p.support.dataset.error='WebGL 2 unavailable';
  p.scripts[0].onload();
  await loading;
  assert.equal(p.support.textContent,p.support.dataset.error);
  assert.equal(p.retry.hidden,false);
});

test('offline game includes the current engine, sources and four embedded textures',()=>{
  const bundle=readFileSync(new URL('../assets/game.local.js',import.meta.url),'utf8');
  assert.equal(bundle.slice(0,bundle.indexOf('\n')),sourceStamp(),'Run node lockdown/tools/build-offline.mjs');
  assert.equal(bundle.match(/data:image\/jpeg;base64,/g)?.length,4);
  assert.ok(bundle.includes('var THREE='));
  assert.doesNotThrow(()=>new Script(bundle));
});
