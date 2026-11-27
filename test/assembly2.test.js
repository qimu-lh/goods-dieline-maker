// 组装成品配对（5b）：立体场景插舌·插槽，多个角色，沙锤多片（无孔），面条限位，旋转底座图形形状
const fs=require('fs'),path=require('path'),os=require('os');
const {boot}=require('./harness');
const {w,NC,captured}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
const P=w.project;
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const bboxOf=loops=>loops.flat().reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[1e9,1e9,-1e9,-1e9]);
const mm=v=>v/w.S.pxmm;
const png=(draw,W,H,name)=>{const c=NC.createCanvas(W,H);draw(c.getContext('2d'));return new w.File([c.toBuffer('image/png')],name,{type:'image/png'});};
// 用 node-canvas 替换 loadImage 使用的 Image/objectURL（同 multi.test）
const fileCanvas=new Map();w.URL.createObjectURL=f=>{const k='blob:'+Math.random();fileCanvas.set(k,f);return k;};
w.Image=function(){const img={};let _src='';Object.defineProperty(img,'src',{set(v){_src=v;const f=fileCanvas.get(v);f.arrayBuffer().then(ab=>NC.loadImage(Buffer.from(ab))).then(ci=>{img.naturalWidth=ci.width;img.naturalHeight=ci.height;img.width=ci.width;img.height=ci.height;img.__nc=ci;img.onload&&img.onload();});},get(){return _src;}});return img;};
const CTX=NC.CanvasRenderingContext2D.prototype,od=CTX.drawImage;CTX.drawImage=function(i,...a){return od.call(this,(i&&i.__nc)?i.__nc:i,...a);};
const charPng=(name,col)=>png(g=>{g.fillStyle=col;g.beginPath();g.arc(100,90,70,0,7);g.fill();g.fillRect(70,150,60,40);},200,200,name);

(async()=>{
  $('dpi').value=300;
  // ===== 立体场景 =====
  click($('products').querySelector('button[data-p="assembly"]'));
  click($('assemblyPresets').querySelector('button[data-asm="diorama"]'));
  const [L,R,F,C]=P.items;
  ok(L.plate.tab&&R.plate.tab&&F.plate.slotsFrom==='auto','左右板有插脚，底板自动开槽');
  w.setActiveItem(0);
  const bbL=bboxOf(w.S.loops);
  ok(Math.abs(mm(bbL[3]-bbL[1])-103)<1.5,`左墙高度 = 100 + 插脚 3 = 103mm (${mm(bbL[3]-bbL[1]).toFixed(1)})`);
  ok(w.S.loops.length===1,'左墙 = 2 个插脚 + 齿形咬合，合并为 1 条刀线');
  { // 2 个插舌：下边缘有 2 段白色像素区间
    const d=w.S.img.getContext('2d').getImageData(0,w.S.img.height-2,w.S.img.width,1).data;let runs=0,prev=false;for(let x=0;x<w.S.img.width;x++){const on=d[x*4+3]>128;if(on&&!prev)runs++;prev=on;}
    ok(runs===2,'左墙下方插脚 2 个 ('+runs+')');
    // 右边缘：纵向凸/凹交替（7 格 → 6 次过渡）
    const col=w.S.img.getContext('2d').getImageData(w.S.img.width-2,0,1,w.S.img.height).data;let tr=0,prevOn=null;for(let y=0;y<w.S.img.height;y++){const on=col[y*4+3]>128;if(prevOn!==null&&on!==prevOn)tr++;prevOn=on;}
    ok(tr>=6,'右边缘齿形咬合：凸/凹过渡 '+tr+'次');
  }
  L.plate.tab.n=3;w.rebuildPlate(w.S);w.computeCore(true);
  { const d=w.S.img.getContext('2d').getImageData(0,w.S.img.height-2,w.S.img.width,1).data;let runs=0,prev=false;for(let x=0;x<w.S.img.width;x++){const on=d[x*4+3]>128;if(on&&!prev)runs++;prev=on;}ok(runs===3,'已改为 3 个插脚 ('+runs+')');}
  L.plate.tab.n=2;w.rebuildPlate(w.S);w.computeCore(true);
  w.setActiveItem(2);
  ok(w.S.loops.length===1,'底板：墙插脚位置改为边缘槽，只剩外轮廓 1 条 ('+w.S.loops.length+')');
  { // 左边缘 2 个凹槽，上边缘 2 个凹槽
    const im=w.S.img,ins=w.S._plateInset;const g=im.getContext('2d');
    const colL=g.getImageData(ins+1,0,1,im.height).data;let runs=0,prev=true;for(let y=ins;y<im.height-ins;y++){const on=colL[y*4+3]>128;if(!on&&prev)runs++;prev=on;}
    const rowT=g.getImageData(0,ins+1,im.width,1).data;let runs2=0,prev2=true;for(let x=ins;x<im.width-ins;x++){const on=rowT[x*4+3]>128;if(!on&&prev2)runs2++;prev2=on;}
    ok(runs===2&&runs2===2,`底板边缘槽：左 ${runs} 个 · 后 ${runs2} 个`);
  }
  const ef=w.edgeFingers(w.S);
  ok(ef.length===2&&ef.every(f=>f.segs.length===2&&f.segs.every(sg=>sg.type==='in'&&Math.abs((sg.b-sg.a)-20.1)<0.01)),'槽 = 插脚宽 20 + 余量 0.1，深度 = 壁厚');
  L.plate.tab.edge='right';w.rebuildPlate(w.S);
  ok(w.edgeFingers(w.S).some(f=>f.edge==='right'),'把墙的 edge 改为右侧后，槽也移到右边缘');L.plate.tab.edge='left';w.rebuildPlate(w.S);w.computeCore(true);
  // 上传 2 个角色 → 都设为支架（无底座） → 底板 4 个插槽
  w.setActiveItem(3);
  await w.addImagesAsItems([charPng('a.png','#c36'),charPng('b.png','#36c')]);
  ok(P.items.length===5&&P.items[3].type==='stand'&&P.items[4].type==='stand'&&P.items[4].noBase===true,'2 张角色 → 2 个项目，均为立牌(无底座)');
  ok(P.items[3].settings.fillHoles===true||P.items[3].settings.fillHoles==='true'||P.items[3].settings.fillHoles===$('fillHoles').defaultChecked,'角色设置用图案型默认值（不继承板默认值）');
  w.setActiveItem(2);
  ok(w.S.loops.length===3,'底板：外轮廓(含槽) + 角色槽 2 = 3 ('+w.S.loops.length+')');
  const sl2=w.slotLayout(w.S);const chars=sl2.filter(s=>!s.edge);
  ok(chars.length===2&&chars[0].cx<chars[1].cx&&chars.every((s,i)=>Math.abs(s.w-(+P.items[3+i].settings.tabW))<0.01),'角色槽 2 个，横向，宽度与各角色插脚一致，居中并排');
  // 改角色插舌宽度，底板插槽随之变化
  w.setActiveItem(3);$('tabW').value=22;$('tabW').dispatchEvent(new w.Event('input',{bubbles:true}));w.S.settings.tabW='22';w.computeCore(true);
  w.setActiveItem(2);
  ok(w.slotLayout(w.S).some(s=>Math.abs(s.w-22)<0.01),'角色插脚 22mm → 底板槽更新为 22mm');
  // 调整插槽位置
  w.S.plate.slotAdj={[P.items[3].id]:{dx:10,dy:-5}};w.rebuildPlate(w.S);w.computeCore(true);
  ok(w.slotLayout(w.S).find(s=>s.id===P.items[3].id).cx>F.plate.w/3+10-0.01,'已反映槽位 x+10 调整');
  ok(!!$('plateGroup')&&$('plateGroup').querySelectorAll('[data-slotdx]').length===4,'底板面板有 4 个调整行（墙 2 + 角色 2）');

  // ===== 沙锤：多片，无孔 =====
  click($('assemblyPresets').querySelector('button[data-asm="shaker"]'));
  const parts=P.items.find(i=>i.name==='Parts');w.setActiveItem(P.items.indexOf(parts));
  const holey=png(g=>{g.fillStyle='#c36';g.beginPath();g.arc(60,60,55,0,7);g.fill();g.clearRect(50,50,20,20);g.clearRect(20,80,8,8);},120,120,'p1.png'); // 内部带孔的图形
  await w.addImagesAsItems([holey,charPng('p2.png','#3a3'),charPng('p3.png','#a33')]);
  const ps=P.items.filter(i=>i.name==='Parts'||/^p\d\.png$/.test(i.name));
  ok(ps.length===3&&ps.every(i=>i.type==='acrylic'&&i.kind==='art'),'3 张部件 → 3 个亚克力图案型');
  ok(ps.every(i=>i.holes.length===0),'部件无打孔');
  ok(ps[0].loops.length===1,'图内孔已填充，刀线 1 条（未打孔）→ '+ps[0].loops.length);

  // ===== 面条限位：盖板插槽 =====
  click($('assemblyPresets').querySelector('button[data-asm="noodle"]'));
  const lid=P.items.find(i=>i.name==='Lid plate'),ch=P.items.find(i=>i.name==='Character');
  w.setActiveItem(P.items.indexOf(ch));await w.addImagesAsItems([charPng('n.png','#c36')]);
  w.setActiveItem(P.items.indexOf(lid));
  console.log('  盖板 loops',w.S.loops.length,'slots',JSON.stringify(w.slotLayout(w.S)),'ch img',!!ch.img,'ch type',ch.type,'tabSpec',JSON.stringify(w.tabSpec(ch)),'slotKey',w.S._slotKey);
  ok(w.S.loops.length===2&&w.slotLayout(w.S).length===1&&!w.slotLayout(w.S)[0].vert,'盖板：外轮廓 + 角色插脚槽 1 个（横向）');

  // ===== 旋转：底座放图 → 图形形状 =====
  click($('assemblyPresets').querySelector('button[data-asm="spin"]'));
  const base=P.items.find(i=>i.name==='Base plate');w.setActiveItem(P.items.indexOf(base));
  const star=NC.createCanvas(700,700);{const g=star.getContext('2d');g.fillStyle='#fc6';g.beginPath();for(let i=0;i<10;i++){const r=i%2?230:340,a=i*Math.PI/5-Math.PI/2;g.lineTo(350+Math.cos(a)*r,350+Math.sin(a)*r);}g.closePath();g.fill();} // 约 59mm 的星形，中间远大于插舌槽(15×3)
  base.plate.art=star;w.rebuildPlate(base);w.computeCore(true);
  ok(base.kind==='plate'&&base.loops.length===1&&Math.abs(mm(bboxOf(base.loops)[2]-bboxOf(base.loops)[0])-70)<1.5,'底座(板)：上传图后刀线仍为 70mm 矩形');
  // 给主体放图以生成插舌
  const body=P.items.find(i=>i.name==='Body');w.setActiveItem(P.items.indexOf(body));await w.addImagesAsItems([charPng('body.png','#36c')]);w.setActiveItem(P.items.indexOf(base));w.computeCore(true);
  ok(base.loops.length===2,'底座(板)：主体插脚槽 1 → 刀线 2 条');
  w.plateUseArtShape(base,true);w.computeCore(true);
  ok(base.kind==='art'&&base.img===star,'切换为图案形状 → 图案型');
  ok(base.loops.length===2,'图案型底座仍保留主体插脚槽 — 开在 2mm 留白之后，未被填充 (刀线 '+base.loops.length+'条)');
  const bbS=bboxOf(base.loops);
  ok(mm(bbS[2]-bbS[0])<69,`底座刀线为星形 bbox (${mm(bbS[2]-bbS[0]).toFixed(1)}mm，小于 70 矩形)`);
  w.plateUseArtShape(base,false);w.computeCore(true);
  ok(base.kind==='plate'&&Math.abs(mm(bboxOf(base.loops)[2]-bboxOf(base.loops)[0])-70)<1.5&&base.loops.length===2,'已恢复标准图形（槽保留）');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
