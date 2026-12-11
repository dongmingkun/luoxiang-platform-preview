/**
 * 络象经纬 · 资深中医「望闻问切 · 四诊合参」多模态离线机器学习引擎
 *
 * 核心技术架构（100% 浏览器本地零上传运行）：
 * 1. 寸关尺三部九候（浮/中/沉）脉搏波物理合成与 6 维脉图工程特征提取
 *    (BPM, 主波幅 h1, 潮波比 h3/h1, 降中峡比 h4/h1, 重搏波比 h5/h1, 浮沉取势比)
 * 2. 38 维四诊多模态特征空间（望 9 维 + 闻 5 维 + 问 16 维 + 切脉 8 维）
 * 3. L2 正则化多模态 Softmax 辨证融合模型（180 条受控教学脉案在线 BGD 训练 + 5 折交叉验证）
 * 4. 脉证合参一致性检验：计算「望闻问三诊分布」与「切脉单模态分布」的 Jensen-Shannon 散度，
 *    自动识别「脉证相符」与「脉证相悖（舍脉从证 / 舍证从脉思辨）」
 * 5. 四诊模态贡献度归因（望/闻/问/切占比）+ 信息增益（ΔH）主动追问推荐
 *
 * 学术与医疗合规红线：
 * 仅用于中医药非遗教学、四诊合参思维训练与多模态算法演示，严禁用于临床诊断或开具处方。
 */

import { PATTERNS, FORMULAS } from "./knowledge.js?v=20261107defense";

// ===================== 1. 脉象物理原型库（依据《濒湖脉学》《脉经》） =====================
export const PULSE_PROFILES = {
  ping: {
    id: "ping",
    name: "平脉（缓和有力）",
    short: "平脉",
    bpm: 72,
    depthPref: 0.5, // 0=浮取最显, 0.5=中取从容, 1=沉取始得
    h1: 0.78,       // 主波幅（力度）
    h3Ratio: 0.56,  // 潮波比（张力/弦紧度）
    h4Ratio: 0.34,  // 降中峡比（外周阻力）
    h5Ratio: 0.44,  // 重搏波比（滑利度）
    width: 0.62,    // 脉管宽窄度（细↔洪）
    smoothness: 0.72,
    classic: "《素问·平人气象论》：平人之常气禀于胃，脉从容和缓，不浮不沉，一息四至。",
    meaning: "胃气充沛、有神有根，示气血平和、阴阳调匀。",
    organFocus: { cunL: "心气平和", guanL: "肝气条达", chiL: "肾精充盈", cunR: "肺气宣降", guanR: "脾胃健运", chiR: "命门温煦" },
    patternBias: {},
  },
  chenchi: {
    id: "chenchi",
    name: "沉迟无力脉",
    short: "沉迟",
    bpm: 56,
    depthPref: 0.90,
    h1: 0.48,
    h3Ratio: 0.50,
    h4Ratio: 0.38,
    h5Ratio: 0.30,
    width: 0.46,
    smoothness: 0.48,
    classic: "《濒湖脉学》：沉脉重手按至筋骨乃得……沉迟痼冷，主里寒阳虚、命门火衰。",
    meaning: "浮取微弱、重按至沉部始得而搏动迟缓，常见于肾阳不足、寒凝下焦。",
    organFocus: { cunL: "心阳偏弱", guanL: "肝寒凝滞", chiL: "左尺沉微（肾阳虚）", cunR: "肺卫不温", guanR: "脾阳不振", chiR: "右尺沉弱（命门火衰）" },
    patternBias: { kidneyYang: 3.2, spleenDef: 1.1 },
  },
  xishu: {
    id: "xishu",
    name: "细数脉",
    short: "细数",
    bpm: 98,
    depthPref: 0.62,
    h1: 0.58,
    h3Ratio: 0.48,
    h4Ratio: 0.24,
    h5Ratio: 0.36,
    width: 0.26,
    smoothness: 0.58,
    classic: "《濒湖脉学》：细直而软，累累萦萦，状若丝线；数脉一息六至，细数主阴虚内热。",
    meaning: "脉管细如丝线、应指偏快而重按略空，示阴液亏耗、虚火内扰。",
    organFocus: { cunL: "左寸细数（心阴不足）", guanL: "肝阴偏亏", chiL: "左尺细数（肾阴亏虚）", cunR: "肺津不足", guanR: "胃阴偏燥", chiR: "相火偏亢" },
    patternBias: { yinDef: 3.3, heartSpleen: 0.8 },
  },
  xian: {
    id: "xian",
    name: "弦脉（端直如琴弦）",
    short: "弦脉",
    bpm: 78,
    depthPref: 0.54,
    h1: 0.88,
    h3Ratio: 0.84,
    h4Ratio: 0.52,
    h5Ratio: 0.32,
    width: 0.44,
    smoothness: 0.35,
    classic: "《濒湖脉学》：弦脉端直以长，如按琴弦……主肝郁气滞、诸痛、痰饮。",
    meaning: "指下挺直劲急、中沉按之不减，波形主峰陡峭且潮波高耸融峰，示肝失疏泄、气机郁滞。",
    organFocus: { cunL: "气郁扰心", guanL: "左关弦劲（肝郁主部）", chiL: "下焦尚平", cunR: "气机偏紧", guanR: "木克脾土", chiR: "气滞偏紧" },
    patternBias: { liverStag: 3.4, phlegm: 0.7 },
  },
  ruoruan: {
    id: "ruoruan",
    name: "濡弱缓脉",
    short: "濡弱",
    bpm: 64,
    depthPref: 0.32,
    h1: 0.44,
    h3Ratio: 0.44,
    h4Ratio: 0.28,
    h5Ratio: 0.34,
    width: 0.42,
    smoothness: 0.52,
    classic: "《濒湖脉学》：濡脉浮而柔细，如帛在水中，轻手相得，按之无有；主脾虚湿困、气血不足。",
    meaning: "轻按似得、重按软弱无力，示中焦脾胃运化乏源、清阳不升。",
    organFocus: { cunL: "心气略怯", guanL: "肝血略少", chiL: "肾气尚存", cunR: "肺气偏弱", guanR: "右关濡弱（脾胃虚主部）", chiR: "运化偏缓" },
    patternBias: { spleenDef: 3.1, heartSpleen: 1.5, kidneyYang: 0.8 },
  },
  xiruo: {
    id: "xiruo",
    name: "细弱无力脉",
    short: "细弱",
    bpm: 74,
    depthPref: 0.76,
    h1: 0.38,
    h3Ratio: 0.42,
    h4Ratio: 0.26,
    h5Ratio: 0.28,
    width: 0.28,
    smoothness: 0.50,
    classic: "《脉经》：细而无力为弱，主气血俱虚、心脾两伤、脉道不充。",
    meaning: "脉形细小且沉按乏力，应指绵软，常见于思虑伤脾、心血失养。",
    organFocus: { cunL: "左寸细弱（心血不足）", guanL: "肝血略亏", chiL: "精血偏少", cunR: "宗气略怯", guanR: "右关细弱（脾气亏虚）", chiR: "气血化源不足" },
    patternBias: { heartSpleen: 3.3, spleenDef: 1.3 },
  },
  hua: {
    id: "hua",
    name: "滑脉（如盘走珠）",
    short: "滑脉",
    bpm: 80,
    depthPref: 0.46,
    h1: 0.86,
    h3Ratio: 0.58,
    h4Ratio: 0.22,
    h5Ratio: 0.68,
    width: 0.72,
    smoothness: 0.94,
    classic: "《濒湖脉学》：滑脉往来前却，流利展转，替替然如珠之应指……主痰饮、食滞、湿盛。",
    meaning: "指下圆滑流利、重搏波饱满圆润，主波升降流畅，示湿聚成痰、气机受阻。",
    organFocus: { cunL: "痰蒙胸膈", guanL: "肝胆偏腻", chiL: "下焦湿滞", cunR: "右寸滑（痰阻肺络）", guanR: "右关滑盛（痰湿中阻）", chiR: "三焦水道偏滞" },
    patternBias: { phlegm: 3.4, spleenDef: 0.6 },
  },
};

export const PULSE_POSITIONS = [
  { id: "cunL", hand: "左", part: "寸", zang: "心 / 膻中", desc: "食指候心肺上焦阳气与心神节律" },
  { id: "guanL", hand: "左", part: "关", zang: "肝 / 胆", desc: "中指候肝木疏泄与情志气机条达" },
  { id: "chiL", hand: "左", part: "尺", zang: "肾阴 / 膀胱", desc: "无名指候先天肾精与下焦阴液" },
  { id: "cunR", hand: "右", part: "寸", zang: "肺 / 胸中", desc: "食指候肺主治节与卫气布散" },
  { id: "guanR", hand: "右", part: "关", zang: "脾 / 胃", desc: "中指候中焦后天之本与运化升降" },
  { id: "chiR", hand: "右", part: "尺", zang: "肾阳 / 命门", desc: "无名指候命门元阳与三焦气化" },
];

// ===================== 2. 望 · 闻 · 问 · 切 38 维四诊特征词典 =====================
export const SIZHEN_FEATURES = [
  // ---- 望诊 (9 维：舌质 + 舌形 + 舌苔 + 面色) ----
  { id: "w_tongue_pale", mod: "wang", group: "舌质", label: "舌淡白", weights: { kidneyYang: 2.2, spleenDef: 1.8, heartSpleen: 1.6 } },
  { id: "w_tongue_red", mod: "wang", group: "舌质", label: "舌红绛", weights: { yinDef: 2.5 } },
  { id: "w_tongue_purple", mod: "wang", group: "舌质", label: "舌紫暗/瘀点", weights: { liverStag: 2.6 } },
  { id: "w_shape_teeth", mod: "wang", group: "舌形", label: "胖大边有齿痕", weights: { kidneyYang: 1.8, spleenDef: 2.2, phlegm: 1.5 } },
  { id: "w_shape_thin", mod: "wang", group: "舌形", label: "舌瘦薄裂纹", weights: { yinDef: 2.3, heartSpleen: 1.0 } },
  { id: "w_coat_greasy", mod: "wang", group: "舌苔", label: "苔白厚腻", weights: { phlegm: 2.8, spleenDef: 1.0 } },
  { id: "w_coat_less", mod: "wang", group: "舌苔", label: "少苔/花剥苔", weights: { yinDef: 2.6 } },
  { id: "w_face_pale", mod: "wang", group: "面色", label: "面色㿠白/萎黄", weights: { kidneyYang: 1.6, spleenDef: 1.7, heartSpleen: 1.8 } },
  { id: "w_face_flush", mod: "wang", group: "面色", label: "两颧潮红", weights: { yinDef: 2.2 } },

  // ---- 闻诊 (5 维：语声 + 气息 + 痰音) ----
  { id: "n_voice_low", mod: "wen", group: "语声", label: "声低气怯懒言", weights: { spleenDef: 2.1, heartSpleen: 1.7, kidneyYang: 1.3 } },
  { id: "n_sigh", mod: "wen", group: "气息", label: "善太息（常长叹）", weights: { liverStag: 2.7 } },
  { id: "n_phlegm_sound", mod: "wen", group: "痰音", label: "喉间痰鸣重浊", weights: { phlegm: 2.6 } },
  { id: "n_dry_cough", mod: "wen", group: "语声", label: "干咳少痰声偏嘶", weights: { yinDef: 2.0 } },
  { id: "n_mouth_sticky", mod: "wen", group: "气味", label: "口黏浊腻", weights: { phlegm: 2.1, spleenDef: 0.9 } },

  // ---- 问诊 · 景岳十问 (16 维) ----
  { id: "q_cold", mod: "ask", group: "寒热", label: "畏寒怕冷", weights: { kidneyYang: 2.5, spleenDef: 0.9 } },
  { id: "q_cold_limbs", mod: "ask", group: "寒热", label: "手足冰凉", weights: { kidneyYang: 2.4, spleenDef: 1.0 } },
  { id: "q_five_heat", mod: "ask", group: "寒热", label: "五心烦热", weights: { yinDef: 2.6 } },
  { id: "q_night_sweat", mod: "ask", group: "汗液", label: "夜间盗汗", weights: { yinDef: 2.5 } },
  { id: "q_waist", mod: "ask", group: "头身", label: "腰膝酸软", weights: { kidneyYang: 2.0, yinDef: 1.9 } },
  { id: "q_heavy", mod: "ask", group: "头身", label: "肢体困重", weights: { phlegm: 2.4, spleenDef: 1.3 } },
  { id: "q_night_urine", mod: "ask", group: "二便", label: "夜尿频多清长", weights: { kidneyYang: 2.6 } },
  { id: "q_loose_stool", mod: "ask", group: "二便", label: "大便溏稀", weights: { spleenDef: 2.5, kidneyYang: 1.2 } },
  { id: "q_poor_appetite", mod: "ask", group: "饮食", label: "纳差食少", weights: { spleenDef: 2.4, heartSpleen: 1.4, phlegm: 0.9 } },
  { id: "q_bloating", mod: "ask", group: "饮食", label: "食后腹胀", weights: { spleenDef: 2.3, liverStag: 1.0 } },
  { id: "q_dry_mouth", mod: "ask", group: "饮食", label: "口干咽燥", weights: { yinDef: 2.3 } },
  { id: "q_phlegm_more", mod: "ask", group: "饮食", label: "痰多黏稠", weights: { phlegm: 2.6 } },
  { id: "q_rib_pain", mod: "ask", group: "胸腹情志", label: "胁肋胀痛", weights: { liverStag: 2.7 } },
  { id: "q_depressed", mod: "ask", group: "胸腹情志", label: "情绪抑郁易怒", weights: { liverStag: 2.5, heartSpleen: 0.8 } },
  { id: "q_stabbing", mod: "ask", group: "胸腹情志", label: "痛有定处刺痛", weights: { liverStag: 2.4 } },
  { id: "q_palp_insomnia", mod: "ask", group: "胸腹情志", label: "心悸失眠多梦", weights: { heartSpleen: 2.9, yinDef: 1.1 } },

  // ---- 切诊 · 寸关尺脉象工程特征 (8 维，自动由虚拟号脉台实时生成) ----
  { id: "p_chenchi", mod: "pulse", group: "脉象", label: "脉沉迟无力（尺部尤甚）", weights: { kidneyYang: 3.1, spleenDef: 0.8 } },
  { id: "p_xishu", mod: "pulse", group: "脉象", label: "脉细数（重按略空）", weights: { yinDef: 3.2, heartSpleen: 0.6 } },
  { id: "p_xian", mod: "pulse", group: "脉象", label: "脉弦端直（左关尤劲）", weights: { liverStag: 3.3 } },
  { id: "p_ruoruan", mod: "pulse", group: "脉象", label: "脉濡弱缓（右关乏力）", weights: { spleenDef: 3.0, heartSpleen: 1.2 } },
  { id: "p_xiruo", mod: "pulse", group: "脉象", label: "脉细弱（左寸右关俱弱）", weights: { heartSpleen: 3.2, spleenDef: 1.1 } },
  { id: "p_hua", mod: "pulse", group: "脉象", label: "脉滑流利（如盘走珠）", weights: { phlegm: 3.3 } },
  { id: "p_slow_rate", mod: "pulse", group: "脉率", label: "脉率偏迟（<62 次/分）", weights: { kidneyYang: 1.8, spleenDef: 0.7 } },
  { id: "p_fast_rate", mod: "pulse", group: "脉率", label: "脉率偏数（>90 次/分）", weights: { yinDef: 1.9 } },
];

export const PATTERN_IDS = Object.keys(PATTERNS);
const NUM_CLASSES = PATTERN_IDS.length;
const NUM_FEATURES = SIZHEN_FEATURES.length;

// ===================== 3. 资深中医经典教学脉案库（含 1 例脉证相悖思辨考题） =====================
export const TEACHING_CASES = [
  {
    id: "case_kidneyYang",
    title: "肾阳虚 · 沉迟脉案",
    badge: "经典脉证相符",
    pulseId: "chenchi",
    fingerPressure: 0.86, // 沉取始得
    activePos: "chiR",
    tongue: { color: "pale", shape: "teeth", coat: "whiteThin", face: "pale" },
    features: ["w_tongue_pale", "w_shape_teeth", "w_face_pale", "n_voice_low", "q_cold", "q_cold_limbs", "q_waist", "q_night_urine"],
    note: "右尺命门沉微无力，舌淡胖有齿痕，畏寒夜尿清长——四诊合参皆指下焦元阳式微。",
  },
  {
    id: "case_liverStag",
    title: "肝郁血瘀 · 弦脉案",
    badge: "左关弦劲",
    pulseId: "xian",
    fingerPressure: 0.56,
    activePos: "guanL",
    tongue: { color: "purple", shape: "normal", coat: "whiteThin", face: "dull" },
    features: ["w_tongue_purple", "n_sigh", "q_rib_pain", "q_depressed", "q_stabbing", "q_bloating"],
    note: "左关端直如按琴弦，闻其善太息，望舌暗紫有瘀点，胁肋胀痛刺痛——肝郁气滞日久入络。",
  },
  {
    id: "case_yinDef",
    title: "阴虚火旺 · 细数脉案",
    badge: "脉细如丝",
    pulseId: "xishu",
    fingerPressure: 0.62,
    activePos: "chiL",
    tongue: { color: "red", shape: "thin", coat: "less", face: "flush" },
    features: ["w_tongue_red", "w_shape_thin", "w_coat_less", "w_face_flush", "n_dry_cough", "q_five_heat", "q_night_sweat", "q_dry_mouth", "q_waist"],
    note: "舌红瘦薄少苔、两颧潮红，盗汗五心烦热，左尺细数——肾阴不足、虚阳浮越。",
  },
  {
    id: "case_phlegm",
    title: "痰湿内阻 · 滑脉案",
    badge: "如盘走珠",
    pulseId: "hua",
    fingerPressure: 0.46,
    activePos: "guanR",
    tongue: { color: "pale", shape: "teeth", coat: "greasy", face: "dull" },
    features: ["w_shape_teeth", "w_coat_greasy", "n_phlegm_sound", "n_mouth_sticky", "q_heavy", "q_phlegm_more", "q_poor_appetite"],
    note: "右关脉滑如盘走珠，苔白厚腻，喉间痰鸣、肢体困重——脾失健运、湿浊凝聚成痰。",
  },
  {
    id: "case_spleenDef",
    title: "脾胃虚弱 · 濡弱脉案",
    badge: "右关乏力",
    pulseId: "ruoruan",
    fingerPressure: 0.34,
    activePos: "guanR",
    tongue: { color: "pale", shape: "teeth", coat: "whiteThin", face: "pale" },
    features: ["w_tongue_pale", "w_shape_teeth", "w_face_pale", "n_voice_low", "q_poor_appetite", "q_bloating", "q_loose_stool"],
    note: "右关轻取濡软、重按乏力，声低懒言，纳差腹胀便溏——中焦后天之本运化无权。",
  },
  {
    id: "case_heartSpleen",
    title: "心脾两虚 · 细弱脉案",
    badge: "气血双亏",
    pulseId: "xiruo",
    fingerPressure: 0.74,
    activePos: "cunL",
    tongue: { color: "pale", shape: "thin", coat: "whiteThin", face: "pale" },
    features: ["w_tongue_pale", "w_face_pale", "n_voice_low", "q_palp_insomnia", "q_poor_appetite"],
    note: "左寸右关俱显细弱，面色萎黄，心悸失眠多梦伴纳差——思虑劳神、心脾气血生化不足。",
  },
  {
    id: "case_conflict",
    title: "⚡ 脉证相悖 · 思辨考题",
    badge: "JS散度预警",
    pulseId: "xishu", // 刻意配置细数热脉 vs 寒象望问
    fingerPressure: 0.62,
    activePos: "chiR",
    tongue: { color: "pale", shape: "teeth", coat: "whiteThin", face: "pale" },
    features: ["w_tongue_pale", "w_shape_teeth", "w_face_pale", "q_cold", "q_cold_limbs", "q_night_urine", "q_waist"],
    note: "教学思辨样例：望问皆呈「畏寒、夜尿、舌淡胖」一派虚寒之象，而切脉反见「细数」——触发多模态 JS 散度预警，用于课堂研讨「真寒假热 / 虚阳外越」及「舍脉从证 vs 舍证从脉」经典辨证法则。",
  },
];

// ===================== 4. 脉搏波物理波形合成（支持 浮/中/沉 实时压力响应） =====================
/**
 * 根据选定脉象原型 + 当前指力 pressure (0=浮取, 0.5=中取, 1=沉取) 计算当前有效脉图参数与单周期波形值
 */
export function evaluatePulseAtPressure(pulseId, pressure = 0.5) {
  const p = PULSE_PROFILES[pulseId] || PULSE_PROFILES.ping;
  // 浮沉取势响应曲线：指力越贴合该脉最佳候位（depthPref），应指搏动越清晰
  const dist = Math.abs(pressure - p.depthPref);
  const depthGain = Math.max(0.24, Math.exp(-dist * dist * 3.1));
  const effH1 = Math.min(1.0, p.h1 * (0.45 + 0.65 * depthGain));
  // 重按时血管壁张力略增（弦脉更显，濡脉重按反空）
  const hollowPenalty = pulseId === "ruoruan" && pressure > 0.62 ? Math.max(0.32, 1 - (pressure - 0.62) * 1.65) : 1;
  const amp = effH1 * hollowPenalty;

  // 浮取与沉取振幅比，用于展示“举按寻”物理特征
  const gainFloat = Math.exp(-Math.pow(0.15 - p.depthPref, 2) * 3.1);
  const gainDeep = Math.exp(-Math.pow(0.88 - p.depthPref, 2) * 3.1);
  const floatDeepRatio = gainFloat / Math.max(0.08, gainDeep);

  return {
    profile: p,
    pressure,
    depthLabel: pressure < 0.34 ? "浮取（轻手即得 · 皮肤层）" : pressure < 0.68 ? "中取（不轻不重 · 肌肉层）" : "沉取（重手推筋 · 筋骨层）",
    depthShort: pressure < 0.34 ? "浮候" : pressure < 0.68 ? "中候" : "沉候",
    amp,
    bpm: p.bpm,
    h1: amp,
    h3Ratio: p.h3Ratio,
    h4Ratio: p.h4Ratio,
    h5Ratio: p.h5Ratio,
    floatDeepRatio,
    feelQuality: depthGain > 0.78 && hollowPenalty > 0.75 ? "应指清晰（最佳候位）" : hollowPenalty <= 0.75 ? "重按中空乏力" : pressure < p.depthPref ? "轻按尚隐，宜加重指力" : "按之过重，略减指力更显",
  };
}

/**
 * 计算单周期归一化脉搏波 y(phase in [0, 1))，精确呈现：
 * 主波峰 (h1) + 潮波 (h3, 弦脉特征) + 降中峡 (h4) + 重搏波 (h5, 滑脉特征)
 */
export function samplePulseWave(phase, evalState) {
  const { amp, h3Ratio, h4Ratio, h5Ratio, profile } = evalState;
  const sharp = profile.id === "xian" ? 0.042 : profile.id === "hua" ? 0.052 : 0.060;
  // 1. 主波 (Percussion wave P)
  const mainPeak = Math.exp(-Math.pow((phase - 0.16) / sharp, 2));
  // 2. 潮波 (Tidal wave T — 弦脉高耸且前移)
  const tidalPos = profile.id === "xian" ? 0.275 : 0.315;
  const tidalPeak = h3Ratio * Math.exp(-Math.pow((phase - tidalPos) / 0.072, 2));
  // 3. 降中峡凹陷 (Dicrotic notch)
  const notchDepth = Math.max(0.08, 0.56 - h4Ratio);
  const notch = notchDepth * 0.42 * Math.exp(-Math.pow((phase - 0.425) / 0.045, 2));
  // 4. 重搏波 (Dicrotic wave D — 滑脉圆滑饱满)
  const dicroticPeak = h5Ratio * 0.72 * Math.exp(-Math.pow((phase - 0.53) / 0.088, 2));
  // 5. 舒张期微缓回落
  const baseDecay = 0.06 * Math.exp(-Math.pow((phase - 0.74) / 0.14, 2));

  const raw = Math.max(0, mainPeak + tidalPeak * 0.78 - notch + dicroticPeak + baseDecay);
  return Math.min(1.08, raw * amp);
}

/**
 * 将当前虚拟号脉台状态自动映射为切脉特征 ID 集合
 */
export function extractPulseFeatureIds(pulseId) {
  const out = [];
  if (pulseId && pulseId !== "ping") {
    const key = `p_${pulseId}`;
    if (SIZHEN_FEATURES.some(f => f.id === key)) out.push(key);
  }
  const p = PULSE_PROFILES[pulseId];
  if (p) {
    if (p.bpm < 62) out.push("p_slow_rate");
    if (p.bpm > 90) out.push("p_fast_rate");
  }
  return out;
}

// ===================== 5. 多模态 L2-Softmax 离线机器学习核心 =====================
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function softmaxVec(logits) {
  let maxL = -Infinity;
  for (let i = 0; i < logits.length; i++) if (logits[i] > maxL) maxL = logits[i];
  const out = new Float64Array(logits.length);
  let sum = 0;
  for (let i = 0; i < logits.length; i++) {
    out[i] = Math.exp(logits[i] - maxL);
    sum += out[i];
  }
  for (let i = 0; i < logits.length; i++) out[i] /= sum || 1;
  return out;
}

function buildFourDiagDataset(seed = 20261211, perClass = 30) {
  const rand = mulberry32(seed);
  const X = [];
  const y = [];
  for (let c = 0; c < NUM_CLASSES; c++) {
    const pid = PATTERN_IDS[c];
    for (let k = 0; k < perClass; k++) {
      const vec = new Float64Array(NUM_FEATURES);
      let active = 0;
      for (let j = 0; j < NUM_FEATURES; j++) {
        const w = SIZHEN_FEATURES[j].weights[pid] || 0;
        if (w >= 2.5) {
          if (rand() < 0.78) { vec[j] = 1; active++; }
        } else if (w >= 1.6) {
          if (rand() < 0.62) { vec[j] = 1; active++; }
        } else if (w > 0) {
          if (rand() < 0.34) { vec[j] = 1; active++; }
        } else if (rand() < 0.035) {
          vec[j] = 1; // 模拟兼杂症状干扰
        }
      }
      if (active < 3) {
        const topFeats = SIZHEN_FEATURES.map((f, idx) => ({ idx, w: f.weights[pid] || 0 }))
          .filter(o => o.w >= 1.8)
          .sort((a, b) => b.w - a.w);
        for (let m = 0; m < Math.min(3, topFeats.length); m++) {
          vec[topFeats[(k + m) % topFeats.length].idx] = 1;
        }
      }
      X.push(vec);
      y.push(c);
    }
  }
  return { X, y };
}

function trainL2Softmax(X, y, { epochs = 115, lr = 0.42, l2 = 0.018 } = {}) {
  const N = X.length;
  const W = Array.from({ length: NUM_CLASSES }, () => new Float64Array(NUM_FEATURES));
  const b = new Float64Array(NUM_CLASSES);

  for (let ep = 0; ep < epochs; ep++) {
    const gW = Array.from({ length: NUM_CLASSES }, () => new Float64Array(NUM_FEATURES));
    const gB = new Float64Array(NUM_CLASSES);
    for (let n = 0; n < N; n++) {
      const x = X[n];
      const logits = new Float64Array(NUM_CLASSES);
      for (let c = 0; c < NUM_CLASSES; c++) {
        let s = b[c];
        for (let j = 0; j < NUM_FEATURES; j++) if (x[j]) s += W[c][j] * x[j];
        logits[c] = s;
      }
      const probs = softmaxVec(logits);
      for (let c = 0; c < NUM_CLASSES; c++) {
        const diff = probs[c] - (c === y[n] ? 1 : 0);
        gB[c] += diff;
        for (let j = 0; j < NUM_FEATURES; j++) if (x[j]) gW[c][j] += diff * x[j];
      }
    }
    for (let c = 0; c < NUM_CLASSES; c++) {
      b[c] -= lr * (gB[c] / N);
      for (let j = 0; j < NUM_FEATURES; j++) {
        W[c][j] -= lr * (gW[c][j] / N + l2 * W[c][j]);
      }
    }
  }
  return { W, b };
}

function jsDivergence(p, q) {
  let klPM = 0;
  let klQM = 0;
  for (let i = 0; i < p.length; i++) {
    const pi = Math.max(1e-9, p[i]);
    const qi = Math.max(1e-9, q[i]);
    const m = 0.5 * (pi + qi);
    klPM += pi * Math.log2(pi / m);
    klQM += qi * Math.log2(qi / m);
  }
  return 0.5 * (klPM + klQM); // 范围 [0, 1] bits
}

export class FourDiagnosisMLEngine {
  constructor() {
    const t0 = performance.now();
    const { X, y } = buildFourDiagDataset(20261211, 30);
    // 5-Fold CV
    const folds = 5;
    let correct = 0;
    const indices = X.map((_, i) => i);
    const rand = mulberry32(99173);
    for (let i = indices.length - 1; i > 0; i--) {
      const r = Math.floor(rand() * (i + 1));
      [indices[i], indices[r]] = [indices[r], indices[i]];
    }
    for (let f = 0; f < folds; f++) {
      const trX = [], trY = [], vaX = [], vaY = [];
      for (let i = 0; i < indices.length; i++) {
        const idx = indices[i];
        if (i % folds === f) { vaX.push(X[idx]); vaY.push(y[idx]); }
        else { trX.push(X[idx]); trY.push(y[idx]); }
      }
      const m = trainL2Softmax(trX, trY, { epochs: 95 });
      for (let i = 0; i < vaX.length; i++) {
        const pr = this._predictWithWeights(vaX[i], m.W, m.b);
        let best = 0;
        for (let c = 1; c < NUM_CLASSES; c++) if (pr[c] > pr[best]) best = c;
        if (best === vaY[i]) correct++;
      }
    }
    this.cvAccuracy = correct / X.length;
    const full = trainL2Softmax(X, y, { epochs: 120 });
    this.W = full.W;
    this.b = full.b;
    this.sampleCount = X.length;
    this.featureCount = NUM_FEATURES;
    this.trainMs = Math.max(1, performance.now() - t0);
  }

  _predictWithWeights(vec, W = this.W, b = this.b) {
    const logits = new Float64Array(NUM_CLASSES);
    for (let c = 0; c < NUM_CLASSES; c++) {
      let s = b[c];
      for (let j = 0; j < NUM_FEATURES; j++) if (vec[j]) s += W[c][j] * vec[j];
      logits[c] = s;
    }
    return softmaxVec(logits);
  }

  _idsToVec(featureIds, filterMod = null) {
    const set = new Set(featureIds);
    const vec = new Float64Array(NUM_FEATURES);
    for (let j = 0; j < NUM_FEATURES; j++) {
      const f = SIZHEN_FEATURES[j];
      if (!set.has(f.id)) continue;
      if (filterMod && filterMod !== "nonPulse" && f.mod !== filterMod) continue;
      if (filterMod === "nonPulse" && f.mod === "pulse") continue;
      vec[j] = 1;
    }
    return vec;
  }

  /**
   * 完整四诊合参多模态推理：输出概率排序、香农熵、脉证一致性 JS 散度、四诊贡献度、八纲态势与 ΔH 主动追问
   */
  infer(nonPulseFeatureIds, pulseId) {
    const pulseFeatureIds = extractPulseFeatureIds(pulseId);
    const allIds = [...new Set([...nonPulseFeatureIds, ...pulseFeatureIds])];

    const vecAll = this._idsToVec(allIds);
    const probs = this._predictWithWeights(vecAll);

    // 香农熵（归一化 [0, 1]）
    let H = 0;
    for (let c = 0; c < NUM_CLASSES; c++) {
      const p = Math.max(1e-9, probs[c]);
      H -= p * Math.log2(p);
    }
    const normEntropy = H / Math.log2(NUM_CLASSES);

    const ranked = PATTERN_IDS.map((id, idx) => ({
      id,
      idx,
      prob: probs[idx],
      name: PATTERNS[id].name,
      subtitle: PATTERNS[id].subtitle,
      accent: PATTERNS[id].accent,
      formula: FORMULAS[PATTERNS[id].formula],
    })).sort((a, b) => b.prob - a.prob);

    const top = ranked[0];
    const topIdx = top.idx;

    // 1. 脉证合参一致性检验（JS Divergence：望闻问 vs 切脉）
    const hasNonPulse = nonPulseFeatureIds.length > 0;
    const hasPulse = pulseFeatureIds.length > 0;
    let consistency = {
      status: "neutral",
      label: "待补充四诊合参",
      js: 0,
      detail: "请同时采集望闻问征象与寸关尺脉象，系统将实时校验脉证一致性。",
      wwwTop: null,
      pulseTop: null,
    };

    if (hasNonPulse && hasPulse) {
      const pWWW = this._predictWithWeights(this._idsToVec(allIds, "nonPulse"));
      const pPulse = this._predictWithWeights(this._idsToVec(allIds, "pulse"));
      const js = jsDivergence(pWWW, pPulse);
      let wwwBest = 0, pulseBest = 0;
      for (let c = 1; c < NUM_CLASSES; c++) {
        if (pWWW[c] > pWWW[wwwBest]) wwwBest = c;
        if (pPulse[c] > pPulse[pulseBest]) pulseBest = c;
      }
      const wwwName = PATTERNS[PATTERN_IDS[wwwBest]].name.split(" / ")[0];
      const pulseName = PATTERNS[PATTERN_IDS[pulseBest]].name.split(" / ")[0];

      if (wwwBest === pulseBest && js < 0.28) {
        consistency = {
          status: "match",
          label: "脉证相符 · 四诊合参高度一致",
          js,
          wwwTop: wwwName,
          pulseTop: pulseName,
          detail: `望闻问三诊指向「${wwwName}」，寸关尺脉象亦印证「${pulseName}」（JS 散度 ${js.toFixed(3)} bits），属典型脉证相符教学例。`,
        };
      } else if (js >= 0.34 || wwwBest !== pulseBest) {
        consistency = {
          status: "conflict",
          label: "⚠ 脉证相悖 · 触发经典思辨预警",
          js,
          wwwTop: wwwName,
          pulseTop: pulseName,
          detail: `望闻问三诊偏向「${wwwName}」，而寸关尺切脉指向「${pulseName}」（JS 散度 ${js.toFixed(3)} bits）。老中医临证须审察虚实真假，辨清当「舍脉从证」抑或「舍证从脉」（如真寒假热、虚阳浮越）。`,
        };
      } else {
        consistency = {
          status: "partial",
          label: "脉证兼夹 · 需辨主次兼证",
          js,
          wwwTop: wwwName,
          pulseTop: pulseName,
          detail: `望闻问与切脉存在轻度分歧（JS 散度 ${js.toFixed(3)} bits），建议按下方主动学习提示补问关键症状。`,
        };
      }
    }

    // 2. 四诊模态贡献度归因（对 Top 证型正向权重拆解）
    const modSums = { wang: 0, wen: 0, ask: 0, pulse: 0 };
    const featureContribs = [];
    for (let j = 0; j < NUM_FEATURES; j++) {
      if (!vecAll[j]) continue;
      const f = SIZHEN_FEATURES[j];
      const w = this.W[topIdx][j];
      if (w > 0) modSums[f.mod] += w;
      featureContribs.push({ id: f.id, mod: f.mod, label: f.label, weight: w });
    }
    const totalMod = Math.max(1e-6, modSums.wang + modSums.wen + modSums.ask + modSums.pulse);
    const modalityShare = {
      wang: Math.round((modSums.wang / totalMod) * 100),
      wen: Math.round((modSums.wen / totalMod) * 100),
      ask: Math.round((modSums.ask / totalMod) * 100),
      pulse: Math.round((modSums.pulse / totalMod) * 100),
    };
    featureContribs.sort((a, b) => Math.abs(b.weight) - Math.abs(a.weight));

    // 3. 八纲辨证态势（阴↔阳、寒↔热、虚↔实、畅↔滞）由后验概率加权融合
    const BAGANG_ANCHORS = {
      kidneyYang: { yangBias: -0.78, heatBias: -0.82, excessBias: -0.76, stagBias: 0.35 },
      yinDef:     { yangBias:  0.66, heatBias:  0.74, excessBias: -0.68, stagBias: 0.14 },
      liverStag:  { yangBias:  0.08, heatBias:  0.18, excessBias:  0.64, stagBias: 0.88 },
      spleenDef:  { yangBias: -0.34, heatBias: -0.28, excessBias: -0.72, stagBias: 0.32 },
      heartSpleen:{ yangBias: -0.22, heatBias: -0.10, excessBias: -0.80, stagBias: 0.18 },
      phlegm:     { yangBias: -0.18, heatBias: -0.12, excessBias:  0.58, stagBias: 0.68 },
    };
    let yangBias = 0, heatBias = 0, excessBias = 0, stagBias = 0;
    for (const r of ranked) {
      const a = BAGANG_ANCHORS[r.id];
      yangBias += r.prob * a.yangBias;
      heatBias += r.prob * a.heatBias;
      excessBias += r.prob * a.excessBias;
      stagBias += r.prob * a.stagBias;
    }

    // 4. 信息增益（ΔH）主动学习追问：从尚未选中的望闻问征象中选出最能降低不确定性的 Top 4
    const activeSet = new Set(allIds);
    const suggestions = [];
    for (let j = 0; j < NUM_FEATURES; j++) {
      const f = SIZHEN_FEATURES[j];
      if (f.mod === "pulse" || activeSet.has(f.id)) continue;
      const testVec = new Float64Array(vecAll);
      testVec[j] = 1;
      const testProbs = this._predictWithWeights(testVec);
      let Hnew = 0;
      for (let c = 0; c < NUM_CLASSES; c++) {
        const p = Math.max(1e-9, testProbs[c]);
        Hnew -= p * Math.log2(p);
      }
      const deltaH = H - Hnew;
      const maxNew = Math.max(...testProbs);
      const confGainPct = Math.round((maxNew - top.prob) * 100);
      suggestions.push({
        id: f.id,
        mod: f.mod,
        group: f.group,
        label: f.label,
        deltaH,
        confGainPct,
      });
    }
    suggestions.sort((a, b) => b.deltaH - a.deltaH);

    // 5. 资深中医教学思辨要点（按证型生成，无剂量、非临床）
    const MASTER_NOTES = {
      kidneyYang: {
        principle: "温补肾阳 · 化气行水（《素问》：益火之源，以消阴翳）",
        acupoints: "关元 RN4 · 命门 DU4 · 肾俞 BL23 · 太溪 KI3",
        insight: "命门火衰则下焦水液不化、阳气难布周身，故见尺脉沉迟、舌淡胖齿痕、畏寒夜尿。教学重在体会「阴中求阳」配伍理法，附子、桂枝配熟地、山茱萸以鼓舞肾气。",
      },
      yinDef: {
        principle: "滋阴降火 · 交通心肾（《素问》：壮水之主，以制阳光）",
        acupoints: "太溪 KI3 · 照海 KI6 · 三阴交 SP6 · 复溜 KI7",
        insight: "真阴亏耗则阳无所制而虚火上炎，故见舌红少苔、脉细数、五心烦热盗汗。切忌误用苦寒直折，应循「三补三泻」滋养下焦肾水。",
      },
      liverStag: {
        principle: "疏肝解郁 · 行气活血（《灵枢》：木郁达之，通则不痛）",
        acupoints: "太冲 LR3 · 期门 LR14 · 膻中 RN17 · 内关 PC6",
        insight: "左关弦脉为肝气不舒之候，气为血之帅，气滞久必致血瘀（舌紫暗刺痛）。教学重点观察气机郁滞沿足厥阴肝经阻滞的 3D 演绎与柴胡、川芎行气开郁之法。",
      },
      spleenDef: {
        principle: "益气健脾 · 升清降浊（《脾胃论》：内伤脾胃，百病由生）",
        acupoints: "足三里 ST36 · 中脘 RN12 · 脾俞 BL20 · 太白 SP3",
        insight: "脾主运化清阳，右关濡弱、舌淡齿痕、便溏腹胀乃中焦枢机运转乏力。教学宜对照「阳气课堂·脾胃居中」体会左升右降与四君子/参苓白术健运中洲之旨。",
      },
      heartSpleen: {
        principle: "益气补血 · 健脾养心（《济生方》：思虑伤脾，心血失养）",
        acupoints: "神门 HT7 · 内关 PC6 · 三阴交 SP6 · 心俞 BL15",
        insight: "左寸心脉与右关脾脉俱显细弱，系后天气血化源不足、不能上奉心神所致。教学重点体会「补脾即所以养心」的母子相生关系。",
      },
      phlegm: {
        principle: "燥湿化痰 · 理气和中（《丹溪心法》：治痰先治气，气顺痰自消）",
        acupoints: "丰隆 ST40 · 阴陵泉 SP9 · 中脘 RN12 · 膻中 RN17",
        insight: "脉滑如珠、苔白厚腻、身重痰多乃脾虚水湿聚而成痰，阻遏三焦气道。教学重在领悟二陈汤「半夏燥湿、橘红理气、茯苓渗湿」的标本兼顾思维。",
      },
    };

    return {
      ranked,
      top,
      confidencePct: Math.round(top.prob * 100),
      entropyBits: H,
      normEntropy,
      consistency,
      modalityShare,
      featureContribs: featureContribs.slice(0, 6),
      bagang: { yangBias, heatBias, excessBias, stagBias },
      suggestions: suggestions.slice(0, 4),
      masterNote: MASTER_NOTES[top.id],
      activeCount: allIds.length,
    };
  }
}

export const fourDiagEngine = new FourDiagnosisMLEngine();
