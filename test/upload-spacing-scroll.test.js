// 上传即拉开多主体间距 + 放大后画布可滚轮滚动查看四周
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};

function twoCircles(){
  const c=NC.createCanvas(240,120),g=c.getContext('2d');
  g.fillStyle='#0a0';g.beginPath();g.arc(50,60,32,0,7);g.fill();
  g.beginPath();g.arc(180,60,32,0,7);g.fill();return c;
}

(async()=>{
  // ---------- 1. 上传路径：pending 标记 → flush 后拉开间距 ----------
  $('dpi').value='300';w.S.type='acrylic';w.applyType();
  w.setArtSource(twoCircles(),240,120);w.computeCore(true);w.fitAndRender();
  const it=w.S,before=w.sizePartsOf(it).slice();
  ok(before.length===2,'一张图识别出两个设计');
  const gap0=before[1].x0-before[0].x1;
  it._spreadPending=true;
  const spread=w.flushPendingSpread();
  const after=w.sizePartsOf(it),gap1=after[1].x0-after[0].x1;
  ok(spread===true&&it._spreadPending===false,'上传后的间距钩子执行并清除标记');
  ok(gap1>gap0&&gap1>=80,'上传后立刻拉开间距（'+Math.round(gap0)+' → '+Math.round(gap1)+'px）');
  ok(w.project.items.length===1,'不拆图、不新建画布');
  ok(Math.abs((after[0].x1-after[0].x0)-(before[0].x1-before[0].x0))<2,'主体真实宽高保持不变');
  ok(it.loops.length===before.length,'拉开后刀线重新计算，数量与主体一致');
  ok(w.flushPendingSpread()===false,'重复调用不会越拉越远');
  const gap2=w.sizePartsOf(it)[1].x0-w.sizePartsOf(it)[0].x1;
  ok(Math.abs(gap2-gap1)<1,'间距保持稳定');

  // ---------- 2. 滚动视口 ----------
  ok($('viewScroll')&&$('view').parentElement===$('viewScroll'),'画布位于滚动视口容器内');
  w.fitAndRender();
  const W0=$('view').width,H0=$('view').height;
  const svg0=w.buildSvgString(),measured0=JSON.stringify(w.measuredSizeOf(w.S));
  w.setViewZoom(2);
  ok($('view').width>W0&&$('view').height>H0,'放大后画布变大，边缘不会被裁掉');
  ok(w.buildSvgString()===svg0&&JSON.stringify(w.measuredSizeOf(w.S))===measured0,'放大画布不改导出与真实尺寸');
  ok($('viewScroll').scrollLeft>0,'放大后视口自动居中，可查看左右两侧');

  // 普通滚轮：有可滚动区域时不让整页跟着滚；Ctrl+滚轮仍缩放
  let prevented=false;
  const wheel=(opt)=>{const e=new w.WheelEvent('wheel',Object.assign({bubbles:true,cancelable:true,deltaY:120},opt));
    $('view').dispatchEvent(e);return e.defaultPrevented;};
  const sx=$('viewScroll').scrollLeft;
  prevented=wheel({deltaX:80,deltaY:0});
  ok(prevented===true&&$('viewScroll').scrollLeft!==sx,'放大后普通滚轮平移画布视口（不是整页滚动）');
  const z=w.project.ui.zoom;
  prevented=wheel({ctrlKey:true,deltaY:-120});
  ok(prevented===true&&w.project.ui.zoom>z,'Ctrl+滚轮仍然放大');

  w.setViewZoom(1);
  ok($('view').width===W0&&$('view').height===H0,'Fit 回到原始画布范围');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
