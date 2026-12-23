export const CONQUEST_TIME=240;
export const CONQUEST_RESPAWN=5;
export const INITIAL_TICKETS=100;
export const FLAG_RADIUS=6;
export const FLAG_SECONDS=5;
export const TEAM_SIZE=8;

const teams=['unit','hostile'];
const homeFlag={unit:'A',hostile:'D'};
const farFlag={unit:'D',hostile:'A'};
const raidSize=3;

export function inFlag(a,flag){
  return a.hp>0&&Math.abs(a.y-flag.y)<.9
    &&(a.x-flag.x)**2+(a.z-flag.z)**2<=(flag.radius??FLAG_RADIUS)**2;
}

export function initConquest(game){
  game.mode='conquest';
  game.remaining=CONQUEST_TIME;
  game.tickets={unit:INITIAL_TICKETS,hostile:INITIAL_TICKETS};
  game.flags=game.map.FLAGS.map(f=>({...f,owner:null,raising:null,progress:0,contested:false,occupant:null}));
  game.forwardFlag=game.flags.find(f=>f.spawn);
  game.raids={unit:{next:20},hostile:{next:20}};
  game.respawnBlocked=team=>game.flags.every(f=>f.owner&&f.owner!==team);
}

// Never mutate the map's permanent bases. A contested pole still belongs
// to its owner until the flag is fully lowered.
function syncReinforcements(game){
  const flag=game.forwardFlag;
  if(!flag)return;
  for(const team of teams){
    const bases=team==='unit'?game.map.ATTACK_SPAWNS:game.map.GUARD_SPAWNS;
    const available=flag.owner===team;
    if(available===(game.spawnOptions[team].length>bases.length))continue;
    game.spawnOptions[team]=available?[...bases,flag.spawn]:bases;
    const p=game.player;
    if(p.team===team&&!game.spawnOptions[team][p.spawnChoice])p.spawnChoice=p.homeSpawn??0;
  }
}

// Height is physical pole progress. An owned flag stays owned until the
// cloth touches the ground. Carry a fractional tick into the next phase.
export function updateFlags(game,dt){
  for(const f of game.flags){
    let team=null;
    f.contested=false;
    for(const a of game.actors){
      if(!inFlag(a,f))continue;
      if(team&&team!==a.team){f.contested=true;break;}
      team=a.team;
    }
    f.occupant=f.contested?null:team;
    if(!f.occupant)continue;
    let change=dt/FLAG_SECONDS;
    const cloth=f.owner??f.raising;
    if(cloth&&cloth!==team){
      if(change+1e-8<f.progress){f.progress-=change;continue;}
      change=Math.max(0,change-f.progress);
      f.progress=0;
      if(f.owner){
        f.owner=null;
        game.events.push({type:'flagNeutralized',team,flag:f});
        game.coordinateAt=0;
      }
      f.raising=null;
      if(change<1e-8)continue;
    }
    if(!f.owner)f.raising=team;
    f.progress+=change;
    if(f.progress<1-1e-8)continue;
    f.progress=1;
    if(f.owner)continue; // Repairing a partially lowered friendly flag.
    f.owner=team;
    f.raising=null;
    for(const a of game.actors)if(inFlag(a,f))a.captures++;
    game.events.push({type:'flagCaptured',team,flag:f});
    game.coordinateAt=0;
  }
  syncReinforcements(game);
}

export function conquestResult(game){
  const {tickets}=game;
  // A wipe while locked leaves nobody who can return to lower a flag.
  for(const team of teams){
    if(tickets[team]>0&&game.respawnBlocked(team)&&!game.actors.some(a=>a.team===team&&a.hp>0)){
      tickets[team]=0;
      return {winner:game.flags[0].owner,reason:'五旗封锁，失去增援的一方全员阵亡'};
    }
  }
  if(tickets.unit&&tickets.hostile&&game.remaining>0)return null;
  const winner=tickets.unit===tickets.hostile?null:tickets.unit>tickets.hostile?'unit':'hostile';
  const reason=!winner?'双方剩余兵力相同，平局'
    :!tickets.unit||!tickets.hostile?'一方兵力耗尽':'倒计时归零，剩余兵力较多的一方获胜';
  return {winner,reason};
}

// Public flag state, friendly assignments and route length are the only
// strategic inputs. In particular, bots cannot see hidden enemy positions.
function flagPriority(team,flag){
  if(flag.contested)return 4;
  if(flag.spawn)return flag.owner===team?(flag.progress<1?4.5:1.55):3.95;
  // Both edge bases are a short sprint from their nearest flag. Send the
  // guards forward and call them back in the last second of a lowering.
  if(flag.call===homeFlag[team]&&flag.owner===team)return flag.progress<.22?4:.35;
  if(flag.call===farFlag[team]&&flag.owner&&flag.owner!==team)return 3.75;
  if(flag.owner===team)return flag.progress<1?4:1;
  if(flag.raising&&flag.raising!==team)return 3.7;
  return flag.owner?2.35:3;
}

export function flagLoad(team,flag,count){
  return (count+1)*78/flagPriority(team,flag)-(count?0:48);
}

function assign(bot,flag){
  if(bot.siteCall===flag.call)return;
  bot.siteCall=flag.call;
  bot.navStep=null;
  bot.plan=null;
}

// A lone runner tends to be recalled to a nearer pole at the first alarm.
// Commit a small group for one crossing, without calling replacements on
// death. Squads that lose their foothold regroup before sending another.
function raid(game,team,squad,jobs,available){
  const state=game.raids[team];
  const home=jobs.find(j=>j.flag.call===homeFlag[team]);
  const away=jobs.find(j=>j.flag.call===farFlag[team]);
  if(away.flag.owner===team||home.flag.owner!==team){
    state.group=null;
    return;
  }
  // The player and an overwatching marksman are outside this squad. Leave
  // one available runner per flag between the safe home and the raid target.
  const reserves=jobs.length-2;
  if(game.time>=state.next&&squad.length>=raidSize+reserves&&!home.flag.contested&&!home.flag.occupant){
    // Pair the closest fighters with runners who push through contacts
    // (the same slots that keep moving under fire in updateBot).
    const score=i=>away.costs[i]-(squad[i].slot%3===0?55:0);
    const candidates=[...available].filter(i=>away.costs[i]>=0&&squad[i].siteCall!==home.flag.call)
      .sort((i,j)=>score(i)-score(j));
    state.group=candidates.slice(0,raidSize).map(i=>({bot:squad[i],life:squad[i].life}));
    state.until=game.time+21;
    state.next=game.time+36;
  }
  if(!state.group||game.time>=state.until)return;
  for(const {bot,life} of state.group){
    const i=squad.indexOf(bot);
    if(i<0||bot.life!==life||away.costs[i]<0)continue;
    assign(bot,away.flag);
    away.count++;
    available.delete(i);
  }
}

// Assign the closest available bot to each job. Diminishing returns spread
// reinforcements across lanes. A useful incumbent keeps its heading rather
// than turning back every time a teammate respawns.
export function coordinateFlags(game,routeCost){
  game.coordinateAt=game.time+1.5;
  for(const team of teams){
    // An overwatching marksman is not a runner for the capture circle.
    const squad=game.actors.filter(a=>a!==game.player&&a.team===team&&a.hp>0&&!a.perch);
    const jobs=game.flags.map(flag=>({
      flag,
      count:Number(game.player.team===team&&inFlag(game.player,flag)),
      costs:squad.map(a=>routeCost(a,flag)),
    }));
    const available=new Set(squad.keys());
    raid(game,team,squad,jobs,available);
    while(available.size){
      let best=Infinity,job,index;
      for(const task of jobs){
        const load=flagLoad(team,task.flag,task.count);
        for(const i of available){
          const a=squad[i],cost=task.costs[i];
          if(cost<0)continue;
          const sticking=a.siteCall===task.flag.call?12:0;
          const score=cost-sticking+load;
          if(score<best){job=task;index=i;best=score;}
        }
      }
      if(!job)break;
      assign(squad[index],job.flag);
      job.count++;
      available.delete(index);
    }
  }
}
