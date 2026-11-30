import { setModelButton, ModelUnavailableError, showModelUnavailable } from "./model-release.js?v=20261130fix";
import { TCMScene3D } from "./scene3d.js?v=20261130fix";
import { LESSONS } from "./yangqi-lessons.js?v=20261127inspect";
import { LessonRoutes } from "./yangqi-routes.js?v=20261130yangqi";

const $ = id => document.getElementById(id);
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const sexButtons = { male: $("btn-sex-male"), female: $("btn-sex-female") };
const requested = new URLSearchParams(location.search).get("lesson");
let active = Object.hasOwn(LESSONS, requested) ? requested : "wei";
let index = 0;
let scene;
let routes;
let timer;
let sex = "male";
let switching = false;
let showReference = false;

function choiceButton(text, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.addEventListener("click", action);
  return button;
}

const topics = Object.entries(LESSONS).map(([key, lesson]) => {
  const button = choiceButton(lesson.name, () => selectLesson(key));
  $("lesson-switch").append(button);
  return { key, button };
});
let stepButtons = [];

function setPlayback(playing) {
  clearInterval(timer);
  timer = playing ? setInterval(() => showStep((index + 1) % LESSONS[active].steps.length), 3600) : undefined;
  $("step-play").setAttribute("aria-pressed", String(playing));
  $("step-play").textContent = playing ? "暂停演示" : "连续演示";
}

function startStep(stepIndex) {
  setPlayback(false);
  showStep(stepIndex);
}

function showStep(newIndex, frame=true) {
  const steps = LESSONS[active].steps;
  index = newIndex;
  const step = steps[index];
  for (const [i, button] of stepButtons.entries()) {
    button.setAttribute("aria-current", i === index ? "step" : "false");
  }
  $("step-count").textContent = `${index + 1} / ${steps.length}`;
  $("step-title").textContent = step.title;
  $("step-text").textContent = step.text;
  $("view-caption").textContent = step.title;
  const surfaceStep=Boolean(step.meridian || step.route==="day");
  $("view-state").textContent = surfaceStep ? "体表经络投影" : "理论方向 · 解剖参照";
  $("skin-opacity").disabled=surfaceStep;
  $("step-prev").disabled = index === 0;
  $("step-next").disabled = index === steps.length - 1;
  if (!routes || switching) return;

  scene.meridianInspector.clear();
  const organs = [step.from, step.to].filter(key => scene.organs.has(key));
  const showMeridians = showReference;
  scene.selectedOrgan = null;
  scene.setDayNight(step.phase);
  scene.setVisualMode("real");
  scene.setSkinOpacity(surfaceStep ? 0.18 : Number($("skin-opacity").value));
  scene.setLayers({
    skin: true, organs: true, skeleton: false, meridians: showMeridians,
    vessels: false, flow: showMeridians, clock: false, taiji: false,
  });
  scene.setAffected(organs, step.meridian ? [step.meridian] : []);
  scene.setOrganFilter(organs);
  routes.setStep(step);
  if (frame) routes.frameStep(step);
}

function selectLesson(key) {
  setPlayback(false);
  active = key;
  const lesson = LESSONS[key];
  for (const topic of topics) topic.button.setAttribute("aria-pressed", String(topic.key === key));
  $("lesson-context").textContent = lesson.context;
  $("theory-title").textContent = lesson.name;
  $("source-link").textContent = lesson.source + " ↗";
  $("source-link").href = lesson.url;
  $("source-excerpt").textContent = lesson.excerpt;
  $("source-note").textContent = lesson.note;
  $("source-extra").hidden = !lesson.extra;
  if (lesson.extra) {
    $("source-extra").textContent = lesson.extra.title + " ↗";
    $("source-extra").href = lesson.extra.url;
  }
  stepButtons = lesson.steps.map((step, i) => {
    const button = choiceButton(step.short, () => startStep(i));
    button.dataset.tone = step.phase || "";
    button.title = step.title;
    return button;
  });
  $("relation-map").replaceChildren(...stepButtons);
  $("quiz-prompt").textContent = lesson.prompt;
  $("quiz-result").hidden = true;
  const choices = lesson.choices.map(([label, step], i) => {
    const button = choiceButton(label, () => {
      for (const option of choices) option.setAttribute("aria-pressed", String(option === button));
      const correct = i === lesson.answer;
      const result = $("quiz-result");
      result.dataset.correct = String(correct);
      result.textContent = (correct ? "答对了。 " : "请对照出处再试。 ") + lesson.feedback;
      result.hidden = false;
      startStep(correct ? step : lesson.choices[lesson.answer][1]);
    });
    button.setAttribute("aria-pressed", "false");
    return button;
  });
  $("quiz-choices").replaceChildren(...choices);
  $("teacher-prompt").textContent = lesson.teacher;
  showStep(0);
}

async function changeSex(next) {
  if (switching || !routes || next === sex) return;
  switching = true;
  routes.group.visible = false;
  for (const button of Object.values(sexButtons)) button.disabled = true;
  const loaded = await scene.setSex(next);
  if (loaded) {
    sex = next;
    scene.setCameraPreset("front", false);
  }
  switching = false;
  routes.group.visible = true;
  showStep(index);
  if (!loaded) $("view-caption").textContent = "切换模型失败，请检查本地文件";
  for (const [key, button] of Object.entries(sexButtons)) {
    setModelButton(button, key, scene.release);
    button.setAttribute("aria-pressed", String(key === sex));
  }
}

for (const [key, button] of Object.entries(sexButtons)) button.addEventListener("click", () => changeSex(key));
$("step-prev").addEventListener("click", () => startStep(index - 1));
$("step-next").addEventListener("click", () => startStep(index + 1));
$("step-play").addEventListener("click", () => setPlayback(!timer));
$("lesson-meridians").addEventListener("click", event => {
  showReference = !showReference;
  event.currentTarget.setAttribute("aria-pressed", String(showReference));
  showStep(index,false);
});
document.addEventListener("visibilitychange", () => { if (document.hidden) setPlayback(false); });
for (const button of document.querySelectorAll("[data-camera]")) {
  button.addEventListener("click", () => { if (routes) scene.setCameraPreset(button.dataset.camera, !reduced.matches); });
}
$("view-reset").addEventListener("click", () => { if (routes) routes.frameStep(LESSONS[active].steps[index]); });
$("skin-opacity").addEventListener("input", event => { if (routes) scene.setSkinOpacity(Number(event.target.value)); });

async function boot() {
  selectLesson(active);
  scene = new TCMScene3D($("canvas-wrap"), $("labels"), $("loading-text"));
  try {
    await scene.init();
    scene.setVisualMode("real");
    scene.setSkinOpacity(Number($("skin-opacity").value));
    scene.setCameraPreset("front", false);
    routes = new LessonRoutes(scene, reduced);
    scene.onFrame = dt => routes.update(dt, !document.hidden);
    showStep(index);
    sex = scene.sex;
    for (const [key, button] of Object.entries(sexButtons)) {
      setModelButton(button, key, scene.release);
      button.setAttribute("aria-pressed", String(key === sex));
    }
    $("canvas-wrap").dataset.model = "ready";
    $("loading").hidden = true;
    window.__yangqiScene = scene;
  } catch (error) {
    if (error instanceof ModelUnavailableError) {
      showModelUnavailable(error.message + "当前可查看循行步骤和快慢图例、完成自测。");
      return;
    }
    console.warn("阳气课堂未载入三维资源", error);
    $("loading-text").textContent = "三维暂不可用。仍可阅读出处、切换关系并完成自测。";
    $("canvas-wrap").dataset.model = "unavailable";
  }
}

boot();
