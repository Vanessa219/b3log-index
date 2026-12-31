(() => {
    "use strict";

    const find = selector => document.querySelector(selector);
    const all = selector => document.querySelectorAll(selector);
    const root = document.documentElement;
    const nav = find("#navigation");
    const menu = find("#menu");
    const languages = find("#language");
    const theme = find("#theme");
    const brandImages = all(".brand img");
    const favicon = find('link[rel="icon"]');
    const logoUrl = new URL(favicon.href);
    const systemDark = matchMedia("(prefers-color-scheme: dark)");
    const languageKey = "puremd.language";
    const themeKey = "puremd.theme";
    const choices = {
        [languageKey]: ["en", "zh-CN"],
        [themeKey]: ["light", "dark"]
    };

    function readPreference(key) {
        try {
            const value = localStorage.getItem(key);
            return choices[key].includes(value) ? value : null;
        } catch {
            return null;
        }
    }

    function savePreference(key, value) {
        try {
            localStorage.setItem(key, value);
        } catch {
            // Keep the current page usable when storage is blocked.
        }
    }

    let language = readPreference(languageKey) ?? root.lang;
    let appearance = readPreference(themeKey);

    // Import old shared links once. Keep unrelated parameters and anchors intact.
    const url = new URL(location.href);
    const params = url.searchParams;
    if (params.has("lang") || params.has("theme")) {
        const lang = params.get("lang");
        const color = params.get("theme");
        if (choices[languageKey].includes(lang)) {
            language = lang;
            savePreference(languageKey, lang);
        }
        if (choices[themeKey].includes(color)) {
            appearance = color;
            savePreference(themeKey, color);
        }
        url.search = url.search.slice(1).split("&").filter(pair => {
            const entry = new URLSearchParams(pair);
            return !entry.has("lang") && !entry.has("theme");
        }).join("&");
        history.replaceState(history.state, "", url);
    }

    function applyTheme() {
        const dark = appearance ? appearance === "dark" : systemDark.matches;
        root.classList.toggle("dark", dark);
        theme.setAttribute("aria-pressed", dark);
        theme.querySelector("use").setAttribute("href", dark ? "#sun" : "#moon");
        logoUrl.hash = dark ? "dark" : "";
        for (const image of brandImages) {
            if (image.src !== logoUrl.href) image.src = logoUrl.href;
        }
        if (favicon.href !== logoUrl.href) favicon.href = logoUrl.href;
    }
    theme.onclick = () => {
        appearance = root.classList.contains("dark") ? "light" : "dark";
        savePreference(themeKey, appearance);
        applyTheme();
    };
    systemDark.addEventListener("change", () => {
        if (!appearance) applyTheme();
    });
    applyTheme();

    function showMenu(open) {
        nav.classList.toggle("open", open);
        menu.setAttribute("aria-expanded", open);
        menu.querySelector("use").setAttribute("href", open ? "#close" : "#bars");
    }

    menu.onclick = () => {
        const open = !nav.classList.contains("open");
        showMenu(open);
        if (open) nav.querySelector("a").focus({preventScroll: true});
    };
    matchMedia("(max-width: 1000px)").addEventListener("change", () => {
        if (nav.classList.contains("open")) showMenu(false);
    });
    function dismissMenus(event) {
        if (languages.open && !languages.contains(event.target)) languages.open = false;
        if (nav.classList.contains("open") && !menu.contains(event.target) &&
            (event.type === "click" || !nav.contains(event.target))) showMenu(false);
    }
    document.addEventListener("click", dismissMenus);
    document.addEventListener("focusin", dismissMenus);
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        if (languages.open) {
            languages.open = false;
            find("#language summary").focus();
        }
        if (nav.classList.contains("open")) {
            showMenu(false);
            menu.focus();
        }
    });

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
                find("#platform-title").textContent = language === "en" ? "Installing on " + name : name + " 安装说明";
            }
        }
        for (const text of all("#platform-info p")) text.hidden = text.dataset.platform !== value;
    }
    platformButtons.forEach(button => button.onclick = () => {
        selectPlatform(button.value);
        find("#platform-info").scrollIntoView({block: "nearest"});
    });

    const copy = Array.from(all("[data-en]"), element => [element, element.textContent]);
    const labels = Array.from(all("[data-label]"), element => [element, element.getAttribute("aria-label")]);
    const languageButtons = all("#language button");
    function applyLanguage() {
        if (root.lang !== language) {
            root.lang = language;
            for (const [element, original] of copy) {
                element.textContent = language === "en" ? element.dataset.en : original;
            }
            const title = find('meta[property="og:title"]');
            if (title) title.content = document.title;
        }
        for (const [element, label] of labels) {
            const text = language === "en" ? element.dataset.label : label;
            element.setAttribute("aria-label", text);
            if (element.matches(".icon-button, select")) element.title = text;
        }
        languageButtons.forEach(button => button.setAttribute("aria-current", button.value === language));
        if (platform) selectPlatform(platform);
        document.dispatchEvent(new Event("languagechange"));
    }

    languageButtons.forEach(button => button.onclick = () => {
        savePreference(languageKey, button.value);
        languages.open = false;
        if (language !== button.value) {
            language = button.value;
            applyLanguage();
        }
        find("#language summary").focus();
    });
    window.addEventListener("pageshow", event => {
        if (!event.persisted) return;
        appearance = readPreference(themeKey) ?? appearance;
        applyTheme();
        const saved = readPreference(languageKey);
        if (saved && saved !== language) {
            language = saved;
            applyLanguage();
        }
    });
    applyLanguage();
})();
