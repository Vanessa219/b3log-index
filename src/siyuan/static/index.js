const type = () => {
  const typeElement = document.querySelector('#slogan')
  let texts
  if (typeof lang !== 'undefined' && 'zh' === lang) {
    texts = [
      '随时随地，离线写作',
      '从一句引用，回到整篇笔记',
      '思源有云，往来随心',
    ]
  } else {
    texts = [
      'Write anywhere, even offline',
      'Follow a quote back to your notes',
      'With SiYuan Cloud, your notes go where you go',
    ]
  }
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    typeElement.textContent = texts[0];
    return;
  }
  let time = 0
  texts.forEach((text, i) => {
    const last = i === texts.length - 1
    for (let j = 0; j < text.length; j++) {
      time += 150
      setTimeout(() => {
        if (last && j === text.length - 1) {
          typeElement.textContent = text
          return
        }
        typeElement.innerHTML = text.slice(0, j + 1) +
          `<span class="second__caret" style="${(j === text.length - 1
            ? 'animation-name:flash'
            : '')}"></span>`
      }, time)
    }
    if (!last) {
      time += 2000
      for (let k = 0; k < text.length; k++) {
        time += 50
        setTimeout(() => {
          typeElement.innerHTML = typeElement.textContent.substr(0,
              typeElement.textContent.length - 1) +
            '<span class="second__caret"></span>'
        }, time)
      }
    }
  })
}

(function () {
  const bar = document.querySelector(".navigation");
  if (!bar) {
    return
  }

  // 原生懒加载会在森林初始化前预取多屏截图，限制为即将出现在视口中的功能。
  const previews = new IntersectionObserver((entries) => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      target.src = target.dataset.src;
      previews.unobserve(target);
    }
  }, {rootMargin: "480px 0px"});
  document.querySelectorAll(".feature img[data-screenshot]").forEach((image) => previews.observe(image));

  const outline = document.querySelector(".outline-example > button");
  outline?.addEventListener("click", () => {
    const folded = outline.getAttribute("aria-expanded") === "true";
    outline.setAttribute("aria-expanded", String(!folded));
    outline.textContent = folded ? outline.dataset.expand : outline.dataset.fold;
  });

  document.querySelector("[data-agent-demo]")?.addEventListener("click", () => {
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
      image.src = source.dataset.src;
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

  const observer = new IntersectionObserver((e) => {
    e.forEach(item => {
      if (item.isIntersecting) {
        item.target.classList.add('animate--in')
      } else {
        item.target.classList.remove('animate--in')
      }
    })
  }, {
    rootMargin: "120px 0px",
    threshold: 0,
  })

  document.querySelectorAll('.animate').forEach(item => {
    observer.observe(item)
  })

  const items = Array.from(bar.querySelectorAll(".item"));
  const navigation = bar.querySelector(".navigation__warp");
  const sections = items.map((item) => document.querySelector(item.hash));
  const links = Array.from(document.querySelectorAll(".feature__link"));
  const captions = links.map((link) => link.querySelector(".feature__desc"));
  const slogan = document.getElementById("slogan");
  const controls = document.querySelector(".forest-controls");
  const footer = document.querySelector(".footer");
  let activeSection;
  let activeLink = 0;
  let typing = false;

  bar.classList.add("is-floating");
  const updateHome = () => {
    // 静态背景也可以播放环境声，两种模式下都要给页脚链接让位。
    if (controls && footer) {
      const offset = Math.min(0, footer.getBoundingClientRect().top - window.innerHeight);
      controls.style.transform = offset ? "translateY(" + offset + "px)" : "";
    }
    // 功能卡片进入视口中部后再显示导航，林间开场和湖面留给画面。
    const midpoint = window.innerHeight / 2;
    const showBar = sections[0].getBoundingClientRect().top <= midpoint &&
      sections[sections.length - 1].getBoundingClientRect().bottom > midpoint;
    const threshold = parseFloat(getComputedStyle(sections[0]).scrollMarginTop) + 1;
    const current = showBar
      ? Math.max(0, sections.findLastIndex((section) => section.getBoundingClientRect().top <= threshold))
      : -1;
    const link = captions.findLastIndex((caption) => caption.getBoundingClientRect().top <= midpoint);
    bar.toggleAttribute("inert", !showBar);
    if (current !== activeSection) {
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
    if (!typing && slogan.getBoundingClientRect().top < window.innerHeight + 240) {
      typing = true;
      type();
    }
  };
  window.addEventListener("scroll", updateHome, {passive: true});
  window.addEventListener("resize", updateHome);
  window.addEventListener("load", updateHome);
  updateHome();
})();
