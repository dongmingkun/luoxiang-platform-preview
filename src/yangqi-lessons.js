import { SLOTS } from "./yangqi-clock.js";

export const ORGANS = {
  Kidneys: "肾", Heart: "心", Lungs: "肺", Liver: "肝", Spleen: "脾", Stomach: "胃",
};

const wei = [
  { title: "平旦出目 · 昼行阳分", short: "昼行阳分", phase: "day", route: "day",
    text: "卫气平旦出于目，循头项而下。先观察足太阳一支由头背向足外侧延展，再旋转模型辨认前后。原篇同时记载手足三阳的其他分支，本步示范其中一支。" },
  { title: "入阴 · 足少阴注肾", short: "足少阴 → 肾", phase: "night", from: "foot", to: "Kidneys",
    text: "《卫气行》交代足少阴注肾的次序。《经脉》描述足少阴循内踝、经下肢内侧而属肾。先沿实线辨认体表走向，再看虚线如何指向本模型的同侧肾。" },
  ...[
    ["Kidneys", "Heart"], ["Heart", "Lungs"], ["Lungs", "Liver"], ["Liver", "Spleen"], ["Spleen", "Kidneys"],
  ].map(([from, to]) => ({
    title: `夜行阴分 · ${ORGANS[from]}注${ORGANS[to]}`, short: `${ORGANS[from]} → ${ORGANS[to]}`,
    phase: "night", from, to,
    text: `沿蓝色方向标记由${ORGANS[from]}找${ORGANS[to]}，用体位词描述两处参照的相对位置。${to === "Kidneys" ? "脾复注于肾，构成经文中的一周。" : "这一段属于夜行五脏次序。"}`,
  })),
];

const pivot = [
  { title: "脾升清", short: "脾升清", from: "Spleen", to: "Lungs", tone: "rise",
    text: "脾主升清，课堂以向上的方向线提示水谷精微上输。肺仅作为上部构图参照，脾的中医功能与模型中脾脏的位置分别讲解。" },
  { title: "胃主降", short: "胃主降", from: "Stomach", to: "below", tone: "fall",
    text: "胃主通降。观察胃所在部位和向下的箭头，再与脾升清对照，复述中焦升降的两个方向。" },
];

// The song starts at 寅. The source table is ordered from 卯 for clock display.
const branches = [SLOTS.at(-1), ...SLOTS.slice(0, -1)].map(slot => ({
  short: slot.short, meridian: slot.meridian, title: slot.name + " · " + slot.meridianName.replace(/当令$/, ""),
  text: slot.route + " 课上可参照" + slot.acu + "。时辰换算为 " + slot.hours + "，配经据纳地支歌。",
}));

export const LESSONS = {
  wei: {
    name: "卫气昼夜", context: "阴阳出入", steps: wei,
    source: "《灵枢·卫气行》第七十六",
    url: "https://chinesebook.org/books/huang-di-nei-jing/chapter/158",
    extra: { title: "足少阴的体表走向 · 《灵枢·经脉》", url: "https://www.shidianguji.com/book/GJTS17/chapter/1lpfcd6qqd5pe" },
    excerpt: "其始入于阴，常从足少阴注于肾，肾注于心，心注于肺，肺注于肝，肝注于脾，脾复注于肾为周。",
    note: "经文以昼行阳分、夜行阴分各二十五周表述昼夜。播放速度和弧线路径均为教学编码。",
    prompt: "进入阴分时，哪一段先出现？",
    choices: [["心 → 肺", 3], ["足少阴 → 肾", 1], ["肝 → 脾", 5]],
    answer: 1, feedback: "原篇从足少阴注肾起笔，之后依次经过心、肺、肝、脾，再回到肾。",
    teacher: "先请学生背诵一次，再让学生指出三维参照，口头说明肾与心的上下关系。带教讨论可追问：经文中的次序和可见的解剖结构，各能支持什么解释？",
  },
  pivot: {
    name: "脾胃升降", context: "阴阳升降", steps: pivot,
    source: "《素问·阴阳应象大论》",
    url: "https://www.shidianguji.com/book/DZ1018/chapter/1k85j45sxniu2",
    excerpt: "清阳出上窍，浊阴出下窍。",
    extra: { title: "脾升与胃降 · 中国中医药网", url: "https://www.cntcm.com.cn/m/content/202601/16/c291266.html" },
    note: "《素问》原文为升降参照，脾升清与胃主通降采用现代中医基础理论表述。箭头表示功能方向。",
    prompt: "哪一组方向能概括脾胃升降？",
    choices: [["脾降、胃升", 0], ["脾胃都上升", 1], ["脾升、胃降", 0]],
    answer: 2, feedback: "脾主升清，胃主通降。可以分别点选两步，对照上升与下降的方向。",
    teacher: "板书时先遮住术语，让学生用上下方向独立描述，再用教材核对功能。带教时可用来纠正把中焦功能直接等同于器官所在高度的说法。",
  },
  branches: {
    name: "十二经配时", context: "纳地支歌", steps: branches,
    source: "《针灸大成·十二经纳地支歌》",
    url: "https://www.shidianguji.com/book/NCM011X411999030508/chapter/1ly7mvyyn0vt5",
    excerpt: "肺寅大卯胃辰宫，脾巳心午小未中，申胱酉肾心包戌，亥焦子胆丑肝通。",
    note: "钟点用于换算时辰。体表经线来自本地资产，穴位名称与定位另查 GB/T 12346—2021。",
    extra: { title: "经穴名称与定位 · 国家标准", url: "https://openstd.samr.gov.cn/bzgk/std/newGbInfo?hcno=397548AE7248D3D87DD15E0AB8107185" },
    prompt: "戌时在纳地支歌中配哪一经？",
    choices: [["手厥阴心包经", 8], ["足少阴肾经", 7], ["手少阳三焦经", 9]],
    answer: 0, feedback: "歌诀为“申胱酉肾心包戌”。《灵枢·卫气行》的五脏循行请切换到卫气昼夜页签查阅。",
    teacher: "用酉、戌、亥三个相邻时辰做口头辨析。临床实习带教可让学生对照国家标准复习穴位的体表定位术语。",
  },
};
