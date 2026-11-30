import * as THREE from "three";
import { TCMScene3D } from "./scene3d.js?v=20261130fix";
import { LessonRoutes } from "./yangqi-routes.js?v=20261130yangqi";
import { LESSONS } from "./yangqi-lessons.js";
import { readRelease, canLoad, statusText, fingerprint, verifiedAssets } from "./model-release.js?v=20261130fix";
import { TeachingSurface } from "./teaching-surface.js?v=20261130depth";
import { makeBodyLocator } from "./body-locator.js";
import { mountMaterialDeck } from "./material-deck.js";
import { onModelTap, settleViewMotion } from "./view-navigation.js";
import { TASKS, mountLibrary } from "./teaching-library.js";
import { PLAN, REVIEW, download, readDistance } from "./teaching-record.js";

const $ = id => document.getElementById(id);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const panel = $("lab-canvas");
const sexButtons = [...document.querySelectorAll("[data-sex]")];
const cameras = [...document.querySelectorAll("[data-camera]")];
const select = $("practice-point");
let scene, routes, surface, release, reference, answer, result;
let phase="teach", sex="male", origin="projection", task=TASKS.get("wei"), marking=false, loading=true;
let kidneyLetter="A";
let reviewOrgans=false;
let anchor, channel, locate, classicSlide=null;
let bonePreview=false, shownMaterial;
const stage=document.querySelector(".model-stage");
const leaders=["source","region","answer","peer"].map(name=>({
  name, group:document.querySelector('[data-leader="'+name+'"]'), tag:document.querySelector('[data-tag="'+name+'"]'),
}));
const screenPoint=new THREE.Vector3();
const sexName = value => value === "female" ? "女模" : "男模";
const ORGAN_SAFETY_PROFILES = {
  Lungs: { zh: "肺 · 胸膜腔高危区", risk: "high", caution: "胸背体表下紧邻肺与胸膜腔，教学强调斜刺或平刺，严防直刺过深引起气胸。" },
  Heart: { zh: "心 · 心包与大血管高危区", risk: "high", caution: "心前区深层紧邻心包与大血管，属高危解剖纵深区，教学须重点强调浅刺避让。" },
  Liver: { zh: "肝 · 右季肋实质脏器区", risk: "high", caution: "右肋缘下及季肋区深层邻近肝实质，须注意体表解剖标志与进针方向。" },
  Spleen: { zh: "脾 · 左季肋实质脏器区", risk: "high", caution: "左季肋深层为脾实质脏器，属教学重点避让区，须结合肋弓体表标志。" },
  Kidneys: { zh: "肾 · 腹膜后实质脏器区", risk: "high", caution: "腰脊两侧深层邻近肾脏，教学时须区分浅层竖脊肌与深层肾区纵深。" },
  Brain: { zh: "脑 · 颅腔禁区", risk: "high", caution: "头项部深层为颅脑与延髓区，头针教学仅限帽状腱膜层平刺。" },
  Trachea: { zh: "气管 · 颈前气道区", risk: "high", caution: "颈前正中深层为气管及颈部大血管，属高危解剖区。" },
  Airways: { zh: "支气管 · 纵隔深层区", risk: "high", caution: "胸骨及上背深层邻近主支气管与纵隔，须防范深刺。" },
  Stomach: { zh: "胃 · 上腹空腔脏器区", risk: "mid", caution: "上腹部体表下为腹壁肌层与胃壁，教学须结合体胖瘦差异评估纵深。" },
  Pancreas: { zh: "胰 · 腹膜后深层区", risk: "mid", caution: "上腹深层投影邻近胰腺，属腹腔深层脏器参照区。" },
  Gallbladder: { zh: "胆 · 右上腹脏器区", risk: "mid", caution: "右上腹深层邻近胆囊与肝下缘，需结合肋缘体表标志教学。" },
  SmallIntestine: { zh: "小肠 · 脐周腹腔区", risk: "mid", caution: "脐周腹壁下方为肠管与腹膜腔，教学须区分腹壁筋膜与腹腔深度。" },
  LargeIntestine: { zh: "大肠 · 侧腹腔区", risk: "mid", caution: "侧腹与下腹深层投影邻近结肠，需关注腹壁厚度个体差异。" },
  "Small intestine": { zh: "小肠 · 脐周腹腔区", risk: "mid", caution: "脐周腹壁下方为肠管与腹膜腔，教学须区分腹壁筋膜与腹腔深度。" },
  "Large intestine": { zh: "大肠 · 侧腹腔区", risk: "mid", caution: "侧腹与下腹深层投影邻近结肠，需关注腹壁厚度个体差异。" },
  Bladder: { zh: "膀胱 · 下腹耻骨上区", risk: "mid", caution: "下腹耻骨联合上方深层邻近膀胱，教学强调充盈状态下的解剖安全。" },
};
function analyzeAnatomicalDepth(pickRef) {
  if (!surface || !scene?.organs?.size || !pickRef) return null;
  const origin = surface.position(pickRef);
  const outward = surface.normal(pickRef);
  const inward = outward.clone().negate().normalize();
  const helper = Math.abs(inward.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  const t1 = new THREE.Vector3().crossVectors(inward, helper).normalize();
  const t2 = new THREE.Vector3().crossVectors(inward, t1).normalize();
  const tilt = 0.16;
  const dirs = [
    inward,
    inward.clone().addScaledVector(t1, tilt).normalize(),
    inward.clone().addScaledVector(t1, -tilt).normalize(),
    inward.clone().addScaledVector(t2, tilt).normalize(),
    inward.clone().addScaledVector(t2, -tilt).normalize(),
  ];
  const ray = new THREE.Raycaster();
  ray.near = 0.002;
  ray.far = surface.height * 0.22;
  const organEntries = [...scene.organs.entries()].filter(([, obj]) => obj?.mesh);
  for (const [, obj] of organEntries) obj.mesh.updateMatrixWorld(true);
  let best = null;
  for (const dir of dirs) {
    ray.set(origin, dir);
    for (const [key, obj] of organEntries) {
      const hits = ray.intersectObject(obj.mesh, true);
      if (hits.length && (!best || hits[0].distance < best.distance)) {
        best = { key, distance: hits[0].distance, point: hits[0].point.clone() };
      }
    }
  }
  const heightMm = sex === "female" ? 1620 : 1720;
  if (!best) {
    return {
      level: "safe",
      badge: "浅层/四肢肌骨区",
      organKey: null,
      organLabel: "未探测到直达高危胸腹脏器",
      depthText: "> 120 mm（无脏器碰撞）",
      depthMm: null,
      note: "沿当前体表落点法向向内探测，未命中心、肺、肝、肾等躯干深层脏器网格（常见于四肢远端或体表浅层区域）。教学仍须注意避开局部神经干与浅表血管。",
      origin,
      hitPoint: null,
    };
  }
  const depthMm = Number(((best.distance / surface.height) * heightMm).toFixed(1));
  const profile = ORGAN_SAFETY_PROFILES[best.key] || { zh: best.key, risk: "mid", caution: "该落点沿法向深层邻近脏器网格，教学时应结合三维断层理解解剖层次。" };
  const level = profile.risk === "high" && depthMm <= 55 ? "danger" : depthMm <= 95 ? "warn" : "safe";
  const badge = level === "danger" ? "高危脏器纵深预警" : level === "warn" ? "深层脏器邻近提醒" : "深层远距参照";
  return {
    level,
    badge,
    organKey: best.key,
    organLabel: profile.zh,
    depthText: `${depthMm} mm`,
    depthMm,
    note: profile.caution,
    origin,
    hitPoint: best.point,
  };
}
function renderSafetyCard(safety) {
  const card = $("review-safety");
  if (!card) return;
  if (!safety) {
    card.hidden = true;
    surface?.clearDepthProbe();
    return;
  }
  card.hidden = false;
  card.classList.remove("is-danger", "is-warn", "is-safe");
  card.classList.add("is-" + safety.level);
  $("safety-badge").textContent = safety.badge;
  $("safety-organ").textContent = safety.organLabel;
  $("safety-depth").textContent = safety.depthText;
  $("safety-note").textContent = safety.note;
  const link = $("safety-structure-link");
  if (link) {
    const qs = new URLSearchParams({ sex });
    if (safety.organKey) {
      qs.set("focus", safety.organKey);
      qs.set("slice", "y");
    }
    link.href = "structure.html?" + qs.toString();
  }
  if (safety.hitPoint) surface?.showDepthProbe(safety.origin, safety.hitPoint, safety.level);
  else surface?.clearDepthProbe();
}
const originName = () => origin === "teacher" ? "教师选定的体表位置" : "教学投影的体表参照";

function message(value="") { $("lab-message").textContent=value; }
const teachingView = mode => mode==="pan" ? "示教视图 · 可平移" : "示教视图 · 可旋转";
panel.addEventListener("tcm:drag-mode", event=>{
  if (surface && phase==="teach") $("stage-state").textContent=teachingView(event.detail);
});
function clearCameras() { cameras.forEach(b=>b.setAttribute("aria-pressed","false")); }
function preset(name) {
  scene.setCameraPreset(name,false);
  cameras.forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.camera===name)));
}
function moveCamera(target, offset) {
  scene.setAutoRotate(false);
  settleViewMotion(scene.controls);
  scene._cameraTween=null;
  scene.controls.target.copy(target);
  scene.camera.position.copy(target).add(offset);
  scene.controls.update();
  clearCameras();
}
function overview(oblique=false) {
  const height=surface.height;
  const y=scene.skin ? new THREE.Box3().setFromObject(scene.skin).min.y : 0;
  const dist=height / (2*Math.tan(THREE.MathUtils.degToRad(scene.camera.fov/2))) * 1.11;
  const angle=oblique ? 2.64 : -0.32;
  moveCamera(new THREE.Vector3(0,y+height*.5,0),new THREE.Vector3(Math.sin(angle)*dist,0.04,Math.cos(angle)*dist));
}
function focusReference() {
  if (!reference || !surface) return;
  const point=surface.position(reference);
  const normal=origin==="projection" && anchor?.userData.normal
    ? anchor.userData.normal.clone() : surface.face(reference.face).getNormal(new THREE.Vector3());
  const distance=surface.height * (/手|腕|足|踝|肘|指|膝|臂/.test(task.region) ? .33 : .46);
  const cameraSide=Math.sign(point.x)||1;
  const views=[normal,new THREE.Vector3(cameraSide*.55,.15,1),new THREE.Vector3(cameraSide,.12,.35),new THREE.Vector3(cameraSide*.55,.1,-1)];
  const target=point.clone().addScaledVector(normal,.003);
  const view=views.map(v=>v.normalize()).find(v=>!scene.bodySurface.occludes(point.clone().addScaledVector(v,distance),target)) || normal;
  moveCamera(point,view.multiplyScalar(distance));
}
function showFrame() {
  const teaching=phase!=="practice";
  const theory=classicSlide?.step || (task.id==="wei" ? LESSONS.wei.steps[1] : null);
  const organs=theory ? [theory.from,theory.to].filter(k=>scene?.organs.has(k)) : [];
  if (task.id==="wei" && !classicSlide && (phase==="practice" || reviewOrgans)) organs.push("Heart");
  const target=surface && reference && teaching ? surface.position(reference) : null;
  const canShowBones=Boolean(!theory && phase==="teach" && target && scene?.skeleton);
  const bones=canShowBones && bonePreview;
  $("bone-reference").hidden=!canShowBones;
  $("bone-reference").setAttribute("aria-pressed",String(bones));
  $("bone-reference").textContent=bones?"回看体表":"查看骨性参照";
  if (scene && surface) {
    scene.setOrganFilter(organs);
    scene.setVisualMode(bones || (theory && organs.length) ? "real" : "points");
    scene.setSkinOpacity(bones ? .06 : theory ? .15 : .35);
    scene.setSurfaceFocus(!theory && phase==="teach" ? target : null,surface.height*.085);
    surface.setBoneFocus(bones ? target : null);
    scene.setLayers({skin:true,organs:Boolean(organs.length),skeleton:bones,meridians:false,vessels:false,flow:false,clock:false,taiji:false});
    routes.group.visible=teaching && !reviewOrgans;
  }
  $("body-locator").hidden=!teaching || !reference || !surface || reviewOrgans;
  if (locate && !$("body-locator").hidden) locate(target);
  $("lab-flow").hidden=!teaching;
  $("lesson-strip").hidden=!teaching;
  $("stage-caption").textContent=!teaching ? "体表空间辨认" : theory ? "经典循行示教" : task.meridianName+"　/　"+task.region;
  $("feature-title").textContent=classicSlide ? classicSlide.item.name : theory ? "观察方向" : task.id+"　"+task.name;
  $("feature-text").textContent=theory ? (theory.from==="foot" ? "实线沿足少阴向上，虚线接至同侧肾参照" :
    theory.meridian || theory.route==="day" ? "沿亮线追踪体表走向，留意箭头指向" : theory.short+"　·　虚线表示经文方向") :
    (reference ? (task.landmarks?.join(" · ") || task.text) : "定位原文研读 · 本穴由教师自选参照");
  if (teaching) {
    const label=document.querySelector('[data-tag="source"]');
    const side=channel?.side==="L"?"左":channel?.side==="R"?"右":"";
    label.textContent=origin==="teacher"?"教师选点":task.id==="wei"?"太溪 KI3":side+task.name+" "+task.id;
  }
}
function projectLabels() {
  const w=panel.clientWidth, h=panel.clientHeight;
  for (const {name,group,tag} of leaders) {
    const target=name==="region" ? scene.organs.get("Kidneys")?.center : name==="peer" ? scene.organs.get("Heart")?.center : surface.markers[name==="source"?0:1].position;
    const visible=target && (name==="region" ? !classicSlide && (phase!=="review" || reviewOrgans) && task.id==="wei" : name==="peer" ? !classicSlide && (phase==="practice" || reviewOrgans) && task.id==="wei" :
      name==="source" ? reference && phase!=="practice" && !reviewOrgans : answer && phase!=="teach" && !reviewOrgans);
    if (visible) screenPoint.copy(target).project(scene.camera);
    const localPin=name==="source" && phase==="teach" && scene.visualMode==="points";
    const exposed=!localPin || !visible || !scene.bodySurface.occludes(scene.camera.position,target);
    if (localPin) surface.markers[0].visible=Boolean(visible && exposed);
    const show=visible && exposed && Math.abs(screenPoint.x)<.98 && Math.abs(screenPoint.y)<.98 && Math.abs(screenPoint.z)<=1;
    tag.hidden=!show;
    group.style.display=show?"":"none";
    if(!show) continue;
    const x=(screenPoint.x+1)*w/2, y=(1-screenPoint.y)*h/2;
    const left=name==="source" || name==="peer";
    const tx=left?12:w-tag.offsetWidth-12;
    const ty=Math.max(56,Math.min(h-48,y+(left?-20:16)));
    const end=left?tx+tag.offsetWidth:tx;
    tag.style.left=tx+"px"; tag.style.top=ty+"px";
    group.firstElementChild.setAttribute("d",`M ${x} ${y} L ${end+(left?13:-13)} ${ty} H ${end}`);
    group.lastElementChild.setAttribute("cx",x); group.lastElementChild.setAttribute("cy",y);
  }
}
function updateControls() {
  const available=Boolean(surface) && !loading;
  scene?.navigation?.setAvailable(available);
  $("begin-practice").disabled=!available || !reference || marking || Boolean(classicSlide);
  $("mark-reference").disabled=!available || Boolean(classicSlide);
  $("mark-reference").setAttribute("aria-pressed",String(marking));
  $("mark-reference").textContent=marking ? "取消选点" : "在体表另选示教点";
  $("export-plan").disabled=!available || !reference || marking;
  $("import-plan").disabled=loading || !surface;
  select.disabled=loading || phase!=="teach";
  for (const b of sexButtons) {
    b.disabled=loading || phase!=="teach" || !canLoad(release,b.dataset.sex);
    b.setAttribute("aria-pressed",String(b.dataset.sex===sex));
    b.title=statusText(release,b.dataset.sex);
  }
  cameras.forEach(b=>b.disabled=!available);
  $("lab-recenter").disabled=!available;
  $("look-at").disabled=!available || phase==="practice" || !reference;
  $("submit-practice").disabled=!answer || (task.id==="wei" && (!document.querySelector("input[name=direction]:checked") || !document.querySelector("input[name=spatial]:checked")));
  panel.dataset.picking=String(marking || phase==="practice");
}
function showPhase(next, focus=true) {
  if (phase!==next) reviewOrgans=false;
  phase=next;
  marking=false;
  const ids=["teach","practice","review"];
  for (const [i,id] of ids.entries()) {
    $(id+"-body").hidden=id!==next;
    const li=document.querySelectorAll(".progress-steps li")[i];
    if (id===next) li.setAttribute("aria-current","step"); else li.removeAttribute("aria-current");
  }
  $("lesson-type").textContent=next==="teach" ? (task.id==="wei" ? "卫气昼夜 · 专题带教" : task.meridianName) : "体表空间辨认";
  $("task-title").textContent=next==="teach" ? (task.id==="wei" ? "从足少阴读到肾" : task.name+" · 体表参照") :
    next==="practice" ? "从新视角找回示教点" : "把两个落点放在一起";
  $("model-title").textContent=next==="practice" ? "独立复点" : task.name;
  $("stage-state").textContent=!surface ? (loading ? "正在核对模型文件" : "原文阅读") : next==="practice" ? "换位练习 · 示教标记已隐藏" :
    next==="review" ? "讲评视图 · 两点对照" : teachingView(scene.renderer.domElement.dataset.dragMode);
  $("stage-key").hidden=!surface || (next==="practice" && !answer);
  $("stage-key").firstElementChild.hidden=next==="practice" || !reference;
  $("student-key").hidden=next==="teach" || !answer;
  $("source-library").hidden=next==="practice";
  $("mobile-answer").hidden=next!=="practice";
  $("direction-field").hidden=task.id!=="wei";
  $("spatial-field").hidden=task.id!=="wei";
  const peerLetter=kidneyLetter==="A"?"B":"A";
  document.querySelector('[data-tag=region]').textContent=next==="practice" ? "参照 "+kidneyLetter : reviewOrgans ? kidneyLetter+" · 肾" : "腰部 · 肾参照";
  document.querySelector('[data-tag=peer]').textContent=reviewOrgans ? peerLetter+" · 心" : "参照 "+peerLetter;
  $("review-organs").hidden=next!=="review" || task.id!=="wei";
  $("review-organs").setAttribute("aria-pressed",String(reviewOrgans));
  $("review-organs").textContent=reviewOrgans ? "收起脏器对照" : "回看本题的两个脏器";
  if (classicSlide && next==="teach") {
    $("task-title").textContent=classicSlide.step.title;
    $("model-title").textContent=classicSlide.step.short;
    $("lesson-type").textContent=classicSlide.item.name;
    $("stage-key").hidden=true;
  }
  showFrame();
  if (next !== "review") renderSafetyCard(null);
  surface?.show(next==="practice" ? null : reference, next==="teach" ? null : answer);
  if(surface) projectLabels();
  updateControls();
  if (focus) $("task-title").focus({preventScroll:true});
}
function defaultReference() {
  if (!surface) return null;
  const code=task.id==="wei"?"KI3":task.id;
  const channels=scene.meridians.meridians.filter(m=>m.referenceId===task.meridian);
  const kidneySide=Math.sign(scene.organs.get("Kidneys")?.center.x || -1);
  channel=channels.find(m=>Math.sign(m.curve.getPointAt(.1).x)===kidneySide) || channels[0];
  anchor=channel?.acuGroup.children.find(o=>o.userData.acupointName.split(" ").at(-1)===code);
  return anchor ? surface.nearest(anchor.userData.surface || anchor.getWorldPosition(new THREE.Vector3())) : null;
}
function useTask(id, saved, slide=null) {
  if (!deck.current) {bonePreview=false;shownMaterial=null;}
  classicSlide=slide;
  task=TASKS.get(id);
  select.value=id;
  anchor=channel=null;
  const projected=classicSlide ? null : defaultReference();
  reference=saved?.reference ?? projected;
  origin=saved?.origin ?? "projection";
  answer=null; result=null;
  document.querySelectorAll("#practice-body input").forEach(r=>r.checked=false);
  $("course-quote").textContent=task.id==="wei" ? task.text : "定位阅读提示　"+task.text;
  $("course-source").href=task.url;
  $("course-source").textContent=task.source+" ↗";
  $("course-extra").hidden=!task.extra;
  if (task.extra) {
    $("course-extra").href=task.extra.url;
    $("course-extra").textContent=task.extra.title+" ↗";
  }
  $("course-instruction").textContent=task.note;
  if (classicSlide) {
    const material=classicSlide.item;
    $("course-quote").textContent=classicSlide.step.text;
    $("course-source").href=material.url; $("course-source").textContent=material.source+" ↗";
    $("course-instruction").textContent=material.prompt || material.note;
    $("course-extra").hidden=true;
  }
  $("ref-origin").textContent=classicSlide ? "按经文次序观察方向和参照结构。" : reference ? originName()+"。可在备课区重新标记。" :
    surface ? "这项任务需要教师先在模型上选定参照。" : "原文可查阅。接入通过核验的模型后可开展复点。";
  if (scene && routes) {
    scene.setAffected(task.id==="wei"?["Kidneys"]:[],[]);
    if (classicSlide) routes.setStep(classicSlide.step);
    else if (task.id==="wei") routes.setStep(LESSONS.wei.steps[1]);
    else routes.setSurfacePaths(channel ? [channel] : []);
    if (classicSlide) { routes.frameStep(classicSlide.step);clearCameras(); }
    else if (reference && task.id!=="wei") focusReference(); else overview();
  }
  message(); showPhase("teach",false);
}
function plan() { return {schema:PLAN,task:task.id,sex,fingerprint:fingerprint(release,sex),origin,reference}; }
function installSurface() {
  surface?.dispose();
  surface=new TeachingSurface(scene);
  locate=makeBodyLocator(surface,$("locator-img"),$("locator-dot"));
  scene.setVisualMode("real");
  scene.setLabelsVisible(false);
  scene.setSkinOpacity(.17);
  scene.setLayers({skin:true,organs:true,skeleton:false,meridians:false,vessels:false,flow:false,clock:false,taiji:false});
  scene.controls.minDistance=surface.height*.20;
  if (!routes) routes=new LessonRoutes(scene,reduced);
  scene.onFrame=dt=>{ if(routes.group.visible) routes.update(dt,!document.hidden); surface.update(); projectLabels(); };
}
async function loadSex(next) {
  if (!canLoad(release,next)) return;
  loading=true; updateControls();
  $("loading").hidden=false;
  $("load-text").textContent="正在核对文件指纹并载入三维模型…";
  try {
    const assets=await verifiedAssets(release,next);
    if (!scene) {
      scene=new TCMScene3D(panel,null,$("load-text"));
      scene.sex=next;
      await scene.init(assets);
      scene.controls.addEventListener("start",()=>{clearCameras();if(deck.current)deck.pause();});
      bindCanvas(scene.renderer.domElement);
    } else if (!await scene.setSex(next,assets)) throw new Error("模型未能切换。");
    sex=next;
    installSurface();
    loading=false;
    if (deck.current) presentSlide(deck.current); else useTask(task.id);
    $("loading").hidden=true;
    panel.dataset.ready="yes";
  } catch (error) {
    if (surface) {
      $("loading").hidden=true;
      message("模型切换未完成，仍显示上一份教案。");
    } else {
      $("load-text").textContent="三维暂不可用。可继续查阅原文和经穴目录。";
      panel.dataset.ready="no";
      message(error.message);
    }
  } finally {
    loading=false;
    if (!surface) $("stage-state").textContent="原文阅读";
    $("asset-note").textContent=["male","female"].map(s=>sexName(s)+" · "+statusText(release,s)).join("　/　")+
      "。仅对指纹相符的模型开放复点。";
    updateControls();
  }
}
function bindCanvas(canvas) {
  onModelTap(canvas,e=>{
    if (loading || (!marking && phase!=="practice")) return;
    const picked=surface.pick(e.clientX,e.clientY);
    if (!picked) { message("没有点中体表，请旋转或放大模型后再试。"); return; }
    if (marking) {
      reference=picked; origin="teacher"; marking=false;
      $("ref-origin").textContent="教师选定的体表位置，可保存到这份教案。";
    } else {
      answer=picked;
      $("pick-status").textContent="已记录本次落点，提交前可以重选。";
    }
    message(); showPhase(phase,false);
  });
}

for (const item of TASKS.values()) select.add(new Option(item.id==="wei"?item.name:item.id+" · "+item.name,item.id));
function presentSlide(slide) {
  if (shownMaterial!==slide.item) {bonePreview=slide.item.kind==="解剖";shownMaterial=slide.item;}
  if (slide.step) useTask("wei",null,slide);
  else useTask(slide.taskId);
}
const deck=mountMaterialDeck(presentSlide,()=>message("连播已结束，当前画面可继续讲解。"));
function showStage() {
  $("source-library").open=false;
  stage.scrollIntoView({block:"start"}); $("model-title").tabIndex=-1; $("model-title").focus({preventScroll:true});
}
select.onchange=()=>{deck.stop();useTask(select.value);};
mountLibrary(id=>{
  deck.stop();useTask(id); $("prep-tools").open=true;showStage();
},items=>{deck.start(items);showStage();});
function expandStage(expand) {
  stage.classList.toggle("is-projecting",expand);
  document.body.classList.toggle("projecting-lesson",expand);
  document.querySelectorAll("body > header, main > :not(.workbench), .workbench > :not(.model-stage)").forEach(el=>el.inert=expand);
  $("present-large").setAttribute("aria-pressed",String(expand));
  $("present-large").textContent=expand?"收起示教画面":"扩展示教画面";
  if (!expand) $("present-large").focus({preventScroll:true});
}
$("present-large").onclick=()=>expandStage(!stage.classList.contains("is-projecting"));
$("bone-reference").onclick=()=>{bonePreview=!bonePreview;showFrame();};
document.addEventListener("keydown",e=>{if(e.key==="Escape" && stage.classList.contains("is-projecting"))expandStage(false);});
$("mark-reference").onclick=()=>{
  deck.stop();
  marking=!marking;
  message(marking?"请在模型体表轻点示教位置。拖动可以调整视图。":"");
  updateControls();
};
for (const b of cameras) b.onclick=()=>preset(b.dataset.camera);
$("lab-recenter").onclick=()=>overview(phase!=="teach");
for (const b of sexButtons) b.onclick=()=>{if(b.dataset.sex!==sex) {if(deck.current)deck.pause();loadSex(b.dataset.sex);}};
$("look-at").onclick=()=>{
  focusReference();
};
$("export-plan").onclick=()=>download("络象经纬_教案_"+task.id+".json",JSON.stringify(plan(),null,2));
$("import-plan").onchange=async e=>{
  const file=e.target.files[0]; e.target.value="";
  if(!file) return;
  const startedWith=surface;
  try {
    if(file.size>65536) throw new Error("请选择本平台导出的单份教案。");
    const p=JSON.parse(await file.text());
    if(surface!==startedWith || phase!=="teach" || loading) return;
    if(p.schema!==PLAN || !TASKS.has(p.task) || !["teacher","projection"].includes(p.origin)) throw new Error("教案格式不符。");
    if(p.sex!==sex || p.fingerprint!==fingerprint(release,sex)) throw new Error("请选用教案对应性别与版本的模型。");
    if(!surface.valid(p.reference)) throw new Error("示教点超出本模型网格。");
    deck.stop();useTask(p.task,p); message("教案已载入，示教点已恢复。");
  } catch(error) {message(error instanceof SyntaxError ? "文件无法识别，请使用本平台导出的 JSON 教案。" : error.message);}
};
$("begin-practice").onclick=()=>{
  deck.stop();
  if (stage.classList.contains("is-projecting")) expandStage(false);
  answer=null; result=null; $("prep-tools").open=false;
  $("pick-status").textContent="等待点选体表";
  document.querySelectorAll("#practice-body input").forEach(r=>r.checked=false);
  kidneyLetter=crypto.getRandomValues(new Uint8Array(1))[0]%2 ? "B":"A";
  overview(true); message(); showPhase("practice");
  if(matchMedia("(max-width:800px)").matches) panel.scrollIntoView({block:"start"});
};
$("direction-field").onchange=updateControls;
$("spatial-field").onchange=updateControls;
$("cancel-practice").onclick=()=>{answer=null; overview(); message(); showPhase("teach");};
$("submit-practice").onclick=()=>{
  if(phase!=="practice" || !answer) return;
  const direction=task.id==="wei"?document.querySelector("input[name=direction]:checked")?.value:null;
  const spatial=task.id==="wei"?document.querySelector("input[name=spatial]:checked")?.value:null;
  if(task.id==="wei" && (!direction || !spatial)) return;
  const uid = () => globalThis.crypto?.randomUUID?.() || "r-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  const safety = analyzeAnatomicalDepth(answer);
  result={...plan(),schema:REVIEW,id:uid(),submittedAt:new Date().toISOString(),answer,
    referenceWorld:surface.position(reference).toArray(),answerWorld:surface.position(answer).toArray(),bodyHeight:surface.height,direction,
    spatial:spatial ? {question:"locate-kidney",selected:spatial,kidney:kidneyLetter} : null,
    depthSafety: safety ? { level: safety.level, organ: safety.organKey, organLabel: safety.organLabel, depthMm: safety.depthMm, basis: "teaching-mesh-geometric-raycast-only" } : null};
  const distance=readDistance(result);
  $("review-distance").textContent=distance.toFixed(2)+"%";
  $("review-explanation").textContent="金色是示教点，青色是学生落点。数值为两点三维直线距离除以本模型皮肤网格的体高。请结合视角与体表参照讲评。";
  $("spatial-feedback").hidden=!spatial;
  $("spatial-feedback").textContent=spatial ? ("换位辨认"+(spatial===kidneyLetter?"答对。":"需复习。")+"本题 "+kidneyLetter+" 指向肾，另一条引线指向心。观察肾在腰部和心在胸部的相对位置。") : "";
  $("direction-feedback").textContent=direction===null ? "本题仅记录同模型复点。" : direction==="foot-kidney" ?
    "次序答对。请学生指出哪些来自经文，哪些属于模型的教学连线。" : "再看《卫气行》的起笔“常从足少阴注于肾”。心注于肺、脾复注于肾都出现在后文。";
  message(); showPhase("review");
  renderSafetyCard(safety);
};
$("export-review").onclick=()=>{ if(result) download("络象经纬_复点_"+result.id+".json",JSON.stringify(result,null,2)); };
$("review-organs").onclick=()=>{
  if (phase!=="review" || task.id!=="wei") return;
  reviewOrgans=!reviewOrgans;
  showPhase("review",false);
};
$("restart").onclick=()=>useTask(task.id,{reference,origin});

async function start() {
  if (location.hash==="#source-library") $("source-library").open=true;
  useTask(TASKS.has(location.hash.slice(1))?location.hash.slice(1):"wei");
  release=await readRelease();
  const available=["male","female"].find(s=>canLoad(release,s));
  if(available) await loadSex(available);
  else {
    loading=false; panel.dataset.ready="no";
    $("load-text").textContent="可先阅读原文。请核对模型清单与资产文件完整性后刷新，即可开始三维练习。";
    $("stage-state").textContent="原文阅读";
    $("asset-note").textContent="男模 · "+statusText(release,"male")+"　/　女模 · "+statusText(release,"female");
    updateControls();
  }
}
start();
