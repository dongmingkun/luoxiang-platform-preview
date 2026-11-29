import { LESSONS } from "./yangqi-lessons.js";

export function mountMaterialDeck(present, finish) {
  const $ = (id) => document.getElementById(id);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let slides = [],
    index = 0,
    playing = false,
    timer;
  function pause() {
    clearTimeout(timer);
    playing = false;
    $("deck-toggle").textContent = index === slides.length - 1 ? "从头重播" : "继续连播";
    $("deck-toggle").setAttribute("aria-pressed", "false");
  }
  function schedule() {
    clearTimeout(timer);
    if (playing && index < slides.length - 1) timer = setTimeout(() => display(index + 1), 8500);
    else if (index === slides.length - 1) pause();
  }
  function display(at) {
    index = at;
    const slide = slides[index];
    $("deck-counter").textContent = "画面 " + (index + 1) + " / " + slides.length;
    $("deck-source").textContent =
      "素材 " + slide.materialNumber + " / " + slide.materialCount + "　" + slide.item.name;
    $("deck-observe").textContent = slide.step?.text || slide.item.prompt || slide.item.text;
    $("deck-prev").disabled = !index;
    $("deck-next").disabled = index === slides.length - 1;
    if (!playing) pause();
    present(slide);
    schedule();
  }
  function stop() {
    pause();
    slides = [];
    index = 0;
    $("demo-deck").hidden = true;
  }
  $("deck-prev").onclick = () => {
    pause();
    display(index - 1);
  };
  $("deck-next").onclick = () => {
    pause();
    display(index + 1);
  };
  $("deck-toggle").onclick = () => {
    if (playing) {
      pause();
      return;
    }
    playing = true;
    $("deck-toggle").textContent = "暂停连播";
    $("deck-toggle").setAttribute("aria-pressed", "true");
    if (index === slides.length - 1) display(0);
    else schedule();
  };
  $("deck-end").onclick = () => {
    stop();
    finish();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && slides.length) pause();
  });
  return {
    pause,
    stop,
    get current() {
      return slides[index];
    },
    start(items) {
      stop();
      slides = items.flatMap((item, i) => {
        const base = { item, materialNumber: i + 1, materialCount: items.length };
        if (item.kind === "经典" && LESSONS[item.id])
          return LESSONS[item.id].steps.map((step) => ({ ...base, step }));
        return (item.related || [item.id]).map((taskId) => ({ ...base, taskId }));
      });
      if (!slides.length) return;
      $("demo-deck").hidden = false;
      playing = !reduced.matches && slides.length > 1;
      $("deck-toggle").textContent = playing ? "暂停连播" : "继续连播";
      $("deck-toggle").setAttribute("aria-pressed", String(playing));
      display(0);
    },
  };
}
