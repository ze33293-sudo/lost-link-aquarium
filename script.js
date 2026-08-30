(function initializeAquariumApp() {
  "use strict";

  const { createFish } = globalThis.AquariumCore;
  const STORAGE_KEY = "404-aquarium-learning-fish-v2";
  const SIDEBAR_KEY = "404-aquarium-sidebar-collapsed-v1";
  const MAX_FISH = 12;
  const EXAMPLES = [
    "https://example.com/forgotten-page?id=42#secret",
    "http://localhost:3000/this-never-shipped",
    "https://museum.edu/archive/lost-homework#notes",
    "https://very-serious.gov/definitely-not-a-fish",
    "https://internet.love/one-more-click",
    "about:blank",
  ];

  const elements = {
    aboutButton: document.querySelector("#about-button"),
    aboutClose: document.querySelector("#about-close"),
    aboutDialog: document.querySelector("#about-dialog"),
    aquariumPanel: document.querySelector("#aquarium-panel"),
    brand: document.querySelector(".brand"),
    certificateNumber: document.querySelector("#certificate-number"),
    certificateTitle: document.querySelector("#certificate-title"),
    characterCount: document.querySelector("#character-count"),
    clearButton: document.querySelector("#clear-button"),
    compatibilityNote: document.querySelector("#compatibility-note"),
    controlPanel: document.querySelector("#control-panel"),
    drawer: document.querySelector("#specimen-drawer"),
    drawerClose: document.querySelector("#drawer-close"),
    emptyState: document.querySelector("#empty-state"),
    fishHome: document.querySelector("#fish-home"),
    fishLastWords: document.querySelector("#fish-last-words"),
    fishList: document.querySelector("#fish-list"),
    fishPersonality: document.querySelector("#fish-personality"),
    fishRarity: document.querySelector("#fish-rarity"),
    feedButton: document.querySelector("#feed-button"),
    form: document.querySelector("#url-form"),
    formError: document.querySelector("#url-error"),
    headerCount: document.querySelector("#header-count"),
    input: document.querySelector("#url-input"),
    legendaryCount: document.querySelector("#legendary-count"),
    message: document.querySelector("#message"),
    miniFish: document.querySelector("#mini-fish"),
    preloader: document.querySelector("#preloader"),
    preloaderLabel: document.querySelector("#preloader-label"),
    preloaderPercent: document.querySelector("#preloader-percent"),
    preloaderProgress: document.querySelector("#preloader-progress"),
    pulseButton: document.querySelector("#pulse-button"),
    randomButton: document.querySelector("#random-button"),
    releaseButton: document.querySelector("#release-button"),
    rescueButton: document.querySelector("#rescue-button"),
    residentCount: document.querySelector("#resident-count"),
    residentDockCount: document.querySelector("#resident-dock-count"),
    sceneHost: document.querySelector("#scene-host"),
    shareButton: document.querySelector("#share-button"),
    sidebarToggle: document.querySelector("#sidebar-toggle"),
    skipIntro: document.querySelector("#skip-intro"),
    skipLink: document.querySelector(".skip-link"),
  };

  const reducedMotion = globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobileLayout = globalThis.matchMedia("(max-width: 959px)");
  const compactLandscape = globalThis.matchMedia("(max-width: 959px) and (max-height: 500px)");
  let fish = [];
  let selectedId = "";
  let scene = null;
  let sceneResizeObserver = null;
  let sceneResizeTimer = 0;
  let introFinished = false;
  let sharedArrival = null;
  let lastFocus = null;
  let sidebarBeforeSpecimen = false;
  let lastEcoAnnouncement = 0;

  function selectedFish() {
    return fish.find((item) => item.id === selectedId) || null;
  }

  function announce(text) {
    elements.message.textContent = text;
  }

  function announceEcoEvent(event) {
    if (!event?.label) return;
    const now = performance.now();
    const alwaysAnnounce = event.type === "feed" || event.type === "food-eaten" || event.type === "plant-release";
    if (!alwaysAnnounce && now - lastEcoAnnouncement < 1200) return;
    lastEcoAnnouncement = now;
    announce(event.label);
  }

  function setFormError(text = "") {
    const hasError = Boolean(text);
    elements.formError.textContent = text;
    elements.formError.hidden = !hasError;
    elements.form.classList.toggle("has-error", hasError);
    elements.input.setAttribute("aria-invalid", String(hasError));
  }

  function loadSeeds() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === null) return EXAMPLES.slice(0, 3);
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed.filter((value) => typeof value === "string") : [];
    } catch {
      return [];
    }
  }

  function saveFish() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fish.map((item) => item.seed)));
    } catch {
      announce("小鱼已经入水，但浏览器没有允许本地保存。");
    }
  }

  function loadSidebarPreference() {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === "1";
    } catch {
      return false;
    }
  }

  function saveSidebarPreference(collapsed) {
    try {
      localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0");
    } catch {
      // The control panel still works when local preferences are unavailable.
    }
  }

  function isSidebarCollapsed() {
    return elements.controlPanel.dataset.collapsed === "true";
  }

  function applySidebarState(collapsed, { persist = false } = {}) {
    elements.controlPanel.dataset.collapsed = String(collapsed);
    elements.sidebarToggle.setAttribute("aria-expanded", String(!collapsed));
    elements.sidebarToggle.setAttribute("aria-label", collapsed ? "展开控制台" : "收起控制台");
    if (persist) saveSidebarPreference(collapsed);
    globalThis.requestAnimationFrame(() => scene?.resize());
  }

  function focusComposer(event) {
    if (!isSidebarCollapsed() && elements.controlPanel.dataset.view === "compose") return;
    event.preventDefault();
    elements.controlPanel.dataset.view = "compose";
    elements.drawer.setAttribute("aria-hidden", "true");
    selectedId = "";
    applySidebarState(false);
    renderInterface();
    globalThis.setTimeout(() => elements.input.focus({ preventScroll: true }), reducedMotion ? 0 : 340);
  }

  function hydrateFish() {
    fish = loadSeeds().slice(0, MAX_FISH).map((seed) => {
      try {
        return createFish(seed);
      } catch {
        return null;
      }
    }).filter(Boolean);

    const sharedSeed = new URLSearchParams(globalThis.location.search).get("fish");
    if (!sharedSeed) return;
    try {
      const visitor = createFish(sharedSeed);
      fish = [visitor, ...fish.filter((item) => item.seed !== visitor.seed)].slice(0, MAX_FISH);
      selectedId = visitor.id;
      sharedArrival = visitor;
      saveFish();
    } catch {
      announce("分享链接里的鱼卵没有成功孵化。");
    }
  }

  function updateSpecimen() {
    const selected = selectedFish();
    if (!selected) return;
    elements.certificateNumber.textContent = `№ ${selected.id.slice(0, 8).toUpperCase()}`;
    elements.certificateTitle.textContent = selected.name;
    elements.fishHome.textContent = selected.label;
    elements.fishRarity.textContent = selected.rarity;
    elements.fishRarity.dataset.rarity = selected.rarity;
    elements.fishPersonality.textContent = selected.personality;
    elements.fishLastWords.textContent = `“${selected.lastWords}”`;
    elements.miniFish.style.setProperty("--primary", selected.primary);
    elements.miniFish.style.setProperty("--secondary", selected.secondary);
  }

  function renderDock() {
    elements.fishList.replaceChildren();
    fish.forEach((item) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "fish-chip";
      button.dataset.rarity = item.rarity;
      button.setAttribute("aria-label", `${item.name}，${item.rarity}物种，原始栖息地 ${item.label}`);
      button.setAttribute("aria-pressed", String(item.id === selectedId));

      const swatch = document.createElement("i");
      swatch.style.background = item.primary;
      swatch.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.textContent = item.name;
      button.append(swatch, label);
      button.addEventListener("click", () => selectFish(item.id, { openSpecimen: true }));
      elements.fishList.append(button);
    });
  }

  function renderInterface() {
    const legendary = fish.filter((item) => item.rarity === "传说").length;
    const characters = fish.reduce((sum, item) => sum + item.seed.length, 0);
    elements.headerCount.textContent = String(fish.length);
    elements.residentCount.textContent = String(fish.length);
    elements.residentDockCount.textContent = `${fish.length} / ${MAX_FISH}`;
    elements.legendaryCount.textContent = String(legendary);
    elements.characterCount.textContent = String(characters);
    elements.clearButton.disabled = fish.length === 0;
    elements.emptyState.hidden = fish.length !== 0;
    renderDock();
    updateSpecimen();
    scene?.setFish(fish, selectedId);
  }

  function openSpecimen({ collapseAfterClose } = {}) {
    if (!selectedFish()) return;
    lastFocus = document.activeElement;
    sidebarBeforeSpecimen = collapseAfterClose ?? isSidebarCollapsed();
    elements.controlPanel.dataset.view = "specimen";
    elements.drawer.setAttribute("aria-hidden", "false");
    applySidebarState(false);
    globalThis.requestAnimationFrame(() => elements.drawer.focus({ preventScroll: true }));
  }

  function closeSpecimen({ restoreFocus = true } = {}) {
    const wasOpen = elements.controlPanel.dataset.view === "specimen";
    elements.controlPanel.dataset.view = "compose";
    elements.drawer.setAttribute("aria-hidden", "true");
    selectedId = "";
    applySidebarState(sidebarBeforeSpecimen);
    renderInterface();
    if (wasOpen && restoreFocus && lastFocus instanceof HTMLElement && document.contains(lastFocus)) {
      lastFocus.focus({ preventScroll: true });
    }
  }

  function selectFish(id, { collapseAfterClose, openSpecimen: shouldOpen = true } = {}) {
    if (!fish.some((item) => item.id === id)) return;
    selectedId = id;
    renderInterface();
    scene?.focusFish(id);
    if (shouldOpen) {
      openSpecimen({ collapseAfterClose });
      globalThis.requestAnimationFrame(() => scene?.focusFish(id));
      globalThis.setTimeout(() => {
        if (selectedId === id) scene?.focusFish(id);
      }, reducedMotion ? 40 : mobileLayout.matches ? 560 : 680);
    }
    const selected = selectedFish();
    if (selected) announce(`正在观察：${selected.name}。`);
  }

  function addFish(value, notice) {
    let newcomer;
    try {
      newcomer = createFish(value);
    } catch (error) {
      const message = error instanceof Error ? error.message : "这条链接暂时无法入水。";
      setFormError(message);
      announce(message);
      elements.input.focus();
      return false;
    }

    setFormError();
    const alreadyHere = fish.some((item) => item.seed === newcomer.seed);
    fish = [newcomer, ...fish.filter((item) => item.seed !== newcomer.seed)].slice(0, MAX_FISH);
    selectedId = newcomer.id;
    saveFish();
    renderInterface();
    selectFish(newcomer.id, { collapseAfterClose: mobileLayout.matches ? true : isSidebarCollapsed(), openSpecimen: true });
    announce(alreadyHere ? `${newcomer.name} 认出了熟悉的水域。` : notice || `${newcomer.name} 已经入水。`);
    return true;
  }

  function rescueRandomFish() {
    const currentSeeds = new Set(fish.map((item) => item.seed));
    const available = EXAMPLES.filter((seed) => !currentSeeds.has(createFish(seed).seed));
    const pool = available.length ? available : EXAMPLES;
    const seed = pool[Math.floor(Math.random() * pool.length)];
    addFish(seed, "从互联网废墟里打捞到了一位新居民。");
  }

  function releaseSelectedFish() {
    const selected = selectedFish();
    if (!selected) return;
    fish = fish.filter((item) => item.id !== selected.id);
    elements.controlPanel.dataset.view = "compose";
    elements.drawer.setAttribute("aria-hidden", "true");
    selectedId = "";
    applySidebarState(sidebarBeforeSpecimen);
    saveFish();
    renderInterface();
    announce(`${selected.name} 已经游回互联网深处。`);
    elements.input.focus({ preventScroll: true });
  }

  async function copyShareLink() {
    const selected = selectedFish();
    if (!selected) return;
    const shareUrl = new URL(globalThis.location.href);
    shareUrl.search = "";
    shareUrl.hash = "";
    shareUrl.searchParams.set("fish", selected.seed);

    try {
      await navigator.clipboard.writeText(shareUrl.href);
      announce("分享链接已复制。这条鱼现在可以跨海旅行了。");
    } catch {
      const helper = document.createElement("textarea");
      helper.value = shareUrl.href;
      helper.style.position = "fixed";
      helper.style.opacity = "0";
      document.body.append(helper);
      helper.select();
      const copied = document.execCommand("copy");
      helper.remove();
      announce(copied ? "分享链接已复制。" : `请手动复制：${shareUrl.href}`);
    }
  }

  function setProgress(value, label) {
    const progress = Math.round(Math.max(0, Math.min(100, value)));
    elements.preloaderPercent.textContent = `${String(progress).padStart(3, "0")}%`;
    elements.preloaderProgress.style.width = `${progress}%`;
    if (label) elements.preloaderLabel.textContent = label;
  }

  function playOpeningSequence() {
    if (typeof Element.prototype.animate !== "function") return;
    const numbers = [...elements.preloader.querySelectorAll(".preloader-mark span")];
    const sonarRings = [...elements.preloader.querySelectorAll(".intro-sonar i")];
    const introCopy = elements.preloader.querySelector(".preloader-copy");
    const introScan = elements.preloader.querySelector(".intro-scan");

    introCopy.animate([
      { opacity: 0, transform: "translateY(14px)" },
      { opacity: 1, transform: "translateY(0)", offset: 0.32 },
      { opacity: 1, transform: "translateY(0)", offset: 0.8 },
      { opacity: 0, transform: "translateY(-8px)" },
    ], { duration: 1760, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" });

    sonarRings.forEach((ring, index) => {
      ring.animate([
        { opacity: 0, transform: "scale(.32)" },
        { opacity: 0.5 - index * 0.08, offset: 0.28 },
        { opacity: 0, transform: `scale(${1.22 + index * 0.14})` },
      ], { duration: 1180, delay: 210 + index * 120, easing: "cubic-bezier(.16,1,.3,1)", fill: "forwards" });
    });

    numbers.forEach((number, index) => {
      const direction = index === 0 ? -1 : index === 2 ? 1 : 0;
      number.animate([
        { filter: "blur(18px)", opacity: 0, transform: `translate3d(${direction * -90}px, 54px, -160px) rotateY(${direction * -28}deg) scale(.78)` },
        { filter: "blur(0)", opacity: 1, transform: "translate3d(0, 0, 0) rotateY(0) scale(1)", offset: 0.27 },
        { filter: "blur(0)", opacity: 1, transform: "translate3d(0, 0, 0) rotateY(0) scale(1)", offset: 0.61 },
        { filter: "blur(1px)", opacity: 0.18, transform: `translate3d(${direction * 118}px, ${index === 1 ? -34 : 22}px, 0) skewX(${direction * 8}deg) scale(${index === 1 ? 1.14 : 0.94})` },
      ], { duration: 1740, delay: index * 52, easing: "cubic-bezier(.16,1,.3,1)", fill: "forwards" });
    });

    introScan.animate([
      { opacity: 0, transform: "scaleX(0)" },
      { opacity: 1, transform: "scaleX(1)", offset: 0.44 },
      { opacity: 0.45, transform: "scaleX(1)", offset: 0.72 },
      { opacity: 0, transform: "scaleX(1) translateY(-38px)" },
    ], { duration: 1260, delay: 390, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" });

    elements.preloader.querySelector(".intro-fish").animate([
      { left: "-250px", opacity: 0, transform: "translateY(-44%) rotate(-7deg) scale(.76)" },
      { opacity: 1, offset: 0.13 },
      { left: "48%", opacity: 1, transform: "translateY(-58%) rotate(1deg) scale(1.06)", offset: 0.55 },
      { left: "calc(100% + 250px)", opacity: 0.42, transform: "translateY(-51%) rotate(4deg) scale(.9)" },
    ], { duration: 1320, delay: 390, easing: "cubic-bezier(.32,.02,.22,1)", fill: "forwards" });
  }

  function finishIntro({ fast = false, immediate = false } = {}) {
    if (introFinished) return;
    introFinished = true;
    document.body.classList.remove("is-booting");
    document.body.classList.add("intro-complete");
    elements.preloader.classList.add("is-leaving");
    if (immediate) {
      elements.preloader.style.transitionDuration = "0ms";
      elements.preloader.hidden = true;
    } else {
      globalThis.setTimeout(() => {
        elements.preloader.hidden = true;
      }, fast ? 280 : 820);
    }
    if (sharedArrival) {
      selectFish(sharedArrival.id, { collapseAfterClose: mobileLayout.matches, openSpecimen: true });
      announce(`${sharedArrival.name} 刚刚跨海抵达。`);
    } else {
      announce(fish.length ? "选择或拖动一条居民，观察它的游动方式。" : "放入一条链接，开始你的水族箱。");
    }
  }

  async function mountScene() {
    elements.sceneHost.addEventListener("aquariummodechange", (event) => {
      const isFallback = event.detail?.mode === "canvas";
      elements.compatibilityNote.hidden = !isFallback;
      if (isFallback) announce("WebGL 暂不可用，已切换到兼容水域。");
    });

    scene = await globalThis.AquariumScene.mount({
      fish,
      forceCanvas: new URLSearchParams(globalThis.location.search).get("renderer") === "canvas",
      host: elements.sceneHost,
      onEcoEvent: announceEcoEvent,
      onSelect: (id) => selectFish(id, { openSpecimen: true }),
      reducedMotion,
      selectedId,
    });
    elements.compatibilityNote.hidden = scene.mode !== "canvas";
    if ("ResizeObserver" in globalThis) {
      sceneResizeObserver = new ResizeObserver(() => {
        if (sceneResizeTimer) return;
        sceneResizeTimer = globalThis.setTimeout(() => {
          sceneResizeTimer = 0;
          scene?.resize();
        }, reducedMotion ? 0 : 90);
      });
      sceneResizeObserver.observe(elements.sceneHost);
    }
    return scene;
  }

  async function bootstrap() {
    const showFullIntro = !reducedMotion;
    const startedAt = performance.now();
    applySidebarState(compactLandscape.matches ? true : loadSidebarPreference());
    renderInterface();

    if (showFullIntro) {
      playOpeningSequence();
      setProgress(12, "正在定位失效链接坐标");
      globalThis.setTimeout(() => elements.preloader.classList.add("can-skip"), 600);
      globalThis.setTimeout(() => setProgress(38, "正在穿透失效页面表层"), 320);
      globalThis.setTimeout(() => setProgress(64, "正在重组玻璃生命切面"), 760);
      globalThis.setTimeout(() => setProgress(86, "正在打开深海档案舱门"), 1180);
    } else if (reducedMotion) {
      finishIntro({ immediate: true });
    } else {
      setProgress(100, "欢迎返回深海标本室");
      elements.preloader.style.transitionDuration = "250ms";
      finishIntro({ fast: true });
    }

    try {
      await mountScene();
      setProgress(100, "可探索水域已经苏醒");
    } catch (error) {
      elements.compatibilityNote.hidden = false;
      announce(error instanceof Error ? error.message : "场景初始化失败，请刷新后重试。");
      setProgress(100, "已进入基础观察模式");
    }

    if (showFullIntro && !introFinished) {
      const remaining = Math.max(0, 1740 - (performance.now() - startedAt));
      globalThis.setTimeout(() => finishIntro(), remaining);
    }
  }

  elements.form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (addFish(elements.input.value)) elements.input.value = "";
  });
  elements.input.addEventListener("input", () => {
    if (!elements.formError.hidden) setFormError();
  });
  elements.sidebarToggle.addEventListener("click", () => {
    if (elements.controlPanel.dataset.view === "specimen") {
      closeSpecimen({ restoreFocus: false });
      return;
    }
    applySidebarState(!isSidebarCollapsed(), { persist: true });
  });
  compactLandscape.addEventListener("change", (event) => {
    if (elements.controlPanel.dataset.view !== "compose") return;
    applySidebarState(event.matches ? true : loadSidebarPreference());
  });
  elements.brand.addEventListener("click", focusComposer);
  elements.skipLink.addEventListener("click", focusComposer);
  elements.randomButton.addEventListener("click", rescueRandomFish);
  elements.rescueButton.addEventListener("click", rescueRandomFish);
  elements.feedButton.addEventListener("click", () => scene?.feedAt(0.5, 0.18));
  elements.pulseButton.addEventListener("click", () => scene?.pulseAt(0.5, 0.52));
  elements.shareButton.addEventListener("click", copyShareLink);
  elements.releaseButton.addEventListener("click", releaseSelectedFish);
  elements.drawerClose.addEventListener("click", () => closeSpecimen());
  elements.clearButton.addEventListener("click", () => {
    if (!globalThis.confirm("真的要放生整个水族箱吗？这只会清除当前浏览器保存的小鱼。")) return;
    fish = [];
    selectedId = "";
    elements.controlPanel.dataset.view = "compose";
    elements.drawer.setAttribute("aria-hidden", "true");
    saveFish();
    renderInterface();
    announce("水族箱空了。远处传来一个孤独的 404。");
  });
  elements.aboutButton.addEventListener("click", () => elements.aboutDialog.showModal());
  elements.aboutClose.addEventListener("click", () => elements.aboutDialog.close());
  elements.aboutDialog.addEventListener("click", (event) => {
    if (event.target !== elements.aboutDialog) return;
    const bounds = elements.aboutDialog.getBoundingClientRect();
    const inside = event.clientX >= bounds.left && event.clientX <= bounds.right
      && event.clientY >= bounds.top && event.clientY <= bounds.bottom;
    if (!inside) elements.aboutDialog.close();
  });
  elements.skipIntro.addEventListener("click", () => finishIntro({ immediate: true }));
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!introFinished) {
      finishIntro({ immediate: true });
      return;
    }
    if (elements.controlPanel.dataset.view === "specimen" && !elements.aboutDialog.open) closeSpecimen();
  });
  globalThis.addEventListener("pagehide", () => {
    globalThis.clearTimeout(sceneResizeTimer);
    sceneResizeObserver?.disconnect();
    scene?.destroy();
  });

  hydrateFish();
  bootstrap();
})();
