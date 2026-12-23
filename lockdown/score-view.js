import { createLeaderboard, roundPoints, CONTROL_BONUS } from './leaderboard.js';

const $=id=>document.getElementById(id);
const number=new Intl.NumberFormat('zh-CN');
const percent=new Intl.NumberFormat('zh-CN',{style:'percent',maximumFractionDigits:1});
const ratio=row=>(row.kills/Math.max(1,row.deaths)).toFixed(2);
const winRate=row=>percent.format(row.wins/row.games);

// The title dialog and the match result share one board. Only the end-of-round
// event records a match. Opening the dialog or switching views is read-only.
export function scoreView(){
  const boards={defuse:createLeaderboard(),conquest:createLeaderboard(undefined,'conquest'),control:createLeaderboard(undefined,'control')};
  let board=boards.defuse;
  const dialog=$('career-dialog'),view=$('score-view'),body=$('career-rows');

  function select(career){
    $('show-round').setAttribute('aria-pressed',String(!career));
    $('show-career').setAttribute('aria-pressed',String(career));
    $('round-board').hidden=career;
    $('career-board').hidden=!career||!body.rows.length;
    $('career-storage').hidden=!career&&board.persistent;
  }

  function draw(game){
    const conquest=board===boards.conquest,control=board===boards.control,drawsAllowed=conquest||control;
    $('career-mode').textContent=control?'控制点模式':conquest?'夺旗模式':'拆弹模式';
    $('career-objective').textContent=control?'占点秒数':conquest?'夺旗':'拆弹';
    $('objective-points').textContent=control?'有效占点每秒':$('career-objective').textContent;
    $('objective-bonus').textContent=control?'+'+CONTROL_BONUS:'+200';
    $('record-label').textContent=drawsAllowed?'胜 / 平 / 负':'胜 / 负';
    const rows=board.rows(),rank=rows.findIndex(row=>row.key==='player'),player=rows[rank];
    $('career-summary').hidden=!player;
    $('career-empty').hidden=!!player;
    $('career-storage').textContent=board.persistent
      ?'仅保存在此浏览器 · 统计'+$('career-mode').textContent+'的已完成对局'
      :'浏览器无法保存战绩，本次新增成绩将在刷新后丢失。';
    $('career-storage').classList.toggle('warning',!board.persistent);
    if(player){
      $('career-rank').textContent='#'+(rank+1);
      $('career-count').textContent=' / '+rows.length;
      $('career-points').textContent=number.format(player.points);
      $('round-gain').textContent=game?'本局 +'+number.format(roundPoints(game,game.player)):'';
      $('career-kills').textContent=number.format(player.kills);
      $('career-kd').textContent=ratio(player);
      $('career-record').textContent=drawsAllowed?[player.wins,player.draws,player.games-player.wins-player.draws].join(' / ')
        :player.wins+' / '+(player.games-player.wins);
      $('career-rate').textContent=winRate(player);
    }
    body.replaceChildren();
    for(const [i,r] of rows.entries()){
      const tr=body.insertRow();
      tr.toggleAttribute('data-player',r===player);
      tr.insertCell().textContent=i+1;
      const name=document.createElement('th');
      name.scope='row';name.textContent=r.name;tr.append(name);
      for(const value of [r.points,r.kills,r.deaths,ratio(r),r.damage,r.controlScore??r.captures??r.defuses,r.games,r.wins,winRate(r)]){
        tr.insertCell().textContent=typeof value==='number'?number.format(value):value;
      }
    }
    select(!game);
    $('career-board').scrollLeft=0;
  }

  $('show-round').addEventListener('click',()=>select(false));
  $('show-career').addEventListener('click',()=>select(true));
  $('career-open').addEventListener('click',()=>{
    draw();
    dialog.showModal();
    dialog.scrollTop=0;
  });
  return {
    setMode(mode){board=boards[mode];},
    finish(game){
      board.record(game);
      $('result-scores').append(view);
      $('round-board').append($('scoreboard'));
      draw(game);
    },
    reset(){
      $('overlay').before($('scoreboard'));
      dialog.append(view);
    },
  };
}
