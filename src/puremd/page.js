(() => {
    "use strict";

    const find = selector => document.querySelector(selector);
    const all = selector => document.querySelectorAll(selector);
    const root = document.documentElement;
    const nav = find("#navigation");
    const languages = find("#language");
    const theme = find("#theme");
    const params = new URLSearchParams(location.search);
    let english = params.get("lang") === "en";
    const localize = (zh, en) => english ? en : zh;

    function showMenu(open) {
        nav.classList.toggle("open", open);
        find("#menu").setAttribute("aria-expanded", open);
        find("#menu use").setAttribute("href", open ? "#close" : "#bars");
    }

    find("#menu").onclick = () => showMenu(!nav.classList.contains("open"));
    document.addEventListener("click", event => {
        if (!languages.contains(event.target)) languages.open = false;
        if (!event.target.closest("#menu")) showMenu(false);
    });
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        if (languages.open) {
            languages.open = false;
            find("#language summary").focus();
        }
        if (nav.classList.contains("open")) {
            showMenu(false);
            find("#menu").focus();
        }
    });

    const systemDark = matchMedia("(prefers-color-scheme: dark)");
    const siteLinks = all('a[href^="index.html"], a[href^="privacy.html"]');
    function updateLinks() {
        const query = new URLSearchParams();
        if (english) query.set("lang", "en");
        const dark = root.classList.contains("dark");
        if (dark !== systemDark.matches) query.set("theme", dark ? "dark" : "light");
        const search = query.toString() ? "?" + query : "";
        for (const link of siteLinks) {
            if (link.search !== search) link.search = search;
        }
    }

    function setTheme(dark) {
        root.classList.toggle("dark", dark);
        theme.setAttribute("aria-pressed", dark);
        theme.querySelector("use").setAttribute("href", dark ? "#sun" : "#moon");
        updateLinks();
    }

    setTheme(params.has("theme") ? params.get("theme") === "dark" : systemDark.matches);
    theme.onclick = () => setTheme(!root.classList.contains("dark"));

    const platforms = {
        windows: [
            "Windows x64 已验证多页签、自动保存、冲突处理和本机双实例同步。",
            "Tested on Windows x64 with multiple tabs, autosave, conflict handling and sync between two app instances."
        ],
        macos: [
            "计划提供 macOS 桌面版。安装和系统文件关联仍待实机验证。",
            "A desktop edition is planned. Installation and file associations still need testing on a Mac."
        ],
        linux: [
            "已在 Ubuntu 22.04（WSLg，x64）验证四种编辑模式。各发行版的安装和系统集成仍在测试。",
            "All four editing modes have been tested on Ubuntu 22.04 (WSLg, x64). Distribution-specific installation and integration checks are pending."
        ],
        android: [
            "目标为 Android 8.0 及以上，需可用的系统 WebView。已用小米 9 青春版与 Windows 测试配对和重连。",
            "Targets Android 8.0 or newer with a working system WebView. Pairing and reconnection tested between a Mi 9 Lite and Windows."
        ],
        ios: [
            "目标为 iOS 16 和 iPadOS 16 及以上。同步引擎已通过桌面互通测试，仍待 iPhone 和 iPad 真机验证。",
            "Targets iOS 16 and iPadOS 16 or later. The sync engine has passed desktop interoperability tests. Device testing is pending."
        ],
        harmony: [
            "目标为 HarmonyOS 5.0 及以上，计划覆盖手机、平板、折叠屏、PC 和二合一设备。仍待签名和真机验证。",
            "Targets HarmonyOS 5.0 or later on phones, tablets, foldables, PCs and 2-in-1 devices. Signing and device testing are pending."
        ]
    };

    function detectPlatform() {
        const agent = navigator.userAgent;
        if (/HarmonyOS|OpenHarmony/i.test(agent)) return "harmony";
        if (/Android/.test(agent)) return "android";
        if (/iP(ad|od|hone)/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)) return "ios";
        if (/Macintosh/.test(agent)) return "macos";
        if (/Linux/.test(agent)) return "linux";
        return "windows";
    }

    const platformButtons = all(".platform-list button");
    let platform = platformButtons.length ? detectPlatform() : null;
    function selectPlatform(value) {
        platform = value;
        for (const button of platformButtons) {
            button.setAttribute("aria-pressed", button.value === value);
            if (button.value === value) find("#platform-title").textContent = button.textContent;
        }
        const mobile = ["android", "ios", "harmony"].includes(value);
        find(".platform-info use").setAttribute("href", mobile ? "#phone" : "#laptop");
        find("#platform-text").textContent = localize(...platforms[value]);
    }
    if (platform) {
        platformButtons.forEach(button => button.onclick = () => selectPlatform(button.value));
        find(".primary").onclick = () => selectPlatform(detectPlatform());
        find('[href="#license"]').onclick = () => find("#license").open = true;
    }

    const copy = Array.from(all("[data-en]"), element => [element, element.cloneNode(true)]);
    const labels = Array.from(all("[data-label]"), element => [element, element.getAttribute("aria-label")]);
    function applyLanguage() {
        root.lang = english ? "en" : "zh-CN";
        for (const [element, original] of copy) {
            if (english) element.textContent = element.dataset.en;
            else element.replaceChildren(...original.cloneNode(true).childNodes);
        }
        for (const [element, label] of labels) {
            const text = localize(label, element.dataset.label);
            element.setAttribute("aria-label", text);
            if (element.matches(".icon-button, select")) element.title = text;
        }
        all("#language button").forEach(button => button.setAttribute("aria-current", button.value === root.lang));
        updateLinks();
        if (platform) selectPlatform(platform);
        document.dispatchEvent(new Event("languagechange"));
    }

    all("#language button").forEach(button => button.onclick = () => {
        english = button.value === "en";
        languages.open = false;
        applyLanguage();
        find("#language summary").focus();
    });
    applyLanguage();
})();
