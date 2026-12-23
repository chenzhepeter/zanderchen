import { inFlag as inControl } from './conquest.js';

export { inControl };
export const CONTROL_TIME=240;
export const CONTROL_INTERVAL=40;
export const CONTROL_POINT_COUNT=CONTROL_TIME/CONTROL_INTERVAL;
export const CONTROL_RESPAWN=5;
export const CONTROL_TEAM_SIZE=5;

// Sample without replacement, before combat consumes the seeded stream.
// Split points evenly between floors and favour rounds that don't put most of the action
// next to one team's gates. Bound the search even for a pathological seed.
function schedule(game,random){
  const count=CONTROL_POINT_COUNT,centre=game.map.BOUNDS.x2/2;
  let best,penalty=Infinity;
  for(let attempt=0;attempt<24&&penalty>0;attempt++){
    const bag=game.points.slice(),order=[];
    let ground=0,bias=0,cost=0;
    while(order.length<count){
      const [p]=bag.splice(Math.floor(random(game)*bag.length),1);
      if((p.y?order.length-ground:ground)>=count/2)continue;
      const prev=order.at(-1);
      if(prev&&Math.hypot(p.x-prev.x,p.z-prev.z)<13)cost+=2;
      if(prev?.y===p.y&&order.at(-2)?.y===p.y)cost++;
      if(!p.y)ground++;
      bias+=p.x-centre;
      order.push(p);
    }
    cost+=Math.max(0,Math.abs(bias)/count-2);
    if(cost<penalty){best=order;penalty=cost;}
  }
  return best;
}

// Nobody needs to walk to the exact centre (the fountain is solid). Take
// distinct, reachable positions on the near rim, both flanks and far rim.
function positions(game,point){
  const nodes=game.nav.nodes.filter(n=>n.links.length&&Math.abs(n.y-point.y)<.1
    &&Math.hypot(n.x-point.x,n.z-point.z)<point.radius-.35);
  const posts={unit:[],hostile:[]},taken=[];
  for(const team of ['unit','hostile']){
    const side=team==='unit'?-1:1;
    for(const angle of [0,1.2,-1.2,2.16,-.52]){
      // Mirror west/east while keeping equivalent roles at the same
      // depth from the market and cinema entrances.
      const x=point.x+side*point.radius*.82*Math.cos(angle),z=point.z+point.radius*.82*Math.sin(angle);
      let best=null,score=Infinity;
      for(const n of nodes){
        const d=(n.x-x)**2+(n.z-z)**2;
        if(d>=score||taken.some(p=>Math.hypot(p.x-n.x,p.z-n.z)<1.25))continue;
        score=d;best=n;
      }
      if(!best)throw new Error('Insufficient control positions at '+point.name);
      taken.push(best);
      posts[team].push({x:best.x,y:best.y,z:best.z});
    }
  }
  return posts;
}

export function assignControl(game,a){
  const p=game.activePoint;
  a.siteCall=p.call;
  a.controlPost=p.posts[a.team][a.controlRole];
  a.plan=a.navStep=a.avoid=a.breach=a.via=null;
  a.stalledFor=0;
  // Let the first wave take the shortest navigable path. A changing pair
  // of flankers can take a nearby alternative without doubling back mid-flight.
  if(a===game.player||a.y===p.y||game.map.stairsAt(a.x,a.z)||game.pointRemaining<12||
      (a.controlRole+game.flankOffset)%CONTROL_TEAM_SIZE>1)return;
  const up=p.y>0;
  const choices=game.map.ROUTES.map(r=>{
    const [sx,sz]=r.at(up?0:1),[x,z]=r.at(up?1:0);
    const cost=Math.hypot(a.x-sx,a.z-sz)+r.length+Math.hypot(x-a.controlPost.x,z-a.controlPost.z);
    return {x,y:p.y,z,cost};
  }).sort((u,v)=>u.cost-v.cost);
  if(choices[1].cost<=choices[0].cost+12)a.via=choices[1];
}

export function controlGoal(a){
  if(a.via){
    if(Math.abs(a.y-a.via.y)>.12&&Math.hypot(a.x-a.via.x,a.y-a.via.y,a.z-a.via.z)>1.4)return a.via;
    a.via=null;
  }
  return a.controlPost;
}

// Face the open end of the spawn screen, including on a late reinforcement.
export function controlYaw(game,a){
  const gate=game.spawnOptions[a.team][a.startIndex];
  return Math.atan2(gate.x+(a.team==='unit'?13:-13)-a.x,a.z-gate.z+(a.startIndex?10:-10));
}

function activate(game){
  game.activePoint=game.rotation.shift();
  game.pointHistory.push(game.activePoint);
  game.flankOffset=(game.flankOffset+2)%CONTROL_TEAM_SIZE;
  game.pointRemaining=CONTROL_INTERVAL;
  for(const a of game.actors)assignControl(game,a);
}

export function initControl(game,random){
  game.mode='control';
  game.remaining=CONTROL_TIME;
  game.scores={unit:0,hostile:0};
  game.controlTime={unit:0,hostile:0};
  game.points=game.map.POINTS.map(p=>({...p,posts:positions(game,p),occupant:null,contested:false,
    scores:{unit:0,hostile:0}}));
  game.rotation=schedule(game,random);
  game.pointHistory=[];
  game.flankOffset=Math.floor(random(game)*CONTROL_TEAM_SIZE);
  for(const team of ['unit','hostile']){
    const squad=game.actors.filter(a=>a.team===team);
    squad.sort((a,b)=>Number(a.loadout.primary===2)-Number(b.loadout.primary===2)||a.slot-b.slot);
    squad.forEach((a,i)=>{a.controlRole=i;a.controlScore=0;a.controlTime=0;});
  }
  activate(game);
}

function occupy(game,dt){
  const point=game.activePoint;
  let team=null;
  point.contested=false;
  for(const a of game.actors){
    if(!inControl(a,point))continue;
    if(team&&team!==a.team){
      point.contested=true;
      point.occupant=null;
      return;
    }
    team=a.team;
  }
  point.occupant=team;
  if(!team||!dt)return;
  // Fractional possession pauses during a contest. Teammates share one
  // clock but earn individual credit only for their own time in the zone.
  game.controlTime[team]+=dt;
  const total=Math.floor(game.controlTime[team]+1e-8);
  point.scores[team]+=total-game.scores[team];
  game.scores[team]=total;
  for(const a of game.actors)if(inControl(a,point)){
    a.controlTime+=dt;
    a.controlScore=Math.floor(a.controlTime+1e-8);
  }
}

export function updateControl(game,dt){
  // A straddling frame pays the outgoing point first. Refresh occupancy on
  // the new point even if the cut landed exactly on the frame boundary.
  while(true){
    const step=Math.min(game.pointRemaining,dt);
    occupy(game,step);
    game.pointRemaining-=step;
    if(game.pointRemaining>1e-8)return;
    game.pointRemaining=0;
    if(!game.rotation.length)return;
    dt-=step;
    game.activePoint.occupant=null;
    game.activePoint.contested=false;
    activate(game);
    game.events.push({type:'controlChanged',point:game.activePoint});
  }
}

export function controlResult(game){
  const {unit,hostile}=game.scores;
  const winner=unit===hostile?null:unit>hostile?'unit':'hostile';
  return {winner,reason:winner?'时间到，控制点积分较高的一方获胜':'双方控制点积分相同，平局'};
}
