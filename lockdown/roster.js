// Profiles follow the team slot across layouts and respawns. Slot zero belongs
// to the player on their current side and its named substitute on the other.
const member=(name,role,trait,style={})=>Object.freeze({
  name,role,trait,
  pace:1,turn:9,memory:2.35,teamRadius:12.5,coverTime:1.02,recovery:.57,trapAwareness:.45,
  ...style,
});
const player=member('你','玩家','自由行动');
const roster={
  unit:[
    member('Cole','队长','善于接应远处队友',{teamRadius:14.5}),
    member('Jax','先锋','急性子，跑得快',{pace:1.05,coverTime:.86,trapAwareness:.30}),
    member('Reed','观察员','细心，记得对手更久',{memory:2.95,pace:.98,trapAwareness:.65}),
    member('Finn','支援手','谨慎，偏好烟雾掩护',{recovery:.82,prefersSmoke:true}),
    member('Ash','狙击手','有耐心，偏爱远处',{primary:2,pace:.97,coverTime:1.13}),
    member('Drew','侦察员','擅长发现绊雷',{trapAwareness:.66,turn:10}),
    member('Nash','突击手','贴近目标快速压制',{pace:1.05,coverTime:.84}),
    member('Skye','支援手','用烟幕掩护增援',{prefersSmoke:true,memory:2.6}),
    member('Theo','机动手','擅长快速转点',{pace:1.03,turn:10}),
    member('Blake','警戒员','留意队友的交火位置',{teamRadius:15,memory:2.8}),
  ],
  hostile:[
    member('大熊','领队','善于留意队友动向',{teamRadius:14,memory:2.55}),
    member('阿猫','狙击手','沉稳，观察时间长',{primary:2,pace:.96,memory:2.75}),
    member('小白','巡查员','警觉，转身快',{turn:10.5}),
    member('闪电','机动手','性急，回防快',{pace:1.05,coverTime:.89}),
    member('石头','守卫','沉得住气，常留在掩体后',{coverTime:1.22,recovery:.7,pace:.99}),
    member('小鹿','侦察员','仔细检查进点路线',{trapAwareness:.66,turn:10}),
    member('旋风','突击手','敢于抢先入圈',{pace:1.05,coverTime:.84}),
    member('云朵','支援手','偏好烟雾掩护',{prefersSmoke:true,memory:2.6}),
    member('阿飞','机动手','善于转点回援',{pace:1.03,turn:10}),
    member('灰狼','警戒员','善于跟进友军的目标',{teamRadius:15,memory:2.8}),
  ],
};

export function profileFor(team,slot,human){
  return human?player:roster[team][slot];
}
