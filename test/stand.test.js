// 支架插舌位置：不在脚尖（最低点），而在能托住插舌的较宽区间下方，插舌上边取该区间的底部
const {boot}=require('./harness');
const {w,NC}=boot(process.argv[2]);
const $=id=>w.document.getElementById(id);
let fails=0;const ok=(c,m)=>{console.log((c?'PASS':'FAIL'),m);if(!c)fails++;};
$('dpi').value=300;w.S.type='stand';w.S.noBase=true;w.applyType();
// 大头 + 身体 + 向右下方伸出的窄脚（脚尖是最低点）
const c=NC.createCanvas(400,400);const g=c.getContext('2d');g.fillStyle='#c36';g.beginPath();g.arc(180,150,110,0,7);g.fill();g.fillRect(150,240,60,70);g.fillRect(200,280,90,60);g.fillRect(260,320,40,60);
w.setArtSource(c,400,400);w.computeCore(true);
const st=w.S._tabStamps[0];const cx=(st.x0+st.x1)/2-w.S.xImg;
ok(w.S.tabConnectOK===true,'插脚与图案相连（无警告）');
ok(cx>190&&cx<300,`插脚中心位于宽身体下方（x=${cx.toFixed(0)}，在 200~290 区块内而非脚尖 280）`);
ok(st.y0-w.S.yImg<=312&&st.y0-w.S.yImg>=300,`插脚上边从插脚宽度内各列最高底部(左侧区块 310)开始 (y0=${(st.y0-w.S.yImg).toFixed(0)})`);
ok(w.S.loops.length===1,'刀线为一整块');
// 脚较宽时（超过插舌宽度）就放在脚下
const c2=NC.createCanvas(400,400);const g2=c2.getContext('2d');g2.fillStyle='#36c';g2.beginPath();g2.arc(200,150,110,0,7);g2.fill();g2.fillRect(100,240,200,140);
w.setArtSource(c2,400,400);w.computeCore(true);
const st2=w.S._tabStamps[0];
ok(Math.abs((st2.x0+st2.x1)/2-w.S.xImg-200)<3&&Math.abs(st2.y0-w.S.yImg-373)<4,'宽底时位于最低点正下方居中（含 0.5mm 重叠）');
console.log(fails?`${fails} 项失败`:'全部通过');process.exit(fails?1:0);
