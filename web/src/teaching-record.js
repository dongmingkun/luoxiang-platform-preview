export const PLAN = "luoxiang.teaching-plan/1";
export const REVIEW = "luoxiang.teaching-review/1";

export function validReference(ref) {
  return Number.isSafeInteger(ref?.face) && ref.face >= 0 &&
    Array.isArray(ref.weights) && ref.weights.length === 3 &&
    ref.weights.every(w => Number.isFinite(w) && w >= 0 && w <= 1) &&
    Math.abs(ref.weights.reduce((a,b) => a+b, 0) - 1) < 1e-6;
}

export function download(filename, data, type = "application/json") {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function readDistance(record) {
  const { referenceWorld, answerWorld, bodyHeight } = record;
  const valid = a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
  if (!valid(referenceWorld) || !valid(answerWorld) || !Number.isFinite(bodyHeight) || bodyHeight <= 0) {
    throw new Error("空间坐标或体高无效");
  }
  return Math.hypot(...referenceWorld.map((v, i) => v - answerWorld[i])) / bodyHeight * 100;
}
