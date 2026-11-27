// 第 3 步留白双输入 + 第 4 步固定底图与标线避让
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
const fire=(el,ev='input')=>el.dispatchEvent(new w.Event(ev,{bubbles:true}));
const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const art=()=>{const c=NC.createCanvas(260,200),g=c.getContext('2d');g.fillStyle='#e8a72c';
  g.beginPath();g.arc(130,100,78,0,7);g.fill();return c;};
const viewBox=it=>{const b=w.sizeBoundsOf(it),s=w.S.scale;
  return {x0:w.S.viewOffX+b.x0*s,y0:w.S.viewOffY+b.y0*s,x1:w.S.viewOffX+b.x1*s,y1:w.S.viewOffY+b.y1*s};};

(async()=>{
  $('dpi').value='300';w.S.type='acrylic';w.applyType();
  w.setArtSource(art(),260,200);w.computeCore(true);w.fitAndRender();

  // ---- 留白：滑杆 + 手动输入 ----
  ok(!!$('offNum')&&!!$('offset'),'留白同时有数字输入与滑杆');
  $('offNum').value='4.2';fire($('offNum'));
  ok($('offset').value==='4.2','手动输入 → 滑杆同步');
  ok(w.S.settings.offset==='4.2'&&w.S.settings.offNum==='4.2','两个控件都写入产品设置');
  $('offset').value='1.5';fire($('offset'));
  ok($('offNum').value==='1.5','滑杆 → 手动输入同步');
  $('offNum').value='99';fire($('offNum'));
  ok(+$('offset').value===10&&+$('offNum').value===10,'超范围自动钳制到 10');
  $('offNum').value='2';fire($('offNum'));
  const it2=w.addItem('P2');w.setActiveItem(1);
  w.setArtSource(art(),260,200);w.computeCore(true);
  $('offNum').value='3.3';fire($('offNum'));
  w.setActiveItem(0);
  ok(+$('offNum').value===2&&+$('offset').value===2,'切回产品1：留白独立恢复');
  w.setActiveItem(1);
  ok($('offNum').value==='3.3','产品2 保留自己的留白');

  // ---- 固定底图：调尺寸不改变棋盘格画布 ----
  w.setActiveItem(0);click($('sizeGenAll'));w.fitAndRender();
  const W0=$('view').width,H0=$('view').height;
  w.applyManualSize('w',90);
  ok($('view').width===W0&&$('view').height===H0,'放大产品后棋盘格底图尺寸不变');
  let box=viewBox(w.S);
  ok(box.y0>=28&&$('view').width-box.x1>=45,'放大后四周仍预留标线空间');
  w.applyManualSize('w',15);
  ok($('view').width===W0&&$('view').height===H0,'缩小产品后棋盘格底图同样不变');
  box=viewBox(w.S);
  ok(box.x0>0&&box.y0>0&&box.x1<$('view').width&&box.y1<$('view').height,'缩小后的产品完整居中在固定底图内');

  // ---- 标线不遮挡产品 ----
  w.applyManualSize('w',120);
  const labels=[];const orig=w.sizeTagLabel;
  w.sizeTagLabel=function(ctx,text,cx,cy,vertical){labels.push({text,cx,cy,vertical});return orig.apply(this,arguments);};
  w.render();w.sizeTagLabel=orig;
  box=viewBox(w.S);
  ok(labels.length===2,'产品过大时宽高数值牌仍可见');
  ok(labels[0].text===w.S.sizeTag.w.toFixed(1)+' mm'&&labels[1].text===w.S.sizeTag.h.toFixed(1)+' mm','数值牌已更新为缩放后的尺寸（不残留旧值）');
  ok(labels.every(L=>L.vertical?L.cx>box.x1+5:L.cy>box.y1+5),'宽高标线/数值牌都在产品外侧（宽在下、高在右），不遮挡产品');

  // 恢复自动测量后画布回到自然尺寸
  click($('sizeTagReset'));
  ok(!w.S.viewFixed,'恢复自动测量后解除画布锁定');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
