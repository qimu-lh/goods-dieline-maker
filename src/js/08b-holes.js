// ===== 钥匙孔 / 挂环五金 UI =====
// 两种挂件共用同一套「孔」的机制：
//   每个孔 = holeList 里的一条（以图像为基准的 mm 坐标 + 自己的直径 d），
//   所以两种模式下都能「添加 / 删除 / 单独调尺寸 / 单独拖位置」。
//   ring_hole（Keyring·Hole）：孔直接打在图案上。
//   ring_tab （Keyring·Loop）：每个孔变成一个挂环，壁厚 = (外圈 − 内孔)/2，
//                              换五金规格时孔径与壁厚一起写进选中的那个孔。
function holeSelection(){
  return [...S.selSet].filter(i=>S.holeList&&S.holeList[i]);
}
function clampHoleMm(h){
  const r=holeDia(h)/2;
  const w=tomm(S.W),ht=tomm(S.H);
  const maxX=Math.max(r,w-r),maxY=Math.max(r,ht-r); // 孔比图像还大时放到中央
  h.x=Math.max(r,Math.min(maxX,+h.x||0));
  h.y=Math.max(r,Math.min(maxY,+h.y||0));
  if(w<r*2)h.x=w/2;
  if(ht<r*2)h.y=ht/2;
  return h;
}
// 当前操作对象的孔径：选中的孔 → 只有一个孔就认它 → 否则是「新建孔的默认值」
function activeHoleDia(){
  const sel=holeSelection();
  if(sel.length)return holeDia(S.holeList[sel[0]]);
  if((S.holeList||[]).length===1)return holeDia(S.holeList[0]);
  return +S.holeDefaultD||HOLE_DEFAULT_D;
}
// 当前操作对象的壁厚：选中的孔 → 只有一个孔就认它 → 否则是「新建孔的默认壁厚」
function activeHoleWall(){
  const sel=holeSelection();
  if(sel.length)return holeWall(S.holeList[sel[0]]);
  if((S.holeList||[]).length===1)return holeWall(S.holeList[0]);
  return +S.holeDefaultW||LOOP_DEFAULT_W;
}
// ---- 五金档位 ----
function hwWall(p){return +((p.outer-p.hole)/2).toFixed(3);} // 挂环壁厚 = 外圈与内孔的单边差值
function currentHW(){ // 由当前孔径 · 壁厚反查命中的档位；手动改过就是 null（自定义）
  const d=activeHoleDia(),w=activeHoleWall();
  return HOLE_PRESETS.find(p=>Math.abs(p.hole-d)<0.011&&Math.abs(hwWall(p)-w)<0.011)||null;
}
function hwTip(p){return `${t('Hole')} ⌀${(+p.hole).toFixed(1)}mm · ${t('Outer')} ⌀${(+p.outer).toFixed(1)}mm`;}
function renderHwSizes(){
  const box=$('hwSizes');if(!box)return;
  const on=currentHW();
  box.innerHTML=HOLE_PRESETS.map(p=>{
    const tipEn=`Hole ⌀${(+p.hole).toFixed(1)}mm · Outer ⌀${(+p.outer).toFixed(1)}mm`;
    return `<button type="button" data-hw="${p.id}" draggable="true" class="${on&&on.id===p.id?'on':''}" data-tip="${hwTip(p)}" data-tip-en="${tipEn}" title="">`
      +`<b>${t(p.en)}</b><span class="s">⌀${(+p.hole).toFixed(1)}</span></button>`;
  }).join('');
  if($('hwInfo'))$('hwInfo').textContent=on
    ?`${t('Hole')} ⌀${(+on.hole).toFixed(1)} · ${t('Outer')} ⌀${(+on.outer).toFixed(1)}`
    :(S.type==='ring_tab'
      ?`${t('Custom')} · ${t('Outer')} ⌀${(earRadius(activeHoleDia(),activeHoleWall())/S.pxmm*2).toFixed(1)}`
      :t('Custom'));
}
// 选一款五金：孔径 + 挂环壁厚一起写进去，挂环外缘即等于五金外圈
function applyHardware(p){
  if(!p)return;
  const w=hwWall(p);
  let sel=holeSelection();
  if(S.type==='ring_tab'&&!sel.length&&(S.holeList||[]).length===1){ // 只有一个孔 → 直接认它，省一步点选
    S.selKind='hole';S.selSet=new Set([0]);sel=holeSelection();
  }
  if(sel.length){ // 选中的孔：孔径 + 壁厚一起写进去，不动新增默认值
    for(const i of sel){const h=S.holeList[i];if(h){h.d=+p.hole;h.w=w;}}
  }else{ // 一个都没选：只作为「新挂环的默认规格」
    S.holeDefaultD=+p.hole;S.holeDefaultW=w;
  }
  $('wall').value=w.toFixed(2);
  S.settings.wall=w;
  $('hd').value=(+p.hole).toFixed(1);
  refreshHoleUI();
  if(!S.img)return;
  if(S.type==='ring_tab')recompute(false); // 挂环半径变了 → 刀线重算
  else{updateInfo();render();}
}
// 钥匙扣专属：把选中孔/挂环一键居中。
// 方向按「挂环当前贴的边」判定（用户拖到哪条边就是哪个方向）：
//   · 横向布置（贴顶/底边）→ 圆心 x 对齐产品实测宽的中心，y 贴回该边；
//   · 竖向布置（贴左/右边）→ 圆心 y 对齐产品实测高的中心，x 贴回该边。
// 居中轴用产品本体外框（rawBbox，画板 px，不含挂环）算中心 —— 不能用含挂环的成品框，
// 否则挂环偏心时中心被自己拉偏、方向也会判错；留白对称，本体中心就是成品中心。
// 贴合轴用产品本体蒙版（artMaskData，不含挂环）在目标列/行扫描真实边缘 —— 圆形·异形也不会悬空。
// 圆心到成品边缘的距离 = 0.55×挂环外半径：与 seedLoopHoles 的初始生成同一口径，
// 挂环约 45% 嵌进产品、55% 露在外，既不悬空也不留缝；打孔则把圆心压在边缘线上。
// 每次调用都从最新 rawBbox / mask / 挂环尺寸现算：产品尺寸或挂环方向变了结果跟着变。
// 只改 x/y（图像基准 mm）；孔的直径、壁厚、id、角度等一律不动。
function centerHolesOnBody(){
  if(!S||!S.img||!isKeyringType())return false;
  let sel=holeSelection();
  if(!sel.length&&(S.holeList||[]).length===1){ // 单孔免选，直接认它
    S.selKind='hole';S.selSet=new Set([0]);sel=holeSelection();
  }
  if(!sel.length){toast('🍓 '+t('Select a hole on the canvas first'));return false;}
  const rb=S.rawBbox; // 产品本体外框（不含挂环，画板 px）—— 居中基准
  if(!rb){toast('🍓 '+t('Upload an image first'));return false;}
  const cx=(rb.minX+rb.maxX)/2,cy=(rb.minY+rb.maxY)/2;
  const W=Math.max(1,rb.maxX-rb.minX),H=Math.max(1,rb.maxY-rb.minY);
  const loop=S.type==='ring_tab';
  const mask=S.artMaskData||S.srcMaskData; // 产品本体（不含挂环），用于贴合扫描
  const off=px(+$('offset').value);
  // 沿目标列/行在本体蒙版上找真实边缘（画板 px）。留白是向外膨胀 off，
  // 故成品边缘 = 本体边缘 ∓ off，并夹在本体 bbox±off 内。
  function edgeAt(dir,coord){
    if(!mask)return null;
    const col=x=>Math.max(0,Math.min(S.pW-1,Math.round(x)));
    const row=y=>Math.max(0,Math.min(S.pcH-1,Math.round(y)));
    if(dir==='top'||dir==='bottom'){
      const x=col(coord);
      for(let y=0;y<S.pcH;y++){
        if(!mask[y*S.pW+x])continue;
        if(dir==='top')return Math.max(rb.minY-off,y-off);
        let b=y;for(let yy=y;yy<S.pcH;yy++)if(mask[yy*S.pW+x])b=yy;
        return Math.min(rb.maxY+off,b+off);
      }
      return null;
    }
    const y=row(coord);
    for(let x=0;x<S.pW;x++){
      if(!mask[y*S.pW+x])continue;
      if(dir==='left')return Math.max(rb.minX-off,x-off);
      let r=x;for(let xx=x;xx<S.pW;xx++)if(mask[y*S.pW+xx])r=xx;
      return Math.min(rb.maxX+off,r+off);
    }
    return null;
  }
  // 方向判定：挂环圆心相对成品中心的位置，取归一化后占优的那一轴。
  // 更靠上/下 → 横向贴边（按宽居中）；更靠左/右 → 竖向贴边（按高居中）。
  const dirOf=(hx,hy)=>{
    const nx=(hx-cx)/(W/2),ny=(hy-cy)/(H/2);
    if(Math.abs(ny)>=Math.abs(nx))return hy<cy?'top':'bottom';
    return hx<cx?'left':'right';
  };
  let dir=null; // 参照孔定方向；同批多选按同一方向排布
  for(const i of sel){
    const h=S.holeList[i];if(!h)continue;
    const er=earRadiusOf(h); // 画板 px：挂环外半径
    const hx=S.xImg+px(+h.x||0),hy=S.yImg+px(+h.y||0);
    // 挂环/孔心到成品边缘的偏移：挂环外露 0.55er（内嵌 0.45er），打孔压在边缘线上
    const inset=loop?er*0.55:0;
    let mx,my;
    if(dir===null)dir=dirOf(hx,hy);
    if(dir==='top'||dir==='bottom'){
      mx=cx; // 横向：按产品实测宽居中
      const e=edgeAt(dir,mx);
      if(e==null)continue;
      my=dir==='top'?e-inset:e+inset;
    }else{
      my=cy; // 竖向：按产品实测高居中
      const e=edgeAt(dir,my);
      if(e==null)continue;
      mx=dir==='left'?e-inset:e+inset;
    }
    h.x=Math.round(((mx-S.xImg)/S.pxmm)*1000)/1000;
    h.y=Math.round(((my-S.yImg)/S.pxmm)*1000)/1000;
  }
  syncHolesFromList();
  if(loop)recompute(false);else render();
  updateInfo();refreshHoleUI();
  toast('◎ '+t('Hole centered on body'));
  return true;
}
// 面板按钮与说明随类型切换（打孔 / 挂环两套说法）
function holeUiLabels(){
  const loop=S.type==='ring_tab';
  if($('holeGroupTitle'))$('holeGroupTitle').textContent=t(loop?'Loop':'Punch hole');
  if($('holeMultiTitle'))$('holeMultiTitle').textContent=t(loop?'Loops':'Keyholes');
  if($('holeAdd'))$('holeAdd').textContent='＋ '+t(loop?'Add loop':'Add keyhole');
  if($('holeDel'))$('holeDel').textContent='✕ '+t(loop?'Remove selected loop':'Remove selected keyhole');
  if($('holeCenter'))$('holeCenter').textContent='◎ '+t(loop?'Center loop on body line':'Center on body line');
  if($('holeMultiHint'))$('holeMultiHint').textContent=t(loop
    ?'Only the first design gets a loop automatically. Add more: click Add, or drag a hardware chip onto the canvas. Drag to move, Shift+click selects several.'
    :'Only the first design gets a keyhole automatically. Add more: click Add, or drag a hardware chip onto the canvas. Drag to move; Shift+click selects several. Type the diameter or drag the slider — it only changes the selected hole.');
}
// ---- 面板刷新 ----
function refreshHoleUI(){
  if(!$('hd')||!S)return;
  const loop=S.type==='ring_tab';
  const sel=holeSelection();
  const cur=activeHoleDia();
  if(!loop||sel.length)$('hd').value=cur; // 挂环未选中任何孔时，面板值代表「新建孔的默认孔径」，不回写
  if($('hdNum')){ // 只在显示值确实不同时回写，避免把正在输入的多位数字打断（"1" → "1.0"）
    const shown=+$('hdNum').value;
    if(!(Math.abs(shown-(+cur))<0.049))$('hdNum').value=(+cur).toFixed(1);
  }
  const curW=activeHoleWall();
  if(loop&&$('wall')){ // 壁厚和孔径一样，只在显示值确实不同时回写（避免打断手动输入）
    const shown=+$('wall').value;
    if(!(Math.abs(shown-curW)<0.024))$('wall').value=curW.toFixed(2);
  }
  if($('holeSelInfo'))$('holeSelInfo').textContent=sel.length
    ?`${t('Selected')} #${sel[0]+1}${sel.length>1?` +${sel.length-1}`:''} · ⌀${(+cur).toFixed(1)}mm`
    :`${t('None selected')} · ${t('Default')} ⌀${(+cur).toFixed(1)}mm`;
  // 尺寸作用范围：选中了孔就只改选中的，没选中就只是「新建孔的默认值」
  if($('hdScope'))$('hdScope').textContent=sel.length
    ?t('Size applies to the selected hole only.')
    :t('No hole selected — click a hole on the canvas. The value here is the default for new holes.');
  if($('wallScope'))$('wallScope').textContent=loop?(sel.length
    ?t('Loop wall applies to the selected loop only.')
    :t('No loop selected — this wall is the default for new loops.')):'';
  if($('holeDel'))$('holeDel').disabled=!sel.length;
  if($('holeAdd'))$('holeAdd').disabled=!S.img;
  holeUiLabels();
  renderHwSizes();
}
// 直径的唯一入口：滑杆与手动输入都走这里
//   选中了孔 → 只改选中的；一个都没选中 → 只更新「新建孔的默认值」，已有孔一律不动
function applyHoleDia(d){
  d=+d;
  if(!(d>0))return;
  d=Math.round(Math.max(1,Math.min(12,d))*10)/10; // 孔径按 0.1mm 取整
  $('hd').value=d;
  if(S.type!=='ring_hole'&&S.type!=='ring_tab'){refreshHoleUI();return;}
  let sel=holeSelection();
  if(!sel.length&&(S.holeList||[]).length===1){ // 只有一个孔时不用先点选，直接认它
    S.selKind='hole';S.selSet=new Set([0]);sel=holeSelection();
  }
  if(sel.length){
    for(const i of sel){const h=S.holeList[i];if(h)h.d=d;} // 只改选中的，不动「新建孔的默认值」
    if(S.type==='ring_tab'){if(S.img)recompute(false);} // 挂环半径跟着孔径变 → 刀线重算
    else{syncHolesFromList();render();updateInfo();}
  }else{
    S.holeDefaultD=d; // 只影响之后新增的孔，已有孔不动
  }
  refreshHoleUI();
}
// 壁厚的唯一入口：选中了孔 → 只改选中的；一个都没选中 → 只更新「新建挂环的默认壁厚」。
function applyHoleWall(w){
  w=+w;
  if(!(w>0))return;
  w=Math.round(Math.max(0.5,Math.min(8,w))*20)/20; // 壁厚按 0.05mm 取整
  $('wall').value=w.toFixed(2);
  if(S.type!=='ring_tab'){refreshHoleUI();return;}
  let sel=holeSelection();
  if(!sel.length&&(S.holeList||[]).length===1){ // 只有一个孔时不用先点选
    S.selKind='hole';S.selSet=new Set([0]);sel=holeSelection();
  }
  if(sel.length){
    for(const i of sel){const h=S.holeList[i];if(h)h.w=w;} // 只改选中的，不动默认壁厚
    if(S.img)recompute(false);                            // 外径变了 → 刀线重算
  }else{
    S.holeDefaultW=w; // 只影响之后新增的挂环，已有挂环一律不动
  }
  refreshHoleUI();
}
function setHoleSize(d){applyHoleDia(d);} // 兼容旧调用（测试/外部脚本）
// ===== 多设计钥匙扣 =====
// 默认只给第一个设计播种孔/挂环；其余设计由用户手工添加：
//   · 点「添加」按钮 → 给还没有孔/挂环的第一个设计补一个；
//   · 每个设计都齐了 → 新元素跟随选中孔所在的设计排布，绝不跑到别的设计上；
//   · 或者直接把五金档位拖到画布上，落在哪就放在哪。
function keyringCompsOf(){
  if(!S||!S.img||!S.srcMaskData||!isKeyringItem(S))return null;
  const comps=keyringSubjectsOf(S);
  if(comps.length<2)return null;
  return (typeof keyringReadOrder==='function')?keyringReadOrder(comps):comps; // 阅读顺序：同一行内从左到右
}
function addLoopHole(d,w){ // 挂环模式：新增的孔 = 新增一个挂环
  d=+(d>0?d:(S.holeDefaultD||LOOP_DEFAULT_D));
  w=+(w>0?w:(S.holeDefaultW||LOOP_DEFAULT_W));
  const comps=keyringCompsOf();
  if(comps){ // 多设计：还有空设计 → 先给第一个空设计补一个（顶部居中，与自动播种同位）
    const by=keyringSubjectHoles(S,comps);
    const ei=comps.findIndex((c,idx)=>!by[idx].length);
    if(ei>=0){
      const b=keyringHoleBounds(S,comps[ei],{d,w});
      S.holeList.push({id:newHoleId(),d,w,auto:true,loop:true,
        x:(b.cx-S.xImg)/S.pxmm,y:(b.cy-S.yImg)/S.pxmm});
      S.selKind='hole';S.selSet=new Set([S.holeList.length-1]);
      recompute(false);refreshHoleUI();return;
    }
  }
  const er=earRadius(d,w),clear=px(2);
  const inBoard=(x,y)=>x-er>=2&&x+er<=S.pW-2&&y-er>=2&&y+er<=S.pcH-2;
  const sel=holeSelection();
  const refList=(S.holeList||[]).map(h=>({x:S.xImg+px(+h.x||0),y:S.yImg+px(+h.y||0)}));
  // 参照孔：优先选中的孔（新挂环跟着它所在的设计排），否则最靠上的那个
  const ref=sel.length&&S.holeList[sel[0]]
    ?{x:S.xImg+px(+S.holeList[sel[0]].x||0),y:S.yImg+px(+S.holeList[sel[0]].y||0)}
    :(refList.length?refList.reduce((a,b)=>(b.y<a.y?b:a)):null);
  const ownerIdx=(comps&&ref)?subjectOwnerOf(S,comps,ref):-1;
  const free=(x,y)=>{ // 挂环之间不叠；多设计时不跑到别的设计上
    if(comps&&ownerIdx>=0&&subjectOwnerOf(S,comps,{x,y})!==ownerIdx)return false;
    return (S.holeList||[]).every(h=>{
      const hx=S.xImg+px(+h.x||0),hy=S.yImg+px(+h.y||0);
      return Math.hypot(hx-x,hy-y)>=earRadiusOf(h)+er+clear-px(0.3); // 给浮点误差留点余量，否则相邻位会被误判为占满
    });
  };
  const step=er*2+clear;
  let pos=null;
  if(ref){
    for(let k=1;k<=8&&!pos;k++)for(const sign of [1,-1]){ // 同一行里向左右找最近的空位
      const x=ref.x+sign*k*step;
      if(inBoard(x,ref.y)&&free(x,ref.y)){pos={x,y:ref.y};break;}
    }
    for(let r=1;r<=4&&!pos;r++){ // 这一行满了 → 往下让一行
      const y=ref.y+r*step;
      for(let k=0;k<=8&&!pos;k++)for(const sign of (k?[1,-1]:[1])){
        const x=ref.x+sign*k*step;
        if(inBoard(x,y)&&free(x,y)){pos={x,y};break;}
      }
    }
  }
  if(!pos)pos={x:S.pW/2,y:Math.min(S.pcH-er-2,Math.max(er+2,S.pcH/2))}; // 没有参照 → 画板中央
  // auto:true → 下一次计算时自动贴到该列的图案边缘（手动拖过就固定下来）
  S.holeList.push({id:newHoleId(),d,w,auto:true,loop:true,
    x:(pos.x-S.xImg)/S.pxmm,y:(pos.y-S.yImg)/S.pxmm});
  S.selKind='hole';S.selSet=new Set([S.holeList.length-1]);
  recompute(false);
  refreshHoleUI();
}
function addKeyhole(){
  if(!S.img||!S.rawBbox){toast('🍓 '+t('Upload an image first'));return;}
  const d=+S.holeDefaultD||HOLE_DEFAULT_D;
  if(S.type==='ring_tab'){ // 挂环：新孔 = 新挂环，默认常规 2.3/7.0（改过默认值则跟随默认值）
    addLoopHole(+S.holeDefaultD||LOOP_DEFAULT_D,+S.holeDefaultW||LOOP_DEFAULT_W);return;
  }
  const comps=keyringCompsOf();
  const r=d/2, w=tomm(S.W), ht=tomm(S.H);
  const clear=2; // 孔与孔之间至少留的空档（mm）
  // 目标区：多设计时 = 第一个没孔的设计（都有孔则跟随选中孔所在的设计，否则第一个设计）；
  // 单设计 = 成品刀线外接框（含留白的亚克力范围）
  let bx0=1e9,by0=1e9,bx1=-1e9,by1=-1e9,tgt=null;
  if(comps){
    const by=keyringSubjectHoles(S,comps);
    const ei=comps.findIndex((c,idx)=>!by[idx].length);
    tgt=ei>=0?comps[ei]:null;
    if(!tgt){ // 都有孔了 → 跟随选中孔所在的设计；没选中就用第一个设计
      const sel=holeSelection();
      if(sel.length&&S.holeList[sel[0]])tgt=comps[subjectOwnerOf(S,comps,holePointPx(S,S.holeList[sel[0]]))]||null;
      if(!tgt)tgt=comps[0];
    }
    bx0=tgt.minX;by0=tgt.minY;bx1=tgt.maxX;by1=tgt.maxY;
  }else{
    for(const lp of (S.loops||[]))for(const p of lp){
      if(p[0]<bx0)bx0=p[0]; if(p[0]>bx1)bx1=p[0];
      if(p[1]<by0)by0=p[1]; if(p[1]>by1)by1=p[1];
    }
    if(!(bx1>bx0)||!(by1>by0)){const b=S.rawBbox;bx0=b.minX;bx1=b.maxX;by0=b.minY;by1=b.maxY;}
  }
  const topY=(by0-S.yImg)/S.pxmm, cx=((bx0+bx1)/2-S.xImg)/S.pxmm;
  const fits=(x,y)=>{
    if(x-r<0||x+r>w||y-r<0||y+r>ht)return false;               // 1) 不出图像
    if(!S.holeList.every(h=>{                                   // 2) 不与已有孔重叠
      const hr=(+h.d>0?+h.d:d)/2;
      return Math.hypot(h.x-x,h.y-y)>=hr+r+clear;
    }))return false;
    // 3) 孔壁与刀线至少留 1.5mm（与渲染时的红色告警判定同一标准）
    if(typeof holeClearOK==='function'){
      // 注意：holeClearOK 用的是画布坐标，这里要先加上图像原点
      return holeClearOK({id:'cand',d,x:S.xImg+px(x),y:S.yImg+px(y)});
    }
    return true;
  };
  // 贴着目标区上边缘逐毫米往下找，同一行里取最靠中间的位置
  // （真实钥匙扣的打孔就在上边缘；排满一行自然就往下走）
  let pos=null;
  const xStep=Math.max(0.5,(w-2*r)/80);
  for(let row=0;row<60&&!pos;row++){
    const y=topY+r+1.5+row;
    if(y+r>ht)break;
    for(let x=r;x+r<=w+1e-6;x+=xStep){
      if(!fits(x,y))continue;
      if(!pos||Math.abs(x-cx)<Math.abs(pos.x-cx))pos={x,y};
    }
  }
  const h={id:newHoleId(),d,auto:false,
    x:pos?pos.x:cx, y:pos?pos.y:Math.min(ht/2,Math.max(r,ht-r))};
  clampHoleMm(h);
  S.holeList.push(h);
  S.selKind='hole';S.selSet=new Set([S.holeList.length-1]);
  syncHolesFromList();render();updateInfo();refreshHoleUI();
}
// ===== 拖拽五金到画布 =====
// 面板上的五金档位可以直接拖进画布：落在哪，孔/挂环就放在哪。
// 挂环 auto:true 会自动贴到该列的产品边缘；打孔落在松手的位置。
function dropKeyringHardware(presetId,x,y){ // 画板 px 坐标；供拖放事件与测试调用
  if(!S||!S.img||!isKeyringType())return null;
  const p=HOLE_PRESETS.find(q=>q.id===presetId);
  if(!p)return null;
  const loop=S.type==='ring_tab';
  const h={id:newHoleId(),d:+p.hole,
    x:Math.round((x-S.xImg)/S.pxmm*1000)/1000,
    y:Math.round((y-S.yImg)/S.pxmm*1000)/1000};
  if(loop){h.w=hwWall(p);h.loop=true;h.auto=true;} // 落点列自动贴合产品边缘
  else clampHoleMm(h);
  S.holeList.push(h);
  S.selKind='hole';S.selSet=new Set([S.holeList.length-1]);
  if(loop)recompute(false);else{syncHolesFromList();render();updateInfo();}
  refreshHoleUI();
  return h;
}
let krDragPreset=null;
function removeKeyholes(){
  const ids=holeSelection().sort((a,b)=>b-a);
  if(!ids.length)return;
  for(const i of ids)S.holeList.splice(i,1);
  S.selKind=null;S.selSet=new Set();
  if(S.type==='ring_tab'){recompute(false);} // 少了一个挂环 → 刀线重算
  else{syncHolesFromList();render();updateInfo();}
  refreshHoleUI();
}
(function initHoleUI(){
  const box=$('hwSizes');
  if(box)box.addEventListener('click',e=>{
    const b=e.target.closest('button[data-hw]');
    if(!b)return;
    applyHardware(HOLE_PRESETS.find(p=>p.id===b.dataset.hw));
  });
  // 五金档位可拖拽：拖进画布即在该处放置孔/挂环（第3步，钥匙扣类型）
  if(box){
    box.addEventListener('dragstart',e=>{
      const b=e.target.closest('button[data-hw]');
      if(!b)return;
      krDragPreset='kr:'+b.dataset.hw;
      if(e.dataTransfer){e.dataTransfer.setData('text/plain',krDragPreset);e.dataTransfer.effectAllowed='copy';}
    });
    box.addEventListener('dragend',()=>{krDragPreset=null;});
  }
  if(view){
    view.addEventListener('dragover',e=>{
      if(project.ui.step!==3||!S||!S.img||!isKeyringType())return;
      e.preventDefault();if(e.dataTransfer)e.dataTransfer.dropEffect='copy';
    });
    view.addEventListener('drop',e=>{
      if(project.ui.step!==3||!S||!S.img||!isKeyringType())return;
      e.preventDefault();
      const key=(e.dataTransfer&&e.dataTransfer.getData('text/plain'))||krDragPreset||'';
      if(!key.startsWith('kr:'))return;
      krDragPreset=null;
      const pt=pos(e); // 与画布拖拽共用同一套逆变换，缩放/窄屏下落点一致
      const h=dropKeyringHardware(key.slice(3),pt.x,pt.y);
      if(h)toast('🔑 '+t('Hardware placed'));
    });
  }
  if($('holeAdd'))$('holeAdd').onclick=addKeyhole;
  if($('holeDel'))$('holeDel').onclick=removeKeyholes;
  if($('holeCenter'))$('holeCenter').onclick=centerHolesOnBody;
  holeUiLabels(); // 首屏按当前类型把按钮说成「打孔」或「挂环」
})();
