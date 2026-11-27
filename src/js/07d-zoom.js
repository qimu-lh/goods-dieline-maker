// ===== 查看缩放（纯视觉） =====
// zoom 只乘到 fitAndRender 的预览 scale；真实刀线/尺寸/配件坐标/导出/保存都不读它。
// 100% = 自动适配视图。缩放不改变画板尺寸，产品始终围绕视口中心等比显示。
const VIEW_ZOOM_LEVELS=[0.25,0.35,0.5,0.7,0.85,1,1.2,1.45,1.75,2,2.5,3];
const ZOOM_MIN=VIEW_ZOOM_LEVELS[0],ZOOM_MAX=VIEW_ZOOM_LEVELS[VIEW_ZOOM_LEVELS.length-1];
function viewZoom(){
  const z=+(project.ui&&project.ui.zoom);
  return (z>0&&isFinite(z))?Math.min(ZOOM_MAX,Math.max(ZOOM_MIN,z)):1;
}
// 放大后画布大于视口：把可视区移到中央，避免一放大就只看到左上角。
function centerViewScroll(){
  const box=$('viewScroll')||view.parentElement;if(!box)return;
  const mx=Math.max(0,view.width-(box.clientWidth||view.width)),my=Math.max(0,view.height-(box.clientHeight||view.height));
  box.scrollLeft=Math.round(mx/2);box.scrollTop=Math.round(my/2);
}
function setViewZoom(z){
  const v=Math.min(ZOOM_MAX,Math.max(ZOOM_MIN,+z||1));
  project.ui.zoom=Math.round(v*1000)/1000;
  if(S&&S.img){fitAndRender();centerViewScroll();updateInfo();}
  else updateZoomUI();
  return project.ui.zoom;
}
function stepViewZoom(dir){
  const z=viewZoom();
  let i=VIEW_ZOOM_LEVELS.findIndex(v=>v>=z-1e-6);
  if(i<0)i=VIEW_ZOOM_LEVELS.length-1;
  // 当前正好停在档位上时，向目标方向跨一档；夹在两个档位之间时先归到近端。
  if(dir>0)i=Math.min(VIEW_ZOOM_LEVELS.length-1,(Math.abs(VIEW_ZOOM_LEVELS[i]-z)<1e-6?i:i-1)+1);
  else if(dir<0)i=Math.max(0,(Math.abs(VIEW_ZOOM_LEVELS[i]-z)<1e-6?i:i-1)-1);
  return setViewZoom(VIEW_ZOOM_LEVELS[i]);
}
function updateZoomUI(){
  const z=viewZoom(),pct=Math.round(z*100)+'%';
  const val=$('zoomVal'),out=$('zoomOut'),inn=$('zoomIn'),fit=$('zoomFit'),ctl=$('zoomCtl');
  if(val){val.textContent=pct;val.title=t('Viewer zoom · 100% is the fitted view');}
  if(out){out.disabled=z<=ZOOM_MIN+1e-6;out.title=t('Zoom out');}
  if(inn){inn.disabled=z>=ZOOM_MAX-1e-6;inn.title=t('Zoom in');}
  if(fit){fit.title=t('Reset to fit');fit.textContent=t('Fit');}
  if(ctl)ctl.style.display=(S&&S.img&&project.ui.view!=='board')?'inline-flex':'none';
}
// 滚轮：Ctrl/⌘ + 滚轮缩放；普通滚轮在放大后的画布里平移查看四周（视口本身 overflow:auto）。
// 浏览器默认会把滚轮交给最近的滚动祖先，这里只负责在需要时阻止页面跟着滚动。
if(typeof view!=='undefined'&&view&&view.addEventListener){
  view.addEventListener('wheel',e=>{
    if(!S||!S.img||project.ui.view==='board')return;
    if(e.ctrlKey||e.metaKey){
      if(e.preventDefault)e.preventDefault();
      setViewZoom(viewZoom()*(e.deltaY<0?1.15:1/1.15));
      return;
    }
    const box=$('viewScroll')||view.parentElement;
    if(!box)return;
    const roomX=Math.max(0,view.width-(box.clientWidth||view.width)),roomY=Math.max(0,view.height-(box.clientHeight||view.height));
    if(!roomX&&!roomY)return;
    // 手动滚动视口，避免滚轮滚到页面其它区域；deltaMode=1(行) 时换算成像素。
    const unit=e.deltaMode===1?16:1;
    const rawX=(e.deltaX||0)*unit,rawY=(e.deltaY||0)*unit;
    const dx=e.shiftKey?rawY:rawX,dy=e.shiftKey?0:rawY;
    box.scrollLeft=Math.max(0,Math.min(roomX,box.scrollLeft+dx));
    box.scrollTop=Math.max(0,Math.min(roomY,box.scrollTop+dy));
    if(e.preventDefault)e.preventDefault();
  },{passive:false});
}
