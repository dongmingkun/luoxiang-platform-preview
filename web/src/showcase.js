import { showRelease } from "./model-release.js";
import { LESSONS } from "./yangqi-lessons.js";
import { TASKS } from "./teaching-library.js";
import { PATTERNS, FORMULAS } from "./knowledge.js";
showRelease(document.getElementById("model-release"));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function showCount(id, count) {
  if (Number.isSafeInteger(count)) document.getElementById("stat-"+id).textContent=count.toLocaleString("zh-CN");
}
showCount("tools",document.querySelectorAll(".show-modules .show-module").length);
showCount("lessons",Object.keys(LESSONS).length);
showCount("points",[...TASKS.values()].filter(task=>task.id!=="wei").length);
showCount("patterns",Object.keys(PATTERNS).length);
showCount("formulas",Object.keys(FORMULAS).length);
fetch("./data/herbs/quality.json").then(r=>r.ok?r.json():null).then(q=>showCount("herbs",q?.row_count)).catch(()=>{});

const revealItems = document.querySelectorAll('.show-section, .show-stats, .show-boundary');
revealItems.forEach(el => el.classList.add('show-reveal'));

if (reduceMotion || !('IntersectionObserver' in window)) {
  revealItems.forEach(el => el.classList.add('is-in'));
} else {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      }
    }
  }, { threshold: 0.08 });
  revealItems.forEach(el => observer.observe(el));
}
