// 产品尺寸标注：第 4 步入口、一键测量、等比缩放、手动覆盖、导出不受影响
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
const fire=(el,ev='input')=>el.dispatchEvent(new w.Event(ev,{bubbles:true}));
const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const canvas=(shape)=>{const c=NC.createCanvas(220,180),g=c.getContext('2d');g.fillStyle='#36c';
  if(shape==='circle'){g.beginPath();g.arc(110,90,70,0,7);g.fill();}
  else g.fillRect(30,20,150,110);
  return c;};
const realSize=it=>{const pts=(it.loops||[]).concat(it.baseLoops||[]).flat();
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  return {w:Math.round((Math.max(...xs)-Math.min(...xs))/it.pxmm*10)/10,
          h:Math.round((Math.max(...ys)-Math.min(...ys))/it.pxmm*10)/10};};
const near=(a,b)=>Math.abs(a-b)<0.12;

(async()=>{
  const P=w.project;
  $('dpi').value='300';
  w.S.type='acrylic';w.applyType();
  w.setArtSource(canvas('circle'),220,180);w.computeCore(true);
  const it2=w.addItem('产品2');w.setActiveItem(1);
  w.setArtSource(canvas('rect'),220,180);w.computeCore(true);

  ok($('sizeTagGroup').parentElement.id==='step4'&&$('sizeTagGroup').parentElement!==$('step3'),'入口已归入第 4 步（不在第 3 步）');
  ok(P.items.every(it=>it.sizeTag&&it.sizeTag.on===false),'初始：每个产品都有尺寸标记，默认不显示');
  ok($('sizeTagPanel').style.display==='none','未生成时手动尺寸面板隐藏');

  click($('sizeGenAll'));
  ok(P.items.every(it=>it.sizeTag.on),'一键生成：所有有图产品都开启尺寸标注');
  ok($('sizeTags').checked,'生成后画布显示开关自动打开');
  const m0=realSize(P.items[0]),m1=realSize(P.items[1]);
  ok(near(P.items[0].sizeTag.w,m0.w)&&near(P.items[0].sizeTag.h,m0.h),'产品1 尺寸 = 真实刀线外框 '+JSON.stringify(m0));
  ok(near(P.items[1].sizeTag.w,m1.w)&&near(P.items[1].sizeTag.h,m1.h),'产品2 尺寸 = 真实刀线外框 '+JSON.stringify(m1));
  ok(!near(m0.w,m1.w),'两个产品尺寸不同（验证分别测量）');
  const boardBefore=w.autoLayout().w;

  w.setActiveItem(0);
  ok($('sizeTagPanel').style.display==='block'&&near(+$('sizeW').value,P.items[0].sizeTag.w),'切到产品1：面板显示该产品的实测尺寸');
  const ratio=m0.h/m0.w;
  const scaled=w.applyManualSize('w',42.7);
  ok(near(scaled.w,42.7),'改宽 → 产品实际刀线宽度变成 42.7mm');
  ok(near(scaled.h,42.7*ratio),'改宽 → 高度按原宽高比自动同步 ('+scaled.h.toFixed(1)+'mm)');
  ok(near(realSize(P.items[0]).w,scaled.w)&&near(realSize(P.items[0]).h,scaled.h),'标注数值与缩放后的真实刀线一致');
  ok(near(realSize(P.items[0]).h/realSize(P.items[0]).w,ratio),'缩放后宽高比不变（无拉伸变形）');
  ok(P.items[1].sizeTag.w===m1.w&&!P.items[1].sizeTag.manual,'其他产品尺寸不受影响');
  ok(w.autoLayout().w>boardBefore,'总览布局随产品放大同步适配');

  click($('sizeGenAll'));
  ok(P.items[0].sizeTag.manual&&near(P.items[0].sizeTag.w,scaled.w),'再次一键生成：手改尺寸与缩放状态保留');
  ok(near(P.items[1].sizeTag.w,m1.w),'自动产品继续按真实刀线测量');

  // 输入防抖：改高度后另一边立即联动，稍后几何真正同步
  w.setActiveItem(1);
  ok(near(+$('sizeW').value,m1.w),'切到产品2：面板显示产品2 的值（不被产品1 手改带偏）');
  w.setActiveItem(0);
  ok(near(+$('sizeW').value,scaled.w)&&$('sizeTagSrc').textContent===w.t('Manual'),'切回产品1：手改值与「手动」状态保留');
  $('sizeH').value='20';fire($('sizeH'));
  ok(near(+$('sizeW').value,20*ratio),'输入高度时宽度按原比例立即联动');
  await sleep(320);
  ok(near(realSize(P.items[0]).h,20),'防抖后高度真正缩放到 20mm');
  ok(near(realSize(P.items[0]).w,20*ratio),'防抖后宽度按同一比例缩放');

  // 标注只在预览画布上绘制；导出图层不调用绘制函数
  let draws=0;const orig=w.drawSizeTag;
  w.drawSizeTag=function(){draws++;return orig.apply(this,arguments);};
  w.render();ok(draws===1,'草稿预览会画尺寸标注');
  draws=0;w.layerCanvas('cut');w.layerCanvas('design');ok(draws===0,'刀线/设计导出图层不带尺寸标注');
  draws=0;w.setBoardView(true);ok(draws===2,'总览视图为每个产品各画一次标注');
  w.setBoardView(false);w.drawSizeTag=orig;

  // 宽度标注必须在产品下方：捕获桩 ctx 的 lineTo 纵坐标，确认存在低于产品底边的线
  w.setActiveItem(0);
  w.eval('view.width=600;view.height=500;S.viewOffX=0;S.viewOffY=0;S.scale=1;');
  const bb=w.eval('sizeBoundsOf(S)');
  const lineYs=[];
  const stub=new Proxy({},{get:(o,k)=>{
    if(typeof k==='symbol')return undefined;
    if(k==='measureText')return ()=>({width:40});
    if(k==='canvas')return {width:600,height:500};
    return (...a)=>{if(k==='lineTo')lineYs.push(a[1]);};
  }});
  w.drawSizeTag(stub,1,0,0);
  ok(!!bb&&lineYs.some(y=>y>bb.y1+5),'宽度标注线画在产品下方（y 大于产品底边），不在上方');

  click($('sizeTagReset'));
  ok(!P.items[0].sizeTag.manual&&near(realSize(P.items[0]).w,m0.w)&&near(realSize(P.items[0]).h,m0.h),'恢复自动测量：产品尺寸回到生成时的原始比例');
  $('sizeTags').checked=false;fire($('sizeTags'),'change');
  ok(P.items.every(it=>it.sizeTag.on),'关闭显示开关不会删除已生成的尺寸标记');

  $('langSel').value='zh';fire($('langSel'),'change');
  ok($('sizeGenAll').textContent.includes('一键生成所有产品尺寸'),'中文界面：按钮文案已翻译');
  ok($('sizeTagSrc').textContent==='自动测量','中文界面：测量来源标签已翻译');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
