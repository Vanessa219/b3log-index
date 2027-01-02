(async () => {
    "use strict";

    const find = selector => document.querySelector(selector);
    const all = selector => document.querySelectorAll(selector);
    const root = document.documentElement;
    const systemDark = matchMedia("(prefers-color-scheme: dark)");
    const languageKey = "puremd.language";
    const themeKey = "puremd.theme";
    const languageNames = {
        "ar-SA": "العربية",
        "de-DE": "Deutsch",
        "en-US": "English",
        "es-ES": "Español",
        "fr-FR": "Français",
        "he-IL": "עברית",
        "hi-IN": "हिन्दी",
        "id-ID": "Bahasa Indonesia",
        "it-IT": "Italiano",
        "ja-JP": "日本語",
        "ko-KR": "한국어",
        "nl-NL": "Nederlands",
        "pl-PL": "Polski",
        "pt-BR": "Português (Brasil)",
        "ru-RU": "Русский",
        "sk-SK": "Slovenčina",
        "sr-RS": "Српски",
        "sv-SE": "Svenska",
        "th-TH": "ไทย",
        "tr-TR": "Türkçe",
        "uk-UA": "Українська",
        "vi-VN": "Tiếng Việt",
        "zh-CN": "简体中文",
        "zh-TW": "繁體中文"
    };
    const choices = {
        [languageKey]: Object.keys(languageNames),
        [themeKey]: ["light", "dark"]
    };

    function readPreference(key) {
        try {
            const value = localStorage.getItem(key);
            if (key === languageKey && value === "en") return "en-US";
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

    // Match the app’s language resolution, including Chinese script and region variants.
    function preferredLanguage() {
        const saved = readPreference(languageKey);
        if (saved) return saved;
        for (const tag of navigator.languages || [navigator.language]) {
            try {
                const {language, script, region} = new Intl.Locale(tag.replaceAll("_", "-"));
                if (language === "zh") {
                    return script === "Hant" || (!script && ["TW", "HK", "MO"].includes(region)) ? "zh-TW" : "zh-CN";
                }
                const match = choices[languageKey].find(value => value.startsWith(language + "-"));
                if (match) return match;
            } catch {
                // A malformed preference should not hide later system languages.
            }
        }
        return "en-US";
    }

    // Classic scripts keep language switching available when the site is opened via file://.
    const catalogs = window.puremdLocales = Object.create(null);
    const loading = new Map();
    function loadCatalog(tag) {
        if (catalogs[tag]) return Promise.resolve(catalogs[tag]);
        if (loading.has(tag)) return loading.get(tag);
        const pending = new Promise(resolve => {
            const script = document.createElement("script");
            script.src = "locales/" + tag + ".js";
            const timeout = setTimeout(() => resolve(null), 5000);
            script.onload = script.onerror = () => {
                clearTimeout(timeout);
                resolve(catalogs[tag] ?? null);
            };
            document.head.append(script);
        }).finally(() => loading.delete(tag));
        loading.set(tag, pending);
        return pending;
    }

    // Start the locale request in the head, before the static Chinese markup can paint.
    const initialLanguage = preferredLanguage();
    const initialCatalog = loadCatalog(initialLanguage);
    let appearance = readPreference(themeKey);
    const isDark = () => appearance ? appearance === "dark" : systemDark.matches;
    root.classList.toggle("dark", isDark());
    let copy;
    let requested;
    const originalTitle = document.title;
    function showPage() {
        root.classList.remove("localizing");
        if (!copy) document.title = originalTitle;
    }
    let fallback;
    if (initialLanguage !== root.lang) {
        document.title = "Pure Markdown";
        root.classList.add("localizing");
        fallback = setTimeout(showPage, 5000);
    }

    // Wait for the deferred demo and pricing scripts to subscribe to languagechange.
    await new Promise(resolve => document.addEventListener("DOMContentLoaded", resolve, {once: true}));

    const nav = find("#navigation");
    const menu = find("#menu");
    const languages = find("#language");
    const theme = find("#theme");
    const brandImages = all(".brand img");
    const favicon = find('link[rel="icon"]');
    const logoUrl = new URL(favicon.href);

    function applyTheme() {
        const dark = isDark();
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
                find("#platform-title").textContent = copy ? copy.installOn.replace("{platform}", name) : name;
            }
        }
        for (const text of all("#platform-info p")) text.hidden = text.dataset.platform !== value;
    }
    platformButtons.forEach(button => button.onclick = () => {
        selectPlatform(button.value);
        find("#platform-info").scrollIntoView({block: "nearest"});
    });

    async function applyLanguage(tag, save = false, pending = loadCatalog(tag)) {
        requested = tag;
        const catalog = await pending;
        if (requested !== tag) return;
        if (!catalog) {
            if (!copy && tag !== "zh-CN") return applyLanguage("zh-CN");
            return;
        }
        if (save) savePreference(languageKey, tag);
        if (copy === catalog) return;
        copy = catalog;
        root.lang = tag;
        root.dir = tag === "ar-SA" || tag === "he-IL" ? "rtl" : "ltr";
        for (const element of all("[data-i18n]")) {
            element.textContent = copy[element.dataset.i18n];
        }
        for (const element of all("[data-label]")) {
            const text = copy[element.dataset.label];
            element.setAttribute("aria-label", text);
            if (element.matches(".icon-button, select")) element.title = text;
        }
        const title = find('meta[property="og:title"]');
        if (title) title.content = document.title;
        for (const element of all("[data-description]")) {
            element.content = copy[element.dataset.description];
        }
        for (const button of all("#language button")) {
            button.setAttribute("aria-current", button.value === tag);
        }
        if (platform) selectPlatform(platform);
        document.dispatchEvent(new CustomEvent("languagechange", {detail: copy}));
    }

    const dropdown = find("#language .dropdown");
    for (const [tag, name] of Object.entries(languageNames)) {
        const button = document.createElement("button");
        button.value = button.lang = tag;
        button.dir = "auto";
        button.textContent = name;
        button.onclick = () => {
            languages.open = false;
            void applyLanguage(tag, true);
            find("#language summary").focus();
        };
        dropdown.append(button);
    }
    languages.ontoggle = () => {
        if (!languages.open) return;
        const active = dropdown.querySelector("[aria-current=true]");
        if (active) dropdown.scrollTop = active.offsetTop - dropdown.clientHeight / 2;
    };
    window.addEventListener("pageshow", event => {
        if (!event.persisted) return;
        appearance = readPreference(themeKey) ?? appearance;
        applyTheme();
        void applyLanguage(preferredLanguage());
    });
    try {
        await applyLanguage(initialLanguage, false, initialCatalog);
    } finally {
        clearTimeout(fallback);
        showPage();
    }
})();
