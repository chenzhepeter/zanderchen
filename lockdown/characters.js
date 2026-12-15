import { Model, cloth, enamel, bevel } from './model.js';
import { clamp, alive, WEAPONS } from './match.js';
import { UPPER, stairsAt } from './tower.js';

const T=globalThis.THREE;
const black=0x30383e, rubber=0x191d22, trim=0x6f7a82, webbing=0x525756;
const boot=0x454a4f;
const faces=[0xa96849,0xd59b72,0x915639,0xb77955,0x72503d];
const navy=[0x466e95,0x547da3,0x4c6e94,0x386482,0x4d75a0];
const jackets=[0xab7a53,0xb89458,0xb17a58,0xb18861,0xc18a5a];
const legLength=.385,sole=.088;
const models=new Map();
const arms=new Map();
const protectedRing=new T.RingGeometry(.39,.43,32);
const ringMaterials=[0x94dfef,0xf4976e].map(color=>new T.MeshBasicMaterial({
  color,side:T.DoubleSide,transparent:true,opacity:.65,depthWrite:false,
}));

function skeleton(){
  const bones=[];
  function bone(parent,name,x,y,z){
    const joint=new T.Bone();
    joint.name=name;joint.position.set(x,y,z);
    if(parent)parent.add(joint);
    bones.push(joint);
    return joint;
  }
  const pelvis=bone(null,'Pelvis',0,.85,0);
  const torso=bone(pelvis,'Torso',0,.07,0),head=bone(torso,'Head',0,.625,-.02);
  const sides=[-1,1].map(sign=>{
    const name=sign===1?'Right':'Left';
    const hip=bone(pelvis,name+'Hip',sign*.106,0,0);
    const knee=bone(hip,name+'Knee',0,-legLength,0);
    const ankle=bone(knee,name+'Ankle',0,-legLength,0);
    const shoulder=bone(torso,name+'Shoulder',sign*.224,.39,0);
    const elbow=bone(shoulder,name+'Elbow',0,-.292,0);
    return {sign,hip,knee,ankle,shoulder,elbow};
  });
  pelvis.updateMatrixWorld(true);
  return {bones,pelvis,torso,head,sides};
}

function uniform(rig,actor){
  const {pelvis,torso,head,sides}=rig;
  const police=actor.team==='unit',slot=actor.slot;
  const fabric=police?navy[slot]:jackets[slot],pants=police?0x41566c:0x726d50;
  const patch=police?0x82dafa:0xff904b,vest=police?0x3f5368:0x625942;
  const seam=police?0x647c90:0x967e59;
  const body=new Model(rig.bones);
  body.at(pelvis).shell(pants,[[-.106,.165,.11],[-.03,.197,.143],[.09,.177,.113]]);
  body.shell(black,[[.009,.204,.147],[.074,.196,.139]]);
  body.box(trim,0,.04,-.143,.077,.046,.018);
  body.at(torso).shell(fabric,[
    [-.045,.167,.126],[.06,.176,.126],[.135,.16,.124],[.31,.207,.134],
    [.402,.238,.113],[.45,.15,.101],[.49,.088,.083],
  ]);
  body.shell(vest,[[.043,.181,.144],[.235,.211,.165],[.346,.182,.168],[.416,.135,.125]]);
  body.shell(vest,[[.042,.112,.055,.132],[.084,.161,.082,.132],[.336,.155,.081,.126],[.403,.11,.055,.113]]);
  body.box(black,0,.229,.194,.244,.283,.025);
  for(let i=0;i<3;i++){
    body.box(seam,0,.13+i*.055,.216,.232,.019,.012);
    body.box(vest,0,.125+i*.055,.223,.235,.009,.003);
    const x=(i-1)*.091;
    body.box(vest,x,.147,-.167,.084,.157,.064,.025);
    body.box(seam,x,.187,-.202,.079,.048,.009,.025);
    body.box(black,x,.171,-.209,.018,.036,.007);
  }
  body.box(black,0,.307,-.172,.194,.063,.018);
  body.box(patch,0,.306,-.183,.151,.017,.004);
  body.box(black,0,.346,.207,.187,.069,.016);
  for(let i=0;i<=slot;i++)body.box(patch,(i-slot/2)*.024,.346,.218,.011,.032,.004);
  body.box(vest,-.148,.286,.168,.065,.144,.078);
  body.tube(black,-.153,.432,.161,.006,.185,.006);
  body.box(patch,-.141,.32,.211,.017,.013,.007);
  body.tube(faces[slot],0,.49,0,.073,.16,.073);
  body.shell(police?black:0x7f4838,[[.394,.155,.118],[.452,.138,.118],[.504,.09,.083]]);
  for(const {sign:s,hip,knee,ankle,shoulder,elbow} of sides){
    body.at(torso);
    body.box(seam,s*.141,.38,-.093,.058,.175,.062,-.38,0,-s*.17);
    body.box(black,s*.146,.348,-.143,.053,.035,.018);
    body.box(vest,s*.196,.04,0,.064,.141,.13);
    body.box(seam,s*.122,.37,.141,.049,.171,.063,.45,0,s*.24);
    body.box(vest,s*.103,.188,.228,.032,.162,.014);
    body.box(trim,s*.103,.223,.237,.038,.039,.009);
    body.box(black,s*.103,.223,.241,.022,.018,.005);
    body.box(patch,s*.043,.282,.216,.077,.017,.006);
    body.at(hip).shell(pants,[
      [-.407,.072,.082],[-.315,.078,.084],[-.288,.092,.094],[-.267,.085,.092],[-.205,.089,.102],[-.07,.104,.121],[.023,.095,.096],
    ],10,0,.097);
    body.box(seam,s*.084,-.178,.006,.044,.134,.145);
    body.box(pants,s*.105,-.139,.005,.02,.04,.149);
    body.box(black,s*.114,-.16,0,.009,.033,.018);
    body.tube(black,0,-.309,0,.084,.036,.094);
    body.at(knee).shell(pants,[
      [-.356,.057,.064],[-.268,.075,.079],[-.244,.065,.068],[-.228,.077,.083],
      [-.19,.064,.069],[-.09,.081,.088],[.037,.073,.078],
    ],10,0,.084);
    body.tube(black,0,-.055,0,.084,.049,.094);
    body.ball(webbing,0,-.007,-.069,.076,.104,.048);
    body.box(trim,0,-.008,-.111,.078,.063,.012);
    body.at(ankle).shell(boot,[
      [-.061,.081,.143,-.047],[-.015,.077,.139,-.046],[.014,.073,.125,-.034],
      [.042,.072,.095,-.008],[.116,.073,.081],[.146,.083,.088],
    ]);
    body.shell(rubber,[[-.088,.077,.14,-.047],[-.059,.084,.149,-.047]]);
    body.tube(black,0,.115,0,.084,.038,.091);
    for(let i=0;i<3;i++)body.box(seam,0,.041+i*.024,-.105+i*.012,.088,.009,.014,.24,0,(i%2-.5)*.25);
    body.at(shoulder).shell(fabric,[
      [-.297,.063,.068],[-.245,.068,.068],[-.22,.078,.078],[-.202,.069,.075],[-.175,.071,.081],[-.062,.088,.098],
      [.014,.084,.083],[.055,.049,.059],
    ],10,0,.079);
    body.tube(vest,0,-.141,0,.086,.06,.096);
    body.tube(patch,0,-.141,0,.087,.038,.097);
    body.box(vest,s*.078,-.056,0,.022,.08,.088);
    body.box(patch,s*.092,-.056,0,.006,.031,.056);
    body.at(elbow).shell(fabric,[
      [-.225,.05,.05],[-.187,.064,.062],[-.163,.057,.061],[-.142,.069,.068],
      [-.123,.064,.059],[-.06,.075,.072],[.02,.068,.064],
    ],10,0,.08);
    body.box(vest,s*.056,-.126,.014,.026,.113,.074,0,0,s*.08);
    body.tube(black,0,-.203,0,.058,.049,.059);
    body.ball(black,0,-.263,0,.058,.077,.054);
    body.box(trim,0,-.24,.048,.052,.042,.014);
  }
  body.at(head).shell(faces[slot],[
    [-.148,.059,.059,-.052],[-.094,.089,.09,-.027],[-.018,.106,.112,-.01],
    [.05,.109,.108],[.109,.081,.085],
  ]);
  body.shell(police?black:0x402f27,[
    [-.16,.075,.093,-.032],[-.088,.103,.115,-.023],[-.046,.107,.126,-.02],
    [-.031,.097,.112,-.016],
  ]);
  if(police){
    body.shell(0x405166,[[-.01,.132,.143],[.03,.139,.157],[.113,.124,.147],[.154,.088,.109],[.166,.045,.063]],16);
    body.tube(black,0,.035,-.008,.141,.021,.159);
    body.box(black,0,.064,.148,.107,.063,.021,.23);
    body.box(patch,0,.069,.161,.071,.011,.006,.23);
    body.box(black,0,.08,-.151,.06,.066,.027);
    body.box(trim,0,.079,-.165,.034,.036,.017);
    body.box(0x142430,0,.007,-.123,.212,.062,.047);
    body.box(0x486b79,0,.021,-.148,.176,.012,.004);
    for(const s of [-1,1]){
      body.box(0x243442,s*.127,-.014,.016,.039,.093,.073);
      body.box(trim,s*.135,.075,-.009,.016,.018,.112);
      body.box(black,s*.065,-.057,-.121,.057,.012,.01,.31,0,s*.25);
    }
    body.box(black,-.117,-.06,-.071,.011,.017,.154,-.38,.19);
  }else{
    body.shell(slot%2?0x4b3d30:0x483930,[
      [.037,.12,.131],[.064,.124,.142],[.122,.112,.12,.01],[.167,.048,.07,.024],
    ]);
    body.shell(0x754631,[[-.14,.092,.091,-.03],[-.102,.109,.117,-.022],[-.089,.104,.112,-.022]]);
    body.tube(0x6c5040,0,.068,0,.127,.041,.139);
    if(slot%2===0)body.box(0x453728,0,.042,-.115,.209,.019,.158,.095);
    for(const side of [-1,1]){
      body.box(0x41291d,side*.048,.024,-.117,.058,.011,.014,0,0,side*.11);
      body.box(0x251b17,side*.047,.006,-.123,.037,.009,.009);
    }
    body.ball(faces[slot],0,-.012,-.116,.019,.031,.027);
  }
  return body.geometry();
}

function carryModel(kind){
  if(!arms.has(kind)){
    const model=new Model();
    const sidearm=kind===1;
    model.add(bevel,black,0,.012,-.065,.084,.093,sidearm?.22:.43);
    model.box(trim,0,.048,-.072,.087,.026,sidearm?.22:.42);
    model.box(black,0,-.077,.01,.054,.135,.071,-.2);
    if(!sidearm){
      model.add(bevel,webbing,0,.014,-.334,.066,.063,.164);
      model.tube(black,0,.014,-.455,.018,.11,.018,Math.PI/2);
      model.tube(rubber,0,.014,-.525,.025,.079,.025,Math.PI/2);
      model.box(webbing,0,-.091,-.132,.055,.141,.081,.20);
      model.add(bevel,rubber,0,.011,.187,.085,.106,.15);
      for(const s of [-1,1]){
        model.box(rubber,s*.042,.003,-.104,.007,.021,.16);
        model.box(0xba9e68,s*.046,.006,-.063,.004,.012,.036);
        for(let i=0;i<4;i++)model.box(rubber,s*.033,.015,-.289-i*.033,.006,.021,.014);
      }
      model.box(black,0,.074,-.088,.069,.032,.077);
      if(kind!==2){
        for(const s of [-1,1])model.box(black,s*.029,.10,-.1,.012,.04,.026);
        model.box(black,0,.123,-.1,.068,.009,.026);
      }
    }else{
      model.box(rubber,0,.07,.003,.056,.024,.039);
    }
    if(kind===2)model.tube(trim,0,.098,-.09,.035,.231,.035,Math.PI/2);
    arms.set(kind,model.geometry());
  }
  return arms.get(kind);
}

export function character(scene,a){
  const rig=skeleton();
  const key=a.team+a.slot;
  if(!models.has(key))models.set(key,uniform(rig,a));
  const skin=new T.SkinnedMesh(models.get(key),cloth);
  skin.add(rig.pelvis);skin.bind(new T.Skeleton(rig.bones));
  // Include the full fall pose in the culling bounds.
  skin.boundingSphere=new T.Sphere(new T.Vector3(0,.79,0),1.99);
  skin.castShadow=skin.receiveShadow=true;
  const item=new T.Mesh(carryModel(a.weapon),enamel);
  const utility=new T.Mesh(itemGeometry,cloth);
  rig.torso.add(item,utility);
  const ring=new T.Mesh(protectedRing,ringMaterials[a.team==='unit'?0:1]);
  ring.rotation.x=-Math.PI/2;ring.position.y=.022;skin.add(ring);
  scene.add(skin);
  return {...rig,skin,item,utility,ring,life:-1,step:0,crouch:0,age:0,dx:0,dz:0,phase:0};
}

const itemGeometry=new Model().tube(0xb2854c,0,0,0,.052,.132,.052).geometry();
const down=new T.Vector3(0,-1,0);
const hand=new T.Vector3(),armAxis=new T.Vector3(),elbowAxis=new T.Vector3();
const damp=(from,to,k,dt)=>to+(from-to)*Math.exp(-k*dt);

function aimArm(side,item,reach,lowering){
  const {sign,shoulder,elbow}=side;
  hand.set(sign*.015,-.078,sign===1?.01:reach);
  hand.applyQuaternion(item.quaternion).add(item.position);
  if(sign<0){
    hand.z+=.14*lowering;
    hand.y-=.25*lowering;
  }
  // Solve a two-segment arm using an outward/downward elbow pole.
  armAxis.subVectors(hand,shoulder.position);
  const span=Math.min(.549,armAxis.length());
  armAxis.normalize();
  elbowAxis.set(sign*.43,-1,.28);
  elbowAxis.addScaledVector(armAxis,-elbowAxis.dot(armAxis)).normalize();
  const along=(.292**2-.263**2+span*span)/(2*Math.max(.01,span));
  const outward=Math.sqrt(Math.max(0,.292**2-along**2));
  elbowAxis.multiplyScalar(outward).addScaledVector(armAxis,along);
  shoulder.quaternion.setFromUnitVectors(down,elbowAxis.normalize());
  armAxis.multiplyScalar(span).addScaledVector(elbowAxis,-.292).normalize();
  elbow.quaternion.copy(shoulder.quaternion).invert();
  elbow.quaternion.multiply(armRotation.setFromUnitVectors(down,armAxis));
}
const armRotation=new T.Quaternion();

function treadHeight(actor,dx,dz){
  const cos=Math.cos(actor.yaw),sin=Math.sin(actor.yaw);
  const x=actor.x+cos*dx-sin*dz,z=actor.z+cos*dz+sin*dx;
  const stairs=stairsAt(x,z);
  if(!stairs)return actor.y>UPPER-.3?UPPER:actor.y<.3?0:actor.y;
  const step=UPPER/16;
  const top=step*Math.ceil(16*(stairs.z2-z)/(stairs.z2-stairs.z1));
  return Math.abs(top-actor.y)<.53?top+.025:actor.y;
}

function feet(v,a,near,fall){
  const pace=Math.min(.382,v.step*.121)*(1-.21*v.crouch),stride=Math.cos(v.phase)*pace;
  const swing=Math.sin(v.phase);
  const sit=v.crouch*.075;
  let height=.85-.285*v.crouch-.033*Math.abs(swing)*v.step*.23;
  for(const side of v.sides){
    const s=side.sign;
    const x=s*stride*v.dx+s*.043*v.crouch;
    const z=s*stride*v.dz-sit;
    const floor=near?treadHeight(a,s*.106+x,z+sit):a.y;
    const lift=Math.max(0,-s*swing)*pace*.42;
    side.x=x;side.z=z;side.y=floor-a.y+sole+lift;
    side.floor=floor;side.lift=lift;
    const reach=Math.sqrt(Math.max(.01,(2*legLength)**2-x*x-z*z));
    height=Math.min(height,side.y+reach-.001);
  }
  v.pelvis.position.set(0,height*(1-fall)+fall*.215,sit);
  for(const {hip,knee,ankle,x,y,z,sign} of v.sides){
    const drop=height-y;
    const bend=Math.acos(clamp(Math.hypot(x,z,drop)/(2*legLength),0,1));
    const hipAngle=Math.atan2(-z,Math.hypot(x,drop))+bend;
    hip.rotation.set(hipAngle*(1-fall)+fall*(sign*.2+.32),0,Math.atan2(x,drop)+fall*sign*.09,'ZXY');
    knee.rotation.x=-2*bend*(1-fall)-fall*.47;
    ankle.quaternion.copy(hip.quaternion).multiply(knee.quaternion).invert();
  }
}

export function updateCharacter(v,a,game,dt,observer,visible){
  const {skin,pelvis,torso,head,item,ring,utility}=v;
  const reset=v.life!==a.life;
  if(reset){
    v.life=a.life;v.crouch=Number(a.crouch);v.step=0;v.age=0;
    v.dx=v.dz=0;
  }
  const dx=a.x-skin.position.x,dz=a.z-skin.position.z;
  const moved=Math.hypot(dx,dz),standing=alive(a);
  const rangeSq=(observer.x-a.x)**2+(observer.z-a.z)**2+(observer.y-a.y)**2;
  const wasVisible=skin.visible;
  skin.visible=visible;
  skin.position.set(a.x,a.y,a.z);skin.rotation.y=-a.yaw;
  ring.visible=standing&&a.shieldUntil>game.time;
  v.age+=dt;
  if(!visible||(!reset&&wasVisible&&rangeSq>24*24&&v.age<1/20))return;
  const elapsed=v.age;v.age=0;
  v.step=damp(v.step,standing?a.stride:0,13,elapsed);
  if(!reset&&moved>.0001){
    const cos=Math.cos(a.yaw),sin=Math.sin(a.yaw);
    v.dx=damp(v.dx,(dx*cos+dz*sin)/moved,18,elapsed);
    v.dz=damp(v.dz,(dz*cos-dx*sin)/moved,18,elapsed);
  }
  v.phase=a.gaitPhase??0;
  v.crouch=damp(v.crouch,Number(a.crouch),17,elapsed);
  const fall=standing?0:clamp((game.time-a.fallAt)/.49,0,1);
  const impact=1-(1-fall)**2;
  feet(v,a,rangeSq<18*18,impact);
  const wave=Math.sin(v.phase)*v.step*.22;
  const breathing=standing?Math.sin(game.time*2.3+a.id)*.006:0;
  const flinch=Math.max(0,1-(game.time-a.hitAt)*5);
  const load=a.reloadAt>game.time?Math.sin(Math.PI*clamp((a.reloadAt-game.time)/WEAPONS[a.weapon].reload,0,1)):0;
  const action=Math.sin(Math.PI*clamp((a.actionUntil-game.time)/.62,0,1));
  const interacting=game.sites.some(site=>site.defuser===a.id&&site.hold>0);
  const lean=interacting?.21:0;
  const recoil=clamp((a.shootAt-game.time)/.095,0,1);
  pelvis.rotation.x=(a.id%2?1:-1)*impact*1.51;
  torso.rotation.set(-.06-v.crouch*.15-lean+a.pitch*.36+flinch*.11+impact*.12+breathing,
    wave*.043,(a.id%2?1:-1)*flinch*.17-v.dx*v.step*.014);
  head.rotation.set(a.pitch*.56+flinch*.15-lean,-wave*.038,0);
  item.position.set(.082,.358-load*.073-.09*lean+breathing,-.317+.051*recoil+.046*load);
  item.rotation.set(a.pitch*.64+recoil*.087-.5*load-.16*action-lean,-.08*load,-.38*load);
  item.geometry=carryModel(a.weapon);
  item.visible=action<.36;
  utility.visible=!item.visible;
  utility.position.copy(item.position);utility.position.x+=.08;
  for(const side of v.sides)aimArm(side,item,a.weapon===1?-.042:-.172,load+action);
}
