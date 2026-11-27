// 挂环居中回归：按挂环当前贴的边判方向 —— 横向(贴顶/底)按产品实测宽居中 x、
// 竖向(贴左/右)按产品实测高居中 y；垂直方向贴合产品表面(圆心距成品边缘 0.55×外半径)，
// 不悬空无间隙；基于产品本体 bbox 而非固定偏移；只改位置不改尺寸方向；按钮中英文适配。
const {boot}=require('./harness');
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const near=(a,b,t=2)=>Math.abs(a-b)<t;
function bboxOf(loops){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const lp of loops)for(const p of lp){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);y0=Math.min(y0,p[1]);y1=Math.max(y1,p[1]);}
  return {x0,y0,x1,y1};}
const toMm=(S,v,org)=>(v-org)/S.pxmm;
function setup(draw,type){const {w,NC}=boot();const $=id=>w.document.getElementById(id);
  $('dpi').value='300';w.S.type=type||'ring_tab';w.applyType();
  const c=NC.createCanvas(220,220),g=c.getContext('2d');draw(g);
  w.setArtSource(c,220,220);w.computeCore(true);w.fitAndRender();
  const rb=w.S.rawBbox;
  return {w,$,NC,S:w.S,rb,cx:(rb.minX+rb.maxX)/2,cy:(rb.minY+rb.maxY)/2};}
function putHole(w,S,hx,hy,loop){S.holeList=[{id:'h1',d:2.3,w:2.35,auto:false,loop:!!loop,
  x:toMm(S,hx,S.xImg),y:toMm(S,hy,S.yImg)}];
  S.selKind='hole';S.selSet=new Set([0]);S._holesInit=true;w.syncHolesFromList();}
// holeList 存图像相对 mm，holes 存画板 px；统一从 holeList 读回画板坐标
const holePx=S=>({x:S.xImg+S.holeList[0].x*S.pxmm,y:S.yImg+S.holeList[0].y*S.pxmm});

(async()=>{
  // ===== 1. 横向挂环（贴顶边偏左）→ 按产品宽居中 x，y 贴合顶边 =====
  {
    const {w,$,S,rb,cx}=setup(g=>{g.fillStyle='#369';g.fillRect(40,35,140,90);});
    const er=w.earRadius(2.3,2.35),off=(+$('offset').value||0)*S.pxmm;
    putHole(w,S,rb.minX+10,rb.minY-30,true); // 顶边偏左
    const d0=S.holeList[0].d,w0=S.holeList[0].w;
    ok(w.centerHolesOnBody(),'横向：居中执行成功');
    const {x:hx,y:hy}=holePx(S);
    ok(near(hx,cx,3),'横向：圆心 x 落在产品实测宽的中心');
    const edgeY=rb.minY-off;
    ok(hy<edgeY&&near(edgeY-hy,er*0.55,3),'横向：圆心距成品顶边 0.55×外半径（贴合不悬空）');
    ok(hy+er>edgeY,'横向：挂环下缘探入成品内，无间隙');
    ok(S.holeList[0].d===d0&&S.holeList[0].w===w0,'横向：尺寸未改变');
  }
  // ===== 2. 横向挂环偏右 → 同样回到宽中心 =====
  {
    const {w,S,rb,cx}=setup(g=>{g.fillStyle='#369';g.fillRect(40,35,140,90);});
    putHole(w,S,rb.maxX-10,rb.minY-30,true);
    ok(w.centerHolesOnBody(),'横向偏右：居中执行成功');
    ok(near(holePx(S).x,cx,3),'横向偏右：圆心 x 仍落在宽中心');
  }
  // ===== 3. 竖向挂环（贴左边）→ 按产品高居中 y，x 贴合左边 =====
  {
    const {w,$,S,rb,cy}=setup(g=>{g.fillStyle='#369';g.fillRect(40,35,140,90);});
    const er=w.earRadius(2.3,2.35),off=(+$('offset').value||0)*S.pxmm;
    putHole(w,S,rb.minX-30,(rb.minY+rb.maxY)/2,true); // 左边偏中
    ok(w.centerHolesOnBody(),'竖向：居中执行成功');
    const {x:hx,y:hy}=holePx(S);
    ok(near(hy,cy,3),'竖向：圆心 y 落在产品实测高的中心');
    const edgeX=rb.minX-off;
    ok(hx<edgeX&&near(edgeX-hx,er*0.55,3),'竖向：圆心距成品左边 0.55×外半径（贴合）');
    ok(hx+er>edgeX,'竖向：挂环右缘探入成品内，无间隙');
  }
  // ===== 4. 竖向挂环贴右边 → 按高居中 =====
  {
    const {w,S,rb,cy}=setup(g=>{g.fillStyle='#369';g.fillRect(40,35,140,90);});
    putHole(w,S,rb.maxX+30,(rb.minY+rb.maxY)/2,true);
    ok(w.centerHolesOnBody(),'竖向右边：居中执行成功');
    ok(near(holePx(S).y,cy,3),'竖向右边：圆心 y 落在高中心');
  }
  // ===== 5. 基于产品实际尺寸：产品变大后居中位置随之改变，不是固定偏移 =====
  {
    const a=setup(g=>{g.fillStyle='#333';g.fillRect(50,40,80,100);});
    const b=setup(g=>{g.fillStyle='#333';g.fillRect(20,20,170,180);});
    for(const t of [a,b]){putHole(t.w,t.S,t.rb.minX+5,t.rb.minY-30,true);t.w.centerHolesOnBody();}
    const hxA=holePx(a.S).x, hxB=holePx(b.S).x;
    ok(!near(hxA,hxB,5),'产品尺寸不同：居中坐标随实际尺寸变化（非固定偏移）');
    ok(near(hxA,a.cx,3)&&near(hxB,b.cx,3),'两种尺寸各自对齐到本产品的宽中心');
  }
  // ===== 6. 方向/位置变化后，基于最新挂环位置与产品尺寸重算 =====
  {
    const {w,S,rb,cx,cy}=setup(g=>{g.fillStyle='#369';g.fillRect(40,35,140,90);});
    putHole(w,S,rb.minX+10,rb.minY-30,true); // 先横向
    w.centerHolesOnBody();
    const first=holePx(S);
    // 现在把挂环拖到左侧中部，改成竖向
    putHole(w,S,rb.minX-30,cy,true);
    w.centerHolesOnBody();
    const second=holePx(S);
    ok(!near(first.x,second.x,5)||!near(first.y,second.y,5),'方向变化后按最新挂环方向重算');
    ok(near(second.y,cy,3),'重算后竖向对齐到高中心');
  }
  // ===== 7. 斜边盒子：顶边挂环仍按宽居中（方向归到横/竖，不取斜边中点） =====
  {
    const {w,S,rb,cx}=setup(g=>{g.save();g.translate(110,110);g.rotate(Math.PI/6);
      g.fillStyle='#333';g.fillRect(-55,-22,110,44);g.restore();});
    putHole(w,S,(rb.minX+rb.maxX)/2,rb.minY+3,true);
    ok(w.centerHolesOnBody(),'斜盒：居中执行成功');
    const {x:hx,y:hy}=holePx(S);
    ok(near(hx,cx,3)||near(hy,cyOf(),3),'斜盒：圆心落在产品某轴中心（横向按宽/竖向按高）');
    function cyOf(){return (rb.minY+rb.maxY)/2;}
  }
  // ===== 8. 中英文按钮文字 =====
  {
    const {w,$}=setup(g=>{g.fillStyle='#333';g.fillRect(50,40,110,120);});
    const fire=(el,t)=>el.dispatchEvent(new w.Event(t,{bubbles:true}));
    $('langSel').value='en';fire($('langSel'),'change');
    const en=$('holeCenter').textContent;
    $('langSel').value='zh';fire($('langSel'),'change');
    const zh=$('holeCenter').textContent;
    ok(/Center/.test(en),'英文环境：按钮为英文 Center…');
    ok(/居中/.test(zh),'中文环境：按钮显示「居中」');
    ok(!/[a-zA-Z]{3}/.test(zh),'中文环境：按钮无英文残留');
    const tip=$('holeCenter').title||$('holeCenter').dataset.tip||'';
    ok(!tip||!/[a-zA-Z]{3}/.test(tip),'中文环境：提示文字无英文残留');
  }
  console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
})().catch(e=>{console.error('测试脚手架异常',e);process.exit(2);});
