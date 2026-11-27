// 钥匙孔：Keyring·Hole 多孔各自直径·位置；Keyring·Loop 用 5 款五金带出孔径与壁厚
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
const near=(a,b,e=0.02)=>Math.abs(a-b)<=e;

$('dpi').value=300;
w.S.type='ring_hole';w.applyType();
const c=NC.createCanvas(300,300);const g=c.getContext('2d');
g.fillStyle='#36c';g.beginPath();g.arc(150,150,120,0,Math.PI*2);g.fill();
w.setArtSource(c,300,300);w.computeCore(true);

ok(w.S.holeList.length===1,'首次计算自动生成 1 个钥匙孔');
ok(w.S.holes.length===1&&near(w.S.holes[0].d,4),'默认直径 4mm');
const x0=w.S.holeList[0].x,y0=w.S.holeList[0].y;

$('holeAdd').click();w.addKeyhole();
ok(w.S.holeList.length===3&&w.S.holes.length===3,'新增 2 个孔 → 共 3 个');
ok(($('holeSelInfo').textContent||'').includes('⌀4.0'),'显示选中孔信息');
w.setHoleSize(6);
ok(near(w.S.holeList[2].d,6),'改选中孔直径为 6mm');
ok(new Set(w.S.holeList.map(h=>h.id)).size===3,'各孔 id 互不相同');
const xs=w.S.holeList.map(h=>h.x);
ok(new Set(xs.map(x=>x.toFixed(2))).size>1,'新增孔不重叠在同一位置');

// 仅改变选中孔的直径
w.S.selKind='hole';w.S.selSet=new Set([1]);
w.setHoleSize(6);
ok(near(w.S.holeList[1].d,6)&&near(w.S.holes[1].d,6),'仅选中孔改为 6mm');
ok(near(w.S.holeList[0].d,4)&&near(w.S.holeList[2].d,6),'其余孔各自保持原直径');

// 位置互相独立
const oldX=w.S.holes[0].x,x1=w.S.holes[1].x;
w.S.holeList[0].x+=3;w.syncHolesFromList();
ok(near(w.S.holes[0].x-oldX,3*w.S.pxmm,0.05),'仅孔 0 移动 +3mm');
ok(near(w.S.holes[1].x,x1,0.01),'其他孔位置不变');

// SVG 导出中每个孔半径各不相同
const svg=w.buildSvgString();
ok((svg.match(/<circle/g)||[]).length===3,'SVG 中有 3 个钥匙孔');
ok(svg.includes(`r="${(4*w.S.pxmm/2).toFixed(2)}"`)&&svg.includes(`r="${(6*w.S.pxmm/2).toFixed(2)}"`),'SVG 半径与各孔直径一致');

// 重算后仍保持 mm 坐标·直径
const before=JSON.stringify(w.S.holeList.map(h=>({x:+h.x.toFixed(3),y:+h.y.toFixed(3),d:h.d})));
$('offset').value=2;w.computeCore(true);
ok(JSON.stringify(w.S.holeList.map(h=>({x:+h.x.toFixed(3),y:+h.y.toFixed(3),d:h.d})))===before,'重算刀线留白后孔仍保留');
ok(w.S.holes.length===3,'重算后仍为 3 个孔');

// 删除
w.S.selKind='hole';w.S.selSet=new Set([1]);w.removeKeyholes();
ok(w.S.holeList.length===2&&w.S.holes.length===2,'删除选中的 1 个孔');

// ---- Keyring·Loop：五金规格放在挂环面板，孔径 + 壁厚一起带出 ----
w.S.type='ring_tab';w.applyType();
const ids=[...$('hwSizes').children].map(b=>b.dataset.hw);
ok(ids.join(',')==='wire,small,eyelet,chain,std','5 款五金按「钢丝绳·小尺寸·鸡眼扣·珠链·常规」排列');
ok($('hwSizes').children.length===5,'挂环面板里渲染出 5 个五金按钮');
ok(!$('hwBox').classList.contains('hide'),'挂环模式显示五金面板');
ok(!$('holeMultiBox').classList.contains('hide'),'挂环模式也显示多孔面板（可增删挂环）');

$('hwSizes').querySelector('button[data-hw="eyelet"]').click();
ok(near(+$('hd').value,4.5),'鸡眼扣：孔径 4.5mm');
ok(near(+$('wall').value,1.75),'鸡眼扣：壁厚 (8.0−4.5)/2 = 1.75mm');
ok(near(w.earRadius()/w.S.pxmm,4.0),'鸡眼扣：挂环外半径 4.0mm（外径 8.0，与五金齐平）');
ok(($('hwInfo').textContent||'').includes('8.0'),'面板显示五金外圈 8.0');

$('hwSizes').querySelector('button[data-hw="std"]').click();
ok(near(+$('hd').value,2.3)&&near(+$('wall').value,2.35),'常规：孔径 2.3 / 壁厚 2.35');
ok(near(w.earRadius()/w.S.pxmm,3.5),'常规：挂环外半径 3.5mm（外径 7.0）');

// 手动改孔径后档位不再高亮（显示自定义）
$('hd').value=6;$('hd').oninput();
ok(![...$('hwSizes').children].some(b=>b.classList.contains('on')),'手改孔径后五金档位取消高亮');

// 小尺寸：外圈 4.5
$('hwSizes').querySelector('button[data-hw="small"]').click();
ok(near(+$('hd').value,2.1)&&near(+$('wall').value,1.2),'小尺寸：孔径 2.1 / 壁厚 (4.5−2.1)/2 = 1.2');
ok(near(w.earRadius()/w.S.pxmm,2.25),'小尺寸：挂环外半径 2.25mm（外径 4.5）');

// ---- 打孔：手动输入直径，且只作用于选中的孔 ----
w.S.type='ring_hole';w.applyType();
w.S.holeList=[];w.S._holesInit=false;w.S.selKind=null;w.S.selSet=new Set();
w.S.holeDefaultD=4;w.computeCore(true);
ok(w.S.holeList.length===1&&near(w.S.holeList[0].d,4),'打孔：重新算出 1 个 4mm 孔');
w.addKeyhole();w.addKeyhole();
ok(w.S.holeList.length===3,'再补 2 个孔 → 共 3 个');
ok(w.S.holeList.every(h=>near(h.d,4)),'新孔沿用默认直径 4mm');
ok(w.S.holes.every(h=>w.S.loops.some(lp=>w.pointInPoly(h.x,h.y,lp))),'每个孔心都在刀线轮廓内');

w.S.selKind='hole';w.S.selSet=new Set([1]);
$('hdNum').value='3.3';$('hdNum').oninput();
ok(near(w.S.holeList[1].d,3.3),'手动输入 3.3 → 选中的第 2 个孔变 3.3');
ok(near(w.S.holeList[0].d,4)&&near(w.S.holeList[2].d,4),'其余两孔保持 4mm 不变');
ok(near(w.S.holeDefaultD,4),'改选中孔不会改掉新建孔的默认值');

w.S.selKind=null;w.S.selSet=new Set();
$('hdNum').value='5.5';$('hdNum').oninput();
ok([...w.S.holeList].every(h=>!near(h.d,5.5)),'未选中任何孔时，已有孔一律不动');
ok(near(w.S.holeDefaultD,5.5),'未选中时输入值只作为新建孔的默认值');

// ---- Keyring·Loop：同样支持 添加 / 删除 / 每孔独立改径 ----
w.S.type='ring_tab';w.applyType();w.S._holesInit=false;w.S.holeList=[];w.S.selKind=null;w.S.selSet=new Set();
w.S.holeDefaultD=2.3;w.S.holeDefaultW=2.35;$('hd').value='2.3';$('hdNum').value='2.3';$('wall').value='2.35'; // 复位成常规五金
w.computeCore(true);
ok(w.S.holeList.length===1,'挂环模式：1 个角色 → 自动种 1 个挂环孔');
ok(w.S.holeList[0].loop===true,'挂环孔带 loop 标记（跟打孔区分）');
ok(near(w.S.holeList[0].d,2.3)&&near(w.S.holeList[0].w,2.35),'默认挂环 = 常规：内孔 2.3 / 壁厚 2.35（外圈 7.0）');
ok(near(w.earRadiusOf(w.S.holes[0])/w.S.pxmm,3.5),'默认挂环外径 7.0mm');
ok(w.S._earStamps.every(e=>e.reachY===undefined),'挂环盖印只有圆，不带下方矩形颈');
ok(w.S.loops.length===1,'没有矩形颈时刀线仍是一整块');
ok(!$('holeMultiBox').classList.contains('hide')&&!$('hwBox').classList.contains('hide'),'挂环模式同时显示五金与多挂环两个面板');
ok($('holeMultiTitle').textContent==='Loops','挂环模式面板标题叫 Loops');
ok(/Add loop/.test($('holeAdd').textContent),'按钮文案是 Add loop');

w.addKeyhole();w.computeCore(true);
ok(w.S.holeList.length===2,'点「添加挂环」→ 变成 2 个挂环');
const er0=w.earRadius(w.holeDia(w.S.holes[0])),er1=w.earRadius(w.holeDia(w.S.holes[1]));
const dist=Math.hypot(w.S.holes[0].x-w.S.holes[1].x,w.S.holes[0].y-w.S.holes[1].y);
ok(dist>=er0+er1,'新挂环与已有挂环不重叠（间距 ≥ 两半径之和）');
ok(w.S.selSet.has(1),'新加的挂环自动成为选中');

// 只改选中的那个
w.S.selKind='hole';w.S.selSet=new Set([0]);
$('hdNum').value='7';$('hdNum').oninput();
w.computeCore(false);
ok(near(w.holeDia(w.S.holes[0]),7),'改选中挂环 → 第 1 个孔径 7mm');
ok(near(w.holeDia(w.S.holes[1]),2.3),'第 2 个挂环孔径保持 2.3mm 不变');
ok(near(w.earRadius(7)/w.S.pxmm*2,7+2*(+$('wall').value)),'挂环外径 = 孔径 + 2×壁厚（随当前壁厚）');
const d2=Math.hypot(w.S.holes[0].x-w.S.holes[1].x,w.S.holes[0].y-w.S.holes[1].y);
ok(d2>=w.earRadiusOf(w.S.holes[0])+w.earRadiusOf(w.S.holes[1]),'挂环改大后相邻挂环被让开，没有粘成一片');
ok(w.S.loops.length===1,'刀线仍是一整块');

// 删除选中的挂环
w.S.selSet=new Set([1]);w.removeKeyholes();w.computeCore(false);
ok(w.S.holeList.length===1,'删除选中的挂环 → 剩 1 个');
ok(near(w.holeDia(w.S.holes[0]),7),'删的是第 2 个，第 1 个（7mm）还在');

// ---- 壁厚也按选中孔单独调整 ----
w.S.holeDefaultD=2.3;w.S.holeDefaultW=2.35;
w.S._holesInit=false;w.S.holeList=[];w.S.selKind=null;w.S.selSet=new Set();
$('hd').value='2.3';$('hdNum').value='2.3';$('wall').value='2.35';w.computeCore(true);
w.addKeyhole();w.computeCore(true);w.fitAndRender();
ok(w.S.holeList.length===2&&w.S.holeList.every(h=>near(h.w,2.35)),'新增挂环沿用常规壁厚 2.35');
w.S.selKind='hole';w.S.selSet=new Set([0]);
$('wall').value='4';$('wall').oninput();w.computeCore(false);
ok(near(w.S.holeList[0].w,4),'选中第 1 个挂环 → 壁厚改成 4mm');
ok(near(w.S.holeList[1].w,2.35),'第 2 个挂环壁厚保持 2.35mm 不变');
ok(near(w.S.holeDefaultW,2.35),'改选中挂环不会改掉新建挂环的默认壁厚');
ok(near(w.earRadiusOf(w.S.holes[0])/w.S.pxmm,2.3/2+4),'第 1 个挂环外径 = 2.3 + 2×4 = 10.3mm');
ok(near(w.earRadiusOf(w.S.holes[1])/w.S.pxmm,3.5),'第 2 个挂环外径仍是 7.0mm');
ok(w.S.loops.length===1,'壁厚不同时刀线仍是一整块');
ok(/selected loop only/.test($('wallScope').textContent),'面板说明：壁厚只作用于选中挂环');

w.S.selKind=null;w.S.selSet=new Set();
$('wall').value='5';$('wall').oninput();w.computeCore(false);
ok(w.S.holeList.every(h=>near(h.w,2.35)||near(h.w,4)),'未选中挂环时改壁厚，已有挂环一个都不动');
ok(near(w.S.holeDefaultW,5),'未选中时壁厚只作为新增挂环的默认值');

// 新加挂环仍走常规（默认值刚被改成 5，这里先复位）
w.S.holeDefaultW=2.35;$('wall').value='2.35';w.addKeyhole();w.computeCore(true);
ok(near(w.S.holeList[2].d,2.3)&&near(w.S.holeList[2].w,2.35),'再点「添加挂环」→ 新挂环仍是常规 2.3/7.0');

// 五金档位写进选中的孔，别的孔不动
w.S.selKind='hole';w.S.selSet=new Set([1]);
$('hwSizes').querySelector('button[data-hw="eyelet"]').click();w.computeCore(false);
ok(near(w.S.holeList[1].d,4.5)&&near(w.S.holeList[1].w,1.75),'鸡眼扣写入选中挂环：孔径 4.5 / 壁厚 1.75');
ok(near(w.S.holeList[0].w,4)&&near(w.S.holeList[2].w,2.35),'其余挂环的壁厚不受影响');

// 切回 Hole 模式，文案与机制回到打孔那套
w.S.type='ring_hole';w.applyType();w.S._holesInit=false;w.S.holeList=[];w.computeCore(true);
ok($('holeMultiTitle').textContent==='Keyholes','切回打孔模式 → 标题回到 Keyholes');
ok(/Add keyhole/.test($('holeAdd').textContent),'切回打孔模式 → 按钮回到 Add keyhole');

console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
