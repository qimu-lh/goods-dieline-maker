// 向导（第 4 步）：步骤轨·页面·按产品的类型过滤·锁定·完成预览
const fs=require('fs'),path=require('path'),os=require('os');
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
const P=w.project;
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const vis=id=>{const el=$(id);return !!el&&!el.closest('.step-page:not(.on)')&&!el.classList.contains('hide');};
const railBtn=n=>$('railSteps').querySelector(`button[data-step="${n}"]`);

(async()=>{
  ok(!!$('rail')&&!!$('railSteps')&&!$('tabs'),'已生成步骤轨，移除旧标签页');
  ok(w.document.querySelectorAll('.step-page').length===7&&$('step1').classList.contains('on'),'7 个页面，从第 1 步开始');
  ok($('rfLang')&&$('rfLang').contains($('langSel'))&&$('rfTheme')&&$('rfTheme').querySelector('.theme-swatches'),'语言·主题已移至步骤轨底部');
  ok(!!$('rfUpd')&&/v\d+\.\d+\.\d+/.test($('railFoot').textContent),'版本·检查更新按钮');
  // 所有原有控件仍可用
  for(const id of ['file','types','offset','bgmode','gapClose','holeGroup','korottoMode','tabW','shapeGroup','whiteLayer','expPdf','batchPick','multiExp'])ok(!!$(id),'控件保留：'+id);
  // 锁定：上传图像前第 3 步起锁定
  ok(railBtn(3).classList.contains('lock')&&railBtn(6).classList.contains('lock')&&!railBtn(2).classList.contains('lock'),'上传图前：第 3 步之后锁定');
  w.goStep(5);ok(P.ui.step===2,'跳到锁定步骤会回到第 2 步');
  // 选择产品 → 类型过滤
  click($('products').querySelector('button[data-p="sticker"]'));
  ok(P.product==='sticker'&&P.ui.step===2,'选择贴纸 → 第 2 步');
  const typeBtns=[...$('types').children].filter(b=>b.dataset&&b.dataset.t);
  const shown=typeBtns.filter(b=>!b.classList.contains('hide')).map(b=>b.dataset.t);
  ok(shown.join(',')==='sticker,sheet','仅显示贴纸类型：'+shown.join(','));
  ok(w.S.type==='sticker','不允许的类型(ring_hole) → 自动切到首个允许类型(sticker)');
  ok(!railBtn(4),'贴纸时部件步骤从步骤轨消失');
  click($('products').querySelector('button[data-p="acrylic"]'));
  const shown2=typeBtns.filter(b=>!b.classList.contains('hide')).map(b=>b.dataset.t+(b.dataset.nb?'_nb':''));
  ok(shown2.join(',')==='ring_hole,ring_tab,stand,stand_nb,korotto,acrylic','亚克力类型 6 个：'+shown2.join(','));
  ok(!!railBtn(4),'亚克力时有部件步骤');
  click($('products').querySelector('button[data-p="assembly"]'));
  ok(!$('assemblyHint').classList.contains('hide')&&typeBtns.every(b=>b.classList.contains('hide')),'组装谷子：有提示、无类型按钮');
  click($('products').querySelector('button[data-p="acrylic"]'));

  // 上传图像后解锁
  const c=NC.createCanvas(200,200);const g=c.getContext('2d');g.fillStyle='#36c';g.beginPath();g.arc(100,100,80,0,7);g.fill();
  w.setArtSource(c,200,200);w.computeCore(true);w.goStep(2);
  ok(!railBtn(3).classList.contains('lock')&&!railBtn(6).classList.contains('lock'),'上传图后解锁');
  // 下一步/上一步
  click($('wizNext'));ok(P.ui.step===3&&$('step3').classList.contains('on'),'下一步 → 第 3 步');
  click($('wizNext'));click($('wizNext'));ok(P.ui.step===5,'→ 第 5 步');
  click($('wizPrev'));ok(P.ui.step===4,'上一步 → 第 4 步');
  ok(railBtn(4).textContent.includes('Parts & Size'),'第 4 步新名称 = Parts & Size（部件与尺寸）');
  ok(railBtn(6).textContent.includes('Accessories')&&!!railBtn(7),'新增第 6 步配件，位于最后一步之前');
  click(railBtn(7));ok(P.ui.step===7&&$('wizNext').disabled&&$('wizNext').textContent==='Done','点击步骤轨 → 第 7 步，按钮为「完成」');
  ok(railBtn(2).classList.contains('done')&&railBtn(2).textContent.includes('✓'),'已完成步骤显示 ✓');
  // 贴纸产品跳过第 4 步
  click($('products').querySelector('button[data-p="sticker"]'));w.goStep(3);click($('wizNext'));
  ok(P.ui.step===5,'贴纸：3 → 下一步 = 5（跳过部件）');

  // 完成预览
  click($('products').querySelector('button[data-p="acrylic"]'));
  $('types').querySelector('button[data-t="ring_hole"]').click();w.computeCore(true);w.renderItemBar();
  ok(!!$('itemFinal'),'项目栏有成品视图按钮');
  click($('itemFinal'));
  ok(P.ui.view==='final'&&$('itemFinal').classList.contains('on')&&$('stageInfo').textContent.includes('Finished preview'),'成品视图已开启');
  const out=path.join(os.tmpdir(),'moa-final.png');fs.writeFileSync(out,w.document.getElementById('view').toBuffer?w.document.getElementById('view').toBuffer('image/png'):Buffer.from(w.document.getElementById('view').toDataURL().split(',')[1],'base64'));
  console.log('  成品预览 →',out);
  click($('itemFinal'));ok(P.ui.view==='draft','成品视图已关闭');
  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
