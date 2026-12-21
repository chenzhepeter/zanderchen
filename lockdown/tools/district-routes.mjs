import { pathToFileURL } from 'node:url';
import { createMatch, distance, nearestNode, RESPAWN_TIME } from '../match.js';
import { districts } from '../districts.js';

const sprint=7.55;

// routeBetween minimizes hops. Use Dijkstra on the same undirected links
// to charge the true length of diagonal moves and elevation changes.
function metresTo(game,site){
  const {nodes}=game.nav,goal=nearestNode(game,site);
  const costs=new Float64Array(nodes.length).fill(Infinity);
  const queue=new Set([goal.id]);
  costs[goal.id]=distance(site,goal);
  while(queue.size){
    let best;
    for(const id of queue)if(best===undefined||costs[id]<costs[best])best=id;
    queue.delete(best);
    for(const id of nodes[best].links){
      const next=costs[best]+distance(nodes[best],nodes[id]);
      if(next<costs[id]){
        costs[id]=next;
        queue.add(id);
      }
    }
  }
  return p=>{
    const start=nearestNode(game,p);
    return costs[start.id]+distance(start,p);
  };
}

export function returnRoutes(game,site){
  const metres=metresTo(game,site);
  const fastest=team=>game.spawnOptions[team].map((p,i)=>{
    const length=metres(p);
    return {number:i+1,length,time:RESPAWN_TIME[team]+length/sprint};
  }).sort((a,b)=>a.length-b.length)[0];
  const attack=fastest('unit'),guard=fastest('hostile');
  return {metres,attack,guard,lead:attack.time-guard.time};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const leg=p=>p.number+' 号 · '+p.length.toFixed(1)+' m';
  for(const map of Object.values(districts))for(const layout of map.VARIANTS){
    const game=createMatch(layout.id,1,0,{seed:1});
    for(const site of game.sites){
      const {attack,guard,lead}=returnRoutes(game,site);
      const pt=site.call+' '+site.name+' ('+site.x.toFixed(1)+', '+site.z.toFixed(1)+')';
      console.log('| '+[layout.name,pt,leg(attack),leg(guard),lead.toFixed(2)+' s'].join(' | ')+' |');
    }
  }
}
