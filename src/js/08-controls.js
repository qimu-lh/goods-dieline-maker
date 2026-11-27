// ===== 控件 =====
$('thresh').oninput=()=>{$('thV').textContent=$('thresh').value;recompute(false);};
// 留白：滑杆 + 数字输入双向同步（0.1mm 精度；手动输入时不回写打断打字）
function setMargin(v,from){
  v=Math.max(-5,Math.min(10,Math.round((+v||0)*10)/10));
  $('offset').value=v;
  if(from!=='num'||document.activeElement!==$('offNum'))$('offNum').value=v.toFixed(1);
  if(S){S.settings.offset=String(v);S.settings.offNum=v.toFixed(1);} // 程序赋值不触发 input，手动同步设置
  recompute(false);
}
$('offset').oninput=()=>setMargin(+$('offset').value,'slider');
$('offNum').oninput=()=>{const raw=$('offNum').value;if(raw===''||raw==='-'||raw==='+'||raw==='.')return;setMargin(+raw,'num');};
$('offNum').onblur=()=>{$('offNum').value=(+$('offset').value).toFixed(1);};
$('smooth').oninput=()=>{$('smV').textContent=t(['Sharp','Normal','Smooth','Very smooth','Blunt','Very blunt'][$('smooth').value]);recompute(false,180);};
$('hd').oninput=()=>applyHoleDia(+$('hd').value);            // 滑杆与手动输入走同一条通道
$('hdNum').oninput=()=>applyHoleDia(+$('hdNum').value,true);
$('hdNum').onchange=()=>{applyHoleDia(+$('hdNum').value,false);$('hdNum').value=(+$('hd').value).toFixed(1);}; // 失焦后统一成一位小数
$('wall').oninput=()=>applyHoleWall(+$('wall').value); // 与直径一样：只改选中的挂环（未选中则只改默认值）
$('dpi').onchange=()=>{
  const pm=(+$('dpi').value||300)/25.4;
  project.items.forEach(it=>{it.pxmm=pm;}); // DPI 是项目级设置：所有产品的 mm 换算必须同步，否则合版里非当前产品的标注会陈旧
  presetSizes();recompute(true);
};
$('rot').onchange=()=>setRot($('rot').value,false);
$('rotSl').oninput=()=>setRot($('rotSl').value,true);
$('rotL').onclick=()=>setRot(((+S.rot||0)-90+540)%360-180,false);
$('rotR').onclick=()=>setRot(((+S.rot||0)+90+540)%360-180,false);
$('rotZero').onclick=()=>setRot(0,false);
$('bgmode').onchange=()=>recompute(true);
$('fillHoles').onchange=()=>recompute(true);
$('fillHolesMax').oninput=()=>{if($('fillHoles').checked)recompute(true);};
$('gapClose').oninput=()=>{$('gapCloseV').textContent=$('gapClose').value;recompute(true,180);}; // 闭运算较重，做防抖
$('cutcol').oninput=render;$('cutw').oninput=render;
['tabW','tabH','baseW','baseH','acr'].forEach(id=>$(id).oninput=()=>recompute(false));
$('korottoFlat').oninput=()=>{$('korottoFlatV').textContent=$('korottoFlat').value;recompute(false);};
$('korottoRad').oninput=()=>{$('korottoRadV').textContent=(+$('korottoRad').value).toFixed(1);recompute(false);};
$('korottoMode').onchange=()=>{applyKorottoMode();recompute(true);};
$('rolySway').oninput=()=>{$('rolySwayV').textContent=$('rolySway').value;recompute(false);};
$('rolyManual').onchange=()=>{applyKorottoMode();recompute(false);};
$('rolyR').oninput=()=>recompute(false);
$('rolyFix').onclick=rolyAutoFix;
$('slotOff').oninput=()=>{$('slotOffV').textContent=(+$('slotOff').value).toFixed(1);recompute(false);};
$('cornerRound').oninput=()=>{$('cornerRoundV').textContent=(+$('cornerRound').value).toFixed(1);recompute(false,220);}; // 倒圆涉及较重的形态学运算，防抖时间加长 — 避免拖拽期间累积计算
function applyTargetSize(which){
  if(!S.rawBbox)return;
  const pw=S.rawBbox.maxX-S.rawBbox.minX,ph=S.rawBbox.maxY-S.rawBbox.minY;
  const v=+(which==='w'?$('targetW').value:$('targetH').value);
  if(!(v>0))return;
  const d=Math.round(((which==='w'?pw:ph)/v)*25.4);
  if(d<72||d>1200)return;
  $('dpi').value=d;S.dpiDetected=null;
  const o=which==='w'?ph*v/pw:pw*v/ph;
  (which==='w'?$('targetH'):$('targetW')).value=o.toFixed(1);
  presetSizes();recompute(true);
}
$('boardOn').onchange=()=>{$('boardRow').style.display=$('boardOn').checked?'block':'none';if(S.img)recompute(true);};
$('boardCenter').onclick=()=>{S.imgOffX=0;S.imgOffY=0;if(S.img)recompute(true);};
$('boardW').onchange=$('boardH').onchange=()=>{if(S.img&&$('boardOn').checked)recompute(true);};
$('targetW').onchange=()=>applyTargetSize('w');
$('targetH').onchange=()=>applyTargetSize('h');
$('dpiPreset').onchange=()=>{if($('dpiPreset').value){$('dpi').value=$('dpiPreset').value;S.dpiDetected=null;presetSizes();recompute(true);}};
$('showAnchors').onchange=()=>{S.showAnchors=$('showAnchors').checked;if(S.img)render();};
$('anchorMinBtn').onclick=()=>{
  S.anchorMin=!S.anchorMin;
  $('anchorMinBtn').classList.toggle('primary',S.anchorMin);
  $('anchorMinBtn').classList.toggle('ghost',!S.anchorMin);
  $('anchorMinBtn').textContent=S.anchorMin?t('⚓ Minimizing anchors (click to disable)'):t('⚓ Minimize anchors');
  for(const l of S.loops||[])delete l._fk;
  for(const l of S.baseLoops||[])delete l._fk;
  if(S.img){render();updateInfo();}
};
$('baseShape').onchange=()=>{$('baseRadRow').style.display=$('baseShape').value==='rect'?'flex':'none';recompute(false);};
$('baseRad').oninput=()=>recompute(false);
$('baseSrc').onchange=()=>{applyBaseArtUI();recompute(true);};
$('basePick').onchange=()=>recompute(true);
$('baseUpW').onchange=()=>{if(S.img)recompute(true);};
$('baseImgPick').onclick=async()=>{
  const fs2=await openImages(false,'goods-base');
  const f=fs2&&fs2[0];if(!f)return;
  const img=await loadImageFile(f);
  S.baseImg=img;$('baseSrc').value='upload';applyBaseArtUI();
  if(S.img)recompute(true);else updBaseUpNote();
};
$('baseImgFile').onchange=async e=>{
  const f=e.target.files&&e.target.files[0];e.target.value='';
  if(!f)return;
  S.baseImg=await loadImageFile(f);$('baseSrc').value='upload';applyBaseArtUI();
  if(S.img)recompute(true);else updBaseUpNote();
};
$('baseImgClear').onclick=()=>{S.baseImg=null;S.baseUp=null;applyBaseArtUI();if(S.img)recompute(true);else updBaseUpNote();};
const SHAPE_PRESETS={clip_normal:{kind:'circle',w:32,h:32,r:0},clip_wide:{kind:'rrect',w:55,h:32,r:6},clip_magnet:{kind:'circle',w:40,h:40,r:0}};
function updateShapeRadRow(){$('shapeRadRow').style.display=$('shapeKind').value==='rrect'?'flex':'none';}
$('shapeOn').onchange=()=>{
  const on=$('shapeOn').checked;
  $('shapeControls').classList.toggle('hide',!on);
  if(on&&!S.shapePlaced&&S.img){$('shapeModalBg').classList.add('show');} // 仅首次开启时询问尺寸
  else render();
  updateInfo();
};
$('shapePreset').onchange=()=>{
  const p=SHAPE_PRESETS[$('shapePreset').value];
  if(p){$('shapeKind').value=p.kind;$('shapeW').value=p.w;$('shapeH').value=p.h;$('shapeR').value=p.r;updateShapeRadRow();}
  render();updateInfo();
};
$('shapeKind').onchange=()=>{$('shapePreset').value='custom';updateShapeRadRow();render();};
['shapeW','shapeH','shapeR'].forEach(id=>$(id).oninput=()=>{$('shapePreset').value='custom';render();updateInfo();});
$('shapeCol').oninput=render;
$('shapeCenter').onclick=()=>{S.shapePlaced=false;render();}; // 下次渲染时重新居中
function setShapeBtnUI(){
  $('shapeMoveBtn').classList.toggle('primary',S.moveShapeMode);
  $('shapeMoveBtn').classList.toggle('ghost',!S.moveShapeMode);
  $('shapeMoveBtn').textContent=S.moveShapeMode?t('✓ Moving (click to stop)'):t('🖐 Drag to move shape');
}
$('shapeMoveBtn').onclick=()=>{S.moveShapeMode=!S.moveShapeMode;
  if(S.moveShapeMode){S.moveTabMode=false;setTabBtnUI();}
  setShapeBtnUI();view.style.cursor=S.moveShapeMode?'move':'grab';};
updateShapeRadRow();
// ===== 形状尺寸弹窗（首次开启形状时） =====
function applyShapeAndClose(kind,w,h,r,presetName){
  $('shapeKind').value=kind;$('shapeW').value=w;$('shapeH').value=h;$('shapeR').value=r;
  $('shapePreset').value=presetName||'custom';
  updateShapeRadRow();
  $('shapeModalBg').classList.remove('show');
  render();updateInfo();
}
$('shapeModalBg').querySelectorAll('[data-preset]').forEach(btn=>{
  btn.onclick=()=>{const p=SHAPE_PRESETS[btn.dataset.preset];applyShapeAndClose(p.kind,p.w,p.h,p.r,btn.dataset.preset);};
});
$('mShapeApply').onclick=()=>{
  const kind=$('mShapeKind').value;
  applyShapeAndClose(kind,+$('mShapeW').value||32,+$('mShapeH').value||32,kind==='rrect'?4:0,'custom');
};
$('shapeModalBg').addEventListener('click',e=>{
  if(e.target===$('shapeModalBg')){$('shapeModalBg').classList.remove('show');render();}
});
$('holeAuto').onclick=()=>{
  S.holeOffs={};S.holeList=[];S._holesInit=false;S._holeSeq=0;S.selKind=null;S.selSet=new Set();
  if(typeof refreshHoleUI==='function')refreshHoleUI();
  recompute(true);
};
$('earAuto').onclick=()=>{ // 挂环回到默认孔位（每个角色顶边各一个）
  S.earOffs={};S._holesInit=false;S.holeList=[];S.selKind=null;S.selSet=new Set();
  if(typeof refreshHoleUI==='function')refreshHoleUI();
  recompute(true);};
function setTabBtnUI(){
  $('tabMoveBtn').classList.toggle('primary',S.moveTabMode);
  $('tabMoveBtn').classList.toggle('ghost',!S.moveTabMode);
  $('tabMoveBtn').textContent=S.moveTabMode?t('✓ Moving (click to stop)'):t('🖐 Drag to move tab');
}
$('tabMoveBtn').onclick=()=>{S.moveTabMode=!S.moveTabMode;if(S.moveTabMode){S.moveShapeMode=false;setShapeBtnUI();}
  setTabBtnUI();view.style.cursor=S.moveTabMode?'move':'grab';};
$('tabAuto').onclick=()=>{S.tabOffs={};S.slotOffs={};recompute(false);};

// ===== 拖拽 =====
function pos(e){const r=view.getBoundingClientRect();
  // CSS 的 max-width:100% 可能把画布显示宽度压得比 backing store 小，先换算回画布坐标再逆转视觉缩放，
  // 否则缩放/窄屏下拖拽会整体偏移。
  const k=view.width/(r.width||view.width);
  const cx=((e.touches?e.touches[0].clientX:e.clientX)-r.left)*k,cy=((e.touches?e.touches[0].clientY:e.clientY)-r.top)*k;
  return{x:(cx-(S.viewOffX||0))/S.scale,y:(cy-(S.viewOffY||0))/S.scale};}
function clientPos(e){return{cx:e.touches?e.touches[0].clientX:e.clientX,cy:e.touches?e.touches[0].clientY:e.clientY};}
view.addEventListener('pointerdown',e=>{
  if(project.ui.view==='board'){boardPointerDown(e);return;} // 总览视图：选择 item·拖动位置
  if(project.ui.view==='final')return; // 完成预览：无操作
  const p=pos(e);let hit=false;
  if(project.ui.step===6&&typeof accHit==='function'){ // 第 6 步：画布上已放置的配件可直接拖动改位置
    const ai=accHit(p);
    if(ai>=0){
      hit=true;S._accSel=ai;
      const a=S.accessories[ai];
      S.dragStart={px:p.x,py:p.y,i:ai,ox:+a.xMm||0,oy:+a.yMm||0};
      S.dragging='accessory';render();
    }else if(S._accSel>=0){S._accSel=-1;render();}
  }
  if(!hit&&(S.type==='ring_hole'||S.type==='ring_tab')){ // 第 6 步已命中配件时不再被孔抢占
    let ci=-1,bd=1e18;
    S.holes.forEach((h,i)=>{
      const rad=(S.type==='ring_tab'?earRadiusOf(h):holeRPx(h))+px(3); // 挂环按各自的孔径算命中范围
      const d=Math.hypot(p.x-h.x,p.y-h.y);if(d<=rad&&d<bd){bd=d;ci=i;}
    });
    // 打孔与挂环都按「孔」选中 — 位置统一存在 holeList（mm），拖动改的是孔本身
    if(ci>=0){
      hit=true;
      if(e.shiftKey){ // Shift+点击：切换选中（不触发拖拽）
        if(S.selKind!=='hole'){S.selKind='hole';S.selSet=new Set();}
        S.selSet.has(ci)?S.selSet.delete(ci):S.selSet.add(ci);
        render();if(typeof refreshHoleUI==='function')refreshHoleUI();
      }else{
        if(S.selKind!=='hole'||!S.selSet.has(ci)){S.selKind='hole';S.selSet=new Set([ci]);} // 点击未选中的对象 → 单选该对象
        S.dragStart={px:p.x,py:p.y,items:[...S.selSet].map(i=>{const h=S.holeList[i]||{};return{i,ox:+h.x||0,oy:+h.y||0};})};
        S.dragging='hole';render();
      }
    }else if(!e.shiftKey&&S.selSet.size){S.selKind=null;S.selSet=new Set();render();if(typeof refreshHoleUI==='function')refreshHoleUI();} // 点击空白处 → 取消选择
  }
  if(!hit&&S.type==='stand'&&S.slotRects){ // 直接拖拽底座插槽（上下）
    for(const r2 of S.slotRects){
      if(Math.abs(p.x-r2.cx)<=r2.w/2+px(2)&&Math.abs(p.y-r2.cy)<=r2.h/2+px(2)){
        const o=S.slotOffs[r2.i]||{y:0};
        S.dragging='slot';hit=true;
        S.dragStart={px:p.x,py:p.y,oy:o.y||0,comp:r2.i};
        break;
      }
    }
  }
  if(!hit&&S.moveShapeMode&&$('shapeOn').checked){S.dragging='shape';S.dragStart={px:p.x,py:p.y,ox:S.shapeX,oy:S.shapeY};}
  else if(!hit&&S.type==='stand'&&S.moveTabMode&&S.standComps){
    let ci=0,bd=1e18;
    S.standComps.forEach((c,i)=>{const d=Math.abs(p.x-c.tabCx);if(d<bd){bd=d;ci=i;}}); // 离指针最近的插舌
    if(e.shiftKey){ // Shift+点击：切换插舌选中
      if(S.selKind!=='tab'){S.selKind='tab';S.selSet=new Set();}
      S.selSet.has(ci)?S.selSet.delete(ci):S.selSet.add(ci);
      render();
    }else{
      if(S.selKind!=='tab'||!S.selSet.has(ci)){S.selKind='tab';S.selSet=new Set([ci]);}
      S.dragging='tab';
      S.dragStart={px:p.x,py:p.y,items:[...S.selSet].map(i=>{const o=S.tabOffs[i]||{x:0,y:0};return{i,ox:o.x||0,oy:o.y||0};})};
      render();
    }
  }
  if(!S.dragging&&!hit&&S.boardOn&&S.img){ // 画板模式：在空白处拖拽 = 在画板内移动图形
    S.dragging='image';
    S.dragStart={px:p.x,py:p.y,ox:S.imgOffX||0,oy:S.imgOffY||0};
  }
  if(S.dragging){view.classList.add('dragging');view.setPointerCapture(e.pointerId);}
});
view.addEventListener('pointermove',e=>{
  if(project.ui.view==='board'){boardPointerMove(e);return;}
  if(project.ui.view==='final')return;
  const p=pos(e);
  if(!S.dragging&&project.ui.step===6&&typeof accHit==='function'){
    view.style.cursor=accHit(p)>=0?'move':'';
  }
  if(!S.dragging||!S.dragStart)return;
  let dx=p.x-S.dragStart.px,dy=p.y-S.dragStart.py;
  if(e.shiftKey){if(Math.abs(dx)>=Math.abs(dy))dy=0;else dx=0;} // Shift：锁定水平/垂直轴
  if(S.dragging==='accessory'){ // 配件位置：图像相对 mm，保留 0.1mm 精度
    const a=S.accessories&&S.accessories[S.dragStart.i];
    if(a){a.xMm=Math.round((S.dragStart.ox+tomm(dx))*10)/10;
          a.yMm=Math.round((S.dragStart.oy+tomm(dy))*10)/10;}
    render();return;
  }
  const cxArt=S.rawBbox?(S.rawBbox.minX+S.rawBbox.maxX)/2:null;
  const MAG=px(1.5); // 图形垂直中心线的吸附范围
  if(S.dragging==='slot'){ // 插槽：仅纵向（夹紧在计算中处理）
    S.slotOffs[S.dragStart.comp]={y:S.dragStart.oy+tomm(dy)};
    recompute(false);return;
  }
  if(S.dragging==='image'){
    let ndx=dx,ndy=dy;
    S._imgDragPreview={dx:ndx,dy:ndy};
    render();return;
  }
  if(S.dragging==='shape'){
    let nx=S.dragStart.ox+dx;const ny=S.dragStart.oy+dy;
    if(!e.shiftKey&&cxArt!==null&&Math.abs(nx-cxArt)<MAG)nx=cxArt;
    S.shapeX=nx;S.shapeY=ny;render();return;
  }

  if(S.dragging==='hole'){
    const mx=tomm(dx),my=tomm(dy);
    for(const it of S.dragStart.items){ // 选中的孔位移量相同 — 每个孔的位置彼此独立
      const h=S.holeList[it.i];if(!h)continue;
      h.x=it.ox+mx;h.y=it.oy+my;h.auto=false; // 手动拖过之后不再自动跟随孔径调整嵌入深度
      if(S.type==='ring_hole'&&typeof clampHoleMm==='function')clampHoleMm(h); // 挂环允许坐到图形上方，不夹在图像框内
    }
    syncHolesFromList();
    if(S.type==='ring_tab')recompute(false); // 挂环跟着孔走 → 刀线要重算
    else render();                            // 打孔：蒙版不变，只重画
    if(typeof refreshHoleUI==='function')refreshHoleUI();
    return;
  }
  if(S.dragging==='tab'){
    const mx=tomm(dx),my=tomm(dy);
    const single=S.dragStart.items.length===1;
    const offs=S.tabOffs;
    for(const it of S.dragStart.items){ // 对选中的全部对象施加相同位移
      let ox=it.ox+mx,oy=it.oy+my;
      if(single&&!e.shiftKey&&Math.abs(ox)<1.2)ox=0; // 仅在单独移动时吸附
      offs[it.i]={x:ox,y:oy};
    }
    recompute(false); // 挂环·插舌需要重算蒙版
  }
});
view.addEventListener('pointerup',()=>{
  if(project.ui.view==='board'){boardPointerUp();return;}
  if(project.ui.view==='final')return;
  if(S.dragging==='accessory'){
    S.dragging=null;S.dragStart=null;view.classList.remove('dragging');
    if(typeof renderAccPlaced==='function')renderAccPlaced();
    return;
  }
  if(S.dragging==='image'&&S._imgDragPreview){
    S.imgOffX=(S.dragStart.ox||0)+tomm(S._imgDragPreview.dx);
    S.imgOffY=(S.dragStart.oy||0)+tomm(S._imgDragPreview.dy);
    S._imgDragPreview=null;
    S.dragging=null;S.dragStart=null;view.classList.remove('dragging');
    recompute(true);return;
  }
  if(S.dragging==='hole'){
    S.dragging=null;S.dragStart=null;view.classList.remove('dragging');
    updateInfo();if(typeof refreshHoleUI==='function')refreshHoleUI();return;
  }
  S.dragging=null;S.dragStart=null;view.classList.remove('dragging');
});
window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&S.selSet.size){S.selKind=null;S.selSet=new Set();render();if(typeof refreshHoleUI==='function')refreshHoleUI();}
  if(e.key==='Delete'&&S.selKind==='hole'&&S.selSet.size&&!/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement||{}).tagName||'')){
    e.preventDefault();if(typeof removeKeyholes==='function')removeKeyholes();
  }
});
window.addEventListener('resize',()=>{if(S.img)fitAndRender();});
