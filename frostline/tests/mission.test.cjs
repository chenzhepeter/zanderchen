const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../mission.js');
const F=Frost;

test('gates open in sequence and block both movement and fire while closed',()=>{
  for(const {s,unlock} of F.gates){
    const before={x:0,s:s-4,y:F.ground(s)+2.6},after={x:0,s:s+4,y:F.ground(s)+2.6};
    assert.equal(F.walk(before,after,.94,unlock-1),false);
    assert(F.trace(before,after,unlock-1)<1);
    assert(F.walk(before,after,.94,unlock));
    assert.equal(F.trace(before,after,unlock),1);
  }
});

test('movement paths go around the plaza barricade and stay clear of solid scenery',()=>{
  const start={x:0,s:309},end={x:0,s:336};
  assert.equal(F.walk(start,end,.98,4),false);
  const path=F.pathfind(start,end,.98,4);
  assert(path.length>1);
  assert.deepEqual(path.at(-1),end);
  let previous=start;
  for(const p of path){assert(F.walk(previous,p,.98,4));previous=p;}
});

test('placed combatants and both synchronization terminals have room to move',()=>{
  for(const [phase,waves] of F.waves.entries())for(const [,entries] of waves)for(const [x,s,kind] of entries){
    const r=F.enemyTypes[kind].radius;
    const p=F.nearestOpen(x,s,r,phase);
    assert(p&&F.walk(p,p,r,phase));
  }
  for(const id of ['syncLeft','syncRight']){
    const p=F.points[id];
    assert(F.walk(p,p,1.05,4));
    assert(F.pathfind({x:1,s:295},p,1.05,4).length>0);
  }
});

test('a disabled teammate only counts toward the mission while their rescue window is open',()=>{
  const squad=[{hp:30,down:0},{hp:0,down:1},{hp:0,down:0}];
  assert.equal(F.capacity(squad),2);
  squad[1].down=0;
  assert.equal(F.capacity(squad),1);
});

test('armor recovers only after the quiet period, caps at 70%, and never reboots a downed mech',()=>{
  assert.equal(F.recoverArmor(30,100,4.79,.06),30);
  assert(Math.abs(F.recoverArmor(30,100,4.82,.06)-30.048)<.0001);
  assert.equal(F.recoverArmor(69,100,20,1),70);
  assert.equal(F.recoverArmor(94,100,20,1),94);
  assert.equal(F.recoverArmor(0,100,20,1),0);
});

test('squad deployment separates roles and keeps their advance within the objective sector',()=>{
  const posts=[0,1,2].map(i=>F.squadPost(1,i,83));
  assert(new Set(posts.map(p=>p.x)).size===3);
  assert(posts[0].s<posts[1].s&&posts[1].s<posts[2].s);
  assert.deepEqual(F.squadPost(1,0,87),posts[0]);
  assert(F.squadPost(1,0,88).s>posts[0].s);
  assert(F.squadPost(1,2,390).s<145);
});

test('near-miss pressure uses the height and extent of the actual shot',()=>{
  const from={x:0,y:2.8,s:0},impact={x:0,y:2.8,s:12};
  assert.equal(F.shotClearance(from,impact,{x:1,y:2.8,s:8}),1);
  assert(F.shotClearance(from,impact,{x:0,y:6,s:8})>2.15);
  assert.equal(F.shotClearance(from,impact,{x:0,y:2.8,s:19}),Infinity);
});

test('every reinforcement uses an entrance beyond the playable street with a navigable exit',()=>{
  for(const [phase,groups] of F.waves.entries())for(const [,entries] of groups)for(const [x,s,kind] of entries){
    const door=F.entranceFor(phase,x,s), radius=F.enemyTypes[kind].radius;
    assert(door && door.phase===phase && Math.abs(door.x)>27);
    for(const offset of [-2.05,0,2.05]){
      const landing=F.nearestOpen(25.6*door.side,door.s+offset,radius,phase,5);
      assert(landing&&F.walk(landing,landing,radius,phase));
      assert(Math.abs(landing.s-door.s)<4.35);
    }
  }
});

test('raised city routes are reachable by ramps and their high sides stop lateral walking',()=>{
  for(const route of F.decks){
    const id=F.decks.indexOf(route),phase=[1,2,3,4][id];
    const top={x:route.x,s:(route.up+route.down)/2};
    const street={x:route.x+route.w/2+2,s:top.s};
    assert(F.floor(top.x,top.s)-F.floor(street.x,street.s)>2);
    assert.equal(F.walk(street,top,.74,phase),false);
    const from=F.nearestOpen(route.x,route.start-1,.74,phase);
    assert(F.pathfind(from,top,.74,phase).length>0);
    assert(F.trace({...street,y:F.floor(street.x,street.s)+1.2},
      {...top,y:F.ground(top.s)+1.2},phase)<1);
  }
});

test('directional beams, shockwaves and shields distinguish their protected directions',()=>{
  const beam={x:0,s:0,y:3,radius:1.7,end:{x:0,s:14,y:4}};
  assert(F.hazardClearance(beam,{x:.9,s:9})<0);
  assert(F.hazardClearance(beam,{x:2.4,s:9})>0);
  const shock={x:0,s:0,shape:'wave',inner:4,radius:25};
  assert(F.hazardClearance(shock,{x:0,s:2})>0);
  assert(F.hazardClearance(shock,{x:0,s:15})<0);
  const shield={x:0,s:0,yaw:0,kind:'shield'};
  assert(F.forwardArmor(shield,{x:1,s:12}));
  assert.equal(F.forwardArmor(shield,{x:12,s:1}),false);
});

test('checkpoint data validates the completed sector and retains only a usable squad',()=>{
  const valid={phase:4,time:309,hp:81,squad:[21,0,101],rescues:2};
  assert.deepEqual(F.readSave(JSON.stringify(valid)),valid);
  assert.equal(F.readSave(JSON.stringify({...valid,squad:[0,40,0]})),null);
  assert.equal(F.readSave(JSON.stringify({...valid,phase:3})),null);
  assert.equal(F.readSave('broken'),null);
  const upgraded=F.readSave(JSON.stringify({...valid,spent:['gear-start','unknown','gear-start'],special:{rail:100,arc:-4}}));
  assert.deepEqual(upgraded.spent,['gear-start']);
  assert.deepEqual(upgraded.special,{rail:28,arc:0});
});
