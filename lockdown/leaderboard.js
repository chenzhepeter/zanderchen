import { profileFor } from './roster.js';

const points=stats=>100*stats.kills+200*(stats.captures??stats.defuses)+300*stats.wins;

function roundStats(game,actor){
  return {
    games:1,wins:Number(game.winner===actor.team),kills:actor.killCount,
    deaths:actor.deathCount,damage:actor.damageDealt,
    ...(game.mode==='conquest'?{captures:actor.captures,draws:Number(game.status==='draw')}:
      {defuses:game.sites.filter(s=>s.secured&&s.securedBy===actor.id).length}),
  };
}

export function roundPoints(game,actor){
  return points(roundStats(game,actor));
}

export function createLeaderboard(storage,conquest=false){
  const storageKey=conquest?'lockdown-conquest-leaderboard-v1':'lockdown-leaderboard-v1';
  const fields=['games','wins','kills','deaths','damage',...(conquest?['captures','draws']:['defuses'])];
  // Identity follows the team slot through respawns and side changes.
  const names={player:profileFor('unit',0,true).name};
  for(const team of ['unit','hostile'])for(let slot=0;slot<(conquest?10:5);slot++)
    names[team+':'+slot]=profileFor(team,slot,false).name;
  function valid(key,row){
    return Object.hasOwn(names,key)&&row&&row.games>0&&
      fields.every(k=>Number.isSafeInteger(row[k])&&row[k]>=0)&&
      (conquest?row.wins+row.draws<=row.games:row.wins<=row.games&&row.defuses<=row.games*2)&&
      Number.isSafeInteger(points(row));
  }
  if(storage===undefined){
    try{storage=globalThis.localStorage;}catch{storage=null;}
  }
  const recorded=new WeakSet();
  let totals={};

  // Refresh before each result so a round finished in another tab is included.
  function refresh(){
    if(!storage)return;
    let raw;
    try{raw=storage.getItem(storageKey);}catch{storage=null;return;}
    if(raw===null){totals={};return;}
    let saved;
    try{saved=JSON.parse(raw);}catch{return;}
    if(!saved||typeof saved!=='object'||Array.isArray(saved))return;
    const next={};
    for(const [key,row] of Object.entries(saved)){
      if(valid(key,row))next[key]=Object.fromEntries(fields.map(k=>[k,row[k]]));
    }
    totals=next;
  }
  function record(game){
    if((game.mode==='conquest')!==conquest||recorded.has(game))return false;
    const draw=conquest&&game.status==='draw'&&game.winner===null;
    if(!draw&&(!['won','lost'].includes(game.status)||!['unit','hostile'].includes(game.winner)))return false;
    refresh();
    for(const actor of game.actors){
      const key=actor===game.player?'player':actor.team+':'+actor.slot;
      const delta=roundStats(game,actor),row=totals[key]??={};
      for(const k of fields)row[k]=(row[k]??0)+delta[k];
    }
    recorded.add(game);
    // If writing fails, keep updating this tab's copy without reloading stale totals.
    try{storage?.setItem(storageKey,JSON.stringify(totals));}catch{storage=null;}
    return true;
  }
  function rows(){
    refresh();
    return Object.entries(totals).map(([key,row])=>({key,name:names[key],...row,points:points(row)}))
      .sort((a,b)=>b.points-a.points||b.wins-a.wins||b.kills-a.kills||a.deaths-b.deaths||a.key.localeCompare(b.key));
  }
  return {record,rows,get persistent(){return !!storage;}};
}
