// 钥匙扣多设计：默认只给第一个设计播种孔/挂环，其余手工添加（点按钮或拖五金到画布）；
// 尺寸仍按每个设计单独测量，并包含孔/挂环向外扩展的空间
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
const click=el=>el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const near=(a,b,t=0.2)=>Math.abs(a-b)<t;
const realSize=it=>{const pts=(it.loops||[]).concat(it.baseLoops||[]).flat();
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  return {w:Math.round((Math.max(...xs)-Math.min(...xs))/it.pxmm*10)/10,
          h:Math.round((Math.max(...ys)-Math.min(...ys))/it.pxmm*10)/10};};
function twoCircles(){
  const c=NC.createCanvas(260,120),g=c.getContext('2d');
  g.fillStyle='#0a0';g.beginPath();g.arc(55,60,32,0,7);g.fill();
  g.beginPath();g.arc(205,60,32,0,7);g.fill();return c;
}
const owners=()=>{const it=w.S,cs=w.keyringSubjectsOf(it),by=w.keyringSubjectHoles(it,cs);
  return by.map(hs=>hs.length);};
const bodyTop=i=>{const it=w.S,cs=w.keyringSubjectsOf(it);return cs[i].minY;};

(async()=>{
  w.project.product='acrylic';$('dpi').value='300';
  w.S.type='ring_tab';w.applyType();
  w.setArtSource(twoCircles(),260,120);w.computeCore(true);
  let it=w.S;
  const cs=w.keyringSubjectsOf(it);
  ok(cs.length===2,'识别到两个独立设计');
  ok(it.holeList.length===1&&owners().join(',')==='1,0','首次计算：只给第一个设计自动挂环，其余手工添加');

  // 尺寸：每个设计单独测量；第二个设计没有孔，按默认五金预留挂环外缘空间
  const parts=w.sizePartsOf(it);
  ok(parts.length===2,'挂环型：两个设计分别测量');
  const topOut=parts.every((p,i)=>p.y0<bodyTop(i)-10);
  ok(topOut,'每个设计的尺寸框都包含挂环向外扩展的空间 ('+parts.map(p=>Math.round(p.y0)).join(',')+' vs 本体 '+cs.map(c=>c.minY).join(',')+')');
  w.generateAllSizes();
  ok(it.sizeTag.parts.length===2&&it.sizeTag.on,'一键生成：多设计各自生成尺寸标注');
  ok(it.holeList.length===1,'一键生成不自动补孔（其余设计由手工添加）');
  const m=realSize(it);
  ok(near(it.sizeTag.w,m.w)&&near(it.sizeTag.h,m.h),'标注值仍是真实刀线外框 '+JSON.stringify(m));

  // 手工添加（按钮）：第一个还没有挂环的设计被补上
  click($('holeAdd'));
  await sleep(80);
  ok(it.holeList.length===2&&owners().join(',')==='1,1','手工添加：第二个设计获得挂环');
  // 再点：都齐了 → 新挂环跟随选中孔所在的设计（第二个），不跑到第一个设计上
  click($('holeAdd'));
  await sleep(120);
  ok(it.holeList.length===3&&owners().join(',')==='1,2','再次添加：新挂环落在选中孔所在的设计 (1,2)');
  const loops2=it.holeList.filter(h=>h.loop);
  ok(loops2.length===3&&loops2.every(h=>near(h.d,2.3)&&near(h.w,2.35)),'手工添加沿用默认五金 2.3/2.35');

  // 拖拽五金到画布：在落点生成挂环，且五金档位规格生效
  const n0=it.holeList.length;
  const dropPx=it.xImg+(cs[1].minX+cs[1].maxX)/2, dropPy=it.yImg+(cs[1].minY+cs[1].maxY)/2;
  const dropped=w.dropKeyringHardware('eyelet',dropPx,dropPy);
  ok(!!dropped&&it.holeList.length===n0+1,'拖拽五金到画布：落点生成一个挂环');
  ok(dropped&&near(dropped.d,4.5)&&near(dropped.w,1.75),'拖拽鸡眼扣：孔径 4.5 / 壁厚 1.75');
  ok(w.S.selSet.has(it.holeList.length-1),'拖入的挂环自动成为选中');
  await sleep(80);
  const dropped2=w.S.holeList[w.S.holeList.length-1];
  const dp=w.holePointPx(it,dropped2);
  ok(Math.abs(dp.x-dropPx)<px2(4),'挂环落点 x 跟随拖放位置（随后自动贴边）');

  // Keyring·Hole：同样只有第一个设计默认打孔，其余手工添加
  w.S.type='ring_hole';w.applyType();
  w.S.holeList=[];w.S.holes=[];w.S._holesInit=false;w.S._krSubjects=null;
  w.computeCore(true);
  ok(w.S.holeList.length===1&&owners().join(',')==='1,0','打孔型：只给第一个设计默认打孔');
  click($('holeAdd'));
  ok(w.S.holeList.length===2&&owners().join(',')==='1,1','打孔型：手工添加补上第二个设计，孔在设计边界内');
  const cs2=w.keyringSubjectsOf(w.S);
  const inside=w.keyringSubjectHoles(w.S,cs2).every((hs,i)=>{
    const h=hs[0],p=w.holePointPx(w.S,h),c=cs2[i];
    return p.x>=c.minX&&p.x<=c.maxX&&p.y>=c.minY&&p.y<=c.maxY;
  });
  ok(inside,'打孔型的孔落在各自设计边界内，没有错放');
  // 拖拽五金打孔：落点即孔心
  const beforeN=w.S.holeList.length;
  const hd=w.dropKeyringHardware('wire',it.xImg+cs2[1].minX+30,it.yImg+cs2[1].minY+30);
  ok(!!hd&&w.S.holeList.length===beforeN+1&&near(hd.d,3.8),'拖拽钢丝绳到画布：孔径 3.8，落在松手处');
  w.generateAllSizes();
  const hm=realSize(w.S);
  ok(near(w.S.sizeTag.w,hm.w)&&near(w.S.sizeTag.h,hm.h),'打孔型标注值 = 真实刀线外框');

  function px2(mm){return mm*it.pxmm;}

  // ---------- 回归：大小悬殊的多设计不能被合并；播种只落第一个 ----------
  const three=(()=>{const c=NC.createCanvas(1500,400),g=c.getContext('2d');
    g.fillStyle='#0a0';
    g.beginPath();g.arc(150,200,60,0,7);g.fill();   // ⌀10mm
    g.beginPath();g.arc(700,200,300,0,7);g.fill();  // ⌀50mm
    g.beginPath();g.arc(1250,200,170,0,7);g.fill(); // ⌀28mm
    return c;})();
  w.S.type='ring_tab';w.applyType();
  w.setArtSource(three,1500,400); // 模拟真实上传：换图后孔位清空、按新图重新播种
  it.holeList=[];it.holes=[];it._holesInit=false;it._krSubjects=null;w.computeCore(true);it=w.S;
  const cs3=w.keyringSubjectsOf(it);
  ok(cs3.length===3,'⌀10/⌀50/⌀28 三设计：小设计不被并进大设计 ('+cs3.length+')');
  ok(it.holeList.length===1&&owners().join(',')==='1,0,0','首次播种：只给最左边的设计一个挂环');
  click($('holeAdd'));await sleep(100);
  ok(it.holeList.length===2&&owners().join(',')==='1,1,0','手工添加：第二个设计补上挂环');
  w.generateAllSizes();
  const parts3=w.sizePartsOf(it);
  ok(parts3.length===3&&parts3.every((p,i)=>p.y0<cs3[i].minY-5),'三个设计各自出尺寸，没孔的设计也预留挂环外缘');

  // ---------- 回归：点接触的对称设计（蝴蝶结）不拆成多个主体 ----------
  const bows=(()=>{const c=NC.createCanvas(1500,420),g=c.getContext('2d');
    g.fillStyle='#06c';
    for(const cx of [200,550,900,1250]){
      g.beginPath();g.moveTo(cx,210);g.lineTo(cx-140,90);g.lineTo(cx-140,330);g.closePath();g.fill();
      g.beginPath();g.moveTo(cx,210);g.lineTo(cx+140,90);g.lineTo(cx+140,330);g.closePath();g.fill();
    }return c;})();
  w.setArtSource(bows,1500,420);
  it.holeList=[];it.holes=[];it._holesInit=false;it._krSubjects=null;w.computeCore(true);it=w.S;
  ok(w.keyringSubjectsOf(it).length===4,'四个蝴蝶结识别为 4 个设计（不按三角形拆成 8 个）');
  ok(w.keyringSubjectHoles(it,w.keyringSubjectsOf(it)).map(hs=>hs.length).join(',')==='1,0,0,0','蝴蝶结：只给第一个设计播种挂环，不重复不遗漏');
  for(let k=0;k<3;k++){click($('holeAdd'));await sleep(90);}
  ok(w.keyringSubjectHoles(it,w.keyringSubjectsOf(it)).every(hs=>hs.length===1),'点 3 次「添加」后每个蝴蝶结各有一个挂环');
  w.S.type='ring_hole';w.applyType();
  w.S.holeList=[];w.S.holes=[];w.S._holesInit=false;w.S._krSubjects=null;w.computeCore(true);
  click($('holeAdd'));click($('holeAdd'));click($('holeAdd'));
  ok(w.keyringSubjectHoles(it,w.keyringSubjectsOf(it)).every(hs=>hs.length===1),'蝴蝶结打孔：逐个添加后每设计一孔，细脖子处也能落孔');

  // ---------- 回归：上传后自动拉开间距，挂环必须跟着第一个设计走 ----------
  const pair=(()=>{const c=NC.createCanvas(1400,400),g=c.getContext('2d');
    g.fillStyle='#0a0';
    g.beginPath();g.arc(200,200,120,0,7);g.fill();
    g.beginPath();g.arc(490,200,120,0,7);g.fill(); // 间距 4mm：会触发自动拉开
    return c;})();
  w.S.type='ring_tab';w.applyType();
  w.setArtSource(pair,1400,400);
  it.holeList=[];it.holes=[];it._holesInit=false;it._krSubjects=null;w.computeCore(true);
  it._spreadPending=true;w.flushPendingSpread();await sleep(60);
  const csP=w.keyringSubjectsOf(it),byP=w.keyringSubjectHoles(it,csP);
  const holeX=byP[0].map(hs=>it.xImg+hs.x*it.pxmm);
  const cenX=(csP[0].minX+csP[0].maxX)/2;
  ok(csP.length===2&&byP[0].length===1&&byP[1].length===0,'拉开间距后第一个设计仍只有它自己的挂环，第二个设计没有误加');
  ok(holeX.length===1&&Math.abs(holeX[0]-cenX)<2*it.pxmm,'挂环跟着第一个设计移动，落回其中心上方');

  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
