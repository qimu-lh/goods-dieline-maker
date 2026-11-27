// ===== 不倒翁(roly-poly) 重心 · 底部圆弧 =====
// 亚克力厚度均匀，故重心 = 切割图形的面积中心。厚度在稳定性计算中相消，可忽略。
function polyMoment(pts){ // 鞋带公式 — 面积与一阶矩（与绕向无关，返回绝对面积 + 中心）
  let A=0,mx=0,my=0;
  for(let i=0,n=pts.length;i<n;i++){
    const a=pts[i],b=pts[(i+1)%n];
    const cr=a[0]*b[1]-b[0]*a[1];
    A+=cr; mx+=(a[0]+b[0])*cr; my+=(a[1]+b[1])*cr;
  }
  A/=2;
  if(Math.abs(A)<1e-9)return {A:0,cx:0,cy:0};
  return {A:Math.abs(A),cx:mx/(6*A),cy:my/(6*A)};
}
function pointInPoly(x,y,pts){
  let inside=false;
  for(let i=0,n=pts.length,j=n-1;i<n;j=i++){
    const xi=pts[i][0],yi=pts[i][1],xj=pts[j][0],yj=pts[j][1];
    if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
  }
  return inside;
}
function loopsCentroid(loops){ // 环集合 → 面积·重心。内部孔洞（打孔·腋下缝隙）按嵌套深度判别后扣除
  const ps=loops.map(l=>{
    const closed=l.length>2&&l[0][0]===l[l.length-1][0]&&l[0][1]===l[l.length-1][1];
    return closed?l.slice(0,-1):l;
  }).filter(p=>p.length>=3);
  if(!ps.length)return null;
  const ms=ps.map(polyMoment);
  let A=0,mx=0,my=0;
  for(let i=0;i<ps.length;i++){
    let depth=0;
    for(let j=0;j<ps.length;j++){
      if(i===j||ms[j].A<=ms[i].A)continue; // 只能被比自己更大的环所包围
      if(pointInPoly(ps[i][0][0],ps[i][0][1],ps[j]))depth++;
    }
    const s=(depth%2===0)?1:-1;
    A+=s*ms[i].A; mx+=s*ms[i].A*ms[i].cx; my+=s*ms[i].A*ms[i].cy;
  }
  if(A<=1e-9)return null;
  return {A,cx:mx/A,cy:my/A};
}
function rolyHalfW(xL,xR,arcCx){return Math.max(Math.abs(xL-arcCx),Math.abs(xR-arcCx));}
function rolyRmin(xL,xR,arcCx){ // 几何下限 — 小于此值时圆弧盖不住底宽，端部切线转为垂直，产生倒扣
  return rolyHalfW(xL,xR,arcCx)*1.02;
}
function rolyFilletR(xL,xR,arcCx,cornerR,room){ // 圆弧端点 ↔ 侧壁转角 的倒圆半径（受几何极限约束）
  // 圆角半径即底部凹陷深度的下限（深度 ≥ r）。纵向余量不足时必须同步减小。
  const w=rolyHalfW(xL,xR,arcCx);
  return Math.max(0,Math.min(cornerR||0,(xR-xL)*0.25,w*0.5,(room||Infinity)*0.55));
}
function rolyDepth(xL,xR,arcCx,R,r){ // 侧壁处底部凹陷的深度。r=0 时等于通常的矢高(sagitta)
  const w=rolyHalfW(xL,xR,arcCx),a=R-r,b=w-r;
  return R-Math.sqrt(Math.max(0,a*a-b*b));
}
function rolyTiltDeg(xL,xR,arcCx,R,r){ // 接地点脱离圆弧前的最大倾角（超过则压在圆角上翻倒）
  const w=rolyHalfW(xL,xR,arcCx);
  return Math.asin(Math.max(0,Math.min(1,(w-r)/Math.max(1e-6,R-r))))*180/Math.PI;
}
function rolyRfloor(xL,xR,arcCx,sagMax,r){ // 在 sagMax 深度以内盖住底宽所需的最小半径
  // 半径越小，圆弧越接近半圆、底部凹陷越深 → 想浅盖就得加大半径。
  // 有圆角时侧壁侧凹陷更深，故深度用公式计算、只对半径二分搜索（深度随 R 单调递减）。
  const w=rolyHalfW(xL,xR,arcCx),s=Math.max(0.5,sagMax);
  let lo=Math.max(w*1.02,r+1),hi=Math.max(lo*2,w*200+s);
  if(rolyDepth(xL,xR,arcCx,lo,r)<=s)return Math.max(lo,rolyRmin(xL,xR,arcCx));
  for(let i=0;i<60;i++){const m=(lo+hi)/2;if(rolyDepth(xL,xR,arcCx,m,r)>s)lo=m;else hi=m;}
  return Math.max(hi,rolyRmin(xL,xR,arcCx));
}
function spliceArcBottom(loopClosed,xL,xR,yThresh,R,arcCx,cornerR){ // 把底部直线换成圆弧（最低点相切于 arcCx，两端为圆角）
  const closed=loopClosed.length>1&&loopClosed[0][0]===loopClosed[loopClosed.length-1][0]&&loopClosed[0][1]===loopClosed[loopClosed.length-1][1];
  const loop=closed?loopClosed.slice(0,-1):loopClosed.slice();
  const n=loop.length;
  if(n<4)return loopClosed;
  const inTab=loop.map(p=>p[1]>yThresh);
  let start=-1,end=-1;
  for(let i=0;i<n;i++){
    if(inTab[i]&&!inTab[(i-1+n)%n])start=i;
    if(inTab[i]&&!inTab[(i+1)%n])end=i;
  }
  if(start<0||end<0)return loopClosed; // 找不到底部突起部 → 原样返回（内部孔洞环走这里）
  let bottomY=-1e9;
  for(let i=start;;i=(i+1)%n){bottomY=Math.max(bottomY,loop[i][1]);if(i===end)break;}
  const before=loop[(start-1+n)%n],after=loop[(end+1)%n];
  const fromRight=Math.abs(before[0]-xR)<Math.abs(before[0]-xL); // 判断走向（原因同 spliceSharpTab）
  const x1=fromRight?xR:xL, x2=fromRight?xL:xR;
  const Rr=Math.max(R,rolyRmin(xL,xR,arcCx),1);
  const cy=bottomY-Rr;
  const r=Math.min(rolyFilletR(xL,xR,arcCx,cornerR),Rr*0.4);
  const arcPts=(px_,py_,rad,a0,a1)=>{ // 按标准角（0=+x，y 向下）采样圆弧
    const N=Math.max(4,Math.min(96,Math.round(Math.abs(a1-a0)*180/Math.PI*1.5)));
    const o=[];
    for(let k=0;k<=N;k++){const a=a0+(a1-a0)*k/N;o.push([px_+rad*Math.cos(a),py_+rad*Math.sin(a)]);}
    return o;
  };
  // 与侧壁(垂直)和大圆弧同时相切的小圆 → 转角不尖。sgn 为图形内部方向。
  const side=(xw,sgn)=>{
    const fcx=xw+sgn*r, rad=Rr-r, dx=fcx-arcCx, s2=rad*rad-dx*dx;
    if(r<=0.5||s2<=0){
      const yy=cy+Math.sqrt(Math.max(0,Rr*Rr-(xw-arcCx)*(xw-arcCx)));
      return {wall:[xw,yy],fil:[],aBig:Math.atan2(yy-cy,xw-arcCx)};
    }
    const fcy=cy+Math.sqrt(s2);
    const L=Math.hypot(dx,fcy-cy);
    const aBig=Math.atan2((fcy-cy)/L,dx/L);              // 两圆圆心连线方向 = 切点方向
    return {wall:[xw,fcy],fil:arcPts(fcx,fcy,r,Math.atan2(0,xw-fcx),aBig),aBig};
  };
  const sL=side(xL,1), sR=side(xR,-1);
  let path=sL.fil.length?sL.fil.slice():[sL.wall];
  // 以最低点(角 π/2)为界分两段采样 — 使接地点正好落在 arcCx 正下方
  const aBot=Math.PI/2;
  if((sL.aBig-aBot)*(sR.aBig-aBot)<0){
    path=path.concat(arcPts(arcCx,cy,Rr,sL.aBig,aBot).slice(1));
    path=path.concat(arcPts(arcCx,cy,Rr,aBot,sR.aBig).slice(1));
  }else path=path.concat(arcPts(arcCx,cy,Rr,sL.aBig,sR.aBig).slice(1));
  const rf=sR.fil.slice().reverse();
  path=path.concat(rf.length?rf.slice(1):[sR.wall]);
  if(fromRight)path.reverse();
  const repl=[[x1,before[1]]].concat(path,[[x2,after[1]]]);
  const out=[];
  let i=(end+1)%n;
  while(i!==start){out.push(loop[i]);i=(i+1)%n;}
  const finalLoop=out.concat(repl);
  finalLoop.push(finalLoop[0]);
  return finalLoop;
}
function rolyMarginTarget(){ // 摇摆强度 1~10 → 稳定余量 45%~12%（余量越小摆幅越大、越慢）
  const sway=Math.max(1,Math.min(10,+$('rolySway').value||5));
  return 0.45-(sway-1)*(0.33/9);
}
function planRoly(ls,k,off){ // 单人物的各环 → 确定底部圆弧半径·重心
  const xL=k.kf.minX-off, xR=k.kf.maxX+off;
  let bottomY=-1e9;
  for(const l of ls)for(const p of l)if(p[1]>bottomY)bottomY=p[1];
  // 圆弧可侵入的纵向余量 = 平坦带 + 留白。其上方是角色轮廓，不能动。
  const wallRoom=Math.max(px(1),bottomY-k.kf.yFlat);
  const sagMax=wallRoom*0.72;
  // 替换区间的上界必须高于圆弧实际侵入的深度。
  // 过低时侧壁会伸出区间之上，路径回折（自交）。
  const threshFor=d=>bottomY-Math.min(wallRoom*0.92,d+Math.max(px(1.2),wallRoom*0.08));
  let yThresh=threshFor(wallRoom*0.45);
  const flat=ls.map(l=>spliceSharpTab(l,xL,xR,yThresh,0));
  let cen=loopsCentroid(flat);
  if(!cen)return null;
  const manual=$('rolyManual').checked;
  const mT=rolyMarginTarget();
  const inset=(xR-xL)*0.15;
  const bandH=Math.max(1,k.comp.maxY-k.kf.yFlat);
  const cornerR=px(+$('korottoRad').value||0);
  let R=0,arcCx=cen.cx,cur=flat,rFloor=0,byWidth=false,fil=0;
  // 削成圆弧会去掉下角料、重心上移 → 迭代 3 次收敛（实测 2 次已稳定）
  for(let it=0;it<3;it++){
    const h=bottomY-cen.cy;
    arcCx=Math.max(xL+inset,Math.min(xR-inset,cen.cx));
    fil=rolyFilletR(xL,xR,arcCx,cornerR,sagMax);
    const rStable=h/Math.max(0.05,1-mT);             // 由自动回正条件得出的下限
    const rDepth=rolyRfloor(xL,xR,arcCx,sagMax,fil); // 浅盖底宽所需的下限
    const rHard=rolyRfloor(xL,xR,arcCx,wallRoom*0.9,fil); // 几何极限 — 再小底部会被整体削掉
    rFloor=Math.max(rStable,rDepth);
    byWidth=rDepth>rStable;                          // 底部较宽，此时宽度而非摇摆强度决定半径
    R=manual?Math.max(px(+$('rolyR').value||52),rolyRmin(xL,xR,arcCx),rHard):rFloor;
    yThresh=threshFor(rolyDepth(xL,xR,arcCx,R,fil));
    cur=ls.map(l=>spliceArcBottom(l,xL,xR,yThresh,R,arcCx,fil)); // 传回已被约束过的值
    const c2=loopsCentroid(cur);
    if(!c2)break;
    cen=c2;
  }
  fil=Math.min(fil,R*0.4);
  const h=bottomY-cen.cy;
  const margin=(R-h)/R;                                   // 自动回正条件：重心须低于圆弧中心 (h<R)
  const tilt=rolyTiltDeg(xL,xR,arcCx,R,fil);
  const sag=rolyDepth(xL,xR,arcCx,R,fil);                 // 侧壁处底部凹陷的深度
  return {loops:cur,R,h,margin,tilt,sag,fil,bandH,sagMax,wallRoom,yThresh,rFloor,byWidth,arcCx,bottomY,xL,xR,cx:cen.cx,cy:cen.cy,
    lean:Math.abs(cen.cx-arcCx),
    ok:margin>0.02, sagOK:sag<=sagMax*1.05, tiltOK:tilt>=8};
}
