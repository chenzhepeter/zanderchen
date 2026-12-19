// node lockdown/tools/balance.mjs [rounds per layout] [prep seconds] [layout IDs] > rounds.jsonl
// Defaults to 200 rounds for each layout at both 0 s and 7 s. Node 22+.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { createMatch, OPENING_SPAWNS, tick } from '../match.js';
import { ROUND_TIME, VARIANTS as tower } from '../tower.js';
import { VARIANTS as port } from '../port.js';
import { VARIANTS as cruise } from '../cruise.js';
import { VARIANTS as castle } from '../castle.js';
import { VARIANTS as metro } from '../metro.js';

function simulate({variantId,seed,first,prepTime}){
  const game=createMatch(variantId,1,0,{prepTime,seed});
  if((game.prepRemaining??0)!==prepTime)throw new Error('Unexpected preparation time');
  // The human slot stays at index zero for tick(), dead and never respawning.
  // Recover its named NPC substitute from the opposite side's normal opening.
  game.player.hp=0;
  game.player.respawnAt=Infinity;
  const other=createMatch(variantId,2,0,{prepTime,seed});
  const leader=other.actors.find(a=>a.team==='unit'&&a.slot===0);
  leader.id=10;
  const attack=[leader,...game.actors.slice(1).filter(a=>a.team==='unit')];
  const guard=game.actors.filter(a=>a.team==='hostile');
  if(attack.length!==5||guard.length!==5)throw new Error('Expected two five-person squads');
  game.actors=first==='unit'?[game.player,...attack,...guard]:[game.player,...guard,...attack];
  const starts=[attack,guard].map(squad=>
    squad.filter(a=>a.startIndex===OPENING_SPAWNS[game.mapId][a.team][0]).length);
  const prepGear=[];
  const deployed={decoy:0,trip:0,wedge:0},cleared={decoy:0,trip:0};
  const triggered={decoy:0,trip:0},trapHits={decoy:0,trip:0};
  let firstDown=null,firstSite=null,ready=null;
  const elapsed=()=>Number((ROUND_TIME-game.remaining).toFixed(3));
  for(let i=0;i<(prepTime+ROUND_TIME)*60+1&&game.status==='playing';i++){
    const preparing=game.prepRemaining>0;
    tick(game,1/60);
    if(preparing&&!game.prepRemaining){
      ready=game.sites.map(site=>guard.filter(a=>a.siteCall===site.call&&Math.abs(a.y-site.y)<.9&&
        Math.hypot(a.x-site.x,a.z-site.z)<9).length);
    }
    for(const e of game.events){
      if(preparing&&e.type==='equipment'&&e.actor.team==='hostile')prepGear.push(e.key);
      if(e.type==='equipment'&&e.actor.team==='hostile'&&Object.hasOwn(deployed,e.key))deployed[e.key]++;
      if(e.type==='trapBroken')cleared[e.key]++;
      if(e.type==='trapHit')trapHits[e.key]++;
      if(e.type==='blast'&&e.team==='hostile'&&Object.hasOwn(triggered,e.key))triggered[e.key]++;
      if(e.type==='down')firstDown??=elapsed();
      if(e.type==='siteSecured')firstSite??=elapsed();
    }
    game.events.length=0;
  }
  if(!game.winner)throw new Error('Round did not finish');
  const sites=Object.fromEntries(game.sites.map(s=>[s.call,s.secured]));
  return {mapId:game.mapId,variantId,seed,first,prepTime,winner:game.winner,...sites,
    seconds:elapsed(),firstDown,firstSite,prepGear,starts,ready,deployed,cleared,triggered,trapHits};
}

// Keep stdout machine-readable. The console shows map and layout results even
// if the full sample is redirected to a file.
function report(rounds){
  const groups=new Map();
  for(const {mapId,variantId,prepTime,winner,seconds,A,B} of rounds){
    for(const label of [mapId+'/*',mapId+'/'+variantId]){
      const key=label+'  '+prepTime+'s';
      if(!groups.has(key))groups.set(key,{attack:0,guard:0,total:0,heldA:0,heldB:0});
      const row=groups.get(key);
      if(winner==='unit')row.attack++;else row.guard++;
      row.total+=seconds;
      if(!A)row.heldA++;
      if(!B)row.heldB++;
    }
  }
  console.error('地图/布局  准备时间   进攻胜场  防守胜场  进攻胜率  平均战斗时间  防守胜率  A未拆次数  B未拆次数');
  for(const key of [...groups.keys()].sort()){
    const {attack,guard,total,heldA,heldB}=groups.get(key),n=attack+guard;
    console.error(key,attack,guard,(attack*100/n).toFixed(1)+'%',(total/n).toFixed(1)+'s',
      (guard*100/n).toFixed(1)+'%',heldA,heldB);
  }
}

if(!isMainThread){
  parentPort.on('message',job=>parentPort.postMessage(simulate(job)));
}else{
  const count=Number(process.argv[2]??200);
  const offset=Number(process.env.BALANCE_START??0);
  if(!Number.isSafeInteger(offset)||offset<0)throw new Error('BALANCE_START must be a non-negative integer');
  const times=process.argv[3]===undefined?[0,7]:[Number(process.argv[3])];
  const selected=process.argv.slice(4);
  const variants=[...tower,...port,...cruise,...metro,...castle].filter(v=>!selected.length||selected.includes(v.id));
  if(selected.length&&variants.length!==selected.length)throw new Error('Expected distinct, known layout IDs');
  if(!Number.isSafeInteger(count)||count<2||count%2||times.some(t=>t!==0&&t!==7))
    throw new Error('Use a positive even round count and either 0 or 7 prep seconds');
  const jobs=[];
  for(let i=0;i<count;i++){
    // Pair each layout and seed across conditions. Alternate which team acts first.
    const seed=(913+Math.imul(i+offset,0x9e3779b1))>>>0;
    const first=(i+offset)%2?'hostile':'unit';
    for(const {id:variantId} of variants){
      for(const prepTime of times)jobs.push({variantId,seed,first,prepTime});
    }
  }
  const start=Date.now(),rounds=[];
  let next=0;
  for(let i=0;i<Math.min(8,Math.max(1,availableParallelism()-1),jobs.length);i++){
    const worker=new Worker(new URL(import.meta.url));
    worker.on('message',result=>{
      process.stdout.write(JSON.stringify(result)+'\n');
      const done=rounds.push(result);
      if(done%100===0||done===jobs.length)
        console.error(`${done}/${jobs.length} rounds in ${((Date.now()-start)/1000).toFixed(1)} s`);
      if(done===jobs.length)report(rounds);
      if(next<jobs.length)worker.postMessage(jobs[next++]);
      else worker.terminate();
    });
    worker.postMessage(jobs[next++]);
  }
}
