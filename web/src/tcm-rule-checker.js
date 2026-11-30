// 中医经典配伍与辨证偏性教学校验引擎（纯离线本地规则，仅作教学纠偏提示，不替代临床审方）

const NORMALIZE_MAP = [
  [/^(炙|生|炒|蜜|制|炮|熟|酒|醋|盐|姜|清|法|黑|白|焦|炒炭|淡|煨|煅)/, ""],
];

function cleanHerbName(raw) {
  return String(raw || "")
    .trim()
    .replace(/[（(][^）)]*[）)]/g, "")
    .replace(/\s+/g, "");
}

function canonicalHerb(raw) {
  let s = cleanHerbName(raw);
  for (const [re, rep] of NORMALIZE_MAP) s = s.replace(re, rep);
  return s;
}

function matchesAny(herbRaw, aliases) {
  const clean = cleanHerbName(herbRaw);
  const canon = canonicalHerb(herbRaw);
  if (!clean) return false;
  return aliases.some((a) => clean === a || canon === a || clean.includes(a));
}

const EIGHTEEN_INCOMPATIBLES = [
  {
    a: ["甘草", "炙甘草", "生甘草"],
    b: ["甘遂", "大戟", "京大戟", "红大戟", "海藻", "芫花"],
    verse: "本草明言十八反，藻戟遂芫俱战草。",
    source: "《儒门事亲》· 十八反歌诀",
  },
  {
    a: ["乌头", "川乌", "草乌", "附子", "制附子", "黑顺片", "白附片", "炮附子", "淡附片"],
    b: ["半夏", "法半夏", "清半夏", "姜半夏", "瓜蒌", "全瓜蒌", "瓜蒌皮", "瓜蒌仁", "天花粉", "贝母", "川贝母", "浙贝母", "平贝母", "白蔹", "白及"],
    verse: "半蒌贝蔹及攻乌（附子为乌头子根，传统配伍亦慎同用）。",
    source: "《本草纲目》· 十八反配伍教学",
  },
  {
    a: ["藜芦"],
    b: ["人参", "红参", "党参", "沙参", "南沙参", "北沙参", "丹参", "玄参", "苦参", "细辛", "芍药", "白芍", "赤芍"],
    verse: "诸参辛芍叛藜芦。",
    source: "《儒门事亲》· 十八反歌诀",
  },
];

const NINETEEN_ANTAGONISMS = [
  { a: ["硫黄", "硫磺"], b: ["朴硝", "芒硝"], verse: "硫黄原是火中精，朴硝一见便相争。", source: "传统十九畏歌诀" },
  { a: ["水银"], b: ["砒霜"], verse: "水银莫与砒霜见。", source: "传统十九畏歌诀" },
  { a: ["狼毒"], b: ["密陀僧"], verse: "狼毒最怕密陀僧。", source: "传统十九畏歌诀" },
  { a: ["巴豆"], b: ["牵牛", "牵牛子", "黑丑", "白丑"], verse: "巴豆性烈最为上，偏与牵牛不顺情。", source: "传统十九畏歌诀" },
  { a: ["丁香", "公丁香", "母丁香"], b: ["郁金"], verse: "丁香莫与郁金见。", source: "传统十九畏歌诀" },
  { a: ["川乌", "草乌", "乌头"], b: ["犀角", "水牛角"], verse: "牙硝难合京三棱，川乌草乌不顺犀。", source: "传统十九畏歌诀" },
  { a: ["牙硝", "芒硝"], b: ["三棱", "京三棱"], verse: "牙硝难合京三棱。", source: "传统十九畏歌诀" },
  { a: ["官桂", "肉桂"], b: ["石脂", "赤石脂"], verse: "官桂善能调冷气，若逢石脂便相欺。", source: "传统十九畏歌诀" },
  { a: ["人参", "红参"], b: ["五灵脂"], verse: "人参最怕五灵脂。", source: "传统十九畏歌诀" },
];

const COLD_BITTER_HERBS = [
  { name: "黄连", qi: "寒", note: "大苦大寒，清热燥湿泻火" },
  { name: "黄芩", qi: "寒", note: "苦寒，清上焦湿热" },
  { name: "黄柏", qi: "寒", note: "苦寒，清下焦湿热泻相火" },
  { name: "龙胆", qi: "寒", note: "大苦大寒，泻肝胆实火" },
  { name: "石膏", qi: "大寒", note: "辛甘大寒，清气分实热" },
  { name: "知母", qi: "寒", note: "苦甘寒，清热泻火滋阴" },
  { name: "大黄", qi: "寒", note: "苦寒沉降，泻下攻积" },
  { name: "芒硝", qi: "寒", note: "咸苦大寒，泻下软坚" },
  { name: "栀子", qi: "寒", note: "苦寒，泻火除烦清利湿热" },
  { name: "金银花", qi: "寒", note: "甘寒，清热解毒" },
  { name: "连翘", qi: "微寒", note: "苦微寒，清热解毒散结" },
  { name: "板蓝根", qi: "寒", note: "苦寒，清热解毒凉血" },
  { name: "生地黄", qi: "寒", note: "甘苦寒，清热凉血养阴" },
  { name: "玄参", qi: "微寒", note: "甘苦咸微寒，清热凉血滋阴" },
];

const HOT_PUNGENT_HERBS = [
  { name: "附子", qi: "大热", note: "辛甘大热，回阳救逆补火助阳" },
  { name: "肉桂", qi: "大热", note: "辛甘大热，补火助阳引火归原" },
  { name: "干姜", qi: "热", note: "辛热，温中散寒回阳通脉" },
  { name: "川乌", qi: "热", note: "辛苦热，祛风除湿温经止痛" },
  { name: "草乌", qi: "热", note: "辛苦热，祛风除湿温经止痛" },
  { name: "吴茱萸", qi: "热", note: "辛苦热，散寒止痛降逆止呕" },
  { name: "细辛", qi: "温", note: "辛温发散，祛风散寒通窍" },
  { name: "仙茅", qi: "热", note: "辛热，补肾阳强筋骨" },
  { name: "鹿茸", qi: "温", note: "甘咸温，壮肾阳益精血" },
  { name: "淫羊藿", qi: "温", note: "辛甘温，补肾阳祛风湿" },
  { name: "麻黄", qi: "温", note: "辛苦温，发汗散寒宣肺平喘" },
];

export function evaluateRxTeachingRules(visit) {
  const rxNames = (visit?.rx || [])
    .map((r) => cleanHerbName(r?.name))
    .filter(Boolean);
  const findings = [];
  const seenPairs = new Set();

  // 1. 十八反检测
  for (const rule of EIGHTEEN_INCOMPATIBLES) {
    const hitA = rxNames.filter((n) => matchesAny(n, rule.a));
    const hitB = rxNames.filter((n) => matchesAny(n, rule.b));
    for (const a of hitA) {
      for (const b of hitB) {
        if (a === b) continue;
        const key = ["18", a, b].sort().join("|");
        if (seenPairs.has(key)) continue;
        seenPairs.add(key);
        findings.push({
          level: "danger",
          category: "十八反配伍禁忌",
          title: `「${a}」与「${b}」触发十八反教学预警`,
          detail: `${rule.verse} 教学讨论时须重点核查配伍禁忌与古今文献依据。`,
          source: rule.source,
          herbs: [a, b],
        });
      }
    }
  }

  // 2. 十九畏检测
  for (const rule of NINETEEN_ANTAGONISMS) {
    const hitA = rxNames.filter((n) => matchesAny(n, rule.a));
    const hitB = rxNames.filter((n) => matchesAny(n, rule.b));
    for (const a of hitA) {
      for (const b of hitB) {
        if (a === b) continue;
        const key = ["19", a, b].sort().join("|");
        if (seenPairs.has(key)) continue;
        seenPairs.add(key);
        findings.push({
          level: "danger",
          category: "十九畏配伍禁忌",
          title: `「${a}」与「${b}」触发十九畏教学预警`,
          detail: `${rule.verse} 建议在药材资料库对照两味性味归经与原文条目。`,
          source: rule.source,
          herbs: [a, b],
        });
      }
    }
  }

  // 3. 辨证寒热偏性 vs. 药味四气推理（《素问·至真要大论》）
  const contextText = [visit?.pattern, visit?.chief, visit?.tongue, visit?.pulse].filter(Boolean).join(" ");
  const isColdPattern = /(阳虚|虚寒|畏寒|怕冷|形寒|肢冷|寒湿|中寒|脾肾阳虚|肾阳不足)/.test(contextText)
    && !/(寒热错杂|上热下寒)/.test(contextText);
  const isHeatPattern = /(阴虚|虚热|五心烦热|盗汗|实热|湿热|火旺|血热|肝火|心火|燥热)/.test(contextText)
    && !/(寒热错杂|上热下寒|阴盛格阳)/.test(contextText);

  if (isColdPattern) {
    for (const herbName of rxNames) {
      const hit = COLD_BITTER_HERBS.find((h) => matchesAny(herbName, [h.name]));
      if (hit) {
        findings.push({
          level: "warn",
          category: "辨证—药性偏性冲突",
          title: `当前辨证偏寒/阳虚，草稿含苦寒药「${herbName}」（${hit.qi}）`,
          detail: `「${herbName}」${hit.note}。阳虚畏寒证误投苦寒易伤阳气，除非反佐或寒热错杂并见，请核对辨证立意。`,
          source: "《素问·至真要大论》：「寒者热之，热者寒之」",
          herbs: [herbName],
        });
      }
    }
  }
  if (isHeatPattern) {
    for (const herbName of rxNames) {
      const hit = HOT_PUNGENT_HERBS.find((h) => matchesAny(herbName, [h.name]));
      if (hit) {
        findings.push({
          level: "warn",
          category: "辨证—药性偏性冲突",
          title: `当前辨证偏热/阴虚，草稿含辛热温燥药「${herbName}」（${hit.qi}）`,
          detail: `「${herbName}」${hit.note}。阴虚内热或实热证慎用大辛大热之品以防劫阴助火，请核对配伍配比立意。`,
          source: "《素问·至真要大论》：「热者寒之，微者逆之」",
          herbs: [herbName],
        });
      }
    }
  }

  return {
    checkedCount: rxNames.length,
    patternHint: isColdPattern ? "偏寒 / 阳虚倾向" : isHeatPattern ? "偏热 / 阴虚倾向" : "常规 / 需人工结合四诊判断",
    findings,
  };
}
