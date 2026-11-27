// 查看缩放：只改变预览显示比例；真实尺寸/数据/导出/保存保持不变，画布布局稳定
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const near=(a,b,tol=0.6)=>Math.abs(a-b)<=tol;
const art=()=>{const c=NC.createCanvas(280,190),g=c.getContext('2d');g.fillStyle='#d9534f';
  g.beginPath();g.ellipse(140,95,110,72,0,0,7);g.fill();return c;};
const box=()=>{const b=w.sizeBoundsOf(w.S),s=w.S.scale;
  return {x0:w.S.viewOffX+b.x0*s,y0:w.S.viewOffY+b.y0*s,x1:w.S.viewOffX+b.x1*s,y1:w.S.viewOffY+b.y1*s};};
const snapshot=()=>({svg:w.buildSvgString(),loops:JSON.stringify(w.S.loops),
  size:JSON.stringify(w.S.sizeTag),settings:JSON.stringify(w.S.settings),
  sheet:JSON.stringify(w.project.sheet),pW:w.S.pW,pH:w.S.pH,pxmm:w.S.pxmm,
  measured:JSON.stringify(w.measuredSizeOf(w.S))});

(async()=>{
  $('dpi').value='300';w.S.type='acrylic';w.applyType();
  w.setArtSource(art(),280,190);w.computeCore(true);w.fitAndRender();w.renderItemBar();
  const P=w.project;
  ok(!!$('zoomOut')&&!!$('zoomIn')&&!!$('zoomFit')&&!!$('zoomVal'),'画布工具条提供缩小/放大/适合与倍率显示');
  ok(P.ui.zoom===1&&$('zoomVal').textContent==='100%','默认 100% = 自动适配');

  const W=$('view').width,H=$('view').height,s0=w.S.scale,b0=box(),snap0=snapshot();
  const ratio0=(b0.x1-b0.x0)/(b0.y1-b0.y0);
  ok(!!$('viewScroll')&&$('view').parentElement===$('viewScroll'),'画布外层提供滚动视口容器');

  // ---- 缩小 ----
  click($('zoomOut'));
  ok(P.ui.zoom<1&&w.S.scale<s0,'缩小按钮降低预览比例');
  let b=box();
  ok((b.x1-b.x0)<(b0.x1-b0.x0),'产品显示变小，可看清全貌');
  ok($('view').width===W&&$('view').height===H,'缩小时画布尺寸不变（布局稳定）');
  ok(near((b.x0+b.x1)/2,W/2)&&near((b.y0+b.y1)/2,H/2),'缩小后产品仍居中');
  ok(Math.abs((b.x1-b.x0)/(b.y1-b.y0)-ratio0)<0.02,'缩小时保持等比，不拉伸');

  for(let i=0;i<10;i++)click($('zoomOut'));
  ok(P.ui.zoom===0.25&&$('zoomOut').disabled,'缩到最小档位后按钮禁用，倍率有下限');
  b=box();ok(b.x0>=-1&&b.y0>=-1&&b.x1<=W+1&&b.y1<=H+1,'最小倍率下产品完整落在画布内');

  // ---- 放大 ----
  for(let i=0;i<10;i++)click($('zoomIn'));
  ok(P.ui.zoom>1&&w.S.scale>s0,'放大按钮提高预览比例');
  const CW=$('view').width,CH=$('view').height;
  ok(CW>W&&CH>H,'放大时画布同步放大，产品不会被画布边缘裁掉');
  b=box();ok(near((b.x0+b.x1)/2,CW/2,1)&&near((b.y0+b.y1)/2,CH/2,1),'放大后仍围绕放大后的画布中心');
  ok(Math.abs((b.x1-b.x0)/(b.y1-b.y0)-ratio0)<0.02,'放大时保持等比');
  ok(Math.abs(b.x0)>0||Math.abs(b.y0)>0,'放大后的画布超出视口，可滚轮查看四周');

  // ---- 真实数据 / 导出完全不受影响 ----
  const snap1=snapshot();
  for(const k of Object.keys(snap0))ok(JSON.stringify(snap1[k])===JSON.stringify(snap0[k]),'缩放不改 '+k);

  // ---- 适合按钮回到 100% ----
  click($('zoomFit'));
  ok(P.ui.zoom===1&&$('zoomVal').textContent==='100%','Fit 恢复 100%');
  ok(near(w.S.scale,s0,0.001),'Fit 后预览比例回到初始适配值');
  ok($('view').width===W&&$('view').height===H,'Fit 不改变画布尺寸');

  // ---- 切换产品：缩放是查看偏好，跟着当前视图走；切换后仍生效 ----
  click($('zoomOut'));
  const z=P.ui.zoom,sZoomed=w.S.scale,pW0=w.S.pW;
  const small=NC.createCanvas(140,100),sg=small.getContext('2d');sg.fillStyle='#4a90d9';sg.fillRect(20,20,100,60);
  w.addItem('P2');w.setActiveItem(1);
  w.setArtSource(small,140,100);w.computeCore(true);w.fitAndRender();
  ok(P.ui.zoom===z&&w.S.pW!==pW0&&Math.abs(w.S.scale-z)<1e-6,'切换产品后缩放偏好保留，按各自画板尺寸重新适配');
  w.setActiveItem(0);
  ok(near(w.S.scale,sZoomed,0.001),'切回产品1，缩放比例一致');

  // ---- 中英文按钮文案 ----
  $('langSel').value='zh';$('langSel').dispatchEvent(new w.Event('change',{bubbles:true}));
  ok($('zoomFit').textContent==='适合'&&$('zoomOut').title==='缩小视图','中文界面缩放按钮翻译正确');
  $('langSel').value='en';$('langSel').dispatchEvent(new w.Event('change',{bubbles:true}));
  ok($('zoomFit').textContent==='Fit'&&$('zoomOut').title==='Zoom out','英文界面恢复源文案');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
