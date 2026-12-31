(() => {
    "use strict";

    const find = selector => document.querySelector(selector);
    const all = selector => document.querySelectorAll(selector);
    const root = document.documentElement;
    const nav = find("#navigation");
    const languages = find("#language");
    const theme = find("#theme");
    const brandImages = all(".brand img");
    const favicon = find('link[rel="icon"]');
    const logoUrl = new URL(favicon.href);
    const pageUrl = new URL(location.href);
    const params = pageUrl.searchParams;
    const languageKey = "puremd.language";

    function readLanguage() {
        try {
            const saved = localStorage.getItem(languageKey);
            return saved === "en" || saved === "zh-CN" ? saved : null;
        } catch {
            return null;
        }
    }

    function saveLanguage(value) {
        try {
            localStorage.setItem(languageKey, value);
        } catch {
            // Language switching still works on the current page when storage is blocked.
        }
    }

    let language = readLanguage() ?? root.lang;
    const legacyLanguage = params.get("lang");
    if (legacyLanguage === "en" || legacyLanguage === "zh-CN") {
        language = legacyLanguage;
        saveLanguage(language);
    }
    if (params.has("lang")) {
        params.delete("lang");
        history.replaceState(history.state, "", pageUrl);
    }
    const localize = (zh, en) => language === "en" ? en : zh;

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
    const siteLinks = all('a[href$=".html"], a[href*=".html#"]');
    function updateThemeLinks(dark) {
        const query = new URLSearchParams();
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
        logoUrl.hash = dark ? "dark" : "";
        for (const image of brandImages) image.src = logoUrl.href;
        favicon.href = logoUrl.href;
        updateThemeLinks(dark);
    }

    setTheme(params.has("theme") ? params.get("theme") === "dark" : systemDark.matches);
    theme.onclick = () => setTheme(!root.classList.contains("dark"));

    const platforms = {
        windows: [
            "运行 .exe 安装程序，按提示完成安装。在「购买与设备授权」中购买永久版或恢复购买。",
            "Run the .exe installer. Open “License and devices” to buy a lifetime license or restore a purchase."
        ],
        macos: [
            "打开 .dmg 文件，将「纯粹的 Markdown」拖入「应用程序」文件夹，再从那里启动应用。",
            "Open the .dmg file, drag Pure Markdown into the Applications folder, then launch it from there."
        ],
        linux: [
            "在文件属性中允许执行 AppImage 文件，双击即可运行，无需安装。",
            "Mark the AppImage as executable in your file properties, then double-click to run it. No installation needed."
        ],
        android: [
            "适用于 Android 8.0 及以上版本，需启用系统 WebView。官网版 APK 可直接购买。官网版和 Google Play 版均可通过其他设备激活或恢复授权，也可授权其他设备。",
            "Requires Android 8.0 or later with Android System WebView enabled. Buy directly in the APK from our website. Both the APK and Google Play edition let you activate a new device, restore access and authorize other devices."
        ],
        ios: [
            "适用于 iOS 16 和 iPadOS 16 及以上版本。在 App Store 搜索「纯粹的 Markdown」。可在应用内购买或恢复购买，也可通过已授权设备激活，再授权其他设备。",
            "Requires iOS 16 or iPadOS 16 or later. Search for Pure Markdown in the App Store. Buy or restore a purchase in the app, or activate using another device. You can also authorize other devices."
        ],
        harmony: [
            "适用于 HarmonyOS 5.0 及以上版本的手机、平板、折叠屏、PC 和二合一设备。从华为应用市场安装后，可请已授权设备确认激活或恢复授权，也可授权其他设备。",
            "Requires HarmonyOS 5.0 or later on phones, tablets, foldables, PCs and 2-in-1 devices. Install from AppGallery to activate using another device, restore access or authorize other devices."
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
            if (button.value === value) {
                const name = button.querySelector("strong").textContent;
                find("#platform-title").textContent = localize(name + " 安装说明", "Installing on " + name);
            }
        }
        find("#platform-text").textContent = localize(...platforms[value]);
    }
    if (platform) {
        platformButtons.forEach(button => button.onclick = () => selectPlatform(button.value));
    }

    const copy = Array.from(all("[data-en]"), element => [element, element.cloneNode(true)]);
    const labels = Array.from(all("[data-label]"), element => [element, element.getAttribute("aria-label")]);
    function applyLanguage() {
        root.lang = language;
        for (const [element, original] of copy) {
            if (language === "en") element.textContent = element.dataset.en;
            else element.replaceChildren(...original.cloneNode(true).childNodes);
        }
        for (const [element, label] of labels) {
            const text = localize(label, element.dataset.label);
            element.setAttribute("aria-label", text);
            if (element.matches(".icon-button, select")) element.title = text;
        }
        all("#language button").forEach(button => button.setAttribute("aria-current", button.value === root.lang));
        if (platform) selectPlatform(platform);
        document.dispatchEvent(new Event("languagechange"));
    }

    all("#language button").forEach(button => button.onclick = () => {
        language = button.value;
        saveLanguage(language);
        languages.open = false;
        applyLanguage();
        find("#language summary").focus();
    });
    window.addEventListener("pageshow", event => {
        if (!event.persisted) return;
        const saved = readLanguage();
        if (saved && saved !== language) {
            language = saved;
            applyLanguage();
        }
    });
    applyLanguage();
})();
