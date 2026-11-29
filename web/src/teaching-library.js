import { MATERIALS, TASKS } from "./teaching-materials.js";
export { TASKS };
export { STANDARD } from "./atlas-reference.js";

function fold(text) {
  return text.normalize("NFKD").replace(/\p{Mark}/gu,"").toLowerCase().replace(/[\s_.\-·]+/g,"");
}
function node(tag, value, className) {
  const el = document.createElement(tag);
  if (value) el.textContent = value;
  if (className) el.className = className;
  return el;
}
function button(text, action) {
  const el=node("button",text); el.type="button"; el.onclick=action; return el;
}
function link(label, url) {
  const a=node("a",label,"quiet-link"); a.href=url;
  if (url.startsWith("https://")) {a.target="_blank"; a.rel="noopener";}
  return a;
}
export function mountLibrary(onPractice,onSequence) {
  const $ = id => document.getElementById(id);
  const catalog=MATERIALS.map(item=>({item,terms:fold([item.id,item.name,item.pinyin,item.region,
    item.meridianName,item.kind,item.text,item.source,...(item.landmarks||[]),...(item.related||[]).map(id=>TASKS.get(id)?.name)].filter(Boolean).join(" "))}));
  let kind="全部", matches=[], offset=0, selected;
  const pageSize=8, filterHost=document.querySelector(".library-filters");
  for (const label of ["全部","经穴","经脉","解剖","对照练习","经典"]) {
    const chip=button(label,()=>{kind=label;filter();});
    chip.dataset.kind=label;filterHost.append(chip);
  }
  function detail(item) {
    selected=item;
    const host=$("library-detail"); host.replaceChildren();
    for (const row of $("library-results").children) row.setAttribute("aria-pressed",String(row.dataset.id===item?.id));
    if (!item) {
      host.append(node("h3","没有匹配的素材"),node("p","可以换一个穴名、部位，或清除筛选。"),
        button("清除筛选",()=>{$("library-query").value="";kind="全部";filter();}));
      return;
    }
    host.append(node("span",[item.kind,item.region,item.meridianName].filter(Boolean).join("　·　"),"material-meta"),
      node("h3",item.name),node("p",item.pinyin ? item.id+"　"+item.pinyin : "","material-code"),
      node("p",item.text,"material-observe"));
    if (item.landmarks?.length) host.append(node("h4","原文中的体表参照"),node("p",item.landmarks.join(" · ")));
    if (item.prompt) host.append(node("h4","课堂提问"),node("p",item.prompt));
    if (item.note) host.append(node("h4","示教安排"),node("p",item.note));
    const source=node("p",null,"material-source");
    source.append(link(item.source+" ↗",item.url));
    if (item.pairedSource) source.append(link(item.pairedSource.source+" ↗",item.pairedSource.url));
    if (item.kind==="解剖") source.append(link("打开人体结构图谱","structure.html"));
    host.append(source);
    const actions=node("div",null,"material-actions");
    const play=button("素材全部演示",()=>onSequence([item])); play.className="material-play"; actions.append(play);
    if (item.link) actions.append(link("进入阳气课堂 →",item.link));
    else if (item.related) for (const id of item.related) {
      actions.append(button("示教 "+TASKS.get(id).name+" "+id,()=>onPractice(id)));
    } else actions.append(button("用于本次示教",()=>onPractice(item.id)));
    host.append(actions);
    if (item.kind==="经穴") {
      const [,prefix,number]=item.id.match(/^([A-Z]+)(\d+)$/);
      const neighbors=[Number(number)-1,Number(number)+1].map(n=>TASKS.get(prefix+n)).filter(Boolean);
      const nav=node("nav",null,"material-neighbors"); nav.setAttribute("aria-label","同经相邻穴");
      nav.append(node("span","同经相邻穴"));
      for (const next of neighbors) {
        const a=link(next.name+" "+next.id,"lab.html?material="+next.id+"#source-library");
        a.onclick=event=>{
          if (event.ctrlKey||event.metaKey||event.shiftKey||event.altKey) return;
          event.preventDefault(); $("library-query").value=next.id; filter(); $("library-query").focus({preventScroll:true});
        };
        nav.append(a);
      }
      host.append(nav);
    }
  }
  function render() {
    const list=$("library-results");list.replaceChildren();
    const visible=matches.slice(offset,offset+pageSize);
    for (const {item} of visible) {
      const row=button("",()=>detail(item));row.dataset.id=item.id;
      row.append(node("span",item.name),node("small",item.kind==="经穴"?item.id:item.kind));list.append(row);
    }
    $("library-count").textContent=matches.length+" 条素材";
    $("play-matches").textContent="连播筛选结果（"+matches.length+"）";
    $("play-matches").disabled=!matches.length;
    $("library-page").textContent=matches.length ? `${1+offset/pageSize} / ${Math.ceil(matches.length/pageSize)}` : "0 / 0";
    $("library-prev").disabled=!offset;$("library-next").disabled=offset+pageSize>=matches.length;
    detail(visible.find(e=>e.item===selected)?.item || visible[0]?.item);
  }
  function filter() {
    const q=$("library-query").value.trim().replace(/([a-z]{2})[\s-]+(?=\d)/gi,"$1");
    const words=q.split(/\s+/).map(fold).filter(Boolean);
    matches=catalog.filter(({item,terms})=>(kind==="全部"||item.kind===kind)&&words.every(w=>terms.includes(w)));
    if (q) {
      const query=fold(q);
      const rank=({item})=>[item.id,item.name,item.pinyin].some(t=>t&&fold(t)===query)?0:1;
      matches.sort((a,b)=>rank(a)-rank(b));
    }
    offset=0;
    for (const chip of filterHost.children) chip.setAttribute("aria-pressed",String(chip.dataset.kind===kind));
    render();
  }
  $("library-prev").onclick=()=>{offset-=pageSize;render();};
  $("library-next").onclick=()=>{offset+=pageSize;render();};
  $("library-query").oninput=filter;
  $("play-matches").onclick=()=>onSequence(matches.map(({item})=>item));
  const requested = new URLSearchParams(location.search).get("material");
  if (TASKS.has(requested)) $("library-query").value=requested;
  filter();
}
