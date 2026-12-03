(() => {
  const C = Songgufeng;
  const squadOrders = {
    follow:{ label:'分散跟上', range:31, seconds:37, limit:4 },
    hold:{ label:'就地掩护', range:34, seconds:31, limit:4 },
    support:{ label:'呼叫支援', range:49, seconds:25, limit:3 },
  };
  const allies = {
    0: [[-3,18],[-9,23],[3,22]],
    1: [[-16,40],[-11,47],[-20,43],[-4,36],[-23,52],[-14,58],[-1,48],[-24,33]],
    2: [[-24,82],[-34,98],[2,98],[-9,144]],
    3: [[-12,173],[-26,187]],
    4: [[-29,198],[-23,204],[-17,210],[-12,211],[-26,219],[-12,224],[-20,229],[-6,226],[-34,217]],
  };
  const waves = {
    1: [[7,0,54,5,36],[13,12,55,5,42],[19,20,43,4,45],[30,9,62,4,63],
      [39,24,55,5,72],[51,4,58,4,75],[57,20,47,5,77]],
    2: [[3,15,88,4,110],[13,-36,109,4,135],[18,20,113,4,160],[28,-28,135,4,165],
      [40,12,143,4,165]],
    3: [[4,4,171,3,36],[11,-36,186,3,41]],
    4: [[6,7,211,5,42],[13,16,224,5,45],[23,4,231,4,54],[39,-43,217,5,72],
      [51,-36,233,5,91],[62,-36,205,4,101],[74,9,218,5,111],[89,17,229,5,129],
      [98,-43,226,5,142],[109,-40,215,5,146],[116,6,224,5,149],[128,8,233,5,150]],
  };

  function createBattle(scene, world, feedback) {
    const T = THREE, rng = C.random(797310);
    const members = [], active = [], targets = [], traffic = [];
    let nextVoice=0;
    const eye = new T.Vector3(), aim = new T.Vector3();
    for (const [stage, arrivals] of Object.entries(allies)) {
      for (const [x,s] of arrivals) register(+stage, 'ally', x,s,0,Infinity);
    }
    for (const [stage, arrivals] of Object.entries(waves)) {
      for (const [starting,x,s,count,end] of arrivals) {
        for(let j=0;j<count;j++) {
          const sx=x+(j%3-1)*3.35+(rng()-.5)*1.3, ss=s+Math.floor(j/3)*3.9+(rng()-.5)*1.45;
          register(+stage,'enemy',sx,ss,starting+j*.86,end+j*.45,(j%3-1)*2.9);
        }
      }
    }

    function register(stage,team,x,s,start,end,lane=0) {
      const id=members.length;
      const unit=C.actor(scene,team,x,s,team==='ally'?-1.2:1.9,id,world);
      const side=x < -17 ? -1 : 1;
      const offset=11+(id%6)*1.15+lane;
      const origin=team==='enemy' ? {x:side*(81+(id%5)*1.2),s:C.clamp(s+offset,-15,262)} : {x,s};
      const entry=world.openPosition(origin.x,origin.s,C.bodyRadius,true)??origin;
      const path=team==='enemy' ? [
        {x:side*(57+(id%4)*1.8),s:C.clamp(s+offset*.8,-15,262)},
        {x:x+side*(13+(id%3)*2),s:s+offset*.36},
        {x,s},
      ].map(point=>world.openPosition(point.x,point.s,C.bodyRadius,true)??point) : [];
      let runUp=0, previous=entry;
      for(const point of path) { runUp+=dist(previous,point)/4.35; previous=point; }
      Object.assign(unit,{stage,team,homeX:x,homeS:s,start,end,id,entry,path,runUp:runUp+2.9});
      members.push(unit);
    }

    function reset() {
      active.length=0;
      targets.length=0;
      traffic.length=0;
      nextVoice=0;
      for(const a of members) {
        Object.assign(a,{x:a.entry.x,s:a.entry.s,yaw:a.team==='ally'?-1.15:a.entry.x>0?1.65:-1.65,
          health:a.team==='ally'?3:2,height:1.30,death:null,deathHeading:null,flinch:0,fire:0,moving:0,awake:false,
          cover:null, suppression:0, pressureFrom:null, check:0, cooldown:.3+rng()*1.1, visible:false, target:null,
          coverStall:0, blockedCover:null, coverCheck:0,state:'idle',march:'waiting',waypoint:0,
          closedPath:0,aimAge:0,aimingAtPlayer:false,ammoDrop:null, pace:0, order:null, voiceWait:0,
          attention:null, heard:null, evadeGoal:null, evadeFor:0, evadeCheck:0, laneGoal:null, laneCheck:0});
        C.pose(a,0,'idle');
        a.root.visible=false;
      }
    }

    function dist(a,b) { return Math.hypot(a.x-b.x,a.s-b.s); }
    function turn(a,b,dt,speed=6.0) {
      const diff=Math.atan2(a.x-b.x,b.s-a.s)-a.yaw;
      a.yaw+=Math.atan2(Math.sin(diff),Math.cos(diff))*Math.min(1,dt*speed);
    }

    function step(a, goal, speed, dt, look = null) {
      const distance=dist(a,goal);
      a.pace=Math.min(a.pace,a.moving+.42);
      a.pace=C.mix(a.pace,Math.min(speed,.68+distance*2.4),1-Math.exp(-dt*8));
      const amount=Math.min(distance,a.pace*dt);
      const nearby=traffic.filter(other=>other!==a && other.health>0 &&
        Math.abs(other.x-a.x)<3.5 && Math.abs(other.s-a.s)<3.5);
      const direction=Math.atan2(goal.x-a.x,goal.s-a.s);
      const side=(a.id+Math.floor(a.closedPath))%2===0?1:-1;
      let best=null, bestScore=-Infinity;
      if(amount>.001) for(let turnIndex=0;turnIndex<9;turnIndex++) {
        const offset=turnIndex===0?0:Math.ceil(turnIndex/2)*.46*side*(turnIndex%2?1:-1);
        const x=a.x+Math.sin(direction+offset)*amount, s=a.s+Math.cos(direction+offset)*amount;
        if(!world.canTraverse(a.x,a.s,x,s,C.bodyRadius,true)) continue;
        let penalty=0;
        for(const unit of nearby) {
          const gap=Math.hypot(unit.x-x,unit.s-s), old=dist(unit,a);
          if(gap>=old) continue;
          if(gap<.77) { penalty=Infinity; break; }
          const room=unit.team===a.team?2.20:1.35;
          penalty+=Math.max(0,room-gap)*(old-gap)*1.75;
        }
        const score=distance-Math.hypot(goal.x-x,goal.s-s)-penalty-.035*amount*Math.abs(offset);
        if(score>bestScore) { bestScore=score; best={x,s}; }
        if(turnIndex===0 && penalty===0) break;
      }
      if(!best) {
        a.pace*=Math.exp(-dt*11);
        a.moving*=Math.exp(-dt*10);
        return false;
      }
      turn(a,look??best,dt,look?7.4:6.5);
      a.x=best.x;
      a.s=best.s;
      a.moving=C.mix(a.moving,amount/dt,1-Math.exp(-dt*8));
      return true;
    }

    function visible(x,s,height,target) {
      eye.set(x,C.ground(x,s)+height,-s);
      aim.set(target.x,C.ground(target.x,target.s)+target.height,-target.s);
      return !world.occludes(eye,aim);
    }

    function clearRoute(a, goal) {
      return world.canTraverse(a.x,a.s,goal.x,goal.s,C.bodyRadius,true);
    }

    function blastClearance(point, strikes) {
      let clearance=12;
      for(const blast of strikes) clearance=Math.min(clearance,dist(point,blast)-blast.radius);
      return clearance;
    }

    function escapeGoal(a, blast, strikes) {
      const outward=Math.atan2(a.x-blast.x,a.s-blast.s)+(dist(a,blast)<.1?a.id*2.4:0);
      let best=null, score=-Infinity;
      for(const reach of [3.2,6.4,9.5]) for(let j=0;j<10;j++) {
        const angle=outward+j*Math.PI/5;
        const goal={x:a.x+Math.sin(angle)*reach,s:a.s+Math.cos(angle)*reach};
        if(!clearRoute(a,goal)) continue;
        const margin=blastClearance(goal,strikes);
        let crowd=0;
        for(const other of traffic) {
          if(other===a || other.health<=0) continue;
          crowd+=Math.max(0,2.3-dist(goal,other.evadeGoal??other))*.9;
        }
        const value=(margin>=.8?6:0)+Math.min(3,margin)-reach*.30-crowd;
        if(value>score) { best=goal; score=value; }
      }
      return best;
    }

    function evade(a,strikes,player,dt) {
      const blast=strikes.find(p=>dist(a,p)<p.radius+(a.evadeGoal && dist(a,a.evadeGoal)>.55?2.2:.95));
      if(!blast) {
        a.evadeFor=a.evadeCheck=0;
        a.evadeGoal=null;
        return false;
      }
      a.evadeFor+=dt;
      if(a.evadeFor<.11+(a.id%5)*.055 && blast.remaining>.68) return false;
      a.evadeCheck-=dt;
      if(a.evadeCheck<=0) {
        a.evadeCheck=.39+(a.id%3)*.08;
        a.evadeGoal=escapeGoal(a,blast,strikes);
      }
      a.cover=null;
      a.laneGoal=null;
      a.attention=blast;
      if(a.evadeFor<.51) callout(a,'cover',blast,player);
      if(a.evadeGoal) step(a,a.evadeGoal,5.6,dt);
      else a.moving*=Math.exp(-dt*9);
      finishAim(a,false,dt);
      a.state=a.evadeGoal?'evade':'crouch';
      C.pose(a,dt,a.state);
      return true;
    }

    function sideLane(a, threat, strikes) {
      const home={x:a.homeX,s:a.homeS};
      const direction=Math.atan2(threat.x-a.x,threat.s-a.s);
      const side=a.id%2===0?1:-1;
      let best=null, score=-Infinity;
      for(const offset of [1.05*side,-1.05*side,1.73*side,-1.73*side]) for(const reach of [3.4,6.8]) {
        const x=a.x+Math.sin(direction+offset)*reach, s=a.s+Math.cos(direction+offset)*reach;
        const goal={x,s};
        if(dist(goal,home)>24 || blastClearance(goal,strikes)<1 || !clearRoute(a,goal)) continue;
        if(traffic.some(other=>other!==a && dist(goal,other.laneGoal??other)<2.3)) continue;
        if(!visible(x,s,1.45,threat)) continue;
        const screened=!visible(x,s,.84,threat);
        const value=(screened?2.75:0)-reach*.22-Math.abs(offset)*.24;
        if(value>score) { best=goal; score=value; }
      }
      return best;
    }

    function spot(a, threat, radius, strikes) {
      const options=[];
      for(const p of world.cover) {
        const travel=dist(p,a);
        if(travel>radius || travel<.58 || p===a.blockedCover || dist(p,{x:a.homeX,s:a.homeS})>33 ||
          blastClearance(p,strikes)<1.1) continue;
        if(a.order?.type==='hold' && dist(p,a.order.anchor)>12) continue;
        if(active.some(other=>other!==a && other.health>0 && (dist(other,p)<1.40 ||
          other.team===a.team && other.cover && dist(other.cover,p)<2.0))) continue;
        const terrainScore=p.quality*1.7-travel*.24;
        options.push({point:p,score:terrainScore});
      }
      options.sort((a,b)=>b.score-a.score);
      let best=null, score=-Infinity;
      for(const {point:p,score:base} of options.slice(0,15)) {
        if(!world.canWalk(p.x,p.s,C.bodyRadius,true)) continue;
        if(visible(p.x,p.s,.81,threat)) continue;
        const useful=visible(p.x,p.s,1.55,threat);
        const distanceChange=dist(p,threat)-dist(a,threat);
        const value=base+(useful?.95:0)+C.clamp(distanceChange*.11,-1.1,1.1);
        if(value>score) { best=p; score=value; }
      }
      return best;
    }

    function acquire(a, player, range) {
      const rivals=active.filter(other=>other.health>0 && other.team!==a.team && dist(a,other)<range);
      if(a.team==='enemy' && dist(a,player)<range) rivals.push(player);
      const score=other=>dist(a,other)+(other.player?3:0) - (other===a.target?2.1:0) -
        (other===a.pressureFrom && a.suppression>0?4:0)+active.filter(unit=>unit!==a&&unit.team===a.team&&
          (unit.target===other||unit.target?.player&&other.player)&&unit.visible).length*2.35;
      const tracked=rivals.map(other=>({other,score:score(other)})).sort((p,q)=>p.score-q.score);
      for(const {other} of tracked.slice(0,5)) {
        if(visible(a.x,a.s,1.48,other)) return {target:other,inSight:true};
      }
      return {target:tracked[0]?.other||null,inSight:false};
    }

    function callout(actor,event,target,player) {
      if(nextVoice>0 || actor.voiceWait>0 || dist(actor,player)>45) return;
      if(feedback.call?.(actor,event,target)) {
        actor.voiceWait=13;
        nextVoice=6.2;
      }
    }

    function issueOrder(type,player,stage) {
      const spec=squadOrders[type];
      if(!spec || stage===5) return {count:0};
      const chosen=active.filter(a=>a.stage===stage&&a.health>0&&a.team==='ally'&&dist(a,player)<=spec.range)
        .sort((a,b)=>dist(a,player)-dist(b,player)).slice(0,spec.limit);
      for(const [slot,a] of chosen.entries()) {
        a.order={type,slot,remaining:spec.seconds,anchor:{x:a.x,s:a.s}};
      }
      return {count:chosen.length, speaker:chosen[0]};
    }

    function orderGoal(unit,player) {
      const order=unit.order;
      if(!order) return null;
      if(order.type==='hold') return dist(unit,order.anchor)>3.5?order.anchor:null;
      const spread=(order.slot%2?1:-1)*(2.25+Math.floor(order.slot/2)*1.55);
      const trail=order.type==='support'?2.35:3.35+Math.floor(order.slot/2)*2.1;
      const cos=Math.cos(player.yaw), sin=Math.sin(player.yaw);
      const point={x:player.x+cos*spread+sin*trail,s:player.s+sin*spread-cos*trail};
      if(world.canWalk(point.x,point.s,.4,true)) return point;
      return {x:player.x+cos*spread,s:player.s+sin*spread};
    }

    function futureClock(stage, clock, player) {
      if(stage===0) return Math.min(0,(player.s-C.points.firstHold.s)/2.32);
      if(stage===1) return clock-C.points.firstHold.duration;
      if(stage===2) return Math.min(0,(player.s-C.points.ally.s)/2.32);
      if(stage===3) return Math.min(0,(player.s-C.points.aid.s)/2.32);
      return -Infinity;
    }

    function march(a, stage, clock, horizon, player, strikes, dt) {
      const time=a.stage===stage?clock:a.stage===stage+1?horizon:-Infinity;
      if(a.march==='waiting') {
        if(a.stage<stage) { a.march='gone'; return; }
        if(time<a.start-a.runUp) return;
        a.march='approaching';
        a.awake=true;
      }
      if(a.march==='gone' || a.march==='withdrawn') return;
      if(a.march!=='engaged' && evade(a,strikes,player,dt)) return;
      if(a.stage<stage || a.stage===stage && clock>a.end) {
        if(a.march!=='withdrawing') {
          a.march='withdrawing';
          a.check=0;
          a.cover=null;
        }
        if(dist(a,a.entry)<1.6) {
          a.march='withdrawn';
          a.moving=0;
          C.pose(a,dt,'idle');
        } else {
          step(a,a.entry,4.45,dt);
          C.pose(a,dt,'idle');
        }
        return;
      }
      if(a.march!=='approaching') return;
      const point=a.path[a.waypoint];
      if(!point) return;
      const traveled=dist(a,point);
      if(traveled>.85) {
        const moved=step(a,point,a.suppression>0?2.65:4.35,dt);
        a.closedPath=moved?Math.max(0,a.closedPath-dt*.75):a.closedPath+dt;
      } else a.moving*=Math.exp(-dt*9);
      if(traveled<=.85 || a.closedPath>1.4 && traveled<6 && a.waypoint<a.path.length-1) {
        a.waypoint++;
        a.closedPath=0;
      }
      if(a.stage===stage && clock>=a.start && (a.waypoint>=a.path.length-1 ||
        dist(a,{x:a.homeX,s:a.homeS})<16)) a.march='engaged';
      if(a.waypoint>=a.path.length && a.march==='approaching') a.waypoint=a.path.length-1;
      if(a.march==='approaching') a.suppression=Math.max(0,a.suppression-dt);
      C.pose(a,dt,a.suppression>0?'crouch':'idle');
    }

    function finishAim(a, notify, dt) {
      a.aimAge=notify?a.aimAge+dt:0;
      if(notify) feedback.aim(a,true);
      else if(a.aimingAtPlayer) feedback.aim(a,false);
      a.aimingAtPlayer=notify;
    }

    function update(stage, clock, player, dt, strikes) {
      active.length=0;
      targets.length=0;
      nextVoice=Math.max(0,nextVoice-dt);
      traffic.length=0;
      for(const a of members) if(a.health>0 && dist(a,player)<132 && (a.team==='ally' ? a.stage===stage :
        a.march==='approaching'||a.march==='engaged'||a.march==='withdrawing')) traffic.push(a);
      traffic.push({x:player.x,s:player.s,team:'ally',health:1});
      const horizon=futureClock(stage,clock,player);
      for(const a of members) {
        if(a.health<=0) {
          a.root.visible=dist(a,player)<143;
          if(a.death?.settled) {
            if(a.root.visible) a.root.position.y=C.ground(a.x,a.s);
          } else C.fall(a,dt);
          continue;
        }
        if(a.team==='enemy') {
          march(a,stage,clock,horizon,player,strikes,dt);
          a.root.visible=a.march!=='gone' && a.stage<=stage+1 && dist(a,player)<143;
          if(a.root.visible) targets.push(a);
          if(!a.root.visible || a.march!=='engaged' || a.stage!==stage) {
            finishAim(a,false,dt);
            continue;
          }
          active.push(a);
          continue;
        }
        const close=dist(a,player)<108, current=a.stage===stage;
        const surviving=stage===5 && a.stage===4 && a.team==='ally' && a.awake;
        if(close && (current || surviving)) {
          a.awake=true;
          active.push(a);
        }
        a.root.visible=close && (current || surviving);
      }

      const playerTarget={x:player.x,s:player.s,height:C.mix(1.42,.90,player.crouch),player:true};
      const range=stage===2?37:55;
      for(const a of active) {
        if(a.health<=0) continue;
        a.suppression=Math.max(0,a.suppression-dt);
        a.cooldown-=dt;
        a.check-=dt;
        a.coverCheck-=dt;
        a.laneCheck-=dt;
        a.voiceWait=Math.max(0,a.voiceWait-dt);
        if(a.order) {
          a.order.remaining-=dt;
          if(a.order.remaining<=0) a.order=null;
        }
        if(a.heard) {
          a.heard.remaining-=dt;
          if(a.heard.remaining<=0 || a.heard.target.health<=0) a.heard=null;
        }
        if(evade(a,strikes,player,dt)) continue;
        if(a.check<=0 || a.target?.health<=0) {
          a.check=.42+rng()*.31;
          const { target,inSight }=acquire(a,playerTarget,range);
          if(inSight && (!a.visible || target!==a.target && !target.player)) {
            callout(a,'contact',target,player);
            for(const mate of active) if(mate!==a && mate.team===a.team && !mate.visible && dist(a,mate)<15) {
              mate.heard={target,remaining:3.6};
            }
          }
          a.target=target;
          a.visible=inSight;
          if(inSight) a.laneGoal=null;
        }
        const threat=a.target && !a.target.player ? a.target : playerTarget;
        const underFire=a.suppression>.04;
        const danger=underFire && a.pressureFrom ? a.pressureFrom : threat;
        a.attention=underFire?danger:a.target&&a.visible?threat:a.heard?.target||null;
        const seeking=Boolean(a.target || underFire);
        if(!seeking) a.cover=null;
        if(a.cover && blastClearance(a.cover,strikes)<1.1) { a.cover=null; a.coverCheck=0; }
        if(a.order?.type==='support' && !underFire && dist(a,player)>14 && !a.visible) a.cover=null;
        if(a.coverCheck<=0 && seeking) {
          a.coverCheck=.70+rng()*.50;
          if(a.cover && visible(a.cover.x,a.cover.s,.81,danger)) a.cover=null;
          if(a.cover && !underFire && !a.visible && a.cooldown<=0 &&
            !visible(a.cover.x,a.cover.s,1.55,threat)) {
            a.blockedCover=a.cover;
            a.cover=null;
          }
          if(!a.cover && visible(a.x,a.s,.81,danger)) {
            a.cover=spot(a,danger,underFire?22:17,strikes);
            a.coverStall=0;
            a.blockedCover=null;
            if(a.cover && underFire) callout(a,'cover',danger,player);
          }
        }

        let role=seeking?'crouch':'idle', aimingAtPlayer=false;
        if(a.cover && dist(a,a.cover)>.62) {
          const before=dist(a,a.cover);
          step(a,a.cover,underFire?3.35:2.70,dt);
          a.coverStall=before-dist(a,a.cover)<dt*.18 ? a.coverStall+dt : 0;
          if(a.coverStall>.72) {
            a.blockedCover=a.cover;
            a.cover=null;
            a.coverCheck=0;
          }
        } else if(a.target && a.visible && a.cooldown<=.62 && a.suppression<.18) {
          let firingHeight=a.cover?1.21:1.12;
          let lane=visible(a.x,a.s,firingHeight,threat);
          role=a.cover?'peek':'crouchAim';
          if(!lane && a.cooldown<=.45) {
            firingHeight=1.44;
            lane=visible(a.x,a.s,firingHeight,threat);
            if(lane) role='aim';
          }
          a.moving*=Math.exp(-dt*10);
          turn(a,threat,dt,10);
          if(!lane) role='crouch';
          aimingAtPlayer=Boolean(threat.player && lane);
          if(a.cooldown<=0 && lane && (!threat.player || a.aimAge>=.43)) {
            a.fire=1;
            a.cooldown=a.team==='ally'?1.35+rng()*1.7:2.25+rng()*1.95;
            feedback.fire(a,threat,firingHeight);
            aimingAtPlayer=false;
          }
        } else if(a.cover || underFire) {
          if(underFire && !a.cover && a.suppression>1) callout(a,'support',danger,player);
          a.moving*=Math.exp(-dt*8);
          turn(a,danger,dt);
        } else if(a.order) {
          if(a.order.type==='hold') role='crouch';
          const goal=orderGoal(a,player);
          if(goal && dist(a,goal)>1.25) step(a,goal,a.order.type==='support'?3.2:2.55,dt);
          else a.moving*=Math.exp(-dt*8);
        } else if(a.target && !a.visible && dist(a,{x:a.homeX,s:a.homeS})<21) {
          if(a.laneCheck<=0) {
            a.laneCheck=1.25+rng()*.68;
            a.laneGoal=sideLane(a,threat,strikes);
          }
          if(a.laneGoal && dist(a,a.laneGoal)>.57 && blastClearance(a.laneGoal,strikes)>1) {
            step(a,a.laneGoal,2.8,dt,threat);
            role='sidestep';
          } else {
            a.moving*=Math.exp(-dt*9);
            turn(a,threat,dt);
          }
        } else if(stage===0 && !a.target && a.team==='ally') {
          step(a,{x:a.homeX-4.4,s:a.homeS+8.7},2.65,dt);
        } else {
          a.moving*=Math.exp(-dt*9);
          if(a.target) turn(a,threat,dt);
          else if(a.heard) turn(a,a.heard.target,dt,3.2);
        }
        finishAim(a,aimingAtPlayer,dt);
        a.state=role;
        C.pose(a,dt,role);
      }
    }

    function suppress(a, source, duration) {
      if(a.health<=0) return;
      if(a.suppression<=.18 || a.pressureFrom!==source) a.coverCheck=0;
      a.suppression=Math.max(a.suppression,duration);
      a.pressureFrom=source;
    }

    function hit(a, amount, suppression=1.6, source=null) {
      if(a.health<=0) return false;
      a.health=Math.max(0,a.health-amount);
      a.flinch=1;
      if(a.health) {
        suppress(a,source||a.pressureFrom,suppression);
        return false;
      }
      finishAim(a,false,0);
      a.moving=0;
      a.fire=0;
      a.target=null;
      a.cover=null;
      a.state='fallen';
      const angle=[0,.7,-.7,1.57,-1.57,2.35,-2.35,Math.PI].find(offset=>{
        const yaw=a.yaw+offset;
        return world.canTraverse(a.x,a.s,a.x+Math.sin(yaw)*1.55,a.s-Math.cos(yaw)*1.55,.30,true);
      })??0;
      a.deathHeading=a.yaw+angle;
      const pouchX=a.x+Math.sin(a.deathHeading)*.79, pouchS=a.s-Math.cos(a.deathHeading)*.79;
      const reachable=world.canWalk(pouchX,pouchS,.12,true);
      a.ammoDrop={ x:reachable?pouchX:a.x, s:reachable?pouchS:a.s, rounds:(a.team==='ally'?7:5)+a.id%3 };
      C.fall(a,0);
      feedback.fall(a);
      return true;
    }

    function takeAmmo(a) {
      const drop=a.ammoDrop;
      if(!a.death?.settled || !drop?.rounds) return 0;
      const rounds=drop.rounds;
      drop.rounds=0;
      return rounds;
    }

    function scatter(x,s,radius,source) {
      eye.set(x,C.ground(x,s)+.58,-s);
      const blast={x,s,height:.58};
      for(const a of [...active,...targets.filter(unit=>unit.march!=='engaged')]) {
        const distance=dist(a,{x,s});
        if(a.health<=0 || distance>radius+4) continue;
        suppress(a,blast,2.4);
        if(distance>radius || source==='player' && a.team==='ally') continue;
        aim.set(a.x,C.ground(a.x,a.s)+a.height,-a.s);
        const protectedByCover=world.occludes(eye,aim);
        if(protectedByCover && distance>radius*.37) continue;
        const damage=distance<radius*.56 && !protectedByCover?2:1;
        hit(a,damage,3.4,blast);
      }
    }

    reset();
    return { reset, update, hit, suppress, scatter, takeAmmo, issueOrder, active, members, targets };
  }

  C.createBattle = createBattle;
  C.squadOrders = squadOrders;
})();
