// 组装成品（第 5 步）：预设 → 板型 item，板形状/导引/图形，dpi 重新合成，总览拖拽，合版导出
const fs=require('fs'),path=require('path'),os=require('os');
const {boot}=require('./harness');
const {w,NC,captured}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
const P=w.project;
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const bboxOf=loops=>loops.flat().reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[1e9,1e9,-1e9,-1e9]);
const mm=v=>v/w.S.pxmm;

(async()=>{
  $('dpi').value=300;
  // 1) 旋转底座预设
  click($('products').querySelector('button[data-p="assembly"]'));
  ok(!!$('assemblyPresets')&&$('assemblyPresets').querySelectorAll('button[data-asm]').length===4,'组装谷子：预设 4 个');
  click($('assemblyPresets').querySelector('button[data-asm="spin"]'));
  ok(P.kind==='spin'&&P.items.length===3,'旋转立牌 → 3 个项目');
  const [body,base,mod]=P.items;
  ok(body.kind==='art'&&body.type==='stand'&&body.noBase===true&&!body.img,'主体 = 图案型 · 立牌(无底座) · 尚无图');
  ok(base.kind==='plate'&&base.img&&base.loops.length>=1,'底座 = 板型，已合成板图并计算刀线');
  ok(mod.kind==='plate'&&mod.plate.tpl==='circle'&&mod.plate.noart,'旋转模块 = 圆形板 · 不打印');
  ok(w.S===body,'首个项目(主体)处于激活');
  ok($('multiExp').value==='board','导出 = 单张画板');
  // 底座板尺寸 = 70mm
  w.setActiveItem(1);
  const bb=bboxOf(w.S.loops);
  ok(Math.abs(mm(bb[2]-bb[0])-70)<1.2&&Math.abs(mm(bb[3]-bb[1])-70)<1.2,`底座刀线 ≈ 70×70mm (${mm(bb[2]-bb[0]).toFixed(1)}×${mm(bb[3]-bb[1]).toFixed(1)})`);
  ok(!!$('plateGroup')&&!$('plateGroup').classList.contains('hide')&&$('offset').closest('.grp').classList.contains('hide'),'第3步：显示板形状面板，隐藏刀线组');
  // 改板形状：圆角矩形 50×80 r10
  w.setPlateShape({tpl:'rrect',w:50,h:80,r:10});w.computeCore(true); // recompute 是延迟执行的
  const bb2=bboxOf(w.S.loops);
  ok(Math.abs(mm(bb2[2]-bb2[0])-50)<1.2&&Math.abs(mm(bb2[3]-bb2[1])-80)<1.2,'已反映改为 50×80 的板');
  ok(w.S.loops.length===1,'圆角矩形板 = 1 条刀线');
  // 往板里放图（contain，裁切）
  const art=NC.createCanvas(400,100);{const g=art.getContext('2d');g.fillStyle='#c36';g.fillRect(0,0,400,100);}
  w.S.plate.art=art;w.rebuildPlate(w.S);w.computeCore(true);
  const d=w.S.img.getContext('2d').getImageData(0,0,w.S.img.width,w.S.img.height).data;
  let pink=0,white=0;for(let i=0;i<d.length;i+=4){if(d[i+3]<128)continue;if(d[i]>200&&d[i+1]<80)pink++;else if(d[i]>240&&d[i+1]>240)white++;}
  ok(pink>0&&white>pink,'板图按 contain 放入板内（白边 > 图）');
  // 旋转模块：圆板刀线
  w.setActiveItem(2);
  const bb3=bboxOf(w.S.loops);
  ok(Math.abs(mm(bb3[2]-bb3[0])-70)<1.5&&w.S.loops.length===1,'旋转模块圆板 ≈ 70mm');

  // 2) 导引 PNG：带插槽（透明孔）的板
  const guide=NC.createCanvas(300,200);{const g=guide.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,300,200);g.clearRect(120,80,60,12);g.clearRect(20,150,30,30);}
  Object.assign(w.S.plate,{tpl:'guide',guide:guide,w:60,h:40,guideName:'guide.png',noart:false});
  w.rebuildPlate(w.S);w.computeCore(true);
  ok(w.S.loops.length===3,'模板板：外轮廓 1 + 透明孔 2 = 3 条刀线 ('+w.S.loops.length+')');
  const bb4=bboxOf(w.S.loops);
  ok(Math.abs(mm(bb4[2]-bb4[0])-60)<1.5,'已反映模板实际尺寸 60mm');

  // 3) 改 dpi 会重新合成板
  $('dpi').value=150;w.computeCore(true);
  ok(Math.abs(w.S._plateDpi-150/25.4)<1e-6&&Math.abs(mm(bboxOf(w.S.loops)[2]-bboxOf(w.S.loops)[0])-60)<1.5,'dpi 150 → 重新合成板，仍为 60mm');
  $('dpi').value=300;w.computeCore(true);

  // 4) 给主体放图（非板型 item 直接放图）
  w.setActiveItem(0);
  const c=NC.createCanvas(200,260);{const g=c.getContext('2d');g.fillStyle='#36c';g.beginPath();g.arc(100,110,80,0,7);g.fill();g.fillRect(70,180,60,60);}
  w.setArtSource(c,200,260);w.computeCore(true);
  ok(w.S.img===c&&w.S.kind==='art'&&w.S.loops.length>=1,'主体加图 → 从图生成刀线');
  w.setActiveItem(1);
  ok(w.S.loops.length===2&&w.slotLayout(w.S).length===1&&Math.abs(w.slotLayout(w.S)[0].cy-w.S.plate.h/2)<0.01,'底座：主体插脚槽位于中央 (刀线 '+w.S.loops.length+'条)');
  w.setActiveItem(0);

  // 5) 总览视图拖拽
  w.setBoardView(true);
  const B=w.boardSize();const it=P.items[1];const sc=$('view').width/B.w;
  $('view').getBoundingClientRect=()=>({left:0,top:0});
  const ev=(t,x,y)=>$('view').dispatchEvent(new w.MouseEvent(t,{clientX:x*sc,clientY:y*sc,bubbles:true}));
  const x0=it.placement.x,y0=it.placement.y;
  ev('pointerdown',x0+10,y0+10);ev('pointermove',x0+210,y0+160);ev('pointerup',x0+210,y0+160);
  ok(w.S===it&&it.placement.x===x0+200&&it.placement.y===y0+150&&P.sheet.manual===true,`拖动底座 (+200,+150) → (${it.placement.x},${it.placement.y})`);
  const B2=w.autoLayout();
  ok(it.placement.x===x0+200&&B2.w>=it.placement.x+it.pW,'保持手动排版，画板按内容扩展');
  w.resetLayout();
  ok(P.sheet.manual===false&&it.placement.x!==x0+200,'已恢复自动排版');
  w.setBoardView(false);

  // 6) 合版 PDF
  await $('expPdf').onclick();await new Promise(r=>setTimeout(r,200));
  ok(captured()&&captured().name==='goods_board.pdf','合版 PDF 已保存');
  const pdfPath=path.join(os.tmpdir(),'moa-assembly.pdf');fs.writeFileSync(pdfPath,Buffer.from(await captured().blob.arrayBuffer()));
  console.log('  pdf →',pdfPath);
  // item 栏徽标
  w.renderItemBar();
  ok($('itemBar').querySelectorAll('.kbadge.B').length===2&&$('itemBar').querySelectorAll('.kbadge.A').length===1,'项目栏：板标记 2，图标记 1');

  // 7) 换成沙锤预设（有图的 item 保留）
  click($('assemblyPresets').querySelector('button[data-asm="shaker"]'));
  ok(P.kind==='shaker'&&P.items.length===3+4,'摇摇乐：原有带图项目 3 + 新增 4');
  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
