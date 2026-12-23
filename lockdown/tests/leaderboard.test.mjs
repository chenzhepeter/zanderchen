import test from 'node:test';
import assert from 'node:assert/strict';
import { createLeaderboard, roundPoints } from '../leaderboard.js';
import { createConquest, createControl, tick } from '../match.js';
import { createLiveMatch } from './match-fixture.mjs';

function store(){
  const data=new Map();
  return {getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)};
}
const player=board=>board.rows().find(r=>r.key==='player');

test('control time earns individual credit without changing the team score or other modes',()=>{
  const storage=store(),board=createLeaderboard(storage,'control');
  const g=createControl(1,0,{seed:1});
  Object.assign(g.player,{controlScore:20,killCount:2});
  g.scores.unit=50;
  assert.equal(board.record(g),false);
  g.time=g.map.ROUND_TIME;
  tick(g,1/60);
  assert.equal(g.status,'won');
  assert.equal(roundPoints(g,g.player),700);
  assert.equal(board.record(g),true);
  assert.equal(board.record(g),false);
  assert.equal(createLeaderboard(storage).record(g),false);
  assert.equal(createLeaderboard(storage,'conquest').record(g),false);
  const draw=createControl(2,0,{seed:2,playerSide:'hostile'});
  draw.time=draw.map.ROUND_TIME;
  tick(draw,1/60);
  assert.equal(board.record(draw),true);
  const restored=createLeaderboard(storage,'control');
  const p=player(restored);
  assert.deepEqual([p.games,p.wins,p.draws,p.controlScore,p.points],[2,1,1,20,700]);
  assert.equal(restored.rows().length,11);
  assert.equal(g.scores.unit,50);
  assert.deepEqual(createLeaderboard(storage).rows(),[]);
  assert.deepEqual(createLeaderboard(storage,true).rows(),[]);
});

test('conquest captures, draws and sixteen players persist without touching defuse totals',()=>{
  const storage=store(),defuse=createLeaderboard(storage),flags=createLeaderboard(storage,true);
  const bomb=timeout(createLiveMatch());
  defuse.record(bomb);
  const before=defuse.rows();
  const game=createConquest();
  Object.assign(game.player,{captures:4,killCount:2});
  game.time=game.map.ROUND_TIME;
  tick(game,1/60);
  assert.equal(game.status,'draw');
  assert.equal(flags.record(bomb),false);
  assert.equal(defuse.record(game),false);
  assert.equal(flags.record(game),true);
  assert.equal(flags.record(game),false);
  const restored=createLeaderboard(storage,true);
  assert.equal(restored.rows().length,16);
  assert.equal(player(restored).draws,1);
  assert.equal(player(restored).points,1000);
  const second=createConquest(2,0,{playerSide:'hostile'});
  second.tickets.unit=0;
  tick(second,1/60);
  restored.record(second);
  assert.equal(flags.rows().length,17);
  assert.equal(player(flags).wins,1);
  assert.equal(player(flags).points,1300);
  assert.deepEqual(defuse.rows(),before);
});

test('an 8v8 result preserves both teams’ former 10v10 slots in the saved conquest leaderboard',()=>{
  const storage=store();
  const old={games:3,wins:1,draws:1,kills:4,deaths:3,damage:512,captures:2};
  const keys=['unit:8','unit:9','hostile:8','hostile:9'];
  storage.setItem('lockdown-conquest-leaderboard-v1',JSON.stringify(Object.fromEntries(keys.map(key=>[key,old]))));
  const board=createLeaderboard(storage,'conquest');
  const previous=board.rows();
  assert.deepEqual(previous.map(r=>r.key).sort(),keys.slice().sort());
  const game=createConquest();
  game.tickets.unit=0;
  tick(game,1/60);
  assert.equal(board.record(game),true);
  const rows=createLeaderboard(storage,'conquest').rows();
  assert.equal(rows.length,20);
  assert.deepEqual(rows.filter(r=>keys.includes(r.key)),previous);
});

function timeout(game){
  game.time=game.map.ROUND_TIME;
  tick(game,1/60);
  assert.equal(game.winner,'hostile');
  return game;
}

test('only a finished round with a winner counts, once per game even after repeated views',()=>{
  const board=createLeaderboard(store()),game=createLiveMatch();
  assert.equal(board.record(game),false);
  game.status='won';
  assert.equal(board.record(game),false);
  assert.deepEqual(board.rows(),[]);
  game.status='playing';
  timeout(game);
  assert.equal(board.record(game),true);
  assert.equal(board.record(game),false);
  assert.equal(board.rows().length,10);
  assert.ok(board.rows().every(r=>r.games===1));
  assert.equal(board.rows().filter(r=>r.wins===1).length,5);
  assert.equal(player(board).wins,0);
});

test('swapping teams and maps retains the player and separates both substitutes across reloads',()=>{
  const storage=store(),board=createLeaderboard(storage);
  const first=createLiveMatch('park',1);
  Object.assign(first.player,{killCount:4,deathCount:3,damageDealt:478});
  Object.assign(first.sites[0],{secured:true,securedBy:first.player.id});
  assert.equal(first.actors[5].name,'大熊');
  first.actors[5].killCount=1;
  board.record(timeout(first));
  assert.equal(roundPoints(first,first.player),600);
  const second=createLiveMatch('hospital-2',2);
  Object.assign(second.player,{killCount:2,deathCount:1,damageDealt:245});
  assert.equal(second.actors[5].name,'Cole');
  second.actors[5].killCount=8;
  const reloaded=createLeaderboard(storage);
  reloaded.record(timeout(second));
  assert.equal(roundPoints(second,second.player),500);
  assert.deepEqual(player(reloaded),{key:'player',name:'你',games:2,wins:1,kills:6,
    deaths:4,damage:723,defuses:1,points:1100});
  const rows=reloaded.rows();
  assert.equal(rows.length,11);
  assert.equal(rows.find(r=>r.key==='hostile:0').points,400);
  assert.equal(rows.find(r=>r.key==='unit:0').points,800);
  assert.deepEqual(rows.filter(r=>r.games===1).map(r=>r.name),['Cole','大熊']);
  assert.deepEqual(board.rows(),rows);
});

test('both sites credit the actual defuser, ties use wins, kills, fewer deaths then identity',()=>{
  const board=createLeaderboard(null),game=createLiveMatch();
  for(const site of game.sites)Object.assign(site,{secured:true,securedBy:game.player.id});
  Object.assign(game,{winner:'unit',status:'won'});
  for(const slot of [1,2,3])game.actors[slot].killCount=4;
  game.actors[1].deathCount=1;
  game.actors[5].killCount=7;
  game.actors[6].killCount=8;
  assert.equal(roundPoints(game,game.player),700);
  board.record(game);
  assert.equal(player(board).defuses,2);
  assert.deepEqual(board.rows().slice(0,6).map(r=>r.key),
    ['hostile:1','unit:2','unit:3','unit:1','player','hostile:0']);
  assert.equal(board.persistent,false);
});

test('separate tabs re-read totals before recording even if match numbers repeat',()=>{
  const storage=store(),a=createLeaderboard(storage),b=createLeaderboard(storage);
  assert.deepEqual(b.rows(),[]);
  a.record(timeout(createLiveMatch()));
  b.record(timeout(createLiveMatch()));
  a.record(timeout(createLiveMatch()));
  assert.equal(player(b).games,3);
  assert.equal(a.persistent,true);
});

test('read errors and exhausted browser storage keep subsequent rounds in memory',()=>{
  const denied=()=>{throw Error('storage denied');};
  const readOnly=createLeaderboard({getItem:denied,setItem:denied});
  readOnly.record(timeout(createLiveMatch()));
  assert.equal(readOnly.persistent,false);
  assert.equal(player(readOnly).games,1);
  const storage=store(),board=createLeaderboard(storage);
  board.record(timeout(createLiveMatch()));
  storage.setItem=denied;
  board.record(timeout(createLiveMatch()));
  board.record(timeout(createLiveMatch()));
  assert.equal(board.persistent,false);
  assert.equal(player(board).games,3);
  assert.equal(player(createLeaderboard(storage)).games,1);
});

test('bad storage cannot inject names, points, unknown slots or impossible win rates',()=>{
  const good={games:3,wins:2,kills:2,deaths:1,damage:211,defuses:0};
  const saved={player:{...good,name:'fake',points:10000},'unit:0':{...good,wins:5},
    'unit:2':{...good,kills:-1},'hostile:4':{...good,damage:'123'},'unit:9':good};
  const board=createLeaderboard({getItem:()=>JSON.stringify(saved)});
  assert.deepEqual(board.rows(),[{key:'player',name:'你',...good,points:800}]);
  for(const raw of ['{','null','[]','"invalid"']){
    const damaged=store();
    const broken=createLeaderboard({getItem:key=>damaged.getItem(key)??raw,setItem:damaged.setItem});
    assert.deepEqual(broken.rows(),[]);
    broken.record(timeout(createLiveMatch()));
    assert.equal(player(broken).games,1);
  }
});
