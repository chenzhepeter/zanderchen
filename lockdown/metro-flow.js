import { UPPER } from './metro.js';

const platform=(x,z)=>({x,z,y:0}),hall=(x,z)=>({x,z,y:UPPER});
// Each waypoint is public terrain, never an enemy position. Reach the
// station through the tunnels before committing to a staircase or car.
const lanes={
  train:[platform(40,18.5),platform(49.5,18.5),platform(59,18.5)],
  north:[platform(39,14.5),platform(50,14.5),platform(61,14.5)],
  rail:[platform(41,28),platform(59,22),platform(66.5,18.5)],
  tail:[platform(41,17),hall(50,3)],
  escape:[platform(28,48.5),platform(52,48.5),hall(55,38)],
  south:[platform(44,29),platform(70,33),hall(71,45)],
  bridge:[platform(44,26),platform(62,14),hall(62,3)],
};

function chooseLane(game,a,site){
  const slot=a.openingSlot,split=game.variant.id==='metro-night';
  const busy=lane=>game.actors.some(b=>b!==a&&b.team==='unit'&&b.hp>0&&b.station?.lane===lane&&b.station.active);
  const escape=a.z>40;
  // Prefer a nearby approach on respawn, rotating away from the lane of
  // a failed run. A turn through either cross-passage remains possible.
  if(site.call==='A'){
    if(escape)return 'rail';
    const order=slot===4||split&&slot===0?['north','train','rail']:
      slot===2?['rail','north','train']:['train','north','rail'];
    return order.find(k=>!busy(k)&&k!==a.station?.lane)??order[0];
  }
  if(escape)return 'escape';
  const order=slot===3?['escape','south','bridge']:split?['south','escape','tail']:['tail','bridge','south'];
  return order.find(k=>!busy(k)&&k!==a.station?.lane)??order[0];
}

export function stationApproach(game,a,site){
  let plan=a.station;
  if(!plan||plan.life!==a.life){
    a.via=null;
    const lane=a.x<36?chooseLane(game,a,site):null;
    plan=a.station={lane,life:a.life,site:site.call,at:0,active:!!lane,until:game.time+23};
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
