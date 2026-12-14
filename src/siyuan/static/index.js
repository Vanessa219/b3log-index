const type = () => {
  const typeElement = document.querySelector('#slogan')
  let texts
  if (typeof lang !== 'undefined' && 'zh' === lang) {
    texts = [
      '随时随地离线可用',
      '端到端加密保证隐私安全',
      '优雅的 Markdown 编辑体验',
      '文字创作时沉浸在内容构思中',
      '触摸灵感和思绪的清晰脉络',
      '将知识碎片构建成结构化的体系',
      '找到那些埋藏在记忆深处的灵犀',
      '思源有云，往来随心',
    ]
  } else {
    texts = [
      'Available offline anytime, anywhere',
      'End-to-end encryption ensures privacy and security',
      'Elegant Markdown editing experience',
      'Immerse yourself in content ideas while writing',
      'Touch a clear vein of inspiration and thought',
      'Build knowledge fragments into a structured system',
      'Rediscover sparks of insight tucked away in memory',
      'With SiYuan Cloud, your notes go where you go',
    ]
  }
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    typeElement.textContent = texts[0];
    return;
  }
  let time = 0
  texts.forEach((text, i) => {
    for (let j = 0; j < text.length; j++) {
      time += 150
      setTimeout(() => {
        typeElement.innerHTML = text.substr(0, j + 1) +
          `<span class="second__caret" style="${(j === text.length - 1
            ? 'animation-name:flash'
            : '')}"></span>`
      }, time)
    }
    if (i !== texts.length - 1) {
      time += 2000
      for (let k = 0; k < text.length; k++) {
        time += 50
        setTimeout(() => {
          typeElement.innerHTML = typeElement.textContent.substr(0,
              typeElement.textContent.length - 1) +
            '<span class="second__caret"></span>'
        }, time)
      }
    } else {
      setTimeout(() => {
        document.querySelector('.second__caret').style.animationName = 'flash'
      }, time + 1)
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
  let activeSection;
  let activeLink = 0;
  let typing = false;

  bar.classList.add("is-floating");
  const updateHome = () => {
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
