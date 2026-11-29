import { CLASSIC, POINT, ROUTE } from "./atlas-reference.js";
import { TEACHING_POINTS } from "./point-catalog.js";
import { ST_POINTS } from "./stomach-atlas.js";
import { STANDARD_POINTS } from "./standard-point-index.js";
import { LESSONS } from "./yangqi-lessons.js";

const standardPdf = "https://www.ntcamsac.ac.cn/upload/std_info/202306192125376309.pdf";
const known = new Map(TEACHING_POINTS.map(p => [p.meridian, p.meridianName]));
const routes = ["LU","LI","ST","SP","HT","SI","BL","KI","PC","TE","GB","LR","DU","RN"];
const stomach = new Map(ST_POINTS.map(p => [p.id,p.location]));
const modelCodes = new Set(Object.keys(POINT));
const pointRows = STANDARD_POINTS.map(([id,name,pinyin,region,page,landmarks]) => {
  const prefix = id.match(/^[A-Z]+/)[0];
  const meridian = ({GV:"DU",CV:"RN"})[prefix] || prefix;
  const meridianName = known.get(meridian);
  const clause = "5."+(routes.indexOf(meridian)+1)+"."+id.slice(prefix.length);
  const text = POINT[id] || stomach.get(id) || `在${region}辨认本穴。对照条文及同经相邻穴，记录教师选定的体表标志。`;
  return {id,name,pinyin,region,landmarks,meridian,meridianName, text, kind:"经穴", anchored:modelCodes.has(id),
    source:"GB/T 12346—2021 §"+clause, url:standardPdf+"#page="+page,
    note:modelCodes.has(id)?"模型已有示范点。先在人体上辨认体表标志，再换到另一视角复点。":"本穴可由教师标记。查阅定位原文后，在备课区点选本节课的体表参照。",
    prompt:`转动模型后，你用哪个${region}标志找回${name}？`};
});

const wei = {id:"wei",name:"足少阴入肾",region:"踝区",meridian:"KI",meridianName:known.get("KI"),kind:"经典",
  source:LESSONS.wei.source,url:LESSONS.wei.url,extra:LESSONS.wei.extra,text:"其始入于阴，常从足少阴注于肾。",
  note:"沿下肢内侧观察体表实线，再看它在腰腹内转向肾的虚线。换一个视角找回同侧内踝。",prompt:"哪一段是体表观察，哪一段表示经文的接续次序？"};
export const TASKS = new Map([wei,...pointRows].map(x=>[x.id,x]));

const routeItems = routes.map(key => {
  const points = pointRows.filter(p=>p.meridian===key && p.anchored);
  return {id:"route-"+key, name:known.get(key), meridianName:known.get(key), kind:"经脉",text:ROUTE[key],
    source:key==="RN"||key==="DU"?"GB/T 12346—2021 · 任督脉穴":"《灵枢·经脉》",
    url:key==="RN"||key==="DU"?points[0].url:CLASSIC,related:points.map(p=>p.id),
    note:"依次辨认下列示范穴，追踪它们之间的体表走向。",prompt:"转到另一侧后，用一个体表标志说明经脉经过的位置。"};
});

const book = "https://openstax.org/books/anatomy-and-physiology-2e/pages/";
const landmarks = [
  ["肩带与锁骨","胸肩","8-1-the-pectoral-girdle","从胸骨端沿锁骨向外追踪至肩峰，再转到背面观察肩胛骨。","怎样从锁骨向外区分肩峰与上臂？","LU1"],
  ["肘、前臂与桡尺骨","肘腕","8-2-bones-of-the-upper-limb","先辨认拇指侧的桡骨和小指侧的尺骨，再比较肘前、肘后两个视角。","转到背面后，桡侧和尺侧怎样辨认？","LU5","SI8"],
  ["骨盆与髋部","髋臀","8-3-the-pelvic-girdle-and-pelvis","在正面辨认髂嵴，旋至侧后方比较骨盆外缘和大腿近端的位置。","如何用骨盆和股骨的位置描述臀外侧？","GB30"],
  ["膝前与腘窝","膝部","8-4-bones-of-the-lower-limb","先在前面找髌骨，再转到背面找同一高度的膝后区域。","从膝前转到膝后，哪些骨性参照还看得见？","ST36","BL40"],
  ["内外踝与足背","踝足","8-4-bones-of-the-lower-limb","从胫骨向下追踪内踝，再沿腓骨观察外踝。比较足背与足底的朝向。","太溪和太冲分别要从哪个方向观察？","KI3","LR3"],
  ["脊柱与胸廓","颈背","7-3-the-vertebral-column","从后正中线分辨颈、胸、腰段，观察旁线与正中线之间的距离变化。","腰背正中线和旁侧的示范标记分别是什么？","GV4","BL23"],
];
const anatomy = landmarks.map(([name,region,chapter,text,prompt,...related])=>({
  id:"bone-"+related[0],kind:"解剖",name,region,text,prompt,related,
  note:"在结构图谱打开骨架后按观察顺序辨认，再回到示教台选取体表参照。",
  source:"OpenStax · Anatomy and Physiology 2e",url:book+chapter
}));

const comparisons = [
  ["肘横纹两侧的尺泽与曲泽","肘前","LU5","PC3","同一肘横纹附近，先辨认肱二头肌腱，再分别指向它的桡侧与尺侧。","换视角后，哪一侧更靠近拇指？"],
  ["腕掌侧的太渊与神门","手腕","LU9","HT7","沿腕掌侧横纹从拇指侧观察到小指侧，再对照两个穴名。","从手背看过去，如何避免把两侧认反？"],
  ["腹部正中与旁线","腹部","CV12","ST25","先找到脐与前正中线，再分别比较两个示范点的高度和横向位置。","哪一个点在正中线上？怎样描述另一个点相对脐的位置？"],
  ["正中腰部与肾俞","腰背","GV4","BL23","从背面辨认腰椎正中，比较同一腰椎层面附近的正中点与双侧点。","哪些标记成对出现？"],
  ["膝前与膝后的换位辨认","膝部","ST36","BL40","先从前外侧观察胫骨近端，再转到膝后，找腘横纹。","两处参照是否能从同一视角完整看清？"],
  ["足底与内踝的观察顺序","踝足","KI1","KI3","先从足底辨认前部，再沿内侧转到内踝后方。","只看正面，哪一处更容易被足部遮住？"],
];
const drills = comparisons.map(([name,region,a,b,text,prompt])=>({
  id:"compare-"+a,kind:"对照练习",name,region,text,prompt,related:[a,b],source:TASKS.get(a).source,
  url:TASKS.get(a).url, pairedSource:TASKS.get(b),note:"任选下方一穴开始示教，换位复点后，再用另一穴讲评差异。"
}));
const classics = ["pivot","branches"].map(id=>({id,kind:"经典",name:LESSONS[id].name,text:LESSONS[id].excerpt,
  note:LESSONS[id].note,source:LESSONS[id].source,url:LESSONS[id].url,link:"yangqi.html?lesson="+id}));
export const MATERIALS = [wei,...drills,...routeItems,...anatomy,...classics,...pointRows];
