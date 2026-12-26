(function () {
  const bar = document.querySelector(".navigation");
  if (!bar) {
    return
  }

  const demoButton = document.querySelector("[data-agent-demo]");
  demoButton?.addEventListener("click", () => {
    const demo = document.getElementById("siyuanShowcase");
    demo.contentWindow.postMessage("show-weekly-update", "*");
    demo.scrollIntoView({block: "center"});
    demo.focus({preventScroll: true});
  });

  const graph = document.querySelector(".graph-demo iframe");
  if (graph) {
    window.addEventListener("message", event => {
      if (event.source === graph.contentWindow && event.data === "siyuan-graph-ready") {
        graph.classList.add("is-ready");
        graph.previousElementSibling.hidden = true;
      }
    });
    graph.src = assetRoot + "feature0.html?view=graph&lang=" + lang;
  }

  const preview = document.querySelector(".shot-preview");
  document.querySelectorAll(".shot").forEach(button => {
    button.addEventListener("click", () => {
      const source = button.closest(".feature__link")?.querySelector("img") || button.querySelector("img");
      const image = preview.querySelector("img");
      image.src = source.currentSrc || source.src;
      image.alt = source.alt;
      preview.classList.remove("is-zoomed");
      preview.showModal();
      preview.scrollTo(0, 0);
    });
  });
  preview?.addEventListener("click", event => {
    if (event.target.tagName !== "IMG") {
      preview.close();
      return;
    }
    const image = event.target;
    const x = event.offsetX / image.width;
    const y = event.offsetY / image.height;
    preview.classList.toggle("is-zoomed");
    preview.scrollTo(x * image.width - preview.clientWidth / 2, y * image.height - preview.clientHeight / 2);
  });

  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.remove("awaiting-reveal");
          observer.unobserve(entry.target);
        }
      }
    }, {rootMargin: "120px 0px"});
    document.querySelectorAll(".animate").forEach(item => {
      if (item.getBoundingClientRect().top > window.innerHeight + 120) {
        item.classList.add("awaiting-reveal");
        observer.observe(item);
      }
    });
  }

  const intro = document.querySelector(".home__ownership");
  const items = Array.from(bar.querySelectorAll(".item"));
  const navigation = bar.querySelector(".navigation__warp");
  const sections = items.map((item) => document.querySelector(item.hash));
  const menu = document.querySelector(".navigation__toggle");
  function closeMenu() {
    menu.setAttribute("aria-expanded", "false");
  }
  if (menu) {
    menu.hidden = false;
    menu.addEventListener("click", () => {
      menu.setAttribute("aria-expanded", menu.getAttribute("aria-expanded") !== "true");
    });
    navigation.addEventListener("click", event => {
      if (event.target.closest("a")) closeMenu();
    });
    navigation.addEventListener("keydown", event => {
      if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
        closeMenu();
        menu.focus({preventScroll: true});
      }
    });
    const dismiss = event => {
      if (menu.getAttribute("aria-expanded") === "true" && !bar.contains(event.target)) closeMenu();
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    matchMedia("(max-width: 900px)").addEventListener("change", closeMenu);
  }
  const links = Array.from(document.querySelectorAll(".feature__link"));
  const captions = links.map((link) => link.querySelector(".feature__desc"));

  const controls = document.querySelector(".forest-controls");
  const footer = document.querySelector(".footer");
  const textButton = document.querySelector(".in-forest .forest-text");
  const tip = document.querySelector(".forest-tip");
  const shownTips = new Set();
  let tipTimer;
  let sceneryOnly = false;
  function updateTip() {
    if (!tip) return;
    clearTimeout(tipTimer);
    tip.hidden = true;
    if (!sceneryOnly || !document.querySelector(".forest-scene:not([hidden])")) return;
    const scene = document.body.classList.contains("in-city") ? "city" : "forest";
    const key = "siyuan.sceneryTip." + scene;
    if (shownTips.has(scene)) return;
    shownTips.add(scene);
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {}
    tip.textContent = tip.dataset[scene + (matchMedia("(pointer: coarse)").matches ? "Touch" : "")];
    tip.hidden = false;
    tipTimer = setTimeout(() => { tip.hidden = true; }, 5500);
  }
  function positionControls() {
    // 随页脚上移时，横屏手机也要能点到最上面的按钮。纯观景时页脚隐藏。
    if (!controls || !footer) return;
    const overlap = sceneryOnly ? 0 : Math.min(0, footer.getBoundingClientRect().top - window.innerHeight);
    const offset = overlap ? Math.min(0, Math.max(overlap, 4 - controls.offsetTop)) : 0;
    controls.style.transform = offset ? "translateY(" + offset + "px)" : "";
  }
  function setSceneryOnly(value) {
    sceneryOnly = value;
    if (value && menu) closeMenu();
    document.body.classList.toggle("scenery-only", value);
    textButton.title = value ? textButton.dataset.show : textButton.dataset.hide;
    textButton.setAttribute("aria-label", textButton.title);
    updateTip();
    positionControls();
  }
  if (textButton) {
    setSceneryOnly(false);
    textButton.addEventListener("click", () => setSceneryOnly(!sceneryOnly));
    window.addEventListener("keydown", event => {
      if (sceneryOnly && event.key === "Escape") setSceneryOnly(false);
    });
  }
  let activeSection;
  let activeLink = 0;

  const updateHome = () => {
    const introRect = intro.getBoundingClientRect();
    // 车站从首屏即可观景，森林从笔记归属说明开始。
    if (textButton) {
      const reached = document.body.classList.contains("in-city") ||
        (window.scrollY > 0 && introRect.top <= window.innerHeight * 0.26 + 1);
      // 只看风景时，切换场景会短暂移除画布，但观景段落仍在。退回静态背景才恢复正文。
      const available = reached && (document.querySelector(".forest-scene:not([hidden])") ||
        (sceneryOnly && document.querySelector(".forest-approach:not([hidden])")));
      if (!available && sceneryOnly) setSceneryOnly(false);
      textButton.hidden = !available;
    }
    positionControls();
    const midpoint = window.innerHeight / 2;
    const threshold = parseFloat(getComputedStyle(sections[0]).scrollMarginTop) + 1;
    // 简介滑出视口后，导航直接在顶部出现，离开功能区后让出画面。
    const showBar = introRect.bottom <= 0 &&
      sections[sections.length - 1].getBoundingClientRect().bottom > midpoint;
    const current = showBar
      ? Math.max(0, sections.findLastIndex(section => section.getBoundingClientRect().top <= threshold))
      : -1;
    const link = captions.findLastIndex((caption) => caption.getBoundingClientRect().top <= midpoint);
    if (current !== activeSection) {
      bar.toggleAttribute("data-visible", showBar);
      items[activeSection]?.removeAttribute("aria-current");
      const item = items[current];
      item?.setAttribute("aria-current", "location");
      if (menu) {
        if (item) menu.querySelector("span").textContent = item.textContent;
        else closeMenu();
      }
      if (item && navigation.scrollWidth > navigation.clientWidth) {
        const left = item.getBoundingClientRect().left - navigation.getBoundingClientRect().left;
        navigation.scrollLeft += left - (navigation.clientWidth - item.offsetWidth) / 2;
      }
      activeSection = current;
    }
    const nextLink = Math.max(0, link);
    if (nextLink !== activeLink) {
      links[activeLink]?.classList.remove("is-current");
      links[nextLink].classList.add("is-current");
      activeLink = nextLink;
    }
  };
  window.addEventListener("scroll", updateHome, {passive: true});
  window.addEventListener("forestvisibilitychange", () => {
    updateHome();
    if (sceneryOnly) updateTip();
  });
  window.addEventListener("resize", updateHome);
  window.addEventListener("load", updateHome);
  updateHome();
})();
