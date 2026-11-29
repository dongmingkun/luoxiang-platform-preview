// Display multipliers use the same reference time and stroke throughout the viewers.
export function mountFlowDisplay(host, apply) {
  const value = { speed: 1, width: 1 };
  if (!host) return value;
  const fields = [
    [
      "speed",
      "光标速度",
      [
        [0.5, "慢速 · 0.5×"],
        [1, "常速 · 1×"],
        [2, "快速 · 2×"],
      ],
    ],
    [
      "width",
      "经线宽度",
      [
        [0.65, "细线 · 0.65×"],
        [1, "标准 · 1×"],
        [1.85, "粗线 · 1.85×"],
      ],
    ],
  ];
  const fieldsHost = document.createElement("div");
  fieldsHost.className = "flow-fields";
  for (const [key, title, options] of fields) {
    const label = document.createElement("label");
    label.append(title);
    const select = document.createElement("select");
    select.dataset.flow = key;
    for (const [n, name] of options) select.add(new Option(name, String(n), n === 1, n === 1));
    select.onchange = () => {
      value[key] = Number(select.value);
      apply(value);
    };
    label.append(select);
    fieldsHost.append(label);
  }
  const key = document.createElement("div");
  key.className = "flow-specimen";
  key.setAttribute("aria-label", "同程示例，快光标走完一次的时间是慢光标的四分之一");
  for (const [cls, label] of [
    ["slow", "慢 · 细"],
    ["fast", "快 · 粗"],
  ]) {
    const row = document.createElement("span"),
      rail = document.createElement("i");
    rail.className = cls;
    rail.setAttribute("aria-hidden", "true");
    row.append(label, rail);
    key.append(row);
  }
  const notice = document.createElement("small");
  notice.textContent = "沿箭头读方向，同一段路看快慢。速度与线宽可分别调整，倍率用于课堂演示。";
  host.append(fieldsHost, key, notice);
  return value;
}
