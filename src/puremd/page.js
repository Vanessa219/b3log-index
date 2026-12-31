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
            "运行 .exe 安装程序，按提示完成安装。打开应用，选择「购买永久版」或恢复已有购买。",
            "Run the .exe installer, then open the app to buy a lifetime license or restore a purchase."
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
            "适用于 Android 8.0 及以上版本，需启用系统 WebView。安装官网版 APK 后，可在本机购买或恢复授权。",
            "Requires Android 8.0 or later with Android System WebView enabled. Install the APK from our website to buy or restore a license on this device."
        ],
        ios: [
            "适用于 iOS 16 和 iPadOS 16 及以上版本。在 App Store 搜索「纯粹的 Markdown」，安装后可在应用内购买或恢复购买。",
            "Requires iOS 16 or iPadOS 16 or later. Search for Pure Markdown in the App Store, then buy or restore your purchase in the app."
        ],
        harmony: [
            "适用于 HarmonyOS 5.0 及以上版本的手机、平板、折叠屏、PC 和二合一设备。在华为应用市场安装后，打开应用恢复已有授权。",
            "Requires HarmonyOS 5.0 or later on phones, tablets, foldables, PCs and 2-in-1 devices. Install from AppGallery, then open the app to restore an existing license."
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
