import { TASKS } from "./teaching-library.js";
import { REVIEW, download, readDistance, validReference } from "./teaching-record.js";

const $=id=>document.getElementById(id);
const seen=new Set(), groups=new Map();

function accept(record) {
  const ref=record?.reference, task=TASKS.get(record?.task);
  if (record?.schema!==REVIEW || !task || !["male","female"].includes(record.sex) ||
      !/^([a-f0-9]{64})\/([a-f0-9]{64})$/.test(record.fingerprint) ||
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(record.id) ||
      !Number.isFinite(Date.parse(record.submittedAt)) || !["teacher","projection"].includes(record.origin) ||
      !validReference(ref) || !validReference(record.answer) ||
      (task.id==="wei" && (!["foot-kidney","heart-lung","spleen-kidney"].includes(record.direction) ||
        record.spatial?.question!=="locate-kidney" || !["A","B"].includes(record.spatial?.selected) || !["A","B"].includes(record.spatial?.kidney)))) throw new Error("记录无效");
  const distance=readDistance(record);
  if (!Number.isFinite(distance)) throw new Error("距离无效");
  if (seen.has(record.id)) return false;
  const key=JSON.stringify([task.id,record.sex,record.fingerprint,ref.face,ref.weights]);
  const group=groups.get(key) || {name:task.name,sex:record.sex,face:ref.face,hash:record.fingerprint.slice(0,8),count:0,total:0,misses:0,spatialMisses:0,quiz:task.id==="wei"};
  group.count++;
  group.total+=distance;
  if (group.quiz && record.direction!=="foot-kidney") group.misses++;
  if (group.quiz && record.spatial.selected!==record.spatial.kidney) group.spatialMisses++;
  seen.add(record.id);
  groups.set(key,group);
  return true;
}
$("review-files").onchange=async event=>{
  const files=Array.from(event.target.files); event.target.value="";
  if(!files.length) return;
  let added=0,duplicates=0,rejected=0;
  event.target.disabled=true;
  for(const file of files) {
    try {
      if(file.size>65536) throw new Error("文件过大");
      if(accept(JSON.parse(await file.text()))) added++; else duplicates++;
    } catch { rejected++; }
  }
  event.target.disabled=false;
  $("review-status").textContent="本次新增 "+added+" 条，重复 "+duplicates+" 条，无法使用 "+rejected+" 份。共 "+seen.size+" 条作答。";
  $("review-groups").replaceChildren(...[...groups.values()].map(g=>{
    const li=document.createElement("li");
    li.textContent=g.name+" · "+(g.sex==="male"?"男模":"女模")+" "+g.hash+" · 网格面 "+g.face+"。"+
      g.count+" 次作答，平均两点距离占体高 "+(g.total/g.count).toFixed(2)+"%。"+(g.quiz?"换位辨认答错 "+g.spatialMisses+" 次，经文次序答错 "+g.misses+" 次。":"");
    return li;
  }));
};

const form=$("pilot-form");
const fmt=new Intl.NumberFormat("zh-CN",{maximumFractionDigits:2});
function timings() {
  const before=$("pilot-before").valueAsNumber, after=$("pilot-after").valueAsNumber, setup=$("pilot-setup").valueAsNumber;
  const measured=Number.isFinite(before)&&before>=0&&Number.isFinite(after)&&after>=0;
  const hasSetup=$("pilot-setup").value!=="";
  const diff=before-after;
  const sessions=hasSetup && Number.isFinite(setup) && setup>=0 && diff>0 ? Math.ceil(setup/diff) : null;
  return {before,after,setup,hasSetup,diff,measured,sessions};
}
function update() {
  const t=timings();
  let result="填写两次实际用时后显示本次差额。";
  if(t.measured) {
    result=t.diff===0 ? "本次两种备课方式用时相同。" :
      "本次使用平台"+(t.diff>0?"少用 ":"多用 ")+fmt.format(Math.abs(t.diff))+" 分钟。";
    if(t.sessions!==null) result+="若每次均维持本次差额，抵回一次性投入需 "+t.sessions+" 次备课。";
  }
  $("pilot-result").textContent=result;
  $("pilot-export").disabled=!t.measured || !form.checkValidity();
}
form.oninput=update;
form.onsubmit=event=>{
  event.preventDefault();
  if(!form.reportValidity()) return;
  const t=timings();
  if(!t.measured) return;
  const header="schema,lesson,observation_date,order,text_prep_min,platform_prep_min,difference_min,setup_training_min,conditional_reuses";
  const row=["prep_observation_v1","wei",$("pilot-date").value,$("pilot-order").value,t.before,t.after,
    Number(t.diff.toFixed(6)),t.hasSetup?t.setup:"",t.sessions??""];
  download("足少阴带教_备课实测_"+$("pilot-date").value+".csv","\uFEFF"+header+"\r\n"+row.join(",")+"\r\n","text/csv;charset=utf-8");
};
