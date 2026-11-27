// ===== 类型选择 =====
const HINTS={
  acrylic:'Outline cutline only (for plain acrylic).',
  sticker:'Outline cutline only. No hole and no loop.',
  sheet:'Detects each sticker in one image and cuts its own outline. For sheets arranged without overlap.',
  ring_hole:'Punches a hole directly in the design.',
  ring_tab:'Adds a loop above the design and punches the hole in the loop. Pick the hardware and the hole plus the loop wall are sized for it.',
  stand:'Adds a tab below and a separate slotted base. Upload base artwork to shape the base.',
  stand_nb:'Adds only the tab at the bottom. No base is exported — for when you already have one.',
  korotto:'Flattens and thickens the bottom so it stands on its own.'};
$('types').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
  [...$('types').children].forEach(x=>x.classList.remove('on'));b.classList.add('on');
  S.type=b.dataset.t;S.noBase=b.dataset.nb==='1';
  const hk=S.type+(S.noBase?'_nb':'');
  $('typeHint').textContent=t(HINTS[hk]||HINTS[S.type]);applyType();
  if(typeof holeUiLabels==='function')holeUiLabels();
  S.holeOffs={};S.holeList=[];S._holesInit=false;S._holeSeq=0;S.earOffs={};S.tabOffs={};S.slotOffs={};S.selKind=null;S.selSet=new Set();
  if(typeof refreshHoleUI==='function')refreshHoleUI(); // 切到挂环时刷新五金档位的高亮与孔径显示
  if(S.moveTabMode){S.moveTabMode=false;setTabBtnUI();}
  if(S.img)recompute(true);
  if(typeof refreshStepVisibility==='function')refreshStepVisibility();
  else if(typeof renderRail==='function')renderRail();});
// ===== 标签页切换 =====
$('tabs').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  [...$('tabs').children].forEach(x=>x.classList.remove('on'));b.classList.add('on');
  document.querySelectorAll('.tabpage').forEach(pg=>pg.classList.toggle('on',pg.id===b.dataset.tab));
});

function applyType(){
  const t=S.type;
  if(t==='ring_tab'&&!S._loopDefaultsSet){ // 首次进入挂环模式：默认常规五金（内孔 2.3 / 外圈 7.0）
    S._loopDefaultsSet=true;
    S.holeDefaultD=LOOP_DEFAULT_D;S.holeDefaultW=LOOP_DEFAULT_W;
    $('wall').value=LOOP_DEFAULT_W.toFixed(2);S.settings.wall=LOOP_DEFAULT_W;
    $('hd').value=LOOP_DEFAULT_D.toFixed(1);$('hdNum').value=LOOP_DEFAULT_D.toFixed(1);
  }
  $('holeGroup').classList.toggle('hide',!(t==='ring_hole'||t==='ring_tab'));
  $('hwBox').classList.toggle('hide',t!=='ring_tab'||!isKeyringType()); // 五金档位仅钥匙扣·挂环可见
  $('holeMultiBox').classList.toggle('hide',!(t==='ring_hole'||t==='ring_tab')); // 打孔与挂环都能增删·单独调径
  $('wallRow').classList.toggle('hide',t!=='ring_tab');
  $('holeAuto').classList.toggle('hide',t!=='ring_hole');
  $('earAuto').classList.toggle('hide',t!=='ring_tab');
  updateWhiteLabels();
  $('standGroup').classList.toggle('hide',t!=='stand');
  $('korottoGroup').classList.toggle('hide',t!=='korotto');
  applyKorottoMode();applyBaseArtUI();
}
function applyKorottoMode(){
  const roly=$('korottoMode').value==='roly';
  $('rolyBox').classList.toggle('hide',!roly);
  $('korottoRadBox').classList.remove('hide'); // 不倒翁的圆弧端 ↔ 侧壁转角同样会变尖，也需要倒圆
  $('rolyRRow').classList.toggle('hide',!$('rolyManual').checked);
  $('rolySway').disabled=$('rolyManual').checked;
}
applyType();

