// 新增能力回归：通用(镜像 / 逐主体尺寸) + 钥匙扣专属(孔居中 / 五金仅钥匙扣)
const {boot}=require('./harness');
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const near=(a,b,t=0.15)=>Math.abs(a-b)<t;
const asym=()=>{const c=NC0.createCanvas(200,120),g=c.getContext('2d');
  g.fillStyle='#f00';g.fillRect(20,20,75,80);g.fillStyle='#00f';g.fillRect(105,20,75,80);return c;};
const px=(c,x,y)=>{const d=c.getContext('2d').getImageData(x,y,1,1).data;return [d[0],d[1],d[2]];};
let NC0;

(async()=>{
  // ===== 通用功能 1：镜像主体 =====
  {
    const {w,NC}=boot();NC0=NC;
    const $=id=>w.document.getElementById(id);
    $('dpi').value='300';
    w.S.type='ring_hole';w.applyType();
    w.setArtSource(asym(),200,120);w.computeCore(true);w.fitAndRender();
    w.renderItemBar();
    const P=w.project,src=P.items[0];
    ok(!!$('itemMirror'),'镜像按钮出现在主体工具栏（通用功能）');
    const before=P.items.length;
    ok(w.mirrorCurrentItem()&&P.items.length===before+1,'镜像生成一个新主体');
    const back=P.items[before];
    ok(back!==src&&back.id!==src.id&&back.name.indexOf('Back')>0,'镜像是独立 item 且命名为 Back');
    ok(P.items.indexOf(back)===P.items.indexOf(src)+1,'镜像主体紧挨原主体放置');
    ok(!!back.img&&back.W===src.W&&back.H===src.H,'镜像主体已从源图重算出图像（尺寸一致）');
    const [r,,]=px(back.imgOrig,back.oW-40,60);
    const [, ,b2]=px(back.imgOrig,40,60);
    ok(r>180&&b2>180,'镜像源图左右翻转（原左红→镜像右红、原右蓝→镜像左蓝）');
    ok(back.loops&&back.loops.length>=1,'镜像主体重算出刀线');
    const [sr]=px(src.imgOrig,40,60);
    ok(sr>180,'镜像操作不改动原主体图像');
  }

  // ===== 通用功能 2：一键尺寸逐主体生成 =====
  {
    const {w,NC}=boot();
    const $=id=>w.document.getElementById(id);
    $('dpi').value='300';
    w.S.type='acrylic';w.applyType();
    const two=NC.createCanvas(240,120),tg=two.getContext('2d');
    tg.fillStyle='#0a0';tg.beginPath();tg.arc(50,60,32,0,7);tg.fill();
    tg.beginPath();tg.arc(180,60,32,0,7);tg.fill();
    w.setArtSource(two,240,120);w.computeCore(true);w.fitAndRender();
    const P=w.project,multi=w.S;
    ok(P.items.length===1,'一张多主体图 = 一个 item');
    const whole=w.measuredSizeOf(multi);
    const beforeParts=w.sizePartsOf(multi).slice();
    const gapBefore=beforeParts[1].x0-beforeParts[0].x1;
    w.generateAllSizes();
    ok(P.items.length===1,'一键生成尺寸不拆分：仍是同一个 item / 同一张画布');
    const parts=multi.sizeTag.parts||[];
    ok(parts.length===2&&multi.sizeTag.on,'当前画布内识别出两个主体，各自开启标注');
    const s1={w:(parts[0].x1-parts[0].x0)/multi.pxmm,h:(parts[0].y1-parts[0].y0)/multi.pxmm};
    const s2={w:(parts[1].x1-parts[1].x0)/multi.pxmm,h:(parts[1].y1-parts[1].y0)/multi.pxmm};
    ok(s1.w>0&&s2.w>0,'两个主体各自有实测尺寸');
    ok(near(s1.w,s2.w,1.0),'两个相同主体尺寸一致');
    ok(s1.w<whole.w-1,'单主体尺寸小于整图外接框尺寸（不再按整图算）');
    const gapAfter=parts[1].x0-parts[0].x1;
    ok(gapAfter>gapBefore&&gapAfter>=80,'生成标注时横向拉开主体间距（'+Math.round(gapBefore)+' → '+Math.round(gapAfter)+'px）');
    ok(Math.abs((parts[0].x1-parts[0].x0)-(beforeParts[0].x1-beforeParts[0].x0))<2
      &&Math.abs((parts[0].y1-parts[0].y0)-(beforeParts[0].y1-beforeParts[0].y0))<2,'拉开间距不改变主体的真实宽高');
    const once=JSON.stringify(parts);w.generateAllSizes();
    ok(JSON.stringify(multi.sizeTag.parts)===once,'重复点生成不会越拉越远');
    const labels=[];const orig=w.sizeTagLabel;
    w.sizeTagLabel=function(ctx,text,cx,cy,vertical){labels.push({text,cx,cy,vertical});return orig.apply(this,arguments);};
    w.render();w.sizeTagLabel=orig;
    ok(labels.length===4,'每个主体各画宽/高两组标注（共 4 个数值牌）');
    const widths=labels.filter(l=>!l.vertical),heights=labels.filter(l=>l.vertical);
    ok(widths.length===2&&heights.length===2,'宽标在下方、高标在右侧，两套标注分别绘制');
    ok(widths.every(l=>l.cx!==widths.find(x=>x!==l).cx),'两个主体的宽标牌不重叠');
    // 单主体图片：一键生成不应拆分（向后兼容）
    const {w:w2,NC:NC2}=boot();NC0=NC2;
    w2.document.getElementById('dpi').value='300';
    w2.S.type='acrylic';w2.applyType();
    const one=NC2.createCanvas(160,160),og=one.getContext('2d');
    og.fillStyle='#0a0';og.beginPath();og.arc(80,80,50,0,7);og.fill();
    w2.setArtSource(one,160,160);w2.computeCore(true);w2.fitAndRender();
    w2.generateAllSizes();
    ok(w2.project.items.length===1,'单主体图片：一键生成不拆分（向后兼容）');
  }

  // ===== 钥匙扣专属功能 =====
  {
    const {w,NC}=boot();NC0=NC;
    const $=id=>w.document.getElementById(id);
    $('dpi').value='300';
    w.S.type='ring_hole';w.applyType();
    const c=NC.createCanvas(200,140),g=c.getContext('2d');
    g.fillStyle='#369';g.fillRect(40,30,120,90);
    w.setArtSource(c,200,140);w.computeCore(true);w.fitAndRender();
    const P=w.project;

    // 孔居中
    w.S.holeList=[];w.S._holesInit=false;w.S.selSet=new Set();w.S.selKind=null;
    w.computeCore(true);
    w.addKeyhole();
    w.S.selKind='hole';w.S.selSet=new Set([0]);
    const ref=w.S.holeList[0];
    const cx=(w.S.rawBbox.minX+w.S.rawBbox.maxX)/2;
    ok(w.centerHolesOnBody(),'孔居中执行成功');
    const h=w.S.holes[0];
    ok(near(h.x,cx,3),'孔心 x 落在产品实测宽的中心（±3px）');
    ok(!!$('holeCenter')&&$('holeCenter').closest('#holeMultiBox')!==null,'孔居中按钮位于钥匙扣孔面板内');

    // 五金仅钥匙扣
    w.S.type='ring_hole';w.applyType();
    ok(w.isKeyringType()&&!w.stepHidden(6),'钥匙扣·孔：五金配件步骤可用');
    ok($('hwBox').classList.contains('hide'),'钥匙扣·孔：五金档位保持原有规则（仅挂环显示）');
    w.S.type='ring_tab';w.applyType();
    ok(!$('hwBox').classList.contains('hide'),'钥匙扣·挂环：五金档位显示');
    w.S.type='acrylic';w.applyType();
    ok($('hwBox').classList.contains('hide')&&w.stepHidden(6),'亚克力：五金档位与第 6 步配件都隐藏');
    w.S.type='sticker';w.applyType();
    ok($('hwBox').classList.contains('hide')&&w.stepHidden(6),'贴纸：五金档位与第 6 步配件都隐藏');
    P.product='assembly';w.S.type='ring_tab';w.applyType();
    ok(!w.isKeyringType()&&w.stepHidden(6),'组装谷子：即使类型残留 ring_tab 也不显示五金');
    // 切回钥匙扣后重新可见
    P.product='acrylic';w.S.type='ring_tab';w.applyType();
    ok(!w.stepHidden(6)&&!$('hwBox').classList.contains('hide'),'切回钥匙扣·挂环：五金重新可见');
  }

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
