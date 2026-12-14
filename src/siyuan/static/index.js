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

const initThemeGallery = () => {
  const gallery = document.querySelector(".theme-gallery");
  if (!gallery) {
    return;
  }
  const images = [...gallery.querySelectorAll("img")];
  const buttons = gallery.querySelectorAll("button[aria-pressed]");
  const toggle = gallery.querySelector(".theme-gallery__toggle");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let current = 0;
  let paused = reducedMotion.matches;
  let visible = false;
  let timer;

  const select = (index) => {
    current = index;
    images.forEach((image, i) => {
      image.classList.toggle("is-revealed", i <= index);
      image.setAttribute("aria-hidden", String(i !== index));
      buttons[i].setAttribute("aria-pressed", String(i === index));
    });
  };
  const schedule = () => {
    clearInterval(timer);
    if (visible && !paused && !document.hidden) {
      timer = setInterval(() => select((current + 1) % images.length), 4000);
    }
  };
  const setPaused = (value) => {
    paused = value;
    toggle.classList.toggle("is-paused", paused);
    toggle.title = paused ? toggle.dataset.play : toggle.dataset.pause;
    toggle.setAttribute("aria-label", toggle.title);
    schedule();
  };

  buttons.forEach((button, i) => button.addEventListener("click", () => {
    select(i);
    schedule();
  }));
  toggle.addEventListener("click", () => setPaused(!paused));
  reducedMotion.addEventListener("change", () => setPaused(reducedMotion.matches));
  document.addEventListener("visibilitychange", schedule);
  setPaused(paused);
  gallery.classList.add("is-ready");

  const observer = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) {
      // 被裁切的图片可能不会触发原生懒加载，进入视口后提前加载后续主题。
      images.forEach((image) => { image.loading = "eager"; });
    }
    visible = entry.intersectionRatio >= 0.25;
    schedule();
  }, {threshold: [0, 0.25]});
  observer.observe(gallery);
};

const getOS = () => {
  const userAgent = window.navigator.userAgent
  const platform = window.navigator.platform || ''
  const userAgentDataPlatform = window.navigator.userAgentData?.platform || ''
  const platformInfo = `${platform} ${userAgentDataPlatform}`
  if (/iPhone|iPad|iPod/.test(userAgent) ||
    (platform === 'MacIntel' && window.navigator.maxTouchPoints > 1)) {
    return 'iOS'
  }
  if (/Android/.test(userAgent)) {
    return 'Android'
  }
  if (/Win|Windows/.test(platformInfo) || /Windows/.test(userAgent)) {
    return 'Windows'
  }
  if (/Mac|Macintosh/.test(platformInfo) || /Macintosh/.test(userAgent)) {
    return 'macOS'
  }
  if (/X11|Linux/.test(platformInfo) || /Linux/.test(userAgent)) {
    return 'Linux'
  }
  return 'Windows'
}

const getArchitecture = async () => {
  const userAgent = window.navigator.userAgent
  const platform = window.navigator.platform || ''
  const architectureInfo = `${userAgent} ${platform}`
  if (/arm64|aarch64/i.test(architectureInfo)) {
    return 'arm64'
  }
  if (/x86_64|x86-64|Win64|WOW64|amd64/i.test(architectureInfo)) {
    return 'amd64'
  }
  const userAgentData = window.navigator.userAgentData
  if (userAgentData?.getHighEntropyValues) {
    try {
      const highEntropyValues = await userAgentData.getHighEntropyValues(['architecture', 'bitness'])
      if (/arm/i.test(highEntropyValues.architecture)) {
        return 'arm64'
      }
      if (/x86|amd/i.test(highEntropyValues.architecture) || highEntropyValues.bitness === '64') {
        return 'amd64'
      }
    } catch {
      return null
    }
  }
  return null
}

const getStaticAssetPrefix = () => {
  const isLocalAssetPreview = window.location.protocol === 'file:' ||
    ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
  if (!isLocalAssetPreview) {
    return 'https://b3log.org/siyuan/static/'
  }
  const isNestedAssetPage = window.location.pathname.includes('/en/') ||
    window.location.pathname.includes('/distributors/')
  return isNestedAssetPage ? '../../static/' : '../static/'
}

(function () {
  const staticAssetPrefix = getStaticAssetPrefix()
  const homeDownloadElement = document.querySelector('[data-home-download]')
  if (homeDownloadElement && !homeDownloadElement.dataset.homeDownloadInitialized) {
    homeDownloadElement.dataset.homeDownloadInitialized = 'true'
    const os = getOS()
    const baseHomeDownload = {
      Windows: {
        href: homeDownloadElement.dataset.windowsHref,
        icon: `${staticAssetPrefix}logo-windows.svg`,
        platform: homeDownloadElement.dataset.windowsPlatform,
      },
      macOS: {
        href: homeDownloadElement.dataset.macosHref,
        icon: `${staticAssetPrefix}logo-macos.svg`,
        platform: homeDownloadElement.dataset.macosPlatform,
      },
      Android: {
        href: homeDownloadElement.dataset.androidHref,
        icon: `${staticAssetPrefix}logo-android.svg`,
        platform: homeDownloadElement.dataset.androidPlatform,
      },
      Linux: {
        href: homeDownloadElement.dataset.linuxHref,
        icon: `${staticAssetPrefix}logo-linux.svg`,
        platform: homeDownloadElement.dataset.linuxPlatform,
      },
      iOS: {
        href: homeDownloadElement.dataset.iosHref,
        icon: `${staticAssetPrefix}logo-ios.svg`,
        platform: homeDownloadElement.dataset.iosPlatform,
      },
    }[os]
    const applyHomeDownload = (architecture) => {
      if (!baseHomeDownload) {
        return
      }
      const architectureKey = architecture === 'arm64' ? 'Arm64' : 'Amd64'
      const architectureDownload = ['Windows', 'macOS', 'Linux'].includes(os) && architecture
        ? {
            href: homeDownloadElement.dataset[`${os.toLowerCase()}${architectureKey}Href`],
            platform: homeDownloadElement.dataset[`${os.toLowerCase()}${architectureKey}Platform`],
          }
        : null
      const homeDownload = architectureDownload?.href
        ? { ...baseHomeDownload, ...architectureDownload }
        : baseHomeDownload
      homeDownloadElement.href = homeDownload.href
      homeDownloadElement.querySelector('[data-home-download-icon]').src = homeDownload.icon
      homeDownloadElement.querySelector('[data-home-download-icon]').alt = os
      homeDownloadElement.querySelector('[data-home-download-platform]').textContent = homeDownload.platform
    }
    applyHomeDownload()
    if (['Windows', 'macOS', 'Linux'].includes(os)) {
      getArchitecture().then(applyHomeDownload)
    }
  }

  const downloadElements = document.querySelectorAll('#download a')
  if (downloadElements.length > 0) {
    const os = getOS()
    const applyDownloadFilter = (architecture) => {
      let primary = true
      downloadElements.forEach(item => {
        const itemArchitecture = item.dataset.architecture
        const matchesOS = item.dataset.os === os
        const matchesArchitecture = !itemArchitecture || itemArchitecture === architecture ||
          (!architecture && (os === 'macOS' || itemArchitecture === 'amd64'))
        const visible = matchesOS && matchesArchitecture
        item.style.display = visible ? 'inline-block' : 'none'
        if (visible) {
          item.classList.toggle('download__button--outline', !primary)
          primary = false
        }
      })
    }
    applyDownloadFilter()
    if (['Windows', 'macOS', 'Linux'].includes(os)) {
      getArchitecture().then(applyDownloadFilter)
    }
  }

  const bar = document.querySelector(".navigation");
  if (!bar) {
    return
  }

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

  initThemeGallery();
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
