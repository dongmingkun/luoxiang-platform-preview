// 对照日固定为原表中的一个点。时间轴可选采样或插值，缺失与截断字段不计算差值。
const metrics=[
  ['yin','阴','#88d6f7'],['yang','阳','#ffba74'],['qi','气','#65e0c0'],
  ['blood','血','#ff9e9a'],['stagnation','瘀滞','#bdaaee'],
];

export function mountComparison({loadDemo,jump}) {
  const byId=id=>document.getElementById(id);
  const panel=byId('compare-panel'), host=byId('dataset-3d'), box=byId('compare-rows');
  const reference=byId('compare-reference'),toggle=byId('compare-toggle');
  const shell=host.querySelector('.dataset-stage-shell');
  const canvas=host.querySelector('.dataset-canvas');
  const title=host.querySelector('.ds-stage-head h2');
  const initial=title.textContent;
  const format=day=>Number(day.toFixed(3)).toLocaleString('zh-CN',{useGrouping:false});
  let locked=false,active=null,snapshot=null;
  const rows=metrics.map(([key,name,color])=>{
    const row=document.createElement('div');
    row.className='cmp-line';
    row.style.setProperty('--metric',color);
    row.innerHTML=`<strong>${name}</strong><span class="cmp-base"></span>
      <div class="cmp-track" aria-hidden="true"><i></i><b></b></div><span class="cmp-now"></span><span class="cmp-delta"></span>`;
    box.append(row);
    return {key,base:row.querySelector('.cmp-base'),now:row.querySelector('.cmp-now'),
      delta:row.querySelector('.cmp-delta'),fill:row.querySelector('i'),marker:row.querySelector('b')};
  });

  function update() {
    if (!snapshot || !active || panel.hidden) return;
    const {day,state,imputed,exact}=snapshot;
    const base=active.series[reference.selectedIndex];
    if (!base) return;
    byId('compare-readout').textContent=`第 ${format(day)} 天 · ${exact?'采样':'插值'}`;
    for (const {key,base:prior,now,delta,fill,marker} of rows) {
      const x=base.imputed.includes(key) ? null : base[key];
      const y=imputed.includes(key) ? null : state[key];
      const diff=x===null || y===null ? null : Number((y-x).toFixed(2));
      prior.textContent=x===null ? '—' : x.toFixed(2);
      now.textContent=y===null ? '—' : y.toFixed(2);
      delta.textContent=diff===null ? '—' : (diff>0?'+':'')+diff.toFixed(2);
      fill.style.width=`${(y??0)*100/1.2}%`;
      marker.hidden=x===null;
      marker.style.left=`${(x??0)*100/1.2}%`;
    }
  }
  function setPanel(open) {
    panel.hidden=!open;
    shell.classList.toggle('is-comparing',open);
    canvas.setAttribute('aria-hidden',String(open));
    canvas.inert=open;
    toggle.setAttribute('aria-pressed',String(open));
    toggle.textContent=open?'返回三维':'参数对照';
    toggle.hidden=locked;
    title.textContent=open?'阴阳气血 · 采样对照':initial;
    host.setAttribute('aria-label',open?'数据推演与采样对照':'数据驱动三维视图');
    update();
  }

  toggle.addEventListener('click',()=>setPanel(panel.hidden));
  reference.addEventListener('change',update);
  byId('compare-demo').addEventListener('click',loadDemo);
  byId('compare-go-start').addEventListener('click',()=>jump(active.startDay));
  byId('compare-go-end').addEventListener('click',()=>jump(active.endDay));
  return {
    noModel() {
      locked=true;
      byId('compare-note').textContent='未接入三维模型 · 可使用原表与时间轴';
      host.querySelector('.ds-stage-tools').hidden=true;
      document.querySelector('.layers-card').hidden=true;
      setPanel(true);
    },
    showModel() { if (!locked) setPanel(false); },
    setCase(item) {
      active=item; snapshot=null;
      byId('compare-empty').hidden=true;
      byId('compare-data').hidden=false;
      reference.replaceChildren(...item.series.map((p,i)=>new Option(`第 ${format(p.day)} 天${p.imputed.includes('day')?'（行号）':''}`,String(i))));
      reference.selectedIndex=0;
    },
    setTime(day,state,a,b,t) {
      const atLeft=a===b || t===0,atRight=t===1;
      const imputed=atLeft ? a.imputed : atRight ? b.imputed : [...a.imputed,...b.imputed];
      snapshot={day,state,imputed,exact:atLeft || atRight};
      update();
    },
  };
}
