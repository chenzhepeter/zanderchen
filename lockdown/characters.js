import { Model, cloth, enamel, bevel } from './model.js';
import { clamp, alive, WEAPONS } from './match.js';
import * as tower from './tower.js';

const T=globalThis.THREE;
const {UPPER}=tower;
const black=0x30383e, rubber=0x191d22, trim=0x6f7a82, webbing=0x525756;
const boot=0x454a4f;
// Art direction follows the roster slot, which remains stable through side
// changes and respawns. Height offsets only affect the upper body.
const looks={
  unit:[
    {width:1.06,height:.009,tilt:.018,jaw:1.05,skin:0xba7953,hair:0x3e332f,coat:0x426d91,trim:0x90b6cb,hat:'visor'},
    {width:.96,height:-.014,tilt:-.036,jaw:.98,skin:0x88543d,hair:0x251d1a,coat:0x5481a4,trim:0x324865,hat:'band'},
    {width:.90,height:.022,tilt:.012,jaw:.93,skin:0xd5a179,hair:0x573c2e,coat:0x405d7d,trim:0xb4c3c9,hat:'cap'},
    {width:1.11,height:-.012,tilt:-.006,jaw:1.04,skin:0x986044,hair:0x372b24,coat:0x3e5974,trim:0x8299a8,hat:'rescue'},
    {width:.94,height:.006,tilt:-.017,jaw:.96,skin:0xbf845c,hair:0x3d2c22,coat:0x476786,trim:0x475670,hat:'hood'},
  ],
  hostile:[
    {width:1.12,height:.014,tilt:-.009,jaw:1.07,skin:0xa56842,hair:0x30241d,coat:0xa66d45,trim:0xb7976b,hat:'beard'},
    {width:.89,height:-.019,tilt:.022,jaw:.90,skin:0xc98d61,hair:0x261e1c,coat:0x9b764e,trim:0x894331,hat:'beret'},
    {width:.98,height:.007,tilt:.011,jaw:.94,skin:0xdca881,hair:0x675040,coat:0xc29c70,trim:0xd3c7a9,hat:'hood'},
    {width:.94,height:.019,tilt:-.041,jaw:.97,skin:0x96593e,hair:0x2d211c,coat:0x9b7956,trim:0xe9a443,hat:'band'},
    {width:1.075,height:-.013,tilt:-.022,jaw:1.03,skin:0xb77853,hair:0x78736b,coat:0x8c674f,trim:0x5e6155,hat:'knit'},
  ],
};
// The second fireteam has its own winter coats and headgear. Reuse the
// five equipment patterns without reusing the corresponding faces.
for(const [team,colors] of Object.entries({
  unit:[0x658eb2,0x315778,0x568b9f,0x4766a0,0x3b7089],
  hostile:[0xc4794a,0x935531,0xad582e,0xd88d4d,0x95593b],
})){
  const squad=looks[team];
  for(let i=0;i<5;i++)squad.push({...squad[(i+2)%5],coat:colors[i],
    hat:squad[(i+3)%5].hat,trim:team==='unit'?0x99d7df:0xf2b581});
}
const legLength=.385,sole=.088;
const models=new Map();
const arms=new Map();
const protectedRing=new T.RingGeometry(.39,.43,32);
const ringMaterials=[0x94dfef,0xf4976e].map(color=>new T.MeshBasicMaterial({
  color,side:T.DoubleSide,transparent:true,opacity:.65,depthWrite:false,
}));

function skeleton(look){
  const bones=[];
  function bone(parent,name,x,y,z){
    const joint=new T.Bone();
    joint.name=name;joint.position.set(x,y,z);
    if(parent)parent.add(joint);
    bones.push(joint);
    return joint;
  }
  const pelvis=bone(null,'Pelvis',0,.85,0);
  const torso=bone(pelvis,'Torso',0,.07,0),head=bone(torso,'Head',0,.625+look.height,-.02);
  const sides=[-1,1].map(sign=>{
    const name=sign===1?'Right':'Left';
    const hip=bone(pelvis,name+'Hip',sign*.106,0,0);
    const knee=bone(hip,name+'Knee',0,-legLength,0);
    const ankle=bone(knee,name+'Ankle',0,-legLength,0);
    const shoulder=bone(torso,name+'Shoulder',sign*.224*look.width,.39+look.height*.38,0);
    const elbow=bone(shoulder,name+'Elbow',0,-.292,0);
    return {sign,hip,knee,ankle,shoulder,elbow};
  });
  pelvis.updateMatrixWorld(true);
  return {bones,pelvis,torso,head,sides,look};
}

function portrait(body,rig,police,patch){
  const {hat,skin,hair,jaw,trim:accent}=rig.look;
  const helmet=hat==='visor'||hat==='rescue';
  const glasses=helmet||hat==='cap'||hat==='band'&&!police||hat==='beret';
  const scarf=police?black:hat==='hood'?0x785541:0x824833;
  body.at(rig.head,jaw);
  body.shell(skin,[
    [-.143,.047*jaw,.055,-.049],[-.094,.086*jaw,.099,-.024],[-.047,.099,.113,-.013],
    [-.016,.108,.117,-.006],[.043,.108,.115],[.10,.087,.097],[.132,.054,.068],
  ]);
  for(const s of [-1,1]){
    if(!helmet&&hat!=='hood'){
      body.shell(skin,[[-.064,.01,.015,0,s*.105],[-.017,.017,.025,0,s*.108],[.012,.012,.019,0,s*.106]],7);
      body.box(hair,s*.101,.012,-.038,.015,.067,.037,.16);
    }
    if(!glasses){
      body.box(hair,s*.048,.027,-.113,.059,.013,.014,0,s*.29,s*(jaw-1)*2);
      body.box(0x332922,s*.046,.006,-.114,.037,.009,.012,0,s*.3);
    }
  }
  if(hat==='hood'||hat==='rescue'||hat==='visor'||hat==='band'&&!police){
    body.shell(scarf,[[-.159,.069,.087,-.035],[-.10,.108,.116,-.022],[-.052,.112,.128,-.018],[-.026,.104,.119,-.015]]);
    for(const s of [-1,1])body.box(police?0x485563:0x533831,s*.05,-.084,-.124,.05,.012,.013,.14,s*.53,s*.16);
  }else{
    body.shell(skin,[[-.044,.022,.025,-.125],[-.025,.018,.029,-.123],[.017,.009,.013,-.114]],8);
    body.box(0x754237,0,-.073,-.13,.058,.009,.009);
  }
  if(glasses){
    const lens=hat==='band'?0x70472b:hat==='cap'?0x365664:0x20303a;
    body.box(black,0,.01,-.118,.19,.017,.023);
    for(const s of [-1,1]){
      body.box(black,s*.061,.005,-.115,.107,.069,.032,0,s*.21);
      body.box(lens,s*.061,.004,-.129,.092,.049,.017,0,s*.21);
      body.box(helmet?0x62838a:0x82918e,s*.06,.019,-.14,.079,.006,.004,0,s*.21);
      body.box(black,s*.108,.013,-.061,.013,.021,.109);
    }
  }
  if(helmet){
    const rescue=hat==='rescue',shell=rescue?0x9bacae:0x35465c;
    body.shell(shell,[[-.009,.132,.143],[.03,.139,.157],[.113,.124,.147],[.154,.088,.109],[.166,.045,.063]],16);
    body.tube(rescue?accent:black,0,.044,-.008,.141,.024,.159);
    body.box(black,0,.064,.148,.107,.063,.021,.23);
    body.box(patch,0,.069,.161,.071,.011,.006,.23);
    body.box(black,0,.08,-.151,.06,.066,.027);
    body.box(trim,0,.079,-.165,.034,.036,.017);
    for(const s of [-1,1]){
      body.box(0x243442,s*.127,-.014,.016,.039,.093,.073);
      body.box(accent,s*.135,.075,-.009,.016,.018,.112);
      if(rescue)body.box(patch,s*.053,.137,-.026,.025,.039,.165,-.05,0,-s*.34);
    }
  }else if(hat==='hood'){
    // Wrapping fabric behind the head and a separate curved brow leave the
    // face opening unobstructed even when the head looks down.
    body.shell(accent,[[-.171,.147,.089,.079],[-.096,.138,.122,.054],[.067,.134,.123,.043],[.137,.096,.108,.021]]);
    body.shell(accent,[[.047,.13,.148],[.087,.125,.147],[.154,.071,.096,.01],[.165,.041,.052]]);
    for(const s of [-1,1])body.box(accent,s*.11,-.014,-.051,.041,.181,.103,.14,0,-s*.06);
    body.box(hair,0,.048,-.108,.168,.027,.037);
  }else if(hat==='cap'){
    body.shell(accent,[[.044,.117,.121],[.069,.125,.142],[.12,.109,.119],[.151,.046,.063]]);
    body.box(black,0,.047,-.115,.194,.019,.167,.087);
    body.box(patch,0,.084,-.14,.06,.026,.009,-.21);
    body.shell(hair,[[-.081,.066,.05,.058],[-.052,.093,.077,.05],[.056,.113,.099,.028]]);
  }else if(hat==='beret'){
    body.ball(hair,.032,-.07,.123,.082,.083,.074);
    body.shell(hair,[[-.078,.108,.071,.053],[.025,.123,.088,.034],[.093,.11,.121]]);
    body.shell(accent,[[.041,.122,.127],[.076,.148,.154,.003,-.022],[.12,.141,.124,.011,-.041],[.146,.072,.095,0,-.017]]);
    body.box(0xd2ac74,.035,.079,-.137,.036,.039,.015,.16,0,-.21);
  }else{
    if(hat==='beard'||hat==='knit'){
      body.shell(hair,[[-.16,.068,.077,-.048],[-.12,.093,.11,-.025],[-.085,.097,.113,-.019]]);
      for(const s of [-1,1]){
        body.box(hair,s*.085,-.08,-.063,.032,.077,.084,0,s*.32,-s*.13);
        body.box(hair,s*.026,-.061,-.13,.057,.017,.015,0,s*.11,-s*.17);
      }
    }
    if(hat==='knit'){
      body.shell(accent,[[.018,.126,.131],[.079,.125,.138],[.157,.09,.104,.026],[.182,.044,.063,.046]]);
      body.shell(0x333732,[[.018,.131,.142],[.026,.137,.149],[.071,.136,.147],[.078,.131,.143]]);
      body.box(0xa68853,-.066,.05,-.124,.036,.037,.016,0,-.56);
    }else{
      body.shell(hair,[[.037,.111,.117],[.085,.117,.127],[.139,.085,.098],[.152,.051,.055]]);
      if(hat==='band'){
        body.shell(accent,[[.036,.118,.127],[.045,.124,.134],[.083,.123,.135],[.09,.119,.13]]);
        body.box(patch,0,.063,.133,.108,.034,.012);
        body.shell(hair,[[.114,.071,.106],[.164,.056,.092,-.011,.013],[.174,.023,.071,-.024,.021]]);
      }
    }
  }
  if(police){
    body.box(black,-.118,-.014,.013,.041,.091,.083);
    body.box(black,-.117,-.06,-.071,.011,.017,.154,-.38,.19);
  }
}

function backpack(body,look,slot,police,vest,patch){
  const accent=look.trim;
  const width=[.325,.23,.279,.304,.27][slot];
  const depth=[.231,.175,.196,.211,.218][slot];
  body.shell(vest,[[.042,width*.38,.05,.12],[.094,width*.5,depth-.128,.128],
    [.306,width*.5,depth-.125,.125],[.383,width*.34,.056,.123]],10);
  body.box(black,0,.222,depth-.008,width*.85,.263,.035);
  body.box(vest,0,.22,depth+.011,width*.79,.229,.014);
  if(slot===0){
    body.box(accent,0,.294,depth+.025,.231,.056,.021);
    for(const s of [-1,1])body.box(black,s*.074,.197,depth+.041,.034,.171,.019);
    if(!police)body.tube(0x594433,0,.389,.147,.065,.375,.072,0,0,Math.PI/2);
  }else if(slot===1){
    body.box(accent,0,.221,depth+.029,.068,.289,.03,0,0,.59);
    body.box(patch,-.052,.304,depth+.046,.068,.027,.01,0,0,.59);
    body.box(vest,.118,.126,.155,.096,.131,.137,.04,.13,-.14);
  }else if(slot===2){
    body.box(accent,0,.236,depth+.026,.217,.146,.025);
    body.box(black,0,.253,depth+.042,.196,.024,.01);
    body.box(black,0,.207,depth+.042,.196,.024,.01);
  }else if(slot===3){
    if(police){
      body.box(0xb6c9c8,0,.223,depth+.023,.158,.046,.012);
      body.box(0xb6c9c8,0,.223,depth+.024,.046,.155,.012);
    }else for(const s of [-1,1])body.box(accent,s*.02,.214,depth+.03,.033,.244,.022,0,0,-.53);
  }else{
    body.box(accent,0,.205,depth+.021,.205,.173,.025);
    for(const s of [-1,1])body.box(black,s*.058,.217,depth+.04,.043,.225,.018);
  }
  body.box(patch,0,.345,depth+.014,.106,.018,.015);
}

function uniform(rig,actor){
  const {pelvis,torso,sides,look}=rig;
  const police=actor.team==='unit',slot=actor.slot%5;
  const fabric=look.coat,accent=look.trim;
  const pants=police?[0x384e66,0x3d5872,0x41566c,0x374e61,0x283e52][slot]
    :[0x584d3c,0x625343,0x80765c,0x564630,0x555647][slot];
  const {width,height}=look,depth=.52+width*.48,thickness=.35+width*.65;
  const torsoFit=()=>body.at(torso,width,1+height,depth);
  const patch=police?0x82dafa:0xff904b,vest=police?0x3f5368:0x625942;
  const seam=police?0x647c90:0x967e59;
  const body=new Model(rig.bones);
  body.at(pelvis,depth,1,depth).shell(pants,[[-.106,.165,.11],[-.03,.197,.143],[.09,.177,.113]]);
  body.shell(black,[[.009,.204,.147],[.074,.196,.139]]);
  body.box(trim,0,.04,-.143,.077,.046,.018);
  torsoFit().shell(fabric,[
    [-.045,.167,.126],[.06,.176,.126],[.135,.16,.124],[.31,.207,.134],
    [.402,.238,.113],[.45,.15,.101],[.49,.088,.083],
  ]);
  body.shell(vest,[[.043,.181,.144],[.235,.211,.165],[.346,.182,.168],[.416,.135,.125]]);
  backpack(body,look,slot,police,vest,patch);
  for(let i=0;i<3;i++){
    const x=(i-1)*.091;
    body.box(vest,x,.147,-.167,.084,.157,.064,.025);
    body.box(seam,x,.187,-.202,.079,.048,.009,.025);
    body.box(black,x,.171,-.209,.018,.036,.007);
  }
  body.box(black,0,.307,-.172,.194,.063,.018);
  body.box(patch,0,.306,-.183,.151,.017,.004);
  if(slot===0||slot===3){
    body.box(vest,-.148,.286,.168,.065,.144,.078);
    body.tube(black,-.153,.432,.161,.006,.185,.006);
    body.box(patch,-.141,.32,.211,.017,.013,.007);
  }
  if(slot===1||slot===3&&!police){
    body.box(accent,0,.289,-.187,.052,.41,.022,0,0,slot===1?-.86:.93);
    body.box(trim,0,.289,-.202,.058,.044,.013,0,0,slot===1?-.86:.93);
  }
  body.tube(look.skin,0,.49,0,.073,.16,.073);
  const collar=look.hat==='hood'||slot===0&&!police;
  body.shell(collar?accent:police?black:0x7f4838,[[.394,.155,.118],[.452,collar?.178:.138,.118],[.504,.09,.083]]);
  for(const {sign:s,hip,knee,ankle,shoulder,elbow} of sides){
    torsoFit();
    body.box(slot===2?accent:seam,s*.141,.38,-.093,.058,.175,.062,-.38,0,-s*.17);
    body.box(black,s*.146,.348,-.143,.053,.035,.018);
    body.box(vest,s*.196,.04,0,.064,.141,.13);
    body.box(seam,s*.122,.37,.141,.049,.171,.063,.45,0,s*.24);
    body.at(hip,thickness,1,thickness).shell(pants,[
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
    body.at(shoulder,thickness,1,thickness).shell(slot===2?accent:fabric,[
      [-.297,.063,.068],[-.245,.068,.068],[-.22,.078,.078],[-.202,.069,.075],[-.175,.071,.081],[-.062,.088,.098],
      [.014,.084,.083],[.055,.049,.059],
    ],10,0,.079);
    if(slot===0||slot===3){
      body.shell(accent,[[-.115,.09,.102],[-.045,.095,.108],[.028,.087,.089],[.065,.057,.052]],10);
    }
    body.tube(vest,0,-.141,0,.086,.06,.096);
    body.tube(patch,0,-.141,0,.087,.038,.097);
    body.box(vest,s*.086,-.056,0,.022,.08,.088);
    body.box(patch,s*.099,-.056,0,.006,.031,.056);
    if(slot===1||slot===4)body.tube(accent,0,-.195,0,.08,.041,.088);
    body.at(elbow,thickness,1,thickness).shell(slot===4?accent:fabric,[
      [-.225,.05,.05],[-.187,.064,.062],[-.163,.057,.061],[-.142,.069,.068],
      [-.123,.064,.059],[-.06,.075,.072],[.02,.068,.064],
    ],10,0,.08);
    body.box(vest,s*.056,-.126,.014,.026,.113,.074,0,0,s*.08);
    body.tube(black,0,-.203,0,.058,.049,.059);
    body.ball(black,0,-.263,0,.058,.077,.054);
    body.box(trim,0,-.24,.048,.052,.042,.014);
  }
  portrait(body,rig,police,patch);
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
  const rig=skeleton(looks[a.team][a.slot]);
  const key=a.team+a.slot;
  if(!models.has(key))models.set(key,uniform(rig,a));
  const skin=new T.SkinnedMesh(models.get(key),cloth);
  skin.add(rig.pelvis);skin.bind(new T.Skeleton(rig.bones));
  // Include the full fall pose in the culling bounds.
  skin.boundingSphere=new T.Sphere(new T.Vector3(0,.79,0),1.99);
  // Character shadows are projected into the contact batch, never the static map.
  skin.castShadow=false;skin.receiveShadow=true;
  const item=new T.Mesh(carryModel(a.weapon),enamel);
  const utility=new T.Mesh(itemGeometry,cloth);
  rig.torso.add(item,utility);
  const ring=new T.Mesh(protectedRing,ringMaterials[a.team==='unit'?0:1]);
  ring.rotation.x=-Math.PI/2;ring.position.y=.022;skin.add(ring);
  scene.add(skin);
  return {...rig,skin,item,utility,ring,life:-1,step:0,crouch:0,age:0,dx:0,dz:0,phase:0,
    lean:0,load:0,gesture:0,reach:0,shadow:0,poseX:0,poseZ:0};
}

const itemGeometry=new Model().tube(0xb2854c,0,0,0,.052,.132,.052).geometry();
const down=new T.Vector3(0,-1,0);
const hand=new T.Vector3(),armAxis=new T.Vector3(),elbowAxis=new T.Vector3();
const damp=(from,to,k,dt)=>to+(from-to)*Math.exp(-k*dt);

function aimArm(side,item,reach,lowering,utility,gesture){
  const {sign,shoulder,elbow}=side;
  hand.set(sign*.015,-.078,sign===1?.01:reach);
  hand.applyQuaternion(item.quaternion).add(item.position);
  if(sign<0){
    hand.z+=.14*lowering;
    hand.y-=.25*lowering;
    hand.lerp(utility.position,ease(gesture,.06,.8));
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

function ease(x,lo,hi){
  const t=clamp((x-lo)/(hi-lo),0,1);
  return t*t*(3-2*t);
}

function treadHeight(stair,x,z,base,side){
  if(stair.steps){
    const t=.5+((x-stair.x)*stair.dx+(z-stair.z)*stair.dz)/stair.length;
    const step=stair.steps[clamp(Math.ceil(t*stair.steps.length)-1,0,stair.steps.length-1)];
    const top=step.y+step.h;
    if(Math.abs(top-base)>=.56)return base;
    if(side)side.tread=step;
    return top+.025;
  }
  const depth=(stair.z2-stair.z1)/16;
  const positive=stair.top===stair.z2;
  const n=Math.ceil((positive?z-stair.z1:stair.z2-z)/depth);
  const top=UPPER/16*n;
  if(Math.abs(top-base)>=.56)return base;
  if(side&&n>0){
    // Reuse the actual tread interval in the contact pass. On the starboard
    // stairs it starts at the low-Z edge instead of the high-Z edge.
    side.tread=stair;
    side.treadZ=positive?stair.z1+(n-1)*depth:stair.z2-n*depth;
  }
  return top+.025;
}

function support(side,x,z,base,map){
  side.tread=null;
  side.slopeX=side.slopeZ=0;
  const stair=map.stairsAt(x,z);
  if(stair)return treadHeight(stair,x,z,base,side);
  const height=base>UPPER*.5&&map.upperHeight?map.upperHeight:map.groundHeight;
  if(!height)return base>UPPER-.3?UPPER:base<.3?0:base;
  const y=height(x,z);
  if(Math.abs(y-base)>=.56)return base;
  // Approximate the tangent over the width of a shoe. The same normal
  // orients its ankle and the contact patch on ramps and in the pool.
  side.slopeX=(height(x+.1,z)-height(x-.1,z))/.2;
  side.slopeZ=(height(x,z+.1)-height(x,z-.1))/.2;
  return y;
}

// Each foot stores a world-space plant for the loaded part of the stride.
// Blend in and out of that constraint, leaving the heel and toe free to roll.
function feet(v,a,dt,reset,fall,map){
  const cos=Math.cos(a.yaw),sin=Math.sin(a.yaw);
  const pace=Math.min(.382,v.step*.121)*(1-.21*v.crouch);
  const stride=Math.cos(v.phase)*pace,swing=Math.sin(v.phase);
  const sit=v.crouch*.075;
  const moving=ease(v.step,.15,1.6);
  const dx=v.dx*cos-v.dz*sin,dz=v.dx*sin+v.dz*cos;
  const travel=Math.min(.44,v.step*.1),length=1.36-.46*v.crouch;
  const lead=Math.cos(v.phase+Math.PI*travel/length)*pace-stride;
  let height=.85-.285*v.crouch-.033*Math.abs(swing)*v.step*.23;
  for(const side of v.sides){
    const s=side.sign;
    const lateral=s*(.106+.043*v.crouch)+s*stride*v.dx,forward=s*stride*v.dz;
    let px=a.x+cos*lateral-sin*forward,pz=a.z+sin*lateral+cos*forward;
    const loaded=ease(s*swing,.38,.78)*moving;
    if(reset||!loaded){
      // Predict the centre of the upcoming stance instead of anchoring the
      // toe at full leg extension. This leaves room for a gradual heel lift.
      const correction=s*stride>0?Math.max(0,length*.366-pace)*moving:0;
      side.px=px+dx*correction;side.pz=pz+dz*correction;
    }
    const lock=loaded*(1-ease((px-side.px)**2+(pz-side.pz)**2,.045,.13));
    px+=(side.px-px)*lock;pz+=(side.pz-pz)*lock;
    const x=(px-a.x)*cos+(pz-a.z)*sin-side.hip.position.x;
    const z=(pz-a.z)*cos-(px-a.x)*sin-sit;
    // Sample the centre of the sole, shared with the contact renderer.
    const footX=px+.047*sin,footZ=pz-.047*cos;
    const floor=support(side,footX,footZ,a.y,map);
    const swingUp=Math.max(0,-s*swing);
    const lift=swingUp*pace*.42;
    let target=floor+lift;
    if(moving&&(dz||map.hasXStairs&&dx)){
      // Clear the next riser during swing instead of snapping up a full step.
      const sign=Math.sign(dz);
      const advance=reset?0:clamp((footZ-side.lastZ)*sign*4.3,0,.32);
      // Keep the toe clear while a lifted foot rolls back during planting.
      const reachAhead=clamp(travel+s*lead,side.lift>.04?.24:.035,.56);
      const ahead=footZ+sign*Math.max(advance,Math.abs(dz)*moving*reachAhead);
      const aheadX=map.hasXStairs?footX+dx*moving*reachAhead:footX;
      const stair=map.stairsAt(aheadX,ahead);
      if(stair){
        const next=treadHeight(stair,aheadX,ahead,a.y);
        if(next>floor)target=Math.max(target,next+.016+lift*.37);
      }
    }
    side.lastZ=footZ;
    const prior=side.soleY;
    side.soleY=reset?target:clamp(damp(prior,target,44,dt),prior-3.4*dt,prior+4.1*dt);
    side.x=x;side.z=z;side.y=side.soleY-a.y+sole;
    side.floor=floor;side.lift=Math.max(0,side.soleY-floor);
    const reach=Math.sqrt(Math.max(.01,(2*legLength)**2-x*x-z*z));
    height=Math.min(height,side.y+reach-.001);
  }
  // Smooth in world space so the pelvis can clear a tread over several frames.
  const at=a.y+height;
  v.pelvisY=reset?at:clamp(damp(v.pelvisY,at,32,dt),v.pelvisY-2.85*dt,v.pelvisY+2.85*dt);
  height=v.pelvisY-a.y;
  v.pelvis.position.set(0,height*(1-fall)+fall*.215,sit);
  for(const side of v.sides){
    const {hip,knee,ankle,x,y,z,sign}=side;
    const drop=height-y;
    const bend=Math.acos(clamp(Math.hypot(x,z,drop)/(2*legLength),0,1));
    const hipAngle=Math.atan2(-z,Math.hypot(x,drop))+bend;
    hip.rotation.set(hipAngle*(1-fall)+fall*(sign*.2+.32),0,Math.atan2(x,drop)+fall*sign*.09,'ZXY');
    knee.rotation.x=-2*bend*(1-fall)-fall*.47;
    ankle.quaternion.copy(hip.quaternion).multiply(knee.quaternion).invert();
    if(side.slopeX||side.slopeZ){
      const tilt=Math.atan(cos*side.slopeX+sin*side.slopeZ);
      const pitch=Math.atan((sin*side.slopeX-cos*side.slopeZ)*Math.cos(tilt));
      ankle.rotateZ(tilt*(1-fall));ankle.rotateX(pitch*(1-fall));
    }
    const roll=-.18*Math.max(0,-sign*swing)*moving*Math.cos(v.phase)*sign;
    ankle.rotateX(roll*(1-fall));
  }
}

const forward=new T.Vector3();
function facing(a,observer,camera){
  const from=camera?.position||observer;
  if(camera)forward.set(0,0,-1).applyQuaternion(camera.quaternion);
  else{
    const pitch=observer.pitch||0,yaw=observer.yaw||0;
    forward.set(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
  }
  const x=a.x-from.x,y=a.y-from.y+(camera?1.14:0),z=a.z-from.z;
  return (x*forward.x+y*forward.y+z*forward.z)/Math.max(.001,Math.hypot(x,y,z));
}

export function updateCharacter(v,a,game,dt,observer,visible,options={}){
  const {skin,pelvis,torso,head,item,ring,utility}=v;
  const now=game.effectTime??game.time;
  const dx=a.x-v.poseX,dz=a.z-v.poseZ;
  const moved=Math.hypot(dx,dz),standing=alive(a);
  const reset=v.life!==a.life||!skin.visible||moved>2.5;
  const range=Math.hypot(observer.x-a.x,observer.z-a.z,observer.y-a.y);
  const front=facing(a,observer,options.camera);
  // Centre-screen silhouettes, especially those magnified by the lens, need
  // full-rate animation. Only skip expensive solves at distance or behind us.
  const focus=options.scoped?ease(front,.94,.976):ease(front,.5,.89);
  const map=game.map??tower;
  const interval=map.stairsAt(a.x,a.z)?0:ease(range,14,33)*(1-focus)*.05;
  skin.visible=visible;
  skin.position.set(a.x,a.y,a.z);skin.rotation.y=-a.yaw;
  ring.visible=standing&&a.shieldUntil>game.time;
  v.shadow=options.dynamicShadows?1-ease(range,17,29):0;
  v.age+=dt;
  if(!visible||(!reset&&v.age+1e-6<interval))return;
  const elapsed=v.age;v.age=0;
  v.poseX=a.x;v.poseZ=a.z;
  if(reset){
    v.life=a.life;v.crouch=Number(a.crouch);v.step=0;
    v.dx=v.dz=v.lean=v.load=v.gesture=0;
    v.reach=a.weapon===1?-.042:-.172;
  }
  v.step=damp(v.step,standing?a.stride:0,13,elapsed);
  if(!reset&&moved>.0001){
    const cos=Math.cos(a.yaw),sin=Math.sin(a.yaw);
    v.dx=damp(v.dx,(dx*cos+dz*sin)/moved,18,elapsed);
    v.dz=damp(v.dz,(dz*cos-dx*sin)/moved,18,elapsed);
  }
  v.phase=a.gaitPhase??0;
  v.crouch=damp(v.crouch,Number(a.crouch),17,elapsed);
  const fall=standing?0:clamp((now-a.fallAt)/.49,0,1);
  const impact=1-(1-fall)**2;
  feet(v,a,elapsed,reset,impact,map);
  const motion=options.reduced?.35:1;
  const wave=Math.sin(v.phase)*v.step*.22*motion;
  const breathing=standing?Math.sin(now*2.3+a.id)*.006*motion:0;
  const flinch=Math.max(0,1-(now-a.hitAt)*5)*motion;
  const reload=a.reloadAt>now?Math.sin(Math.PI*clamp((a.reloadAt-now)/WEAPONS[a.weapon].reload,0,1)):0;
  const action=Math.sin(Math.PI*clamp((a.actionUntil-now)/.62,0,1));
  const interacting=standing&&game.sites.some(site=>site.defuser===a.id&&site.hold>0);
  const lean=v.lean=damp(v.lean,interacting?.21:0,13,elapsed);
  const load=v.load=damp(v.load,reload,22,elapsed);
  const gesture=v.gesture=damp(v.gesture,action,21,elapsed);
  v.reach=damp(v.reach,a.weapon===1?-.042:-.172,23,elapsed);
  const recoil=clamp((a.shootAt-now)/.095,0,1)*motion;
  pelvis.rotation.x=(a.id%2?1:-1)*impact*1.51;
  torso.rotation.set(-.06+v.look.tilt-v.crouch*.15-lean+a.pitch*.36+flinch*.11+impact*.12+breathing,
    wave*.063,(a.id%2?1:-1)*flinch*.17-v.dx*v.step*.014);
  head.rotation.set(a.pitch*.56-v.look.tilt*.68+flinch*.15-lean,-wave*.057,0);
  item.position.set(.082+gesture*.087,.358-load*.073-.09*lean+breathing-.156*gesture,-.317+.051*recoil+.046*load+.083*gesture);
  item.rotation.set(a.pitch*.64+recoil*.087-.5*load-.46*gesture-lean,-.08*load-wave*.04,-.38*load-.27*gesture);
  item.geometry=carryModel(a.weapon);
  utility.visible=gesture>.08;
  utility.position.set(-.1,.21+.21*gesture,-.21-.16*gesture);
  utility.scale.setScalar(ease(gesture,.08,.36));
  for(const side of v.sides)aimArm(side,item,v.reach,load,utility,gesture);
}
