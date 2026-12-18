import { block, UPPER } from './tower.js';

// The leading end enters the west tunnel at 2:00 and 1:00. At 20 m/s
// the 80 m consist covers any one sight line for four seconds.
const arrivals=[120,60];
export const TRACK_Z=36.5;
export const TRAIN_LENGTH=80;
const speed=20;

export function updateExpress(game,previous){
  const t=game.remaining;
  const arrival=t>90?arrivals[0]:arrivals[1];
  game.trainWarning=t>arrival&&t<=arrival+3;
  if(game.trainWarning&&previous>arrival+3)game.events.push({type:'trainWarning'});
  const front=(arrival-t)*speed;
  if(front<0||front>game.map.BOUNDS.x2+TRAIN_LENGTH){
    if(game.express){
      game.rays.splice(game.rays.indexOf(game.express),1);
      game.express=null;
    }
    return;
  }
  // The tracks are always fenced. Only the ray list changes, so the nav
  // graph and its distance fields survive the entire pass.
  if(!game.express){
    game.express=block(0,TRACK_Z,TRAIN_LENGTH,3.5,3.5,0,'express');
    game.rays.push(game.express);
  }
  game.express.x=front-TRAIN_LENGTH/2;
}

const hall=(x,z)=>({x,z,y:UPPER});
const platform=(x,z)=>({x,z,y:0});
// These waypoints are mid-route commitments, never opponent positions.
const lanes={
  train:[platform(23.5,15.5),platform(42,15.5),platform(66.5,15.5)],
  north:[platform(32,6),platform(52,7),platform(73.5,7)],
  south:[platform(40,27),platform(48,32),platform(67,32)],
  gates:[hall(35,27),hall(46,16),hall(61,17)],
  market:[hall(31,45),hall(52,46),hall(66,40)],
  bypass:[platform(28,50),platform(67,42.5),hall(82,39)],
  escalator:[platform(46,32),hall(46,20)],
};

function chooseLane(game,a,site){
  const slot=a.openingSlot,night=game.variant.id==='metro-night';
  const busy=lane=>game.actors.filter(b=>b!==a&&b.team==='unit'&&b.hp>0&&b.station?.lane===lane&&b.station.active).length;
  // After two unsuccessful runs, try the other approach on the same floor.
  const alternate=(slot%4>=2)!==(a.life%4>=2);
  if(site.call==='A'){
    if(a.y>2)return null;
    // On the split layout the north service entrance leads straight to A.
    // Use it before sending a reserve or the third starter across the tracks.
    if(night&&(a.z<10||slot===4||game.remaining<42)&&busy('north')<2)return 'north';
    if(!alternate&&busy('train')<2)return 'train';
    return night?'south':'north';
  }
  if(a.y<2)return 'escalator';
  if(night&&a.life>0&&a.z>25&&!busy('market'))return 'market';
  if(!busy('bypass')&&game.remaining>50&&(slot===4||a.life>0&&a.life%3===1&&alternate))return 'bypass';
  return alternate?'market':'gates';
}

export function stationApproach(game,a,site){
  let plan=a.station;
  if(!plan||plan.life!==a.life){
    a.via=null;
    const lane=a.x<20?chooseLane(game,a,site):null;
    plan=a.station={lane,life:a.life,site:site.call,at:0,active:!!lane,until:game.time+(lane==='bypass'?35:23)};
  }
  if(!plan.active)return null;
  if(plan.site!==site.call||game.time>plan.until||game.remaining<25||site.hold>0){
    plan.active=false;
    return null;
  }
  const path=lanes[plan.lane],p=path[plan.at];
  if(Math.hypot(a.x-p.x,a.y-p.y,a.z-p.z)<1.6)plan.at++;
  if(plan.at===path.length){
    plan.active=false;
    return null;
  }
  return path[plan.at];
}
