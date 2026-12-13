// 教学时序模型。原表和时间轴保留全部采样，建模与绘图有独立的计算上限。
const TRAIN_LIMIT = 128;
const INTERVALS = 240;
const MAX_DAY = Number.MAX_SAFE_INTEGER - 100;
const bounded = (x, upper=1) => Math.max(0,Math.min(upper,x));
const dot = (a,b) => a.reduce((sum,v,i) => sum + v*b[i],0);

export function cholesky(A) {
  const L = Array.from(A,() => new Float64Array(A.length));
  for (let i=0;i<A.length;i++) {
    for (let j=0;j<=i;j++) {
      let v = A[i][j];
      for (let k=0;k<j;k++) v -= L[i][k]*L[j][k];
      if (i===j && !(v>0)) throw new RangeError('矩阵无法稳定分解，请核对数据。');
      L[i][j] = i===j ? Math.sqrt(v) : v/L[j][j];
    }
  }
  return L;
}

function forward(L,b,start=0) {
  const y = new Float64Array(L.length);
  for (let i=start;i<y.length;i++) {
    let v=b[i];
    for (let j=start;j<i;j++) v -= L[i][j]*y[j];
    y[i] = v/L[i][i];
  }
  return y;
}

function backward(L,b) {
  const x = new Float64Array(L.length);
  for (let i=x.length-1;i>=0;i--) {
    let v=b[i];
    for (let j=i+1;j<x.length;j++) v -= L[j][i]*x[j];
    x[i] = v/L[i][i];
  }
  return x;
}

export const solveFactored = (L,b) => backward(L,forward(L,b));

function chartDays(maxDay) {
  if (!Number.isFinite(maxDay) || maxDay<0) throw new RangeError('显示时间范围无效。');
  const n = Math.max(1,Math.min(INTERVALS,Math.ceil(maxDay)));
  return Array.from({length:n+1},(_,i)=> i===n ? maxDay : maxDay*(i/n));
}

export function parseDecimal(raw) {
  if (typeof raw==='number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw!=='string') return null;
  const str=raw.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(str)) return null;
  const n=Number(str);
  return Number.isFinite(n) ? n : null;
}

export function parseMeasure(raw,upper=1) {
  const percent=typeof raw==='string' && /[%％]$/.test(raw.trim());
  const num=parseDecimal(percent ? raw.trim().slice(0,-1) : raw);
  if (num===null) return null;
  // 与旧模板兼容。10 与以下的百分数需明确带 %，避免和原始量纲混淆。
  const n=percent || (num>10 && num<=100) ? num/100 : num;
  return n>=0 && n<=upper ? n : null;
}

export function validDay(d) {
  return Number.isFinite(d) && d>=0 && d<=MAX_DAY;
}
function validGrid(days) {
  if (!days.length || days.length>TRAIN_LIMIT ||
      days.some((d,i)=>!validDay(d) || (i>0 && d<=days[i-1]))) {
    throw new RangeError('用于拟合的时间点应严格递增，数量为 1 至 128。');
  }
}
function validValues(days,values) {
  if (values.length!==days.length || !values.every(Number.isFinite)) {
    throw new RangeError('拟合值需与时间点一一对应且完整。');
  }
}

function scores(errors) {
  if (!errors.length) return {rmse:null,mae:null};
  const rmse = Math.sqrt(dot(errors,errors)/errors.length);
  const mae = errors.reduce((sum,v)=>sum+Math.abs(v),0)/errors.length;
  return {rmse,mae};
}

function evaluation(loo,walkErrors) {
  const {rmse:loocvRmse,mae:loocvMae}=scores(loo);
  return {loocvRmse,loocvMae,walkErrors,walkCount:walkErrors.length,walkRmse:scores(walkErrors).rmse};
}

// 三通道共用 K、L、K^-1 的对角线和每个查询时刻的投影。不构造 n 个子矩阵。
export function gaussianGrid(days,{lengthScale=16,noiseStd=.025,signalVar=.045,maxDay=42}={}) {
  validGrid(days);
  if (!(lengthScale>0 && noiseStd>=0 && signalVar>0) ||
      ![lengthScale,noiseStd,signalVar].every(Number.isFinite)) {
    throw new RangeError('高斯过程的长度、噪声或方差参数不合法。');
  }
  const n=days.length;
  const kernel=(x,y) => signalVar*Math.exp(-.5*((x-y)/lengthScale)**2);
  const matrix=Array.from(days,(d,i)=>Float64Array.from(days,(e,j)=>
    kernel(d,e)+(i===j ? noiseStd**2+1e-6 : 0)));
  const L=cholesky(matrix);
  const q=forward(L,new Float64Array(n).fill(1));
  const rowSums=backward(L,q);
  const diag=new Float64Array(n);
  for (let i=0;i<n;i++) {
    const e=new Float64Array(n);
    e[i]=1;
    const column=forward(L,e,i);
    diag[i]=dot(column,column);
  }

  function project(day) {
    if (!Number.isFinite(day)) throw new RangeError('查询时间无效。');
    const k=Float64Array.from(days,d=>kernel(day,d));
    const v=forward(L,k);
    // 潜在曲线的不确定度。观测噪声已进入训练矩阵，不在此处再任意叠加。
    return {day,k,std:Math.sqrt(Math.max(0,signalVar-dot(v,v)))};
  }
  const grid=chartDays(maxDay).map(project);
  return function fit(values,upper=1) {
    validValues(days,values);
    const mean=values.reduce((s,x)=>s+x,0)/n;
    const z=forward(L,values);
    const alpha=backward(L,z.map((v,i)=>v-mean*q[i]));
    function predict({day,k,std}) {
      const rawMean=mean+dot(k,alpha);
      return {day,rawMean,mean:bounded(rawMean,upper),std,
        lower95:bounded(rawMean-1.96*std,upper),upper95:bounded(rawMean+1.96*std,upper)};
    }
    const loo=[],walk=[];
    let prefix=0;
    for (let i=0;i<n;i++) {
      // 留一重算训练均值。直接 alpha[i] / diag[i] 会泄露被留出的值。
      if (n>=3) loo.push((alpha[i]+(values[i]-mean)/(n-1)*rowSums[i])/diag[i]);
      // 下三角的第 i 行只使用 0..i，创新残差使用前 i 项的均值。
      if (i>=2) walk.push(L[i][i]*(z[i]-prefix/i*q[i]));
      prefix+=values[i];
    }
    return {days,values,curve:grid.map(predict),predictAt:d=>predict(project(d)),...evaluation(loo,walk)};
  };
}

export function fitGaussianProcess(days,values,opts={}) {
  return gaussianGrid(days,opts)(values,opts.upper??1);
}

export function balanceAt(day,yinGP,yangGP,qiGP) {
  const yin=yinGP.predictAt(day),yang=yangGP.predictAt(day);
  const qi=qiGP?.predictAt(day)??null;
  const delta=yang.rawMean-yin.rawMean;
  const radius=1.96*Math.hypot(yin.std,yang.std);
  // 独立通道的差值区间通过 1-|差值| 映射，跨零时上界为 100%。
  const lo=bounded(1-Math.abs(delta)-radius);
  const hi=bounded(1-Math.max(0,Math.abs(delta)-radius));
  const balancePct=Math.round(100*(1-Math.abs(yin.mean-yang.mean)));
  return {day,yin,yang,qi,balancePct,lowerPct:Math.min(balancePct,Math.floor(lo*100)),
    upperPct:Math.max(balancePct,Math.ceil(hi*100))};
}

export const balanceText = f => `${f.balancePct}%（${f.lowerPct}–${f.upperPct}%）`;

// 线性和岭回归只需小矩阵。每个验证折独立确定时间缩放和系数。
function line(days,values) {
  return day=>{
    let i=1;
    while (i<days.length-1 && days[i]<day) i++;
    const u=(day-days[i-1])/(days[i]-days[i-1]);
    return values[i-1]+u*(values[i]-values[i-1]);
  };
}

function quadratic(days,values,lambda) {
  const origin=days[0],scale=Math.max(1,days.at(-1)-origin);
  const feature=day => {
    const v=(day-origin)/scale;
    return [1,v,v*v];
  };
  const gram=[[0,0,0],[0,lambda,0],[0,0,lambda]];
  const rhs=[0,0,0];
  days.forEach((d,i)=>{
    const x=feature(d);
    for(let j=0;j<3;j++){
      rhs[j]+=x[j]*values[i];
      for(let k=0;k<3;k++) gram[j][k]+=x[j]*x[k];
    }
  });
  const beta=solveFactored(cholesky(gram),rhs);
  return day=>dot(feature(day),beta);
}

function baseline(days,values,fit) {
  const loo=[],walk=[];
  for(let i=0;i<days.length && days.length>=3;i++) {
    const retain=(_,j)=>j!==i;
    loo.push(values[i]-fit(days.filter(retain),values.filter(retain))(days[i]));
    if (i>=2) walk.push(values[i]-fit(days.slice(0,i),values.slice(0,i))(days[i]));
  }
  return {...evaluation(loo,walk),predictAt:fit(days,values)};
}

export function fitPolynomialRidge(days,values,{lambda=.08,maxDay=Math.max(42,days.at(-1)+14)}={}) {
  validGrid(days);
  validValues(days,values);
  if (!Number.isFinite(lambda) || lambda<=0) throw new RangeError('正则化系数须为正数。');
  const model=baseline(days,values,(ds,vs)=>quadratic(ds,vs,lambda));
  return {...model,curve:chartDays(maxDay).map(day=>({day,mean:bounded(model.predictAt(day))}))};
}

function summarize(name,a,b,day) {
  // 两通道等权。误差使用未裁剪的预测值，绘图与百分数才做显示范围约束。
  const walkErrors=a.walkErrors.map((e,i)=>[e,b.walkErrors[i]]);
  const balance=Math.round(100*(1-Math.abs(bounded(a.predictAt(day))-bounded(b.predictAt(day)))));
  return {name,rmse:Math.hypot(a.loocvRmse,b.loocvRmse)/Math.SQRT2,
    mae:(a.loocvMae+b.loocvMae)/2,walkErrors,walkRmse:scores(walkErrors.flat()).rmse,
    extrapolation:`${balance}%`,balance};
}

function numeric(p,key,upper=1) {
  return !p.imputed?.includes(key) && Number.isFinite(p[key]) && p[key]>=0 && p[key]<=upper;
}

export function benchmarkTimeSeriesModels(series=[],options={}) {
  const valid=new Map();
  for (const p of series) {
    if (p && validDay(p.day) && !p.imputed?.includes('day') && numeric(p,'yin') && numeric(p,'yang')) {
      valid.set(p.day,p); // 与原表一致，重复日期取最后一个有效值
    }
  }
  const sorted=[...valid.values()].sort((a,b)=>a.day-b.day);
  const n=Math.min(sorted.length,TRAIN_LIMIT);
  const pts=sorted.length<=n ? sorted : Array.from({length:n},(_,i)=>
    sorted[Math.round(i*(sorted.length-1)/(n-1))]);
  const days=pts.map(p=>p.day);
  const input={days,dropped:series.length-sorted.length,subsampled:sorted.length-n,
    sourceCount:series.length,walkCount:Math.max(0,n-2)};
  if (n<3) return {...input,models:[],forecast:null};
  const lastDay=days.at(-1),maxDay=lastDay+14,forecastDay=lastDay+7;
  const yin=pts.map(p=>p.yin),yang=pts.map(p=>p.yang);
  const fit=gaussianGrid(days,{...options,maxDay});
  const yinGPR=fit(yin),yangGPR=fit(yang);
  const qiGPR=sorted.every(p=>numeric(p,'qi',1.2)) ? fit(pts.map(p=>p.qi),1.2) : null;
  const yinRidge=fitPolynomialRidge(days,yin,{maxDay});
  const yangRidge=fitPolynomialRidge(days,yang,{maxDay});
  const forecast=balanceAt(forecastDay,yinGPR,yangGPR,qiGPR);
  const wrapGP=gp=>({...gp,predictAt:d=>gp.predictAt(d).rawMean});
  const models=[
    summarize('分段线性',baseline(days,yin,line),baseline(days,yang,line),forecastDay),
    summarize('二次岭回归',yinRidge,yangRidge,forecastDay),
    summarize('高斯过程',wrapGP(yinGPR),wrapGP(yangGPR),forecastDay),
  ];
  models[2].extrapolation=balanceText(forecast);
  const best=Math.min(...models.map(m=>m.walkRmse));
  for(const model of models) model.recommended=n>=4 && Math.abs(model.walkRmse-best)<1e-10;
  return {...input,lastDay,maxDay,forecastDay,yinGPR,yangGPR,qiGPR,yinRidge,yangRidge,forecast,models};
}
