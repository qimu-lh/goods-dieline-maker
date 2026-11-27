// ===== Schneider 曲线拟合（Graphics Gems FitCurves）— 真正的最小锚点 =====
const V={sub:(a,b)=>[a[0]-b[0],a[1]-b[1]],add:(a,b)=>[a[0]+b[0],a[1]+b[1]],scale:(a,k)=>[a[0]*k,a[1]*k],
  dot:(a,b)=>a[0]*b[0]+a[1]*b[1],len:a=>Math.hypot(a[0],a[1]),
  norm:a=>{const l=Math.hypot(a[0],a[1])||1e-9;return [a[0]/l,a[1]/l];}};
function bezierPoint(b,t){ // b=[p0,c1,c2,p3]
  const u=1-t;
  return [u*u*u*b[0][0]+3*u*u*t*b[1][0]+3*u*t*t*b[2][0]+t*t*t*b[3][0],
          u*u*u*b[0][1]+3*u*u*t*b[1][1]+3*u*t*t*b[2][1]+t*t*t*b[3][1]];
}
function chordParams(pts,first,last){
  const u=[0];
  for(let i=first+1;i<=last;i++)u.push(u[u.length-1]+V.len(V.sub(pts[i],pts[i-1])));
  const total=u[u.length-1]||1e-9;
  return u.map(v=>v/total);
}
function generateBezier(pts,first,last,uPrime,tHat1,tHat2){
  const n=last-first+1;
  const A=[];
  for(let i=0;i<n;i++){
    const u=uPrime[i],b1=3*u*(1-u)*(1-u),b2=3*u*u*(1-u);
    A.push([V.scale(tHat1,b1),V.scale(tHat2,b2)]);
  }
  let C00=0,C01=0,C11=0,X0=0,X1=0;
  const p0=pts[first],p3=pts[last];
  for(let i=0;i<n;i++){
    C00+=V.dot(A[i][0],A[i][0]);C01+=V.dot(A[i][0],A[i][1]);C11+=V.dot(A[i][1],A[i][1]);
    const u=uPrime[i],u1=1-u;
    const base=[p0[0]*(u1*u1*u1+3*u*u1*u1)+p3[0]*(3*u*u*u1+u*u*u),
                p0[1]*(u1*u1*u1+3*u*u1*u1)+p3[1]*(3*u*u*u1+u*u*u)];
    const tmp=V.sub(pts[first+i],base);
    X0+=V.dot(A[i][0],tmp);X1+=V.dot(A[i][1],tmp);
  }
  const detC0C1=C00*C11-C01*C01;
  const detC0X=C00*X1-C01*X0, detXC1=X0*C11-X1*C01;
  let a1=detC0C1===0?0:detXC1/detC0C1, a2=detC0C1===0?0:detC0X/detC0C1;
  const segLen=V.len(V.sub(p3,p0)),eps=1e-6*segLen;
  if(!isFinite(a1)||!isFinite(a2)||a1<eps||a2<eps){a1=a2=segLen/3;} // 退化时的启发式处理
  const maxA=segLen*1.2; // 防止噪声区间最小二乘的 alpha 爆掉 — 阻断手柄越出区间而打结
  if(a1>maxA)a1=maxA;
  if(a2>maxA)a2=maxA;
  return [p0,V.add(p0,V.scale(tHat1,a1)),V.add(p3,V.scale(tHat2,a2)),p3];
}
function maxErrorOf(pts,first,last,bez,u){
  let maxD=0,split=Math.floor((last-first+1)/2)+first;
  for(let i=first+1;i<last;i++){
    const p=bezierPoint(bez,u[i-first]);
    const d=(p[0]-pts[i][0])**2+(p[1]-pts[i][1])**2;
    if(d>maxD){maxD=d;split=i;}
  }
  return {err:Math.sqrt(maxD),split};
}
function reparam(pts,first,last,u,bez){ // Newton-Raphson 单步
  const out=[];
  for(let i=first;i<=last;i++){
    const t=u[i-first],p=pts[i];
    const q=bezierPoint(bez,t);
    const d1=[3*((bez[1][0]-bez[0][0])*(1-t)*(1-t)+2*(bez[2][0]-bez[1][0])*(1-t)*t+(bez[3][0]-bez[2][0])*t*t),
              3*((bez[1][1]-bez[0][1])*(1-t)*(1-t)+2*(bez[2][1]-bez[1][1])*(1-t)*t+(bez[3][1]-bez[2][1])*t*t)];
    const num=(q[0]-p[0])*d1[0]+(q[1]-p[1])*d1[1];
    const den=d1[0]*d1[0]+d1[1]*d1[1];
    out.push(den===0?t:Math.max(0,Math.min(1,t-num/den)));
  }
  return out;
}
function fitCubicRec(pts,first,last,tHat1,tHat2,tol,out,depth){
  if(last-first===1){ // 两点 → 直线
    const p0=pts[first],p3=pts[last],d=V.len(V.sub(p3,p0))/3;
    const t=V.norm(V.sub(p3,p0));
    out.push([p0,V.add(p0,V.scale(t,d)),V.sub(p3,V.scale(t,d)),p3]);return;
  }
  let u=chordParams(pts,first,last);
  let bez=generateBezier(pts,first,last,u,tHat1,tHat2);
  let {err,split}=maxErrorOf(pts,first,last,bez,u);
  if(err<tol){out.push(bez);return;}
  if(err<tol*4&&depth<4){ // 尝试重新参数化
    for(let k=0;k<4;k++){
      u=reparam(pts,first,last,u,bez);
      bez=generateBezier(pts,first,last,u,tHat1,tHat2);
      const r=maxErrorOf(pts,first,last,bez,u);err=r.err;split=r.split;
      if(err<tol){out.push(bez);return;}
    }
  }
  if(depth>28){out.push(bez);return;} // 保险措施
  const tC=V.norm(V.sub(pts[split-1],pts[split+1])); // 以分割点为中心的切线
  fitCubicRec(pts,first,split,tHat1,tC,tol,out,depth+1);
  fitCubicRec(pts,split,last,V.scale(tC,-1),tHat2,tol,out,depth+1);
}
function fitChain(pts,tol,t1,t2){ // 开链拟合 → 段列表
  const out=[];
  const tHat1=t1||V.norm(V.sub(pts[1],pts[0]));
  const tHat2=t2||V.norm(V.sub(pts[pts.length-2],pts[pts.length-1]));
  fitCubicRec(pts,0,pts.length-1,tHat1,tHat2,tol,out,0);
  return out;
}
function toBezierKnots(rawPts,denseRef){ // 角点检测 → 逐链 Schneider 拟合 → knot（真正的最小锚点，denseRef = 保真度基准用稠密环）
  const n=rawPts.length;
  if(n<3)return rawPts.map(q=>({linked:false,points:[q[0],q[1],q[0],q[1],q[0],q[1]]}));
  let smLv=3;try{smLv=+$('smooth').value||0;}catch(e){}
  // 保证所见即文件：倒圆较低（细节模式）时把误差收紧一半，按屏幕所见保存
  // 容差以 mm 为单位固定 — 成品变大（=dpi 变低）时实物偏差也保持一致
  const tolMm=S.anchorMin?0.21:(smLv<=2?0.038:0.064); // 等效于 300dpi 下的 2.5 / 0.45 / 0.75px
  const tol=Math.max(0.35,px(tolMm)); // 下限 0.35px — 防止超高分辨率下锚点数暴涨
  // 角点检测（45°+）— 用 ±2.5px 弧窗内的切线判断（忽略留白 0 时细微锯齿的角度噪声）
  const arcPt=(idx,dir)=>{ // 从 idx 沿 dir 方向弧长 2.5px 处
    let acc=0,i2=idx;
    for(let g=0;g<n;g++){
      const nx=(i2+dir+n)%n;
      acc+=Math.hypot(rawPts[nx][0]-rawPts[i2][0],rawPts[nx][1]-rawPts[i2][1]);
      i2=nx;
      if(acc>=2.5||i2===idx)break;
    }
    return rawPts[i2];
  };
  const corners=[];
  for(let i=0;i<n;i++){
    const pb=arcPt(i,-1),p1=rawPts[i],pf=arcPt(i,1);
    const a1=Math.atan2(p1[1]-pb[1],p1[0]-pb[0]),a2=Math.atan2(pf[1]-p1[1],pf[0]-p1[0]);
    let da=Math.abs(a2-a1);if(da>Math.PI)da=2*Math.PI-da;
    if(da>Math.PI/4)corners.push(i);
  }
  // 相邻角点簇只保留角度最大点一个 — 聚类依据是弧距(px)。真正的角点（彼此远离）各自保留
  if(corners.length>1){
    const cum=new Float64Array(n+1); // 累计弧长
    for(let i2=0;i2<n;i2++){
      const a2=rawPts[i2],b2=rawPts[(i2+1)%n];
      cum[i2+1]=cum[i2]+Math.hypot(b2[0]-a2[0],b2[1]-a2[1]);
    }
    const total=cum[n];
    const turnAt=i2=>{
      const pb=arcPt(i2,-1),p1=rawPts[i2],pf=arcPt(i2,1);
      const a1=Math.atan2(p1[1]-pb[1],p1[0]-pb[0]),a2=Math.atan2(pf[1]-p1[1],pf[0]-p1[0]);
      let da=Math.abs(a2-a1);if(da>Math.PI)da=2*Math.PI-da;return da;
    };
    const keep=[];
    let run=[corners[0]];
    for(let c=1;c<=corners.length;c++){
      const cur=corners[c%corners.length];
      const prev=run[run.length-1];
      const gapPx=c<corners.length?(cum[cur]-cum[prev]+total)%total:1e9;
      if(gapPx<=3)run.push(cur);
      else{
        let best=run[0],bv=-1;
        for(const r2 of run){const v=turnAt(r2);if(v>bv){bv=v;best=r2;}}
        keep.push(best);
        run=[cur];
      }
    }
    // 首簇与末簇首尾相接则合并
    if(keep.length>1){
      const gapWrap=(cum[keep[0]]-cum[keep[keep.length-1]]+total)%total;
      if(gapWrap<=3){
        const a3=keep[0],b3=keep.pop();
        keep[0]=turnAt(a3)>=turnAt(b3)?a3:b3;
      }
    }
    corners.length=0;corners.push(...[...new Set(keep)].sort((a2,b2)=>a2-b2));
  }
  // 分割点：角点；没有则人为二分（平滑接缝）
  let cuts=corners.length?corners:[0,Math.floor(n/2)];
  if(cuts.length===1)cuts=[cuts[0],(cuts[0]+Math.floor(n/2))%n];
  cuts=[...new Set(cuts)].sort((a,b)=>a-b);
  const isCorner=new Set(corners);
  const segsAll=[]; // {bez, startIdx（原点索引）}
  for(let c=0;c<cuts.length;c++){
    const a=cuts[c],b=cuts[(c+1)%cuts.length];
    const chain=[];
    let i=a;
    while(true){chain.push(rawPts[i]);if(i===b)break;i=(i+1)%n;}
    if(chain.length<2)continue;
    // 直线链（板·插舌·插槽的直边）：不用曲线拟合，改为直线段 — 避免两点链上切线估计失真导致手柄乱跳
    {const p0=chain[0],p3=chain[chain.length-1];const L=Math.hypot(p3[0]-p0[0],p3[1]-p0[1]);
      let straight=L>0;
      if(straight&&chain.length>2){const nx=(p3[1]-p0[1])/L,ny=-(p3[0]-p0[0])/L;for(let q=1;q<chain.length-1;q++){if(Math.abs((chain[q][0]-p0[0])*nx+(chain[q][1]-p0[1])*ny)>tol){straight=false;break;}}}
      const lin=(a0,a3)=>[a0,[a0[0]+(a3[0]-a0[0])/3,a0[1]+(a3[1]-a0[1])/3],[a0[0]+(a3[0]-a0[0])*2/3,a0[1]+(a3[1]-a0[1])*2/3],a3];
      if(straight){segsAll.push(lin(p0,p3));continue;}
      // 多边形链（板·插舌·插槽：直边被 RDP 压缩成两点、每个顶点大幅转折）：曲线拟合的切线估计会失真，故逐边用直线。
      // 圆·曲线（各顶点均匀微转）仍用曲线拟合 — 判据：点较稀疏（平均 6px+）且所有内侧顶点都'近似直线(<4°)'或'真正转折(>=25°)'
      let arc=0;for(let q=1;q<chain.length;q++)arc+=Math.hypot(chain[q][0]-chain[q-1][0],chain[q][1]-chain[q-1][1]);
      if(arc/(chain.length-1)>6){
        let poly=true;
        for(let q=1;q<chain.length-1&&poly;q++){const a=chain[q-1],b=chain[q],c2=chain[q+1];
          const a1=Math.atan2(b[1]-a[1],b[0]-a[0]),a2=Math.atan2(c2[1]-b[1],c2[0]-b[0]);let da=Math.abs(a2-a1);if(da>Math.PI)da=2*Math.PI-da;
          if(da>=4*Math.PI/180&&da<25*Math.PI/180)poly=false;}
        if(poly){for(let q=1;q<chain.length;q++)segsAll.push(lin(chain[q-1],chain[q]));continue;}}}
    // 接缝切线：角点处用链方向，平滑处用邻域中心差分
    const tanAt=(idx,into)=>{ // into=true：进入链的方向
      if(isCorner.has(idx))return null; // 使用 fitChain 默认值（链末端方向）
      const pPrev=rawPts[(idx-1+n)%n],pNext=rawPts[(idx+1)%n];
      const t=V.norm(V.sub(pNext,pPrev));
      return into?t:V.scale(t,-1);
    };
    const segs=fitChain(chain,tol,tanAt(a,true),tanAt(b,false));
    for(const sg of segs)segsAll.push(sg);
  }
  // 段 → knot（在接缝锚点上合并 in/out）
  const m=segsAll.length,knots=[];
  if(!m)return rawPts.map(q=>({linked:false,points:[q[0],q[1],q[0],q[1],q[0],q[1]]}));
  for(let i=0;i<m;i++){
    const prev=segsAll[(i-1+m)%m],cur=segsAll[i];
    const anchor=cur[0];
    const inn=prev[2],out2=cur[1];
    // linked：in-out 相对锚点方向相反则视为平滑
    const v1=V.norm(V.sub(anchor,inn)),v2=V.norm(V.sub(out2,anchor));
    const linked=V.dot(v1,v2)>0.7;
    knots.push({linked,points:[inn[0],inn[1],anchor[0],anchor[1],out2[0],out2[1]]});
  }
  return fixCurls(knots,denseRef);
}
function segmentSamples(a,b,N){ // 采样三次段
  const P=a.points,Q=b.points,out=[];
  for(let k=0;k<=N;k++){
    const t=k/N,u=1-t;
    out.push([u*u*u*P[2]+3*u*u*t*P[4]+3*u*t*t*Q[0]+t*t*t*Q[2],
              u*u*u*P[3]+3*u*u*t*P[5]+3*u*t*t*Q[1]+t*t*t*Q[3]]);
  }
  return out;
}
function segmentHasLoop(a,b){ // 段内部自交（卷曲）检查
  const pts=segmentSamples(a,b,14);
  const inter=(p,p2,q,q2)=>{
    const d1x=p2[0]-p[0],d1y=p2[1]-p[1],d2x=q2[0]-q[0],d2y=q2[1]-q[1];
    const den=d1x*d2y-d1y*d2x;if(Math.abs(den)<1e-12)return false;
    const t=((q[0]-p[0])*d2y-(q[1]-p[1])*d2x)/den;
    const u=((q[0]-p[0])*d1y-(q[1]-p[1])*d1x)/den;
    return t>0.001&&t<0.999&&u>0.001&&u<0.999;
  };
  for(let i=0;i<pts.length-1;i++)for(let j2=i+2;j2<pts.length-1;j2++)
    if(inter(pts[i],pts[i+1],pts[j2],pts[j2+1]))return true;
  return false;
}
function fixCurls(knots,denseRef){ // 从拟合结果中去除卷曲（环）与过冲 — 手柄衰减 → 降级为角点/直线
  const m=knots.length;
  // 1) 接缝急反转：in/out 手柄夹角达 90°+ 则降级为角点（卷曲的种子）
  for(let i=0;i<m;i++){
    const P=knots[i].points;
    const vinx=P[2]-P[0],viny=P[3]-P[1],voutx=P[4]-P[2],vouty=P[5]-P[3];
    const li=Math.hypot(vinx,viny),lo=Math.hypot(voutx,vouty);
    if(li<0.3&&lo<0.3)continue;
    const dot=(vinx*voutx+viny*vouty)/((li||1e-9)*(lo||1e-9));
    if(dot<0.1){knots[i]={linked:false,points:[P[2],P[3],P[2],P[3],P[2],P[3]]};}
  }
  // 1.5) cusp 候选精检：对 in/out 手柄转折暧昧的锚点周围做超细环检测 → 降级为角点
  //     （专打常规采样间隙与锚点极近处隐藏的细微打结 — 最小化模式的稀疏锚点易出现）
  {
    const interX=(p,p2,q,q2)=>{
      const d1x=p2[0]-p[0],d1y=p2[1]-p[1],d2x=q2[0]-q[0],d2y=q2[1]-q[1];
      const den=d1x*d2y-d1y*d2x;if(Math.abs(den)<1e-12)return false;
      const t=((q[0]-p[0])*d2y-(q[1]-p[1])*d2x)/den;
      const u=((q[0]-p[0])*d1y-(q[1]-p[1])*d1x)/den;
      return t>0.0001&&t<0.9999&&u>0.0001&&u<0.9999;
    };
    for(let i=0;i<m;i++){
      const P=knots[i].points;
      const vinx=P[2]-P[0],viny=P[3]-P[1],voutx=P[4]-P[2],vouty=P[5]-P[3];
      const l1=Math.hypot(vinx,viny),l2=Math.hypot(voutx,vouty);
      if(l1<0.3||l2<0.3)continue;
      const dot=(vinx*voutx+viny*vouty)/(l1*l2);
      if(dot>=0.55)continue;
      const s1=segmentSamples(knots[(i-1+m)%m],knots[i],32);
      const s2=segmentSamples(knots[i],knots[(i+1)%m],32);
      let cross=false;
      for(let x=0;x<s1.length-1&&!cross;x++)for(let y2=0;y2<s2.length-1;y2++){
        if(x===s1.length-2&&y2===0)continue; // 只排除直接接触共享锚点的线段对
        if(interX(s1[x],s1[x+1],s2[y2],s2[y2+1])){cross=true;break;}
      }
      if(cross)knots[i]={linked:false,points:[P[2],P[3],P[2],P[3],P[2],P[3]]};
    }
  }
  // 0) 保真度（管道）检查：曲线远离原始折线（过冲）时进行校正
  //    — 误差检查只发生在数据点位置，锚点稀疏区间的'中间'曲线可能大幅偏离
  const damp=(a,b,f)=>{const P=a.points,Q=b.points;
    P[4]=P[2]+(P[4]-P[2])*f;P[5]=P[3]+(P[5]-P[3])*f;
    Q[0]=Q[2]+(Q[0]-Q[2])*f;Q[1]=Q[3]+(Q[1]-Q[3])*f;};
  const straighten=(a,b)=>{const P=a.points,Q=b.points;
    P[4]=P[2]+(Q[2]-P[2])/3;P[5]=P[3]+(Q[3]-P[3])/3;
    Q[0]=Q[2]-(Q[2]-P[2])/3;Q[1]=Q[3]-(Q[3]-P[3])/3;
    a.linked=false;b.linked=false;};
  if(denseRef&&denseRef.length>8){
    const cell=6,grid=new Map();
    const dpts=(denseRef.length>2&&denseRef[0][0]===denseRef[denseRef.length-1][0]&&denseRef[0][1]===denseRef[denseRef.length-1][1])?denseRef.slice(0,-1):denseRef;
    const N2=dpts.length;
    dpts.forEach((q,qi)=>{
      const k=Math.floor(q[0]/cell)+'_'+Math.floor(q[1]/cell);
      if(!grid.has(k))grid.set(k,[]);
      grid.get(k).push({x:q[0],y:q[1],i:qi});
    });
    const segDist=(x,y,i0)=>{ // 点到 dpts[i0]~dpts[i0+1] 线段的距离
      const a2=dpts[i0],b2=dpts[(i0+1)%N2];
      const dx=b2[0]-a2[0],dy=b2[1]-a2[1],L2=dx*dx+dy*dy||1e-9;
      let tt=((x-a2[0])*dx+(y-a2[1])*dy)/L2;tt=Math.max(0,Math.min(1,tt));
      return Math.hypot(x-(a2[0]+dx*tt),y-(a2[1]+dy*tt));
    };
    const distToRef=(x,y)=>{ // 到最近点前后'线段'的距离。窗口逐步扩大 — 大幅偏离时也能取得参考点（校正阶梯的前提）
      let md=1e18,ref=null;
      const cx=Math.floor(x/cell),cy=Math.floor(y/cell);
      for(let rad=1;rad<=10&&!ref;rad++){
        for(let dx2=-rad;dx2<=rad;dx2++)for(let dy2=-rad;dy2<=rad;dy2++){
          if(Math.max(Math.abs(dx2),Math.abs(dy2))!==rad&&rad>1)continue; // 外侧若干圈一并检查
          const arr=grid.get((cx+dx2)+'_'+(cy+dy2));
          if(!arr)continue;
          for(const q of arr){const d=(x-q.x)**2+(y-q.y)**2;if(d<md){md=d;ref=q;}}
        }
        if(ref&&rad>=2)break; // 找到后再多看一圈即结束（避免边界误差）
      }
      if(!ref)return {d:99,ref:null};
      const d=Math.min(segDist(x,y,ref.i),segDist(x,y,(ref.i-1+N2)%N2));
      return {d,ref};
    };
    const refTan=i0=>{ // 原始环的局部切线
      const a2=dpts[(i0-2+N2)%N2],b2=dpts[(i0+2)%N2];
      const l2=Math.hypot(b2[0]-a2[0],b2[1]-a2[1])||1e-9;
      return [(b2[0]-a2[0])/l2,(b2[1]-a2[1])/l2];
    };
    let smLv2=3;try{smLv2=+$('smooth').value||0;}catch(e){}
    const tubeBase=Math.max(1.1,(S.anchorMin?2.5:(smLv2<=2?0.45:0.75))*2.5); // 允许的管道半径 — 细节模式（倒圆≤2）时更窄
    const zones=(typeof S!=='undefined'&&S._fitProtect)?S._fitProtect:[]; // 配件（耳朵·打孔）周围即使最小化也用窄管道 — 避免挂环壁被压变形
    let i=0,guard=0;
    // 在"进入时刻"固定守卫上限 — 修复循环内 splice 使 knots 变大、上限随之变大导致无法终止的问题
    const guardMax=knots.length*3+60, maxKnots=knots.length*3+120;
    while(i<knots.length&&guard++<guardMax&&knots.length<maxKnots){
      const a=knots[i],b=knots[(i+1)%knots.length];
      const smp=segmentSamples(a,b,10);
      let worst=0,wref=null;
      for(const q of smp){const r2=distToRef(q[0],q[1]);if(r2.d>worst){worst=r2.d;wref=r2.ref;}}
      let tube=tubeBase;
      if(zones.length){
        const mx=(a.points[2]+b.points[2])/2,my=(a.points[3]+b.points[3])/2;
        for(const z of zones){
          if(Math.hypot(mx-z.x,my-z.y)<=z.r+8){tube=Math.min(tube,1.8);break;}
        }
      }
      if(worst<=tube){i++;continue;}
      if((a._split||0)<3&&wref){ // ① 平滑校正：在最差点对应的原始点上插入锚点（保持切线 → 保留曲率，每段最多 3 次）
        const t2=refTan(wref.i);
        const P=a.points,Q=b.points;
        const cl=Math.hypot(wref.x-P[2],wref.y-P[3]),cr=Math.hypot(Q[2]-wref.x,Q[3]-wref.y);
        const h=Math.max(1,Math.min(cl,cr)/3);
        P[4]=P[2]+(P[4]-P[2])*0.6;P[5]=P[3]+(P[5]-P[3])*0.6; // 缓解过度外扩的手柄
        Q[0]=Q[2]+(Q[0]-Q[2])*0.6;Q[1]=Q[3]+(Q[1]-Q[3])*0.6;
        a._split=(a._split||0)+1;
        knots.splice(i+1,0,{linked:true,points:[wref.x-t2[0]*h,wref.y-t2[1]*h,wref.x,wref.y,wref.x+t2[0]*h,wref.y+t2[1]*h]});
        continue; // 对同一 i（前半段）重新检查
      }
      if(!a._d1){damp(a,b,0.5);a._d1=true;continue;} // ② 衰减
      if(!a._d2){damp(a,b,0.5);a._d2=true;continue;}
      straighten(a,b);i++; // ③ 最后手段：直线
    }
  }
  for(let i=0;i<m;i++){
    const a=knots[i],b=knots[(i+1)%m];
    for(let at=0;at<3&&segmentHasLoop(a,b);at++){
      if(at<2)damp(a,b,0.5);else straighten(a,b);
    }
  }
  // 3) 段与段相交（卷曲越过相邻曲线）：相关两侧衰减 → 直线化
  const inter2=(p,p2,q,q2)=>{
    const d1x=p2[0]-p[0],d1y=p2[1]-p[1],d2x=q2[0]-q[0],d2y=q2[1]-q[1];
    const den=d1x*d2y-d1y*d2x;if(Math.abs(den)<1e-12)return false;
    const t=((q[0]-p[0])*d2y-(q[1]-p[1])*d2x)/den;
    const u=((q[0]-p[0])*d1y-(q[1]-p[1])*d1x)/den;
    return t>0.02&&t<0.98&&u>0.02&&u<0.98;
  };
  for(let round=0;round<3;round++){
    const boxes=[];
    for(let i=0;i<m;i++){
      const smp=segmentSamples(knots[i],knots[(i+1)%m],10);
      let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
      for(const q of smp){if(q[0]<x0)x0=q[0];if(q[0]>x1)x1=q[0];if(q[1]<y0)y0=q[1];if(q[1]>y1)y1=q[1];}
      boxes.push({smp,x0,y0,x1,y1});
    }
    let found=false;
    for(let a2=0;a2<m;a2++)for(let b2=a2+1;b2<m;b2++){
      const adjF=(b2===a2+1),adjW=(a2===0&&b2===m-1); // 相邻对：排除共享锚点附近的采样后检查（检测窄沟处的夹挤卷曲）
      const A=boxes[a2],B=boxes[b2];
      if(A.x1<B.x0||B.x1<A.x0||A.y1<B.y0||B.y1<A.y0)continue;
      let cross=false;
      const nA=A.smp.length-1,nB=B.smp.length-1;
      for(let i2=0;i2<nA&&!cross;i2++){
        for(let j2=0;j2<nB;j2++){
          // 相邻对只排除与共享锚点'直接接触'的微段对 — 锚点紧邻处的夹挤卷曲也能抓到
          if(adjF&&i2===nA-1&&j2===0)continue;
          if(adjW&&i2===0&&j2===nB-1)continue;
          if(inter2(A.smp[i2],A.smp[i2+1],B.smp[j2],B.smp[j2+1])){cross=true;break;}
        }
      }
      if(cross){
        found=true;
        if(round<2){damp(knots[a2],knots[(a2+1)%m],0.4);damp(knots[b2],knots[(b2+1)%m],0.4);}
        else{straighten(knots[a2],knots[(a2+1)%m]);straighten(knots[b2],knots[(b2+1)%m]);}
      }
    }
    if(!found)break;
  }
  return knots;
}
function loopToBezierPath(l){ // 由曲线 knot 构成的 PSD 路径
  return {open:false,operation:'combine',fillRule:'even-odd',knots:toBezierKnots(loopForPath(l),l)};
}
function circleToBezierPath(cx,cy,r){ // 4-knot 三次贝塞尔圆
  const c=r*0.5522847498;
  const k=(ax,ay,ix,iy,ox,oy)=>({linked:true,points:[ix,iy,ax,ay,ox,oy]});
  return {open:false,operation:'combine',fillRule:'even-odd',knots:[
    k(cx,cy-r, cx-c,cy-r, cx+c,cy-r),
    k(cx+r,cy, cx+r,cy-c, cx+r,cy+c),
    k(cx,cy+r, cx+c,cy+r, cx-c,cy+r),
    k(cx-r,cy, cx-r,cy+c, cx-r,cy-c),
  ]};
}
function offsetMask(m,W,H,dpx){ // 蒙版扩张(+) / 收缩(−)
  if(Math.abs(dpx)<0.5)return m;
  const o=new Uint8Array(W*H);
  if(dpx>0){
    const D=edt2d(m,W,H);
    for(let i=0;i<W*H;i++)o[i]=D[i]<=dpx?1:0;
  }else{
    const inv=new Uint8Array(W*H);
    for(let i=0;i<W*H;i++)inv[i]=m[i]?0:1;
    const D=edt2d(inv,W,H);
    for(let i=0;i<W*H;i++)o[i]=(m[i]&&D[i]>-dpx)?1:0;
  }
  return o;
}
function keepCustomColors(){ // 贴纸·贴纸页画板 = 保留上传的颜色 / 亚克力类白墨 = 表示白色油墨，统一为图层色
  return !!S.customWhite&&(S.type==='sticker'||S.type==='sheet');
}
function isStickerType(){return S.type==='sticker'||S.type==='sheet';}
function fullCutRect(){ // 贴纸：画板外框全切（文档坐标）。亚克力没有
  if(!isStickerType()||!docWantsMain())return null;
  return {x:0,y:0,w:S.pW,h:S.pcH};
}
function rectToBezierPath(x,y,w,h){ // 4-knot 直线矩形（PSD 矢量路径）
  const k=(ax,ay)=>({linked:true,points:[ax,ay,ax,ay,ax,ay]});
  return {open:false,operation:'combine',fillRule:'even-odd',knots:[k(x,y),k(x+w,y),k(x+w,y+h),k(x,y+h)]};
}
function whiteBaseMask(){ // 白墨/画板的基准二值蒙版（贴纸 = 整张画板 > 自定义 > 原始轮廓）
  if(isStickerType()){const m=new Uint8Array(S.pW*S.pcH);m.fill(1);return m;} // 整张画板即背景
  const cw=customWhiteAlpha();
  let m;
  if(cw){
    m=new Uint8Array(S.pW*S.pcH);
    for(let i=0;i<m.length;i++)m[i]=cw[i*4+3]>=128?1:0;
  }else{
    const src=S.srcMaskData||S.artMaskData;
    if(!src)return src;
    if(!(S.baseArt&&S.baseArt.slots.length))return src;
    m=new Uint8Array(src.length);m.set(src);
  }
  // 底座插槽是挖穿的孔，不能铺白墨
  if(S.baseArt&&S.baseArt.slots.length){
    for(const s2 of S.baseArt.slots){
      const x0=Math.round(s2.cx-s2.w/2),x1=Math.round(s2.cx+s2.w/2);
      const y0=Math.round(s2.cy-s2.h/2),y1=Math.round(s2.cy+s2.h/2);
      for(let y=Math.max(0,y0);y<=Math.min(S.pcH-1,y1);y++)
        for(let x=Math.max(0,x0);x<=Math.min(S.pW-1,x1);x++)m[y*S.pW+x]=0;
    }
  }
  return m;
}
function whiteHasGradient(){ // 白墨中是否存在中间浓度（渐变）— 有则矢量转换会损失
  if(isStickerType()&&!S.customWhite)return false;
  let data=customWhiteAlpha();
  if(!data&&$('bgmode').value==='alpha'&&S.img){
    const t=document.createElement('canvas');t.width=S.pW;t.height=S.pcH;
    const tctx=t.getContext('2d');tctx.drawImage(S.img,S.xImg,S.yImg,S.W,S.H);
    data=tctx.getImageData(0,0,S.pW,S.pcH).data;
  }
  if(!data)return false;
  let mid=0,on=0;
  for(let i=0;i<S.pW*S.pcH;i++){const a=data[i*4+3];if(a>0){on++;if(a>16&&a<240)mid++;}}
  return on>0&&mid/on>0.05; // 中间浓度像素超过 5% → 判为渐变（抗锯齿边缘达不到）
}
function whiteSimplifyEffective(){ // '简化'在大件成品上实物偏差会变大，故自动抑制
  if(!$('whiteSimplify')||$('whiteSimplify').value!=='simple')return false;
  const artMm=S.rawBbox?tomm(Math.max(S.rawBbox.maxX-S.rawBbox.minX,S.rawBbox.maxY-S.rawBbox.minY)):0;
  return artMm<=100; // 仅在 10cm 以下简化（超过时简化偏差会大于 0.3mm）
}
function baseUpWhiteLoops(){ // 上传底座的 白墨轮廓（与主体同规则：alpha 轮廓 + 留白，插槽为孔）
  const b=S.baseUp;
  if(!b)return [];
  const W=b.W,H=b.H;
  let m=new Uint8Array(W*H);m.set(b.mask);
  const wOff=px(+$('whiteOff').value||0);
  if(Math.abs(wOff)>=0.5)m=offsetMask(m,W,H,wOff);
  for(const s2 of b.slots){ // 插槽孔 — 蒙版是内边距坐标系，故需回退 bp
    const x0=Math.round(s2.cx+b.bp-s2.w/2),x1=Math.round(s2.cx+b.bp+s2.w/2);
    const y0=Math.round(s2.cy-b.y0+b.bp-s2.h/2),y1=Math.round(s2.cy-b.y0+b.bp+s2.h/2);
    for(let y=Math.max(0,y0);y<=Math.min(H-1,y1);y++)
      for(let x=Math.max(0,x0);x<=Math.min(W-1,x1);x++)m[y*W+x]=0;
  }
  const D=edt2d(m,W,H);
  return linkLoops(marchingSquares(D,W,H,0.5))
    .filter(l=>l.length>=4&&perim(l)>=8)
    .map(l=>smoothLoop(chaikin(l,2),2))
    .filter(l=>l.length>=3)
    .map(l=>l.map(p=>[p[0]-b.bp,p[1]-b.bp+b.y0]));
}
function whitePreviewCanvas(){ // 预览 = 实际要导出的形态。矢量格式则绘制真正的贝塞尔路径，让简化/精确的差异可见
  const fmt=$('whiteFormat').value;
  if(isStickerType())return whiteLayerCanvas(); // 背景按印刷色铺满整张画板
  const vecOK=(fmt==='vector'||fmt==='auto')&&!whiteHasGradient()&&!keepCustomColors();
  if(!vecOK)return whiteLayerCanvas($('whiteCol').value); // 指定栅格·渐变：按渲染原样
  const loops=whiteVectorLoops();
  if(!loops.length)return whiteLayerCanvas($('whiteCol').value);
  const dr1=docRect();
  const c=document.createElement('canvas');c.width=dr1.w;c.height=dr1.h;
  const ctx=c.getContext('2d');
  ctx.translate(-dr1.x,-dr1.y);
  ctx.fillStyle=$('whiteCol').value;
  ctx.beginPath();
  withWhiteFit(()=>{
    for(const l of loops){
      const k=toBezierKnots(loopForPath(l),l);
      if(k.length<2)continue;
      const P=q=>q.points,n=k.length;
      ctx.moveTo(P(k[0])[2],P(k[0])[3]);
      for(let i=0;i<n;i++){
        const a=P(k[i]),b=P(k[(i+1)%n]);
        ctx.bezierCurveTo(a[4],a[5],b[0],b[1],b[2],b[3]);
      }
      ctx.closePath();
    }
  });
  ctx.fill('evenodd');
  return c;
}
function withWhiteFit(fn){ // 白墨矢量简化：'简化'时按锚点最小化标准拟合
  const sv=S.anchorMin,sp=S._fitProtect;
  if(whiteSimplifyEffective()){S.anchorMin=true;S._fitProtect=[];}
  try{return fn();}finally{S.anchorMin=sv;S._fitProtect=sp;}
}
function whiteVectorLoops(){ // 白墨/画板轮廓的矢量轮廓（含孔，供 even-odd 使用）— 与刀线相同的整理后返回
  if(isStickerType()){const W=S.pW,H=S.pcH;return [[[0,0],[W,0],[W,H],[0,H]]];} // 背景 = 画板矩形
  let m=whiteBaseMask();
  if(!m)return [];
  const wOff=px(+$('whiteOff').value||0);
  if(Math.abs(wOff)>=0.5)m=offsetMask(m,S.pW,S.pcH,wOff);
  const D=edt2d(m,S.pW,S.pcH);
  let loops=linkLoops(marchingSquares(D,S.pW,S.pcH,0.5));
  loops=loops.filter(l=>l.length>=4&&perim(l)>=8)
    .map(l=>smoothLoop(chaikin(l,2),2)) // 只去掉像素台阶（固定 2px）。按 mm 放大处理会啃掉凸起细节，与图形错位
    .filter(l=>l.length>=3);
  if(!docWantsMain())loops=[];
  return loops.concat(docWantsBase()?baseUpWhiteLoops():[]);
}
function shiftPath(p,dx,dy){ // 把 PSD 路径平移到画板原点
  if(!dx&&!dy)return p;
  return Object.assign({},p,{knots:p.knots.map(k=>Object.assign({},k,{
    points:k.points.map((v,i)=>i%2===0?v-dx:v-dy)}))});
}
function buildCutBezierPaths(){ // 全部刀线 → PSD 矢量路径列表（不含形状覆盖层）
  const R=docRect(),paths=[];
  if(docWantsMain())for(const l of S.loops)paths.push(shiftPath(loopToBezierPath(l),R.x,R.y));
  if(docWantsBase())for(const l of S.baseLoops)paths.push(shiftPath(loopToBezierPath(l),R.x,R.y));
  if(hasHole()&&docWantsMain())for(const h of S.holes)paths.push(shiftPath(circleToBezierPath(h.x,h.y,holeRPx(h)),R.x,R.y));
  const fr=fullCutRect();if(fr)paths.push(shiftPath(rectToBezierPath(fr.x,fr.y,fr.w,fr.h),R.x,R.y)); // 画板外框全切
  return paths;
}
function knotsToSvgD(knots){ // 贝塞尔 knot → SVG C 路径
  const n=knots.length;if(!n)return '';
  const P=k=>k.points;
  let d=`M${P(knots[0])[2].toFixed(2)},${P(knots[0])[3].toFixed(2)}`;
  for(let i=0;i<n;i++){
    const a=P(knots[i]),b=P(knots[(i+1)%n]);
    d+=` C${a[4].toFixed(2)},${a[5].toFixed(2)} ${b[0].toFixed(2)},${b[1].toFixed(2)} ${b[2].toFixed(2)},${b[3].toFixed(2)}`;
  }
  return d+' Z';
}
function svgPaths(){ // 当前 item·画板的路径正文（无外层包装）— 合版时按 item 依次拼接
  const col=$('cutcol').value,w=px(+$('cutw').value).toFixed(2);let p='';
  const poly=l=>knotsToSvgD(toBezierKnots(loopForPath(l),l));
  if(docWantsMain())for(const l of S.loops)p+=`<path d="${poly(l)}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linejoin="round"/>\n`;
  if(docWantsBase())for(const l of S.baseLoops)p+=`<path d="${poly(l)}" fill="none" stroke="${col}" stroke-width="${w}"/>\n`;
  if(hasHole()&&docWantsMain())for(const h of S.holes)p+=`<circle cx="${h.x.toFixed(2)}" cy="${h.y.toFixed(2)}" r="${holeRPx(h).toFixed(2)}" fill="none" stroke="${col}" stroke-width="${w}"/>\n`;
  const sl=docWantsMain()?shapeLoop():null;
  if(sl)p+=`<path d="${poly(sl)}" fill="none" stroke="${$('shapeCol').value}" stroke-width="${w}"/>\n`;
  const fr=fullCutRect();if(fr)p+=`<rect id="fullcut" x="${fr.x}" y="${fr.y}" width="${fr.w}" height="${fr.h}" fill="none" stroke="${col}" stroke-width="${w}"/><!-- 画板外框全切 -->\n`;
  if($('whiteLayer').checked&&(isStickerType()||$('whiteFormat').value==='vector')&&!whiteHasGradient()&&!keepCustomColors()){ // 贴纸背景（纯色）始终用矩形面
    const wl3=whiteVectorLoops();
    if(wl3.length){
      let d3='';
      for(const l of wl3){
        const knots=withWhiteFit(()=>toBezierKnots(loopForPath(l),l));
        if(knots.length<2)continue;
        const P=k2=>k2.points,n2=knots.length;
        d3+='M'+P(knots[0])[2].toFixed(2)+' '+P(knots[0])[3].toFixed(2);
        for(let i=0;i<n2;i++){
          const a=P(knots[i]),b=P(knots[(i+1)%n2]);
          d3+='C'+a[4].toFixed(2)+' '+a[5].toFixed(2)+' '+b[0].toFixed(2)+' '+b[1].toFixed(2)+' '+b[2].toFixed(2)+' '+b[3].toFixed(2);
        }
        d3+='Z';
      }
      p+=`<g id="white"><path d="${d3}" fill="${isStickerType()?$('whiteInkCol').value:$('whiteCol').value}" fill-rule="evenodd" opacity="0.9"/><!-- 白墨(白版) — 替换为印厂专色 --></g>\n`;
    }
  }
  return p;
}
function buildSvgString(){
  const R=docRect();const col=$('cutcol').value;const p=svgPaths();
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${R.w}" height="${R.h}" viewBox="${R.x} ${R.y} ${R.w} ${R.h}">\n<!-- 刀线(cut) stroke=${col} → 替换为印厂专色 -->\n${p}</svg>`;
}
$('expSvg').onclick=()=>{
  if(multiBoardMode()){exportSvgBoard();return;}
  const parts=exportParts();
  if(parts.length>1){ // 单独画板：主体·底座各出一个文件
    for(const p2 of parts){
      const s2=withDoc(p2,()=>buildSvgString());
      saveBlob(new Blob([s2],{type:'image/svg+xml'}),'goods_cutline_'+p2.name+'.svg');
    }
    return;
  }
  saveBlob(new Blob([buildSvgString()],{type:'image/svg+xml'}),'cutline.svg');};

$('expPsd').onclick=async()=>{
  $('psdWarn').style.display='none';
  let agPsd;try{agPsd=await loadAgPsd();}catch(_){
    showExpWarn('Could not load the PSD module (internet required). Use the PNG bundle ZIP instead.');return;}
  if(multiBoardMode()){exportPsdBoard(agPsd);return;} // 多个 item 放在一张画板上
  for(const part of exportParts())withDoc(part,()=>{ // 同步 — withDoc 会立即还原，故不能在其中放 await
  const R=docRect();
  const suffix=part.name?'_'+part.name:'';
  const dctx=layerCanvas('design').getContext('2d'),cctx=layerCanvas('cut').getContext('2d');
  const dr=designRect(); // 图形 + 上传底座画板 的合并区域（避免底座图被裁掉）
  const design=dctx.getImageData(dr.x-R.x,dr.y-R.y,dr.w,dr.h); // 按 left/top 在画板内原位放置
  const cut=cctx.getImageData(0,0,R.w,R.h);
  if($('psdColorMode').value==='cmyk'){ // CMYK 文档：使用自研写入器（像素图层 — 矢量路径并行输出 SVG）
    const layersC=[{name:'Design',left:dr.x-R.x,top:dr.y-R.y,imageData:design},{name:'Cutline',left:0,top:0,imageData:cut}];
    if($('whiteLayer').checked){
      const wctx2=whiteLayerCanvas().getContext('2d');
      layersC.push({name:'White',left:0,top:0,imageData:wctx2.getImageData(0,0,R.w,R.h)});
    }
    const tagC=sizeTagPsdLayer(); // 尺寸标注同步导出（图层允许越出画板）
    if(tagC)layersC.push(tagC);
    const bufC=writeCmykPsd({width:R.w,height:R.h,dpi:+$('dpi').value||300,layers:layersC});
    saveBlob(new Blob([bufC],{type:'image/vnd.adobe.photoshop'}),'goods_cutline_CMYK'+suffix+'.psd');
    return;
  }
  const emptyPx={width:1,height:1,data:new Uint8ClampedArray(4)}; // 仅供路径的透明图层
  const backingAsArtPsd=keepCustomColors()&&$('whiteLayer').checked;
  const children=[
    {name:'Cutline path (vector)',imageData:emptyPx,vectorMask:{paths:buildCutBezierPaths()}},
    {name:'Cutline',imageData:cut}];
  const slp=shapeLoop();
  if(slp&&docWantsMain())children.unshift({name:'Shape path (vector)',imageData:emptyPx,vectorMask:{paths:[shiftPath(loopToBezierPath(slp),R.x,R.y)]}});
  if($('whiteLayer').checked){
    const wctx=whiteLayerCanvas().getContext('2d');
    children.push({name:backingAsArtPsd?'Backing (print)':'White',imageData:wctx.getImageData(0,0,R.w,R.h)});
    const wFmt2=$('whiteFormat').value;
    const wl=(whiteHasGradient()||keepCustomColors()||wFmt2==='raster')?[]:whiteVectorLoops(); // 渐变·自定义颜色·指定栅格时跳过路径
    if(wl.length)children.unshift({name:'White path (vector)',imageData:emptyPx,
      vectorMask:{paths:withWhiteFit(()=>wl.map(l=>shiftPath(loopToBezierPath(l),R.x,R.y)))}}); // 按白墨简化设置拟合
  }
  if(!backingAsArtPsd)children.push({name:'Design',left:dr.x-R.x,top:dr.y-R.y,imageData:design}); // 只占 图形+底座画板 区域
  const tagL=sizeTagPsdLayer(); // 尺寸标注同步导出（放在最上层，图层允许越出画板）
  if(tagL)children.push(tagL);
  const psd={width:R.w,height:R.h,children};
  const dpiV=+$('dpi').value||300;
  psd.imageResources={resolutionInfo:{horizontalResolution:dpiV,horizontalResolutionUnit:'PPI',widthUnit:'Millimeters',
    verticalResolution:dpiV,verticalResolutionUnit:'PPI',heightUnit:'Millimeters'}}; // 保持分辨率 — 在 Photoshop 中以实物 mm 打开
  try{const buf=agPsd.writePsd(psd);saveBlob(new Blob([buf],{type:'image/vnd.adobe.photoshop'}),'goods_cutline'+suffix+'.psd');}
  catch(err){showExpWarn('PSD error: '+err.message);}
  });
};
$('whiteLayer').onchange=()=>{$('whiteOpts').style.display=$('whiteLayer').checked?'block':'none';updWhiteFitNote();};
$('whitePreview').onchange=()=>{S._whitePrevC=($('whitePreview').checked&&S.img)?whitePreviewCanvas():null;render();};
function applyBaseArtUI(){
  const nb=S.type==='stand'&&S.noBase;
  const m=nb?'none':$('baseSrc').value;
  $('baseSrc').closest('label').style.display=nb?'none':'flex';
  $('baseUpBox').classList.toggle('hide',m!=='upload');
  $('baseArtBox').classList.toggle('hide',m!=='art');
  const shape=(m==='shape');
  for(const id of ['baseShapeRow','baseWRow','baseHRow'])$(id).style.display=shape?'flex':'none';
  $('baseRadRow').style.display=(shape&&$('baseShape').value==='rect')?'flex':'none';
  $('acr').closest('label').style.display=nb?'none':'flex';
  const so=$('slotOff'); // 滑块在 label 之外，故一并隐藏前一个 label
  so.style.display=nb?'none':'';
  if(so.previousElementSibling)so.previousElementSibling.style.display=nb?'none':'flex';
  $('baseImgClear').classList.toggle('hide',!S.baseImg);
  $('baseImgPick').textContent=S.baseImg?t('🖼 Replace base artwork'):t('🖼 Upload base artwork');
}
function updBaseUpNote(){
  const n=$('baseUpNote');if(!n)return;
  if(baseSrcMode()!=='upload'&&$('baseSrc').value!=='upload'){n.innerHTML='';return;}
  if(!S.baseImg){n.innerHTML=t('Upload artwork for the base. A transparent PNG gives a cut line along its silhouette.');return;}
  if(S._baseWarn==='upEmpty'){n.innerHTML=`<b style="color:#ff2d55">⚠ ${t('Couldn\'t find a silhouette in the base artwork — check that the background is transparent.')}</b>`;return;}
  const b=S.baseUp;
  if(!b){n.innerHTML='';return;}
  const lines=[`${t('Base')} <b>${b.wMm.toFixed(1)}×${b.hMm.toFixed(1)}mm</b> · ${t('Slots')} <b>${pcs(b.slots.length)}</b> · ${t('Wall thickness')} <b>${tomm(b.minWall).toFixed(2)}mm</b>`];
  if(b.fixed)lines.push(`<b style="color:#c85b7c">⚡ ${t('Base was thin, so material was added around')} ${b.fixed}${t(' slot(s)')}</b>`);
  else if(tomm(b.minWall)<BASE_WALL_MM*1.2)lines.push(`<span style="color:#c85b7c">${t('Walls are marginal — reduce the acrylic thickness or draw a thicker base.')}</span>`);
  else lines.push(`<b style="color:#2e9e5b">✓ ${t('Wall thickness OK')}</b>`);
  n.innerHTML=lines.join('<br>');
}
function updBasePickOptions(){
  const sel=$('basePick');if(!sel)return;
  const cands=S.baseCandidates||[];
  const key=cands.map(c=>c.i+':'+c.wMm+'x'+c.hMm).join(',');
  if(S._bpKey===key)return;
  S._bpKey=key;
  const cur=sel.value;
  sel.innerHTML='<option value="auto">'+t('Auto-detect')+'</option>'
    +cands.map(c=>`<option value="${c.i}">${t('Piece')} ${c.i+1} (${c.wMm}×${c.hMm}mm)</option>`).join('');
  sel.value=[...sel.options].some(o=>o.value===cur)?cur:'auto';
}
function updBaseArtNote(){
  const n=$('baseArtNote');if(!n)return;
  if($('baseSrc').value!=='art'||S.type!=='stand'||S.noBase){n.innerHTML='';return;}
  updBasePickOptions();
  if(S._baseWarn==='need2'){
    n.innerHTML=`<b style="color:#ff2d55">⚠ ${t('Only one separate piece found — draw the base as a piece detached from the character.')}</b>`;
    return;
  }
  const b=S.baseArt;
  if(!b){n.innerHTML=t('Drop an image and the base piece will be detected.');return;}
  const lines=[`${t('Base piece')} <b>${b.wMm.toFixed(1)}×${b.hMm.toFixed(1)}mm</b> · ${t('Slots')} <b>${pcs(b.slots.length)}</b> · ${t('Wall thickness')} <b>${tomm(b.minWall).toFixed(2)}mm</b>`];
  if(b.fixed)lines.push(`<b style="color:#c85b7c">⚡ ${t('Base was thin, so material was added around')} ${b.fixed}${t(' slot(s)')}</b>`);
  else if(tomm(b.minWall)<BASE_WALL_MM*1.2)lines.push(`<span style="color:#c85b7c">${t('Walls are marginal — reduce the acrylic thickness or draw a thicker base.')}</span>`);
  else lines.push(`<b style="color:#2e9e5b">✓ ${t('Wall thickness OK')}</b>`);
  n.innerHTML=lines.join('<br>');
}
function updWhiteFitNote(){ // 实测要导出的白墨与图形错位多少并显示
  const n=$('whiteFitNote');if(!n)return;
  if(!($('whiteLayer').checked&&S.img&&S.srcMaskData)){n.innerHTML='';S._wfKey=null;return;}
  const key=[S.pW,S.pcH,S._srcStamp||0,$('whiteOff').value,$('whiteFormat').value,$('whiteSimplify').value,
             $('thresh').value,$('bgmode').value,S.customWhite?1:0].join('|');
  if(S._wfKey===key){n.innerHTML=S._wfHtml||'';return;}
  let html='';
  try{
    const c=whitePreviewCanvas(); // 预览 = 实际要导出的形态
    const d=c.getContext('2d').getImageData(0,0,S.pW,S.pcH).data;
    const m=S.srcMaskData,W=S.pW,H=S.pcH;
    let art=0,miss=0,over=0,edge=0;
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const p=y*W+x,a=m[p]?1:0,v=d[p*4+3]>=128?1:0;
      if(a){
        art++;
        if(!v)miss++;
        if(!m[p-1]||!m[p+1]||y===0||!m[p-W]||y===H-1||!m[p+W])edge++; // 轮廓边界像素 ≈ 周长
      }else if(v)over++;
    }
    const mm2=1/(S.pxmm*S.pxmm);
    const missMm=miss*mm2,overMm=over*mm2;
    const periMm=tomm(edge); // 边界像素数 → 大致周长
    const avg=periMm>0?(missMm+overMm)/periMm:0; // 平均错位宽度
    const wOff=+$('whiteOff').value||0;
    const big=avg>=0.06;
    const col=big?'#c85b7c':'#2e9e5b';
    html=`<b style="color:${col}">${t('White vs artwork')} ${t('avg')} ${avg.toFixed(3)}mm</b>`
       +` · ${t('missing')} ${missMm.toFixed(1)}mm² · ${t('overflow')} ${overMm.toFixed(1)}mm²`
       +` (${t('of artwork')} ${(100*(miss+over)/Math.max(1,art)).toFixed(2)}%)`;
    if(Math.abs(wOff)>=0.05)html+=`<br>${t('White margin')} <b>${wOff>0?'+':''}${wOff.toFixed(1)}mm</b> ${t('is doing this. Set it to 0 to match the artwork exactly.')}`;
    else if(big)html+=`<br>${t('Offset is 0 but there is still a gap — switch the white format to raster for a pixel-exact match.')}`;
  }catch(err){html='';}
  S._wfKey=key;S._wfHtml=html;
  n.innerHTML=html;
}
function updWhiteSimplifyNote(){
  const n=$('whiteSimplifyNote');if(!n)return;
  const on=$('whiteSimplify').value==='simple'&&S.img&&!whiteSimplifyEffective();
  n.style.display=on?'block':'none';
}
$('whiteSimplify').onchange=()=>{updWhiteSimplifyNote();updWhiteFitNote();if($('whitePreview').checked&&S.img){S._whitePrevC=whitePreviewCanvas();render();}};
$('whiteFormat').onchange=()=>{if($('whitePreview').checked&&S.img){S._whitePrevC=whitePreviewCanvas();render();}updWhiteFitNote();};
$('whiteOff').onchange=()=>{if($('whitePreview').checked&&S.img){S._whitePrevC=whitePreviewCanvas();render();}updWhiteFitNote();};
$('whiteOff').oninput=()=>{$('whiteOffV').textContent=(+$('whiteOff').value).toFixed(1);};
function updateWhiteLabels(){ // 贴纸类则改为'背景'（整张画板）的标注·项目切换
  const st=(S.type==='sticker'||S.type==='sheet');
  $('whiteTitle').textContent=st?t('Background'):t('White layer');
  $('whiteToggleTxt').textContent=st?t('Print background'):t('Add white layer');
  $('whiteOffLabel').textContent=t('White margin (mm)');
  const hide=(el,on)=>{if(el)el.classList.toggle('hide',on);};
  hide($('whiteOffLabel').closest('label'),st);hide($('whiteOff'),st);hide($('whiteFormat').closest('label'),st);hide($('whiteSimplifyRow'),st);hide($('whiteColRow'),st);
  hide($('whiteFitNote'),st);hide($('whiteSimplifyNote'),st);
  const inkLbl=$('whiteInkCol').closest('label');if(inkLbl&&inkLbl.firstChild&&inkLbl.firstChild.nodeType===3)inkLbl.firstChild.textContent=(st?t('Background color'):t('Layer color'))+' ';
  $('whiteUpBtn').textContent=st?t('🎨 Upload background file'):t('Load custom white layer');
  $('whiteUpClear').textContent=st?t('✕ Solid color'):t('✕ Back to auto');
  const note=$('whiteBgNote');if(note)note.classList.toggle('hide',!st);
}
$('whiteUpBtn').onclick=async()=>{
  const fs=await openImages(false,'goods-white');
  if(!fs||!fs[0])return;
  try{
    const img=await loadImageFile(fs[0]);
    S.customWhite=img;S._cwCache=null;
    if(isStickerType()&&S.img&&!$('boardOn').checked){ // 贴纸背景文件 = 画板尺寸。不裁切，而让画板适配文件
      $('boardOn').checked=true;$('boardW').value=tomm(img.width).toFixed(1);$('boardH').value=tomm(img.height).toFixed(1);
      for(const id of ['boardOn','boardW','boardH'])settingBag(id)[id]=readCtl($(id));
      recompute(true);
    }
    let name='🎨 '+fs[0].name;
    if(S.img&&(img.width!==S.W||img.height!==S.H))name+=' · '+t('Size differs from source — scaled to fit');
    if(S.img&&S.pW){ // 读取校验：不透明区域占比 — 为 0% 说明文件没读到
      const cwd=customWhiteAlpha();const tot=S.pW*S.pcH;const on=(S._cwCache&&S._cwCache.on)||0;
      name+=' · '+t('opaque')+' '+(on?Math.max(1,Math.round(on/tot*100)):0)+'%';
      if(!on)name+=' ⚠ '+t('Could not read the white layer — check it is a transparent PNG and not too large');
    }
    $('whiteUpName').textContent=name;
    $('whiteUpRow').classList.remove('hide');$('whiteUpRow').style.display='flex';
    if(!$('whiteLayer').checked){$('whiteLayer').checked=true;$('whiteLayer').onchange();}
  }catch(err){}
};
$('whiteUpClear').onclick=()=>{S.customWhite=null;S._cwCache=null;$('whiteUpRow').style.display='none';$('whiteUpRow').classList.add('hide');};
