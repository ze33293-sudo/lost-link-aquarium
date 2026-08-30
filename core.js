(function initializeAquariumCore(globalObject) {
  const COLORS = ["#ff7b62", "#ffd166", "#78dfca", "#6ca7ff", "#b993ff", "#ff86bb", "#d8f77e", "#ffb36b"];
  const ADJECTIVES = ["迷路的", "被遗忘的", "不太确定的", "深夜加班的", "闪闪发光的", "拒绝刷新的"];
  const SPECIES = ["气泡鱼", "像素鲷", "缓存鳐", "链接鲀", "重定向鱼", "深海请求鱼"];
  const PERSONALITIES = [
    "假装自己知道要游去哪里",
    "只在没人看的时候翻肚皮",
    "相信刷新一次就会有奇迹",
    "对所有重定向保持怀疑",
    "喜欢收藏无效参数",
    "正在等待一个永远不会来的响应",
  ];
  const LAST_WORDS = [
    "This page once had a purpose.",
    "I regret nothing but the cache.",
    "Tell my tabs I loved them.",
    "Maybe the content was the friends we made.",
    "Please do not refresh me again.",
    "I have moved permanently. Probably.",
  ];
  const SWIM_PROFILES = ["cruise", "wander", "dive", "school"];

  function hashString(value) {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index += 1) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function normalizeUrl(value) {
    const trimmed = String(value ?? "").trim();
    if (!trimmed) return "";

    const withScheme = /^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
    let parsed;
    try {
      parsed = new URL(withScheme);
    } catch {
      throw new TypeError("这条链接看起来不完整，请检查后再试。");
    }

    if (parsed.protocol !== "http:" && parsed.protocol !== "https:" && parsed.protocol !== "about:") {
      throw new TypeError("目前只接收 http、https 或 about 链接。");
    }
    return parsed.href;
  }

  function displayUrl(seed) {
    try {
      const url = new URL(seed);
      if (url.protocol === "about:") return seed;
      const path = url.pathname === "/" ? "" : url.pathname;
      return `${url.hostname}${path}`;
    } catch {
      return seed;
    }
  }

  function deriveVisualTraits(value) {
    const seed = normalizeUrl(value);
    if (!seed) throw new TypeError("请先输入一条 URL。");
    const hash = hashString(`${seed}-visual`);
    const motionHash = hashString(`${seed}-motion`);
    return {
      facetCount: 5 + (hash % 4),
      finAmplitude: 0.16 + ((hash >>> 5) % 22) / 100,
      depth: 0.32 + ((hash >>> 11) % 58) / 100,
      iridescence: 0.45 + ((hash >>> 17) % 46) / 100,
      phase: ((hash >>> 22) % 628) / 100,
      swimProfile: SWIM_PROFILES[motionHash % SWIM_PROFILES.length],
      turnRate: 0.18 + ((motionHash >>> 5) % 32) / 100,
      verticalRange: 0.14 + ((motionHash >>> 11) % 32) / 100,
      schoolAffinity: 0.25 + ((motionHash >>> 17) % 71) / 100,
    };
  }

  function createFish(value) {
    const seed = normalizeUrl(value);
    if (!seed) throw new TypeError("请先输入一条 URL。");

    const hash = hashString(seed);
    const lower = seed.toLowerCase();
    const roll = hash % 100;
    let rarity = roll > 96 ? "传说" : roll > 82 ? "史诗" : roll > 58 ? "稀有" : "普通";
    if (seed.length > 200 || seed === "about:blank") rarity = "传说";

    let accessory = "";
    if (lower.includes(".edu")) accessory = "cap";
    else if (lower.includes(".gov")) accessory = "glasses";
    else if (seed.includes("#")) accessory = "crown";
    else if (lower.includes("love")) accessory = "halo";

    return {
      id: `${hash.toString(36)}-${hashString(`${seed}-fish`).toString(36)}`,
      seed,
      label: displayUrl(seed),
      name: `${ADJECTIVES[hash % ADJECTIVES.length]}${SPECIES[(hash >>> 4) % SPECIES.length]}`,
      primary: lower.includes("localhost") ? "#9fb8c9" : COLORS[(hash >>> 8) % COLORS.length],
      secondary: COLORS[(hash >>> 15) % COLORS.length],
      body: (hash >>> 5) % 4,
      tail: (hash >>> 11) % 3,
      pattern: (hash >>> 18) % 3,
      size: 0.72 + ((hash >>> 2) % 48) / 100,
      speed: 0.42 + ((hash >>> 14) % 58) / 100,
      direction: hashString(`${seed}-direction`) % 2 === 0 ? 1 : -1,
      rarity,
      personality: PERSONALITIES[(hash >>> 20) % PERSONALITIES.length],
      lastWords: seed === "about:blank" ? "...blub." : LAST_WORDS[(hash >>> 24) % LAST_WORDS.length],
      accessory,
    };
  }

  globalObject.AquariumCore = { createFish, deriveVisualTraits, displayUrl, hashString, normalizeUrl };
})(globalThis);
