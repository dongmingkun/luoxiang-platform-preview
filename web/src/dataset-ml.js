import { benchmarkTimeSeriesModels, balanceText } from './time-series.mjs';

export function initDatasetML(pause) {
  const card = document.getElementById("ds-ml-card");
  const canvas = document.getElementById("ds-ml-canvas");
  const tbody = document.getElementById("ds-ml-tbody");
  const badge = document.getElementById("ds-ml-badge");
  const btnProj = document.getElementById("ds-ml-project");
  const lsSlider = document.getElementById("ds-ml-ls");
  const lsVal = document.getElementById("ds-ml-ls-val");
  if (!card || !canvas || !tbody) return () => {};

  let activeCase = null;
  let activeScene = null;
  let lastBench = null;
  let lengthScale = 16;

  function drawChart(bench) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect.width || 320));
    const h = 152;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const padL = 28, padR = 12, padT = 16, padB = 20;
    const pw = w - padL - padR;
    const ph = h - padT - padB;
    const toX = d => padL + (d / Math.max(1, bench.maxDay)) * pw;
    const toY = v => padT + ph - ((Math.max(0.05, Math.min(0.98, v)) - 0.05) / 0.93) * ph;

    // 外推区背景
    const xLast = toX(bench.lastDay);
    ctx.fillStyle = "rgba(186, 138, 48, 0.10)";
    ctx.fillRect(xLast, padT, padL + pw - xLast, ph);

    ctx.strokeStyle = "rgba(14, 77, 66, 0.12)";
    ctx.lineWidth = 1;
    [0.2, 0.5, 0.8].forEach(v => {
      const y = toY(v);
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(padL + pw, y); ctx.stroke();
    });

    ctx.save();
    ctx.strokeStyle = "rgba(158, 107, 36, 0.65)";
    ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(xLast, padT); ctx.lineTo(xLast, padT + ph); ctx.stroke();
    ctx.restore();

    const drawGP = (gp, col, fill) => {
      ctx.beginPath();
      gp.curve.forEach((p, i) => i === 0 ? ctx.moveTo(toX(p.day), toY(p.upper95)) : ctx.lineTo(toX(p.day), toY(p.upper95)));
      for (let i = gp.curve.length - 1; i >= 0; i--) ctx.lineTo(toX(gp.curve[i].day), toY(gp.curve[i].lower95));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      gp.curve.forEach((p, i) => i === 0 ? ctx.moveTo(toX(p.day), toY(p.mean)) : ctx.lineTo(toX(p.day), toY(p.mean)));
      ctx.stroke();

      gp.days.forEach((d, i) => {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(toX(d), toY(gp.values[i]), 3.2, 0, Math.PI * 2); ctx.fill();
      });
    };

    // 岭回归虚线对照（阳参数）
    ctx.save();
    ctx.strokeStyle = "rgba(142, 76, 217, 0.72)";
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    bench.yangRidge.curve.forEach((p, i) => i === 0 ? ctx.moveTo(toX(p.day), toY(p.mean)) : ctx.lineTo(toX(p.day), toY(p.mean)));
    ctx.stroke();
    ctx.restore();

    drawGP(bench.yinGPR, "#269ad0", "rgba(38, 154, 208, 0.14)");
    drawGP(bench.yangGPR, "#d97732", "rgba(217, 119, 50, 0.16)");

    ctx.fillStyle = "#3a524b";
    ctx.font = "9.5px 'Microsoft YaHei', sans-serif";
    ctx.fillText("0.8", 4, toY(0.8) + 3);
    ctx.fillText("0.5", 4, toY(0.5) + 3);
    ctx.fillText("0.2", 4, toY(0.2) + 3);
    ctx.fillText("0d", toX(0) - 4, h - 5);
    ctx.fillText(`${bench.lastDay}d`, xLast - 8, h - 5);
    ctx.fillText(`${bench.maxDay}d`, toX(bench.maxDay) - 16, h - 5);
    ctx.fillStyle = "#8a5a18";
    ctx.fillText(`GPR 后验区间`, xLast + 4, 11);
    ctx.fillStyle = "#269ad0"; ctx.fillText("●阴GPR", padL + 2, 11);
    ctx.fillStyle = "#d97732"; ctx.fillText("●阳GPR", padL + 46, 11);
    ctx.fillStyle = "#8a4cd9"; ctx.fillText("---阳Ridge", padL + 90, 11);
  }

  const count = document.getElementById('ds-ml-count');
  let frame = 0;
  const dayLabel = n => Number(n.toFixed(3)).toLocaleString('zh-CN',{useGrouping:false});
  function render() {
    lastBench = null;
    tbody.replaceChildren();
    btnProj.disabled = true;
    if (!activeCase?.series?.length) { card.hidden=true; return; }
    card.hidden=false;
    const bench = benchmarkTimeSeriesModels(activeCase.series,{lengthScale});
    const {days,forecast,forecastDay,dropped,sourceCount,subsampled,walkCount}=bench;
    const info = [`原表 ${sourceCount} 点`,`拟合 ${days.length} 点`,`滚动 ${walkCount} 次`];
    if (dropped) info.push(`缺项或异常 ${dropped} 点不参与`);
    if (subsampled) info.push(`按时间顺序等距抽样，另 ${subsampled} 点仅供查表`);
    if (!bench.qiGPR) info.push('气通道未拟合');
    canvas.hidden=!forecast;
    lsSlider.disabled=!forecast;
    btnProj.textContent='需要三维模型及完整的末次采样';
    badge.textContent='至少需要 3 个有效采样点';
    if (forecast) {
      lastBench=bench;
      const label=dayLabel(forecastDay);
      badge.textContent=`第 ${label} 天 · ${balanceText(forecast)}`;
      drawChart(bench);
      for (const m of bench.models) {
        const row=tbody.insertRow();
        if (m.recommended) row.className='is-best';
        for(const value of [m.name,m.rmse.toFixed(3),m.walkRmse.toFixed(3),m.extrapolation]) {
          row.insertCell().textContent=value;
        }
        row.cells[1].title=`留一平均绝对误差 ${m.mae.toFixed(3)}`;
      }
      const last=activeCase.series.at(-1);
      if (activeScene && forecast.qi && last.day===bench.lastDay && !last.imputed?.length) {
        btnProj.disabled=false;
        btnProj.textContent=`将第 ${label} 天的阴、阳、气外推值投射至 3D`;
        info.push('其余参数保持末次采样值');
      } else if (!activeScene) {
        btnProj.textContent='接入三维模型后可投射';
      }
    }
    count.textContent=info.join(' · ');
  }

  lsSlider.addEventListener("input",()=>{
    lengthScale=Number(lsSlider.value);
    lsVal.textContent=`${lengthScale}d`;
    btnProj.disabled=true;
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(render);
  });

  btnProj.addEventListener("click",()=>{
    if (!lastBench?.forecast.qi || !activeScene || btnProj.disabled) return;
    pause();
    const f=lastBench.forecast;
    const {blood,stagnation,inflammation,blockedMeridian}=activeCase.series.at(-1);
    activeScene.setQiField?.(true,1.05);
    activeScene.setState({yin:f.yin.mean,yang:f.yang.mean,qi:f.qi.mean,
      blood,stagnation,inflammation,blockedMeridian},activeCase.organs,activeCase.meridians);
    document.getElementById('view-state').textContent=`3D 外推 · 第 ${dayLabel(f.day)} 天 · ${balanceText(f)}，原表未改动`;
  });

  return (caseItem,scene)=>{
    const changed=caseItem!==activeCase;
    activeCase=caseItem;
    activeScene=scene;
    cancelAnimationFrame(frame);
    render();
    if (changed && activeCase && (location.hash==='#ds-ml-card' || new URLSearchParams(location.search).get('ml')==='1')) {
      requestAnimationFrame(()=>card.scrollIntoView({block:'nearest'}));
    }
  };
}
