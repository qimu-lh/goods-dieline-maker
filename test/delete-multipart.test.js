// 删除第一张图片 + 一张图多设计时在原画布内分别标注尺寸
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const art=(color='#e8a72c',w0=120,h0=90)=>{const c=NC.createCanvas(w0,h0),g=c.getContext('2d');
  g.fillStyle=color;g.beginPath();g.ellipse(w0/2,h0/2,w0*0.38,h0*0.34,0,0,7);g.fill();return c;};

(async()=>{
  // ---------- 1. 唯一一张 / 第一张图片可删除 ----------
  $('dpi').value='300';w.S.type='acrylic';w.applyType();
  w.setArtSource(art(),120,90);w.computeCore(true);w.fitAndRender();
  w.showStage(true);w.renderItemBar();
  ok(!!$('itemBar').querySelector('[data-del]'),'只有一张图片时，画布项也提供删除按钮');
  click($('itemBar').querySelector('[data-del]'));
  ok(w.project.items.length===1&&!w.S.img,'删除唯一图片：保留空项目，图像已移除');
  ok(w.S.loops.length===0&&w.S.sizeTag.on===false&&w.S.viewFixed===null,'画布派生状态（刀线/标注/固定底图）同步清空');
  ok($('view').style.display==='none'&&$('drop').style.display!=='none','画布隐藏，回到上传区');
  ok(w.project.ui.step===2&&$('expSvg').disabled===true,'向导回到上传步骤，导出按钮禁用');
  ok(!w.S.holeList.length&&!w.S.accessories.length&&!w.S.customWhite,'孔/配件/白墨状态一并重置');
  // 删除后可继续上传新图
  w.setArtSource(art('#36c'),140,100);w.computeCore(true);w.fitAndRender();w.showStage(true);w.renderItemBar();
  ok(!!w.S.img&&w.S.loops.length>0&&!!$('itemBar').querySelector('[data-del]'),'删除后重新上传恢复正常');

  // ---------- 2. 多图中删第一张，切到剩余图片 ----------
  const w2=boot(process.argv[2]).w;
  const $2=id=>w2.document.getElementById(id);
  $2('dpi').value='300';w2.S.type='acrylic';w2.applyType();
  w2.setArtSource(art('#e8a72c'),120,90);w2.computeCore(true);
  w2.addItem('P2');w2.setActiveItem(1);
  w2.setArtSource(art('#36c'),160,110);w2.computeCore(true);
  w2.setActiveItem(0);w2.renderItemBar();
  click($2('itemBar').querySelector('[data-del]'));
  ok(w2.project.items.length===1&&w2.S.name==='P2','删除第一张后，剩余图片成为当前画布');
  ok(!!w2.S.img&&w2.S.loops.length>0&&$2('view').style.display==='block','剩余图片的画布正常显示');

  // ---------- 3. 多设计不拆分，原画布内逐主体标注 ----------
  const w3=boot(process.argv[2]).w,$3=id=>w3.document.getElementById(id);
  const two=NC.createCanvas(240,120),g=two.getContext('2d');
  g.fillStyle='#0a0';g.beginPath();g.arc(50,60,32,0,7);g.fill();
  g.beginPath();g.arc(180,60,32,0,7);g.fill();
  $3('dpi').value='300';w3.S.type='acrylic';w3.applyType();
  w3.setArtSource(two,240,120);w3.computeCore(true);w3.fitAndRender();
  const before=w3.sizePartsOf(w3.S);
  click($3('sizeGenAll'));
  const P3=w3.project,it3=P3.items[0],parts=it3.sizeTag.parts||[];
  ok(P3.items.length===1&&w3.S===it3,'一键生成尺寸不拆分主体、不新建画布');
  ok(parts.length===2,'同一画布识别出两个设计的独立尺寸');
  const gap0=before[1].x0-before[0].x1,gap1=parts[1].x0-parts[0].x1;
  ok(gap1>gap0&&gap1>=80,'生成标注时自动拉开主体间距（'+Math.round(gap0)+' → '+Math.round(gap1)+'px）');
  ok(Math.abs((parts[0].x1-parts[0].x0)-(parts[1].x1-parts[1].x0))<2,'不改变设计的真实宽高');

  const labels=[],orig=w3.sizeTagLabel;
  w3.sizeTagLabel=function(ctx,text,cx,cy,vertical){labels.push({text,cx,cy,vertical});return orig.apply(this,arguments);};
  w3.render();w3.sizeTagLabel=orig;
  ok(labels.length===4,'两个设计各画宽/高两组标注');
  // 精确牌面尺寸：按真实字体测量，而不是估算
  const vg=$3('view').getContext('2d');
  vg.save();vg.font='600 11px system-ui, -apple-system, sans-serif';
  const rects=labels.map(l=>{const tw=vg.measureText(l.text).width+10;
    return {x0:l.cx-(l.vertical?9:tw/2),x1:l.cx+(l.vertical?9:tw/2),
            y0:l.cy-(l.vertical?tw/2:9),y1:l.cy+(l.vertical?tw/2:9)};});
  vg.restore();
  let overlap=false;
  for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){
    const a=rects[i],b=rects[j];
    if(a.x0<b.x1&&a.x1>b.x0&&a.y0<b.y1&&a.y1>b.y0)overlap=true;
  }
  ok(!overlap,'所有尺寸标牌彼此不重叠');
  // 逐像素校验：关掉标注渲染一次，牌面范围内不得有产品像素（图形绿 / 刀线粉）
  const viewEl=$3('view');
  const probeCtx=viewEl.getContext('2d');
  $3('sizeTags').checked=false;w3.render();$3('sizeTags').checked=true;
  const img=probeCtx.getImageData(0,0,viewEl.width,viewEl.height).data;
  const W3=viewEl.width;
  const hitArt=r=>{
    for(let y=Math.max(0,Math.round(r.y0));y<Math.min(viewEl.height,Math.round(r.y1));y+=1)
      for(let x=Math.max(0,Math.round(r.x0));x<Math.min(W3,Math.round(r.x1));x+=1){
        const i=(y*W3+x)*4,R=img[i],G=img[i+1],B=img[i+2];
        if((G>110&&R<120)||(R>180&&B>90&&G<130))return true; // 图形绿 / 刀线粉
      }
    return false;
  };
  ok(!rects.some(hitArt),'标牌不压到任何设计本体（按真实像素校验）');
  ok(labels.every(l=>l.cx>=0&&l.cx<=$3('view').width&&l.cy>=0&&l.cy<=$3('view').height),'标注完整落在当前画布内');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
