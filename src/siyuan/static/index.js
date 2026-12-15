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
  const links = Array.from(document.querySelectorAll(".feature__link"));
  const captions = links.map((link) => link.querySelector(".feature__desc"));

  const controls = document.querySelector(".forest-controls");
  const footer = document.querySelector(".footer");
  let activeSection;
  let activeLink = 0;

  const updateHome = () => {
    // 静态背景也可以播放环境声，两种模式下都要给页脚链接让位。
    if (controls && footer) {
      const offset = Math.min(0, footer.getBoundingClientRect().top - window.innerHeight);
      controls.style.transform = offset ? "translateY(" + offset + "px)" : "";
    }
    const midpoint = window.innerHeight / 2;
    const threshold = parseFloat(getComputedStyle(sections[0]).scrollMarginTop) + 1;
    // 简介滑出视口后，导航直接在顶部出现，离开功能区后让出画面。
    const showBar = intro.getBoundingClientRect().bottom <= 0 &&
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
  window.addEventListener("resize", updateHome);
  window.addEventListener("load", updateHome);
  updateHome();
})();
