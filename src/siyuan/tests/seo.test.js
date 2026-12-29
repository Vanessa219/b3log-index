const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const vm = require("node:vm");
const {after, before, test} = require("node:test");
const webpack = require("webpack");
const configFactory = require("../webpack.config.js");

const root = path.resolve(__dirname, "..");
const output = fs.mkdtempSync(path.join(os.tmpdir(), "b3log-seo-"));
const siteRoot = "https://b3log.org/siyuan/";
const documents = new Map();

function tags(html, name) {
    return Array.from(html.matchAll(new RegExp(`<${name}\\b([^>]*)>`, "g")), (match) => {
        return Object.fromEntries(Array.from(match[1].matchAll(/([\w-]+)(?:="([^"]*)")?/g),
            (attribute) => [attribute[1], attribute[2] ?? ""]));
    });
}

function executePrompt(html, browserLanguage, search = "") {
    let dismiss;
    const prompt = {
        hidden: true,
        querySelector: () => ({addEventListener: (event, handler) => { dismiss = handler; }}),
    };
    const script = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), (match) => match[1])
        .find((value) => value.includes("[data-language-prompt]"));
    vm.runInNewContext(script, {
        document: {querySelector: () => prompt, documentElement: {lang: tags(html, "html")[0].lang}},
        navigator: {languages: browserLanguage ? [browserLanguage] : [], language: browserLanguage},
        window: {location: {search}},
        URLSearchParams,
    });
    return {prompt, dismiss};
}

before(async () => {
    const config = configFactory({}, {mode: "production"});
    config.context = root;
    config.watch = false;
    config.output.path = output;
    const compiler = webpack(config);
    try {
        await new Promise((resolve, reject) => compiler.run((error, stats) => {
            if (error) {
                reject(error);
            } else if (stats.hasErrors() || stats.hasWarnings()) {
                reject(new Error(stats.toString({all: false, errors: true, warnings: true})));
            } else {
                resolve();
            }
        }));
    } finally {
        await new Promise((resolve, reject) => compiler.close((error) => error ? reject(error) : resolve()));
    }
    for (const key of Object.keys(config.entry)) {
        const html = fs.readFileSync(path.join(output, `${key}.html`), "utf8");
        const canonical = tags(html, "link").filter((tag) => tag.rel === "canonical");
        assert.equal(canonical.length, 1, key);
        assert.ok(!documents.has(canonical[0].href), key);
        documents.set(canonical[0].href, {key, html});
    }
});

after(() => {
    assert.equal(path.dirname(path.resolve(output)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(output).startsWith("b3log-seo-"));
    fs.rmSync(output, {recursive: true, force: true});
});

test("all pages have distinct metadata, correct language and reciprocal language alternatives", () => {
    assert.equal(documents.size, 37);
    const titles = new Set();
    for (const [url, {key, html}] of documents) {
        const english = key.startsWith("en/");
        assert.equal(tags(html, "html")[0].lang, english ? "en" : "zh-Hans");
        const metadata = tags(html, "meta");
        assert.equal(metadata.find(tag => tag.property === "og:locale").content, english ? "en_US" : "zh_CN");
        const description = metadata.find(tag => tag.name === "description").content;
        assert.ok(description.length > 10);
        const title = html.match(/<title>(.*?)<\/title>/)[1];
        assert.ok(!titles.has(title), key);
        for (const [field, value] of Object.entries({url, title, description})) {
            assert.equal(metadata.find(tag => tag.property === "og:" + field).content, value, key);
            assert.equal(metadata.find(tag => tag.name === "twitter:" + field).content, value, key);
        }
        assert.equal(tags(html, "h1").length, 1, key);
        assert.match(html, /<main\b[^>]*>(?:(?!<\/main>)[\s\S])*?<h1\b/, key);
        const preview = metadata.find(tag => tag.property === "og:image");
        assert.ok(preview.content.startsWith(siteRoot + "static/" + (english ? "feature" : "zh/feature")), key);
        assert.equal(metadata.find(tag => tag.name === "twitter:image").content, preview.content);
        const image = fs.readFileSync(path.join(root, preview.content.slice(siteRoot.length)));
        for (const [name, offset] of [["width", 16], ["height", 20]]) {
            assert.equal(Number(metadata.find(tag => tag.property === "og:image:" + name).content), image.readUInt32BE(offset), key);
        }
        const illustrations = tags(html, "img").filter(img => img.src?.endsWith(".png") && img.src.includes("/feature"));
        if (illustrations.length) assert.ok(illustrations.some(img => img.src === preview.content), key);
        titles.add(title);
        const alternates = tags(html, "link").filter((tag) => tag.rel === "alternate");
        assert.equal(alternates.length, key === "distributors/lizhi" ? 0 : 2);
        for (const alternate of alternates) {
            const target = documents.get(alternate.href);
            assert.ok(target, key);
            assert.equal(alternate.hreflang, tags(target.html, "html")[0].lang);
            assert.ok(tags(target.html, "link").some((tag) => tag.rel === "alternate" && tag.href === url));
        }
        for (const source of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
            new vm.Script(source[1]);
            assert.ok(!/location\.(?:href\s*=|replace\(|assign\()/.test(source[1]), key);
        }
    }
});

test("external web links open separately and internal navigation stays in the current tab", () => {
    for (const [url, {html}] of documents) {
        for (const link of tags(html, "a")) {
            if (!link.href) continue;
            const target = new URL(link.href, url);
            if (!["http:", "https:"].includes(target.protocol)) continue;
            const context = url + " → " + link.href;
            const rel = (link.rel || "").split(/\s+/);
            if (target.origin !== new URL(url).origin) {
                assert.equal(link.target, "_blank", context);
                assert.ok(rel.includes("noopener"), context);
                if (["help.obsidian.md", "www.notion.com"].includes(target.hostname)) {
                    assert.ok(!rel.includes("nofollow"), context);
                }
            } else if (!target.pathname.includes("/static/")) {
                assert.notEqual(link.target, "_blank", context);
            }
        }
    }
});

test("internal page links and section references point to the published content", () => {
    for (const [url, {key, html}] of documents) {
        for (const {href} of tags(html, "a")) {
            if (!href) continue;
            const target = new URL(href, url);
            if (!target.href.startsWith(siteRoot) || target.href.startsWith(siteRoot + "static/")) continue;
            const destination = documents.get(target.origin + target.pathname);
            assert.ok(destination, key + " → " + href);
            if (target.hash) {
                const id = decodeURIComponent(target.hash.slice(1));
                assert.ok(destination.html.includes('id="' + id + '"'), key + " → " + href);
            }
        }
    }
});

test("every published page is reachable by following links from its language homepage", () => {
    const reachable = new Set([siteRoot, siteRoot + "en/"]);
    for (const url of reachable) {
        for (const link of tags(documents.get(url).html, "a")) {
            const {origin, pathname} = new URL(link.href, url);
            const target = origin + pathname;
            if (documents.has(target) && documents.get(target).key.startsWith("en/") === documents.get(url).key.startsWith("en/")) {
                reachable.add(target);
            }
        }
    }
    assert.deepEqual([...documents.keys()].filter(url => !reachable.has(url)), []);
    for (const lang of ["", "en/"]) {
        for (const [key, guides] of [["download", ["local-first", "self-hosting", "migration"]], ["pricing", ["sync", "ai"]]]) {
            const links = tags(documents.get(siteRoot + lang + key + ".html").html, "a");
            for (const guide of guides) {
                assert.ok(links.some(link => link.href === "features/" + guide + ".html"), lang + key + " → " + guide);
            }
        }
    }
});

test("guides describe the path from the localized homepage to their actual heading", () => {
    for (const [url, {key, html}] of documents) {
        if (!key.includes("features/")) continue;
        const data = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
        assert.ok(data, key);
        const trail = JSON.parse(data[1]);
        assert.equal(trail["@type"], "BreadcrumbList");
        const en = key.startsWith("en/");
        assert.deepEqual(trail.itemListElement, [
            {"@type": "ListItem", position: 1, name: en ? "SiYuan" : "思源笔记", item: siteRoot + (en ? "en/" : "")},
            {"@type": "ListItem", position: 2, name: html.match(/<h1 class="page__title">([^<]+)<\/h1>/)[1], item: url},
        ]);
    }
});

test("only embedded demos opt out of standalone indexing and prompts stay out of snippets", () => {
    for (const {key, html} of documents.values()) {
        const robots = tags(html, "meta").find(tag => tag.name === "robots");
        assert.match(robots.content, /^index,follow,/, key);
        assert.ok(tags(html, "div").some(tag => "data-language-prompt" in tag && "data-nosnippet" in tag), key);
    }
    const demo = fs.readFileSync(path.join(root, "static/feature0.html"), "utf8");
    assert.equal(tags(demo, "meta").find(tag => tag.name === "robots").content, "noindex,indexifembedded");
});

test("the privacy policy contents list the eight sections in order", () => {
    const {html} = documents.get(siteRoot + "privacy.html");
    const contents = html.match(/<nav aria-label="隐私政策目录">([\s\S]*?)<\/nav>/)[1];
    const sections = tags(html, "h2").map(heading => "#" + heading.id);
    assert.equal(sections.length, 8);
    assert.deepEqual(tags(contents, "a").map(a => a.href).filter(href => href !== "#protection"), sections);
});

test("language links preserve the page and brand links stay in the current language", () => {
    for (const [url, {key, html}] of documents) {
        for (const anchor of tags(html, "a")) {
            if (!anchor.href || anchor.href.startsWith("#")) {
                continue;
            }
            const target = new URL(anchor.href, url);
            if (target.origin === new URL(siteRoot).origin && target.pathname.startsWith("/siyuan/") &&
                !target.pathname.includes("/static/")) {
                assert.ok(documents.has(target.origin + target.pathname), `${key}: ${anchor.href}`);
            }
            if (Object.hasOwn(anchor, "data-language-switch")) {
                const expected = key === "distributors/lizhi" ? "en/index" :
                    key.startsWith("en/") ? key.slice(3) : "en/" + key;
                assert.equal(documents.get(target.origin + target.pathname)?.key, expected, key);
                assert.equal(target.search, "");
            }
            if (anchor.class === "header__logo") {
                assert.equal(target.href, siteRoot + (key.startsWith("en/") ? "en/" : ""));
            }
        }
    }
});

test("the main navigation highlights only the current section in each language", () => {
    for (const [url, {key, html}] of documents) {
        const active = tags(html, "a").filter((tag) => tag["aria-current"] === "page");
        const inNavigation = ["download", "pricing", "community"].includes(path.basename(key));
        assert.deepEqual(active.map(({href}) => new URL(href, url).href), inNavigation ? [url] : [], key);
    }
});

test("both community pages link to public accounts with local platform icons", () => {
    const card = siteRoot + "static/wechat-channels.jpg";
    const accounts = [
        card,
        "https://space.bilibili.com/1926167138",
        "https://www.xiaohongshu.com/user/profile/55c48726c2bdeb631a62fa35",
        "https://www.zhihu.com/people/dwb29c",
        "https://www.douyin.com/user/MS4wLjABAAAA_-4wPuq_7Zjn3_tA8V535nNSl8z-7HPwP1SjNypBZkaAOaNtlyy3Ayve9dTMbGbX",
        "https://www.youtube.com/channel/UCAWYVSVjuRFdebBjAUrfnkw",
        "https://x.com/siyuan_note",
        "https://www.toutiao.com/c/user/92503221513/",
        "https://weibo.com/u/2778228501"
    ].sort();
    for (const prefix of ["", "en/"]) {
        const {html} = documents.get(siteRoot + prefix + "community.html");
        const main = html.match(/<main\b[\s\S]*?<\/main>/)[0];
        assert.equal(main.match(/<h1\b[^>]*>([^<]+)<\/h1>/)[1], prefix ? "Community" : "社区");
        const links = tags(main, "a");
        assert.ok(links.some(({href}) => href === (prefix ? "https://liuyun.io" : "https://ld246.com/tag/siyuan")));
        assert.ok(links.some(({href}) => href === "https://github.com/orgs/siyuan-note/projects/1"));
        const profiles = links.filter((link) => link.class?.split(" ").includes("community__profile"));
        assert.deepEqual(profiles.map(({href}) => href).sort(), accounts);
        const trigger = profiles.find(({href}) => href === card);
        assert.equal(trigger["aria-haspopup"], "dialog");
        assert.equal(trigger["aria-controls"], tags(html, "dialog")[0].id);
        assert.equal(tags(html, "img").filter(({src}) => src === card).length, 1);
        assert.ok(fs.statSync(path.join(root, "static/wechat-channels.jpg")).size > 0);
        const weibo = main.match(/<a\b[^>]*href="https:\/\/weibo\.com\/u\/2778228501"[^>]*>([\s\S]*?)<\/a>/);
        assert.match(weibo[1], /思源笔记/);
        for (const {href, target, rel} of profiles) {
            assert.equal(new URL(href).protocol, "https:");
            assert.notEqual(new URL(href).pathname, "/");
            assert.equal(target, "_blank");
            assert.ok(rel.split(" ").includes("noopener"));
        }
        const icons = tags(main, "img");
        assert.equal(new Set(icons.map(({src}) => src)).size, profiles.length + 2);
        for (const {src} of icons) {
            assert.ok(src.startsWith(siteRoot + "static/logo-"), src);
            assert.ok(fs.statSync(path.join(root, src.slice(siteRoot.length))).size > 0, src);
        }
    }
});

test("every footer follows the header's link order and page language", () => {
    for (const [url, {key, html}] of documents) {
        const footer = html.match(/<footer\b[\s\S]*?<\/footer>/);
        assert.ok(footer, url);
        const nav = footer[0].match(/<nav class="footer__nav"[^>]*>([\s\S]*?)<\/nav>/);
        assert.ok(nav, url);
        const english = key.startsWith("en/");
        const base = siteRoot + (english ? "en/" : "");
        const [forum, ...items] = tags(nav[1], "a");
        assert.equal(forum.href, english ? "https://liuyun.io" : "https://ld246.com/tag/siyuan", url);
        assert.equal(forum.target, "_blank", url);
        assert.equal(forum.rel, "noopener", url);
        const logos = tags(nav[1].split("</a>")[0], "img");
        assert.equal(logos.length, 1, url);
        assert.equal(logos[0].src, siteRoot + "static/logo-hacpai.svg", url);
        assert.equal(logos[0].alt, english ? "LiuYun" : "链滴", url);
        assert.equal(items.length, 9, url);
        assert.deepEqual(items.slice(0, 3).map(a => new URL(a.href, url).href),
            ["download", "pricing", "community"].map(page => base + page + ".html"), url);
        const header = html.match(/<header\b[\s\S]*?<\/header>/)[0];
        const headerLinks = tags(header, "a").map(a => a.href);
        const footerLinks = items.map(a => a.href);
        assert.deepEqual(footerLinks.filter(href => headerLinks.includes(href)),
            headerLinks.filter(href => footerLinks.includes(href)), url);
        assert.ok(nav[1].includes(english ? ">Community</a>" : ">社区</a>"), url);
        assert.doesNotMatch(nav[1], /滇ICP备|©/, url);
        assert.match(footer[0], /<\/nav>\s*<div class="footer__legal">[\s\S]*?滇ICP备14007358号-1[\s\S]*?© 2020/, url);
        assert.equal(tags(footer[0], "a").length, items.length + 1, url);
        assert.ok(items.every(link => link.class === "item"), url);
        for (const key of ["twitter:site", "twitter:creator"]) {
            assert.equal(tags(html, "meta").find(({name}) => name === key).content, "@siyuan_note", url);
        }
    }
});

test("the community shortcut, registration and trial steps match each language", () => {
    for (const [url, {key, html}] of documents) {
        const en = key.startsWith("en/");
        const domain = en ? "https://liuyun.io" : "https://ld246.com";
        const forum = html.match(/<a class="header__a header__forum".*?<\/a>/)?.[0];
        assert.ok(forum, url);
        assert.equal(tags(forum, "a")[0].href, en ? domain : domain + "/tag/siyuan");
        assert.equal(tags(forum, "img")[0].alt, en ? "LiuYun" : "链滴");
        if (["index", "download"].includes(path.basename(key))) {
            const terms = html.match(/<p class="download__terms">.*?<\/p>/)[0];
            assert.equal(tags(terms, "a")[0].href, "pricing.html#trial");
        }
        if (path.basename(key) === "download") {
            const start = html.match(/<nav class="download__start".*?<\/nav>/)[0];
            assert.deepEqual(tags(start, "a").map(a => a.href), [
                domain + "/register", en ? "https://siyuan-en.b3log.org" : "https://siyuan-cn.b3log.org", "#migration",
            ]);
        }
        if (path.basename(key) === "pricing") {
            const card = html.match(/<article [^>]*pricing__card--subscription[^>]*>[\s\S]*?<\/article>/)[0];
            assert.equal(tags(card, "a").find(a => a.class === "pricing__try").href, "#trial");
            const trial = html.match(/<p [^>]*id="trial"[^>]*>.*?<\/p>/)[0];
            assert.equal(tags(trial, "a")[0].href, domain + "/register");
            assert.ok(trial.includes(en ? "Free Trial Subscription" : "免费试用订阅"));
        }
    }
});

test("the same download terms, separators and actions appear across pages in each language", () => {
    for (const prefix of ["", "en/"]) {
        const base = siteRoot + prefix;
        const home = documents.get(base).html;
        const download = documents.get(base + "download.html").html;
        const pricing = documents.get(base + "pricing.html").html;
        const terms = home.match(/<p class="download__terms">([\s\S]*?)<\/p>/)[1];
        assert.equal(terms.replace(/<[^>]+>/g, "").replace(/\s+/g, " "), prefix
            ? "Always free for local use · Works offline · Try SiYuan Cloud"
            : "本地永久免费 · 离线可用 · 登录试用思源云");
        assert.equal(download.match(/<p class="download__terms">([\s\S]*?)<\/p>/)[1], terms);
        const action = home.match(/<span class="home__download-card-content"><strong>([^<]+)<\/strong>/)[1];
        assert.ok(pricing.includes('href="download.html">' + action + '</a>'));
        for (const {key, html} of documents.values()) {
            if (key === prefix + "index" || key.startsWith(prefix + "features/")) {
                assert.ok(html.includes('download.html">' + action + '</a>'), key);
            }
        }
        assert.equal(download.match(/<h2 class="faq__title">([^<]+)<\/h2>/)[1],
            pricing.match(/<h2 class="faq__title">([^<]+)<\/h2>/)[1]);
        assert.doesNotMatch(download, />arm64<\/a>/);
        assert.equal((download.match(/>x86_64<\/a> · <a [^>]+>ARM64<\/a>/g) || []).length, 5);
    }
});

test("download cards are static and expose their links without JavaScript", () => {
    for (const prefix of ["", "en/"]) {
        const {html} = documents.get(siteRoot + prefix + "download.html");
        const options = [...html.matchAll(/<div class="item"><div class="resources__title">([\s\S]*?)<\/div>([\s\S]*?)<\/div>/g)];
        assert.equal(options.length, 9);
        for (const [, title, group] of options) {
            assert.match(title, /<h3>[^<]+<\/h3>/);
            assert.ok(tags(group, "a").some(a => a.href));
        }
    }
});

test("both download pages show Windows and macOS requirements as small print", () => {
    for (const [prefix, windows, mac] of [
        ["", "需要 64 位 Windows 10 或更新版本", "需要 macOS 13（Ventura）或更新版本"],
        ["en/", "Requires 64-bit Windows 10 or later", "Requires macOS 13 (Ventura) or later"],
    ]) {
        const {html} = documents.get(siteRoot + prefix + "download.html");
        for (const text of [windows, mac]) {
            assert.ok(html.includes(`<small class="download__requirement">${text}</small>`), text);
        }
    }
});

test("language suggestions respect browser language, explicit legacy links and dismissal", () => {
    for (const {key, html} of documents.values()) {
        const english = key.startsWith("en/");
        for (const language of ["zh-CN", "zh-TW", "ZH-Hant", "en-US", "ja-JP", ""]) {
            const {prompt, dismiss} = executePrompt(html, language);
            const mismatch = language && language.toLowerCase().startsWith("zh") === english;
            assert.equal(prompt.hidden, !mismatch, `${key}: ${language}`);
            dismiss();
            assert.equal(prompt.hidden, true);
        }
        for (const search of ["?lang=cn", "?lang=en", "?lang=zh"]) {
            assert.equal(executePrompt(html, english ? "zh-CN" : "en-US", search).prompt.hidden, true);
        }
    }
});

test("homepages keep the original slogan and explain local use, open source and privacy", () => {
    for (const url of [siteRoot, siteRoot + "en/"]) {
        const {html} = documents.get(url);
        const zh = url === siteRoot;
        const slogan = html.match(/<h1 class="home__slogan">([\s\S]*?)<\/h1>/)[1].replace(/<[^>]+>/g, "");
        assert.equal(slogan, zh ? "让每一次记录，都能成为下一次思考的起点" : "Every note can spark a new idea");
        assert.ok(html.includes(zh ? "开源的本地笔记软件" : "open-source, local-first note-taking app"));
        assert.ok(tags(html, "meta").find(tag => tag.name === "description").content.includes(zh ? "隐私" : "privacy"));
        assert.ok(html.includes(`const lang = "${zh ? "zh" : "en"}";`));
    }
});

test("both homepages introduce the manifesto, source code and community bazaar before the features", () => {
    for (const prefix of ["", "en/"]) {
        const base = siteRoot + prefix;
        const home = documents.get(base).html;
        const principles = home.match(/<nav class="home__principles"[\s\S]*?<\/nav>/);
        assert.ok(principles && principles.index < home.indexOf('id="feature1"'));
        const migration = home.match(/<a class="home__migration" href="features\/migration.html">([^<]+)<\/a>/);
        assert.ok(migration && migration.index < principles.index);
        assert.equal(migration[1], prefix ? "Read the note migration guide" : "查看笔记迁移指南");
        assert.equal(tags(principles[0], "a")[0].class, "home__manifesto");
        assert.deepEqual(tags(principles[0], "a").map(a => a.href), [
            "manifesto.html", "https://github.com/siyuan-note/siyuan", "community.html#bazaar",
        ]);
        const manifesto = documents.get(base + "manifesto.html").html;
        const title = prefix ? "The SiYuan Manifesto" : "思源宣言";
        assert.ok(manifesto.includes(`<h1 class="page__title">${title}</h1>`));
        assert.ok(principles[0].includes(`>${title}</a>`));
        const community = documents.get(base + "community.html").html;
        assert.ok(community.includes(`>${title}</a>`));
        assert.equal(tags(manifesto, "h2").length, 4);
        assert.ok(manifesto.includes(prefix ? "outlive the code we write" : "比我们写下的代码更长久"));
        const closing = manifesto.match(/<p class="manifesto__closing">[\s\S]*?<\/p>/)[0];
        assert.ok(home.indexOf(closing) > home.indexOf('id="feature5"'));
        assert.ok(home.includes(closing + '<a href="manifesto.html">' + title + '</a>'));
        const bazaar = community.match(/<section [^>]*id="bazaar"[\s\S]*?<\/section>/)[0];
        const projects = tags(bazaar.match(/<ul class="bazaar__projects">[\s\S]*?<\/ul>/)[0], "a");
        assert.equal(new Set(projects.map(link => link.href)).size, 5);
        assert.ok(projects.every(link => link.href.startsWith("https://github.com/")));
    }
});

test("homepages explain localized sync choices and link to the migration steps", () => {
    for (const prefix of ["", "en/"]) {
        const home = documents.get(siteRoot + prefix).html;
        const section = home.slice(home.indexOf('id="feature5"'));
        const note = section.match(/<p class="feature__note">([^<]+)<\/p>/)[1];
        assert.match(note, prefix ? /SiYuan Cloud.*pay once.*S3.*WebDAV/ : /按年订阅思源云.*一次付费.*S3.*WebDAV/);
        if (prefix) assert.doesNotMatch(note, /annual|yearly/i);
        assert.match(section, prefix ? /three Markdown notes/ : /三篇 Markdown 笔记/);
        assert.match(section, /href="features\/migration\.html">[^<]*Obsidian[^<]*Notion/);
    }
});

test("standalone introductions and card descriptions omit trailing periods", () => {
    const copy = [
        /<p class="(?:home__intro|page__intro|second__highlights|feature__desc|pricing__storage-summary)">([\s\S]*?)<\/p>/g,
        /<div class="feature__desc"><h3>[^<]+<\/h3><p>([\s\S]*?)<\/p>/g,
        /<h2 id="bazaar-title">[^<]+<\/h2><p>([\s\S]*?)<\/p>/g,
    ];
    for (const {key, html} of documents.values()) {
        for (const pattern of copy) {
            for (const [, text] of html.matchAll(pattern)) {
                assert.doesNotMatch(text.replace(/<\/?span>/g, ""), /[。.]\s*(?:<br\s*\/?>|<\/a>|$)/, key + " " + text);
            }
        }
    }
});

test("guide intros use a single line and hero and guide copy stay separate from metadata", () => {
    for (const {key, html} of documents.values()) {
        const intro = html.match(/<p class="(?:home|page)__intro">([\s\S]*?)<\/p>/)?.[1];
        if (key === "index") assert.equal(intro.replace(/<[^>]+>/g, ""), "开源的本地笔记软件，可在电脑和手机之间加密同步");
        if (key.includes("features/") || key.endsWith("index")) {
            assert.ok(intro, key);
            if (key.endsWith("index")) assert.match(intro, key === "index" ? /加密同步/ : /encrypted sync across devices/i);
            else assert.doesNotMatch(intro, /<span>|<br>/, key);
            assert.notEqual(intro.replace(/<[^>]+>/g, ""), tags(html, "meta").find(tag => tag.name === "description").content);
        }
    }
});

test("both homepages link to each feature and include local previews and illustrations", () => {
    for (const [url, {html}] of documents) {
        const home = url === siteRoot || url === siteRoot + "en/";
        assert.equal(tags(html, "body")[0].class === "homepage", home, url);
        if (!home) {
            continue;
        }
        const toggle = tags(html, "button").find(tag => tag.class === "navigation__toggle");
        assert.equal(toggle["aria-expanded"], "false");
        assert.equal(toggle["aria-controls"], tags(html, "div").find(tag => tag.class === "navigation__items").id);
        const anchors = tags(html, "a").filter(tag => tag.class === "item" && tag.href.startsWith("#"));
        const sections = tags(html, "div").filter(tag => tag.class?.split(" ").includes("feature"));
        assert.deepEqual(anchors.map(a => a.href), ["#feature1", "#feature3", "#feature5", "#search", "#feature2", "#ai", "#questions"]);
        assert.deepEqual(anchors.map(({href}) => href.slice(1)), sections.map(({id}) => id));
        assert.match(html, /<h1 class="home__slogan">/);
        const allDownloads = tags(html, "a").find(a => a.class === "home__download-all");
        assert.equal(allDownloads.href, "download.html");
        assert.ok(html.includes(url === siteRoot ? "其他平台" : "Other platforms"));
        const testDoc = html.match(/<details class="feature__detail long-document">[\s\S]*?<\/details>/)[0];
        assert.ok(testDoc.includes("feature1-4.png") && testDoc.includes(url === siteRoot ? "1,046,624" : "619,919"));
        const zoomable = tags(html, "button").filter(tag => tag.class?.startsWith("shot "));
        assert.ok(zoomable.length > 4 && zoomable.every(tag => tag["aria-haspopup"] === "dialog"));
        assert.equal((html.match(/class="shot__zoom"/g) || []).length, zoomable.length - 1);
        assert.doesNotMatch(html, /体验交互演示|Try the demo|home__choices|outlineShots|data-fold|feature4-2\.png/);
        assert.ok(html.includes("feature4-1.png"));
        assert.ok(html.indexOf("data-agent-demo") > html.indexOf('id="ai"'));
        assert.match(html, /<mark>[^<]+<\/mark>/);
        assert.ok(html.includes('class="example-result"'));
        const preview = tags(html, "iframe").find(({id}) => id === "siyuanShowcase");
        assert.ok(preview.title);
        assert.equal(preview["data-remote-src"], siteRoot + "static/feature0.html");
        assert.equal(path.resolve(root, "dist", url.slice(siteRoot.length), preview["data-local-src"]),
            path.resolve(root, "static/feature0.html"));
        const images = tags(html, "img").filter(({src}) => src?.startsWith(siteRoot + "static/feature"));
        assert.ok(images.some(({src, alt}) => src.endsWith("/feature2-2.svg") && alt));
        for (const {src} of images) {
            assert.ok(fs.existsSync(path.join(root, src.slice(siteRoot.length))), src);
        }
    }
});

test("reading examples share the highlighted passage and the book club flashcard", () => {
    const preview = fs.readFileSync(path.join(root, "static/feature0.html"), "utf8");
    for (const prefix of ["", "en/"]) {
        const base = siteRoot + prefix;
        const home = documents.get(base).html;
        const original = home.match(/<div class="example-body">\s*<strong>[^<]+<\/strong><p>([^<]+)<\/p>/)[1];
        assert.ok(preview.includes(original));
        for (const html of [home, documents.get(base + "features/pdf.html").html]) {
            const excerpt = html.match(/<div class="reader-paper">[\s\S]*?<p>([\s\S]*?)<\/p>/)[1];
            assert.equal(excerpt.replace(/<[^>]+>/g, ""), original);
            const quote = html.match(/<span class="reader-quote">([^<]+)<\/span>/)[1];
            assert.equal(quote, html.match(/<mark>([^<]+)<\/mark>/)[1]);
            const panels = tags(html, "div").filter(tag => tag["data-panel"]);
            assert.deepEqual(panels.map(tag => tag["data-panel"]), ["note", "source", "web", "saved"]);
            assert.deepEqual(panels.map(tag => "hidden" in tag), [false, true, true, true]);
            assert.equal((html.match(/bookclub\.example\/saturday/g) || []).length, 2);
        }
        for (const html of [home, documents.get(base + "features/flashcards.html").html]) {
            const card = tags(html, "img").find(tag => tag.src?.endsWith("/feature2-4.png"));
            assert.match(card.alt, prefix ? /Twenty Thousand Leagues/ : /海底两万里/);
            const png = fs.readFileSync(path.join(root, card.src.slice(siteRoot.length)));
            assert.equal(png.readUInt32BE(16), Number(card.width));
            assert.equal(png.readUInt32BE(20), Number(card.height));
        }
    }
});

test("the forest is confined to the homepages and adds no empty sections without WebGL", () => {
    for (const [url, {html}] of documents) {
        const home = url === siteRoot || url === siteRoot + "en/";
        const forest = tags(html, "(?:div|canvas|button|section)").filter((tag) => tag.class?.startsWith("forest-"));
        assert.equal(html.includes("forest.js?"), home, url);
        assert.equal(html.includes("forest.css?"), home, url);
        assert.equal(html.includes("ambient.js?"), home, url);
        assert.ok(forest.every((tag) => "hidden" in tag), url);
        if (!home) {
            assert.equal(forest.length, 0, url);
            continue;
        }
        for (const item of ["forest-scene", "forest-approach", "forest-motion", "forest-sound", "forest-text", "forest-still"]) {
            assert.equal(forest.filter((tag) => tag.class === item).length, 1, item);
        }
        assert.doesNotMatch(html, /<section class="forest-chapter"[^>]*>\s*<span/);
        const chapters = forest.filter((tag) => tag.class === "forest-chapter");
        assert.deepEqual(chapters.map((tag) => tag["data-chapter"]), ["0", "1", "2", "3", "4", "5"]);
        assert.equal(chapters[5]["aria-hidden"], "true");
        assert.doesNotMatch(html, /数字花园|digital garden/i);
        assert.ok(html.indexOf('id="siyuanShowcase"') < html.indexOf('class="forest-approach"'));
        assert.ok(html.indexOf('class="forest-approach"') < html.indexOf('class="wrapper home__ownership"'));
        for (const item of ["forest-scene", "forest-approach"]) {
            assert.equal(forest.find((tag) => tag.class === item)["aria-hidden"], "true");
        }
        const text = forest.find((tag) => tag.class === "forest-text");
        assert.equal(text["data-hide"], url === siteRoot ? "隐藏文字" : "Hide text");
        assert.equal(text["data-show"], url === siteRoot ? "显示文字" : "Show text");
        const motion = forest.find((tag) => tag.class === "forest-motion");
        assert.ok(motion["data-play"] && motion["data-pause"]);
        assert.notEqual(motion["data-play"], motion["data-pause"]);
        const switcher = forest.find((tag) => tag.class === "forest-switch");
        assert.equal(switcher["data-city"], url === siteRoot ? "切换到光合都市" : "Switch to Solarpunk City");
        assert.equal(switcher["data-forest"], url === siteRoot ? "切换到森林湖泊" : "Switch to Forest Lake");
        const sound = forest.find((tag) => tag.class === "forest-sound");
        assert.equal(sound["aria-pressed"], "false");
        assert.equal(sound["aria-label"], url === siteRoot ? "自然环境声" : "Nature sounds");
        assert.ok(sound["data-play"] && sound["data-mute"] && sound["data-wait"]);
    }
});

function loadAmbience(AudioContext, localStorage, hidden = false, forest) {
    let city = false;
    const button = {
        hidden: true, dataset: {play: "Play", mute: "Mute", wait: "Waiting"},
        "aria-label": "Nature sounds",
        getAttribute(name) { return this[name]; },
        contains(node) { return node === this; },
        setAttribute(name, value) { this[name] = value; },
        addEventListener(name, handler) { this[name] = handler; },
    };
    const document = {
        hidden, querySelectorAll: () => [],
        createElement: () => ({remove() {}}),
        head: {appendChild(tag) { tag.mp3 = "AA=="; tag.onload(); }},
        body: {classList: {contains: name => name === "in-city" && city}},
        documentElement: {lang: "en"},
        querySelector(selector) {
            assert.equal(selector, ".forest-sound");
            return button;
        },
        addEventListener(name, handler) { this[name] = handler; },
    };
    let update;
    const dark = {matches: false};
    const window = {SiYuanForest: forest, addEventListener(name, handler) { this[name] = handler; }};
    vm.runInNewContext(fs.readFileSync(path.join(root, "static/ambient.js"), "utf8"), {
        document, window, localStorage, AudioContext, atob, assetRoot: "/static/", matchMedia: () => dark,
        setInterval(fn) { update = fn; return 1; }, clearInterval() { update = null; }, setTimeout: fn => fn(),
    });
    return {button, document, dark, tick: () => update?.(), switchCity(enabled) {
        city = enabled;
        window.scenerychange();
    }};
}

test("city recordings follow traffic and each platform cue only plays once", async () => {
    const loops = [], cues = [];
    const traffic = {active: true, gate: 1, rail: 1, speed: .5, flyby: .7, pan: -.8};
    const parameter = () => ({setTargetAtTime(value) { this.value = value; }, setValueAtTime() {}});
    const connect = node => node;
    class Audio {
        state = "running";
        currentTime = 0;
        async decodeAudioData() {
            return {sampleRate: 100, length: 800, numberOfChannels: 1, duration: 8, getChannelData: () => new Float32Array(800)};
        }
        createGain() { return {connect, gain: parameter()}; }
        createStereoPanner() { return {connect, pan: parameter()}; }
        createBufferSource() {
            return {
                playbackRate: parameter(),
                connect(node) { this.output = node; return node; },
                start(time, offset) { if (this.loop) loops.push(this); else cues.push(offset); },
            };
        }
        close() {}
    }
    const {button, tick, switchCity} = loadAmbience(Audio, null, false, {surroundings: () => traffic});
    switchCity(true);
    assert.equal(button.title, "Play city sounds");
    button.click();
    await new Promise(setImmediate);
    tick();
    const [, rail, shuttle] = loops;
    assert.ok(rail.playbackRate.value > 0);
    assert.equal(shuttle.output.pan.value, -.8);
    traffic.pan = .4;
    traffic.rotorHz = 129;
    for (const cue of ["arrival", "open", "warning", "close"]) {
        traffic.cue = cue;
        tick();
        tick();
    }
    assert.equal(shuttle.output.pan.value, .4);
    assert.ok(shuttle.playbackRate.value < 1);
    traffic.rail = 0;
    traffic.cue = "arrival";
    tick();
    assert.equal(new Set(cues).size, 4);
    assert.equal(cues.length, 4);
    switchCity(false);
    tick();
    assert.equal(button["aria-label"], "Nature sounds");
    assert.equal(button.title, "Mute");
    button.click();
});

test("the lakeshore plays softly by day and recedes at night without the bridge stream", async () => {
    const levels = new Map();
    const connect = node => node;
    class Audio {
        state = "running";
        currentTime = 1;
        async decodeAudioData(bytes) {
            const name = new TextDecoder().decode(bytes);
            return {name, sampleRate: 100, length: 800, numberOfChannels: 1, duration: 8, getChannelData: () => new Float32Array(800)};
        }
        createGain() {
            return {connect, gain: {setValueAtTime() {}, setTargetAtTime(value) { this.value = value; }}};
        }
        createBufferSource() {
            return {playbackRate: {}, connect(node) { levels.set(this.buffer.name, node.gain); }, start() {}};
        }
        close() {}
    }
    const {button, document, dark, tick} = loadAmbience(Audio, null, false, {surroundings: () => ({lake: 1, woods: 1})});
    document.head.appendChild = tag => {
        tag.mp3 = btoa(path.basename(tag.src.split("?")[0], ".js"));
        tag.onload();
    };
    button.click();
    await new Promise(setImmediate);
    tick();
    const day = levels.get("shore").value;
    assert.ok(day > 0 && day <= 0.2 && day < levels.get("meadow").value);
    dark.matches = true;
    tick();
    await new Promise(setImmediate);
    tick();
    assert.ok(levels.get("shore").value > 0 && levels.get("shore").value < day);
    assert.ok(!levels.has("brook"));
    button.click();
});

test("frog calls need sound enabled and a sustained visit to the lake at night", () => {
    let clock = 0, lake = 1;
    const calls = [], buffers = [];
    const samples = new Float32Array(4320);
    samples[1200] = -0.37;
    const frogs = [{samples, pan: -0.18, pitch: 1, call: seconds => calls.push(seconds)}];
    const connect = node => node;
    class Audio {
        state = "running";
        get currentTime() { return clock; }
        createBuffer(channels, length, rate) {
            const samples = new Float32Array(length);
            if (channels === 1) buffers.push(samples);
            return {duration: length / rate, getChannelData: () => samples};
        }
        createGain() { return {connect, gain: {setTargetAtTime() {}, setValueAtTime() {}}}; }
        createBufferSource() { return {connect, playbackRate: {}, start() {}}; }
        createStereoPanner() { return {connect, pan: {}}; }
        close() {}
    }
    const {button, dark, tick} = loadAmbience(Audio, null, false, {surroundings: () => ({lake, frogs})});
    button.click();
    clock = 0.6;
    tick();
    dark.matches = true;
    tick();
    lake = 0;
    clock = 0.8;
    tick();
    lake = 1;
    clock = 1.2;
    tick();
    assert.equal(calls.length, 0);
    clock = 1.8;
    dark.matches = false;
    tick();
    dark.matches = true;
    tick();
    clock = 2.4;
    tick();
    assert.equal(calls.length, 1);
    assert.deepEqual(buffers[0], samples);
    assert.ok(calls[0] >= 0.34 && calls[0] <= 0.38);
    button.click();
    clock = 10;
    tick();
    assert.equal(calls.length, 1);
});

test("only the speaker button opts into nature sounds and each visit starts silent", () => {
    const stored = new Map();
    const storage = {
        getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value),
        removeItem: key => stored.delete(key),
    };
    let attempts = 0, closed = 0, context;
    class SuspendedAudio {
        state = "suspended";
        currentTime = 0;
        constructor() { context = this; }
        async resume() { attempts++; }
        close() { closed++; }
        createGain() {
            return {
                connect: node => node, gain: {setTargetAtTime() {}, setValueAtTime() {}},
            };
        }
    }
    const first = loadAmbience(SuspendedAudio, storage, true);
    assert.equal(first.button["aria-pressed"], "false");
    assert.equal(attempts, 0);
    first.document.hidden = false;
    first.document.visibilitychange();
    assert.equal(first.button.title, "Play");
    assert.equal(attempts, 0);
    for (const event of ["click", "mousedown", "touchend", "keydown"]) {
        assert.equal(first.document[event], undefined);
    }
    first.button.click();
    assert.equal(first.button.title, "Waiting");
    assert.equal(attempts, 1);
    assert.equal(closed, 0);
    assert.equal(stored.size, 0);
    context.state = "running";
    context.onstatechange();
    assert.equal(first.button["aria-pressed"], "true");
    assert.equal(first.button.title, "Mute");
    first.button.click();
    assert.equal(closed, 1);
    assert.equal(first.button["aria-pressed"], "false");
    const next = loadAmbience(SuspendedAudio, storage);
    assert.equal(next.button.title, "Play");
    assert.equal(attempts, 1);
    next.button.click();
    assert.equal(attempts, 2);
    assert.equal(stored.size, 0);
});

test("unavailable audio and blocked storage do not break the homepage", () => {
    const {button} = loadAmbience(class {
        constructor() { throw new Error("Audio unavailable"); }
    }, {getItem() { throw new Error("Storage blocked"); }});
    assert.equal(button.hidden, false);
    button.click();
    assert.equal(button.hidden, true);
});

test("static homepages avoid the 3D bundle and allow an explicit retry after choosing a still image", () => {
    for (const url of [siteRoot, siteRoot + "en/"]) {
        const {html} = documents.get(url);
        const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), (m) => m[1]);
        const loader = scripts.find((s) => s.includes("failIfMajorPerformanceCaveat"));
        for (const reason of ["unavailable", "software", "reduced", "chosen", "session", "blocked storage", "cancel loading"]) {
            let play, contexts = 0, released = 0, stored = reason === "chosen" ? "1" : null;
            let session = reason === "session" || reason === "cancel loading" ? "1" : null;
            const still = {hidden: true};
            const scripts = [];
            const chapters = [{hidden: true}, {hidden: true}];
            const button = {
                hidden: true, dataset: {play: "Play"}, parentElement: {style: {}},
                classList: {
                    add() { this.still = true; },
                    contains() { return this.still; },
                    toggle(name, value) { this.still = value; },
                },
                setAttribute() {}, focus() { this.focused = true; }, addEventListener(event, fn) { if (event === "click") play = fn; },
            };
            const gl = {
                isContextLost: () => false,
                getParameter: () => reason === "software" ? "ANGLE (Google, Vulkan, SwiftShader Device)" : "WebGL",
                getExtension: (name) => name === "WEBGL_lose_context" ? {loseContext() { released++; }} : null,
            };
            const canvas = {
                isConnected: true,
                getContext(name, options) {
                    contexts++;
                    assert.equal(name, "webgl2");
                    assert.equal(options.failIfMajorPerformanceCaveat, true);
                    return reason === "unavailable" ? null : gl;
                },
                cloneNode() { return {}; }, replaceWith() {},
            };
            const switcher = {
                dataset: {city: "City", forest: "Forest"}, setAttribute(name, value) { this[name] = value; },
                addEventListener(name, fn) { this[name] = fn; },
            };
            const window = {dispatchEvent() {}};
            const choices = [];
            vm.runInNewContext(loader, {
                window, URL, Event, solarCity: false,
                localStorage: {
                    getItem: () => stored,
                    removeItem() { stored = null; },
                    setItem(key, value) {
                        if (reason === "blocked storage") throw new Error("Storage blocked");
                        if (key === "siyuan.forest.preferStatic") stored = value;
                        choices.push([key, value]);
                    },
                },
                sessionStorage: {
                    getItem(key) { assert.equal(key, "siyuan.forest.preferStatic"); if (reason === "blocked storage") throw new Error(); return session; },
                    setItem(key, value) { session = value; },
                    removeItem() { session = null; },
                },
                matchMedia: () => ({matches: reason === "reduced"}),
                document: {
                    body: {classList: {add() {}, toggle() {}}},
                    getElementById: () => ({sheet: {}, href: siteRoot + "static/forest.css"}),
                    querySelector: (s) => s === ".forest-motion" ? button : s === ".forest-switch" ? switcher : s === ".forest-still" ? still : canvas,
                    querySelectorAll(selector) {
                        assert.equal(selector, ".forest-approach, .forest-chapter");
                        return chapters;
                    },
                    createElement: () => ({remove() {}}),
                    head: {appendChild: (s) => scripts.push(s)},
                },
            });
            assert.equal(switcher["aria-label"], "City");
            switcher.click();
            assert.equal(switcher["aria-label"], "Forest");
            if (reason !== "blocked storage") assert.deepEqual(choices, [["siyuan.scene", "solarpunk"]]);
            assert.ok(chapters.every(el => el.hidden === (reason !== "blocked storage")));
            if (reason === "unavailable" || reason === "software") {
                assert.equal(released, reason === "software" ? 1 : 0);
                assert.equal(contexts, 1);
                assert.equal(scripts.length, 0);
                continue;
            }
            if (reason !== "blocked storage") {
                assert.equal(contexts, 0);
                assert.equal(scripts.length, 0);
                assert.equal(button.hidden, false);
                play();
            }
            assert.equal(scripts.length, 1);
            assert.ok(chapters.every(el => !el.hidden), "layout is ready before the bundle arrives");
            let stop;
            const starts = [];
            window.SiYuanForest = {start(context, fallback, city, paused) {
                starts.push([city, paused]);
                stop = fallback;
                return () => {};
            }};
            if (reason === "cancel loading") {
                still.onclick();
                canvas.isConnected = false;
                scripts[0].onload();
                assert.deepEqual(starts, [], "a late script cannot restart a discarded canvas");
                assert.equal(released, 1);
                assert.ok(!button.hidden && still.hidden && chapters.every(el => el.hidden));
                continue;
            }
            scripts[0].onload();
            assert.deepEqual(starts, [[true, false]], "use the selection current at script completion");
            assert.equal(session, null);
            stop(true);
            assert.ok(chapters.every(el => el.hidden));
            assert.equal(reason === "blocked storage" ? session : stored, "1");
            assert.equal(released, 1);
            assert.equal(button.hidden, false);
            play();
            assert.equal(stored, null);
            assert.equal(session, null);
            assert.equal(contexts, 2);
            assert.equal(scripts.length, 1);
            switcher.click();
            assert.deepEqual(starts.at(-1), [false, false], "keep playing while the new scene loads");
            button.classList.add("is-still");
            switcher.click();
            assert.deepEqual(starts.at(-1), [true, true], "preserve an explicit pause across scenes");

            const previous = window.SiYuanForest;
            window.webpackChunksiyuan = ["stale"];
            stop(false, true);
            assert.equal(scripts.length, 1, "no automatic downloads after a failed import");
            assert.ok(chapters.every(el => el.hidden));
            play();
            assert.equal(window.SiYuanForest, undefined);
            assert.equal(window.webpackChunksiyuan.length, 0);
            assert.equal(scripts.length, 2);
            assert.ok(scripts[1].src.searchParams.has("retry"));
            scripts[1].onerror();
            assert.equal(scripts.length, 2, "failed retries stay manual");
            switcher.click();
            play();
            window.SiYuanForest = {start: previous.start};
            scripts[2].onload();
            assert.deepEqual(starts.at(-1), [false, false], "retry the currently selected scene");
            switcher.click();
            assert.deepEqual(starts.at(-1), [true, false]);
            assert.equal(scripts.length, 3, "reuse the recovered entry");
            assert.equal(still.hidden, false);
            still.onclick();
            assert.ok(still.hidden && button.focused && !button.hidden);
            assert.equal(reason === "blocked storage" ? session : stored, "1");
            assert.ok(chapters.every(el => el.hidden));
            const count = contexts;
            switcher.click();
            assert.equal(contexts, count, "switching static images does not recreate WebGL");
            play();
            assert.equal(contexts, count + 1);
            assert.equal(stored, null);
            assert.equal(session, null);
        }
    }
});

test("the homepage preloads only the opening frame that matches the viewport and color scheme", () => {
    const css = fs.readFileSync(path.join(root, "static/forest.css"), "utf8");
    const preview = fs.readFileSync(path.join(root, "static/feature0.html"), "utf8");
    const cover = tags(preview, "link").find((link) => link.as === "image" && link.rel === "preload");
    assert.ok(cover && preview.includes(`cover: "${cover.href}"`));
    assert.ok(fs.statSync(path.join(root, "static", cover.href)).size < 125000);
    for (const url of [siteRoot, siteRoot + "en/"]) {
        const {html} = documents.get(url);
        const script = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), (m) => m[1])
            .find((text) => text.includes("scenery/meadow"));
        for (const scene of [null, "solarpunk"]) {
            for (const portrait of [true, false]) {
                for (const night of [true, false]) {
                    const links = [];
                    vm.runInNewContext(script, {
                        assetRoot: siteRoot + "static/",
                        styles: [],
                        localStorage: {getItem(key) { assert.equal(key, "siyuan.scene"); return scene; }},
                        matchMedia: (query) => ({matches: query.includes("portrait") ? portrait : night}),
                        document: {createElement: () => ({}), head: {appendChild: (link) => links.push(link)}},
                    });
                    const name = (scene ? "scenery/solarpunk/station" : "scenery/meadow") + (portrait ? "-portrait" : "") + (night ? "-night" : "-day") + ".webp";
                    assert.equal(links.length, 1);
                    const href = links[0].href;
                    assert.equal(links[0].as, "image");
                    assert.equal(href.split("?")[0], siteRoot + "static/" + name);
                    assert.ok(css.includes(`url("${href.slice((siteRoot + "static/").length)}")`));
                    assert.ok(fs.statSync(path.join(root, "static", name)).size < 110000);
                }
            }
        }
    }
});

test("secondary pages use local day and night stills for their section", () => {
    const assets = path.join(root, "static");
    const css = fs.readFileSync(path.join(assets, "base.css"), "utf8");
    const scenes = new Set();
    for (const {key, html} of documents.values()) {
        const section = key.split("/").pop();
        const scene = tags(html, "body")[0]["data-scenery"];
        if (section === "index") {
            assert.equal(scene, undefined, key);
            continue;
        }
        assert.equal(scene, {download: "lake", pricing: "trail", community: "bridge"}[section] || "path", key);
        scenes.add(scene);
    }
    assert.match(css, /--scene-day: url\("scenery\/lake-day\.webp\?v=\d+"\)/);
    const images = new Set(Array.from(css.matchAll(/url\("(scenery\/[^"]+)"\)/g), (match) => match[1].split("?")[0]));
    const bank = (scene, side) => {
        const selector = scene === "path" ? ".subpage" : `.subpage[data-scenery="${scene}"]`;
        const block = css.split(selector + " {")[1].split("}")[0];
        return block.match(new RegExp(`--${side}-bank: url\\("([^"]+)"\\)`))?.[1];
    };
    for (const side of ["left", "right"]) {
        const foregrounds = Array.from(scenes, (scene) => bank(scene, side));
        assert.ok(foregrounds.every((name) => images.has(name)));
        assert.equal(new Set(foregrounds).size, scenes.size, side + " foregrounds");
    }
    for (const scene of scenes) {
        for (const light of ["day", "night"]) {
            const src = `scenery/${scene}-${light}.webp`;
            assert.ok(images.has(src), src);
        }
    }
    for (const src of images) {
        const file = fs.readFileSync(path.join(assets, src));
        assert.equal(file.toString("ascii", 8, 12), "WEBP", src);
    }
});

test("scenery mode needs a visible forest at the open source section and restores content on fallback", () => {
    const script = fs.readFileSync(path.join(root, "static/index.js"), "utf8");
    const listeners = {};
    const button = {
        hidden: true, dataset: {hide: "隐藏文字", show: "显示文字"},
        addEventListener(name, fn) { this[name] = fn; },
        setAttribute(name, value) { this[name] = value; },
    };
    const window = {scrollY: 0, innerHeight: 800, addEventListener(name, fn) { listeners[name] = fn; }};
    const body = {classList: {contains(name) { return !!body[name]; }, toggle(name, value) { body[name] = value; }}};
    const tip = {dataset: {forestTouch: "Swipe", cityTouch: "Pan"}};
    const preferences = new Map();
    let dismiss;
    const elements = {
        ".navigation": {querySelectorAll: () => [{hash: "#feature"}], querySelector() {}, toggleAttribute() {}},
        ".home__ownership": {getBoundingClientRect: () => ({top: 1120 - window.scrollY, bottom: 1420 - window.scrollY})},
        "#feature": {getBoundingClientRect: () => ({bottom: 0})},
        ".in-forest .forest-text": button,
        ".forest-tip": tip,
        ".forest-scene:not([hidden])": {},
    };
    vm.runInNewContext(script, {
        document: {body, querySelector: selector => elements[selector], querySelectorAll: () => []},
        matchMedia: query => ({matches: query === "(pointer: coarse)"}),
        localStorage: {getItem: key => preferences.get(key), setItem: (key, value) => preferences.set(key, value)},
        setTimeout(callback) { dismiss = callback; }, clearTimeout() {},
        window, getComputedStyle: () => ({scrollMarginTop: "64px"}),
    });
    assert.ok(button.hidden);
    body["in-city"] = true;
    listeners.forestvisibilitychange();
    assert.ok(!button.hidden, "the station can be viewed before scrolling");
    body["in-city"] = false;
    window.scrollY = 800;
    listeners.scroll();
    assert.ok(button.hidden);
    delete elements[".forest-scene:not([hidden])"];
    listeners.forestvisibilitychange();
    window.scrollY = 912;
    listeners.scroll();
    assert.ok(button.hidden, "a static background has no scenery toggle");
    elements[".forest-scene:not([hidden])"] = {};
    listeners.forestvisibilitychange();
    assert.equal(button.hidden, false);
    button.click();
    assert.ok(body["scenery-only"]);
    assert.equal(button["aria-label"], "显示文字");
    assert.ok(!tip.hidden && tip.textContent === "Swipe");
    dismiss();
    assert.ok(tip.hidden);
    window.scrollY = 8000;
    listeners.scroll();
    assert.ok(!button.hidden && body["scenery-only"]);
    elements[".forest-approach:not([hidden])"] = {};
    delete elements[".forest-scene:not([hidden])"];
    body["in-city"] = true;
    listeners.forestvisibilitychange();
    listeners.resize();
    assert.ok(!button.hidden && body["scenery-only"], "the controls stay usable while replacing the canvas");
    assert.equal(preferences.size, 1, "wait for the second scene to become visible");
    elements[".forest-scene:not([hidden])"] = {};
    listeners.forestvisibilitychange();
    assert.ok(body["scenery-only"] && button.title === "显示文字");
    assert.ok(!tip.hidden && tip.textContent === "Pan");
    assert.equal(preferences.size, 2);
    body["in-city"] = false;
    delete elements[".forest-scene:not([hidden])"];
    delete elements[".forest-approach:not([hidden])"];
    listeners.forestvisibilitychange();
    assert.ok(button.hidden && !body["scenery-only"]);
    assert.ok(tip.hidden);
    assert.equal(button.title, "隐藏文字");
    listeners.scroll();
    assert.ok(button.hidden);
    elements[".forest-scene:not([hidden])"] = {};
    listeners.forestvisibilitychange();
    assert.ok(!button.hidden && !body["scenery-only"]);
    button.click();
    assert.ok(tip.hidden, "returning to the forest does not repeat its instructions");
    listeners.keydown({key: "Escape"});
    assert.equal(body["scenery-only"], false);
    button.click();
    button.click();
    assert.equal(button.title, "隐藏文字");
    button.click();
    window.scrollY = 0;
    listeners.scroll();
    assert.ok(button.hidden && !body["scenery-only"]);
});

test("the fixed navigation only appears after the introduction and hides past the features in both directions", () => {
    const script = fs.readFileSync(path.join(root, "static/index.js"), "utf8");
    const listeners = {};
    let offset = 0;
    const items = ["#first", "#last"].map((hash, index) => ({
        hash,
        setAttribute(key, value) { this[key] = value; },
        removeAttribute(key) { delete this[key]; },
        getBoundingClientRect: () => ({top: 1000 + index * 800 - offset, bottom: 1800 + index * 800 - offset}),
    }));
    const bar = {
        toggleAttribute(key, value) { this[key] = value; },
        querySelectorAll: () => items,
        querySelector: () => ({scrollWidth: 480, clientWidth: 480}),
    };
    vm.runInNewContext(script, {
        document: {
            querySelector: (selector) => {
                if (selector === ".navigation") return bar;
                if (selector === ".home__ownership") return {getBoundingClientRect: () => ({bottom: 600 - offset})};
                return items.find(({hash}) => hash === selector);
            },
            querySelectorAll: () => [],
            getElementById: () => ({getBoundingClientRect: () => ({top: Infinity})}),
        },
        window: {
            location: new URL(siteRoot), innerHeight: 800,
            addEventListener(name, listener) { listeners[name] = listener; },
        },
        getComputedStyle: () => ({scrollMarginTop: "64px"}),
        IntersectionObserver: class {},
    });
    assert.equal(bar["data-visible"], false);
    for (const [scroll, current] of [[599, -1], [600, 0], [936, 0], [1736, 1], [2200, -1], [2199, 1], [936, 0], [600, 0], [599, -1]]) {
        offset = scroll;
        listeners.scroll();
        assert.equal(bar["data-visible"], current >= 0);
        assert.deepEqual(items.map((item) => item["aria-current"]), items.map((_, i) => i === current ? "location" : undefined));
    }
});

test("the homepage uses the SiYuan graph engine and a separate layout worker", () => {
    const assets = path.join(root, "static");
    const html = fs.readFileSync(path.join(assets, "feature0.html"), "utf8");
    assert.doesNotMatch(html, /graph-image|feature0-graph.*png/);
    assert.match(html, /src="\.\/feature0-graph\.js\?v=\d+"/);
    for (const name of ["siyuan-graph.js", "siyuan-graph-worker.js"]) {
        assert.match(fs.readFileSync(path.join(assets, name), "utf8"), /SiYuan GraphEngine/);
    }
});

test("sitemap lists exactly the canonical pages", () => {
    const sitemap = fs.readFileSync(path.join(output, "sitemap.xml"), "utf8");
    const urls = Array.from(sitemap.matchAll(/<loc>(.*?)<\/loc>/g), (match) => match[1]);
    assert.equal(new Set(urls).size, urls.length);
    assert.deepEqual(urls.sort(), Array.from(documents.keys()).sort());
    for (const [, entry] of sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
        const url = entry.match(/<loc>(.*?)<\/loc>/)[1];
        const images = Array.from(entry.matchAll(/<image:loc>(.*?)<\/image:loc>/g), m => m[1]);
        const shots = tags(documents.get(url).html, "img").filter(img => img.src?.endsWith(".png") && img.src.includes("/feature"));
        assert.deepEqual(images.sort(), [...new Set(shots.map(img => img.src))].sort(), url);
    }
});

test("the homepage links each translated guide and the guides contain real instructions", () => {
    for (const lang of ["", "en/"]) {
        const home = documents.get(siteRoot + lang).html;
        const links = tags(home, "a").filter(a => a.href.startsWith("features/"));
        assert.equal(new Set(links.map(a => a.href)).size, 10);
        for (const link of links) {
            const {html} = documents.get(siteRoot + lang + link.href);
            const article = html.match(/<article class="document guide">([\s\S]+?)<\/article>/)[1];
            assert.ok(tags(article, "h2").length >= 4, link.href);
            const related = article.match(/<nav class="guide__links"[^>]*>([\s\S]+?)<\/nav>/)[1];
            const labels = Array.from(related.matchAll(/<a [^>]*>([^<]+)<\/a>/g), m => m[1].trim());
            assert.equal(new Set(labels).size, 9, link.href);
            assert.ok(labels.every(Boolean), link.href);
            assert.ok(!tags(related, "a").some(a => "features/" + a.href === link.href), link.href);
            for (const img of tags(article, "img")) {
                assert.ok(img.alt && img.loading === "lazy");
                const png = fs.readFileSync(path.join(root, img.src.slice(siteRoot.length)));
                assert.equal(png.readUInt32BE(16), Number(img.width));
                assert.equal(png.readUInt32BE(20), Number(img.height));
            }
        }
    }
});

test("migration guides explain both source formats and link to export instructions", () => {
    for (const lang of ["", "en/"]) {
        const {html} = documents.get(siteRoot + lang + "features/migration.html");
        assert.match(html, /Obsidian/);
        assert.match(html, /Notion/);
        assert.match(html, /CSV/);
        const hosts = tags(html, "a").map(a => new URL(a.href, siteRoot).hostname);
        assert.ok(hosts.includes("help.obsidian.md") && hosts.includes("www.notion.com"));
    }
});

test("the bilingual preview keeps tasks in sync and shows the agent conversation in the dock", () => {
    const html = fs.readFileSync(path.join(root, "static/feature0.html"), "utf8");
    const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), m => m[1]);
    for (const lang of ["zh", "en"]) {
        const nodes = new Map();
        const listeners = {};
        const document = {
            documentElement: {lang: "en", dataset: {}, toggleAttribute() {}},
            querySelectorAll: () => [],
            addEventListener(name, listener) { listeners[name] = listener; },
            getElementById(id) {
                if (!nodes.has(id)) nodes.set(id, {
                    dataset: {}, focus() {}, setAttribute(name, value) { this[name] = value; },
                    classList: {toggle() {}, add() {}, remove() {}},
                });
                return nodes.get(id);
            },
        };
        const collapsedLeft = {matches: false, addEventListener(name, fn) { this[name] = fn; }};
        document.getElementById("agentPanel").hidden = true;
        const context = {document, matchMedia: () => collapsedLeft, window: {addEventListener(name, fn) { listeners[name] = fn; }}, URLSearchParams, location: {search: "?platform=macos&lang=" + lang},
            requestAnimationFrame() {}};
        for (const script of scripts) vm.runInNewContext(script, context);
        const zh = lang === "zh";
        assert.equal(document.documentElement.lang, zh ? "zh-Hans" : "en");
        assert.equal(document.documentElement.dataset.platform, "macos");
        const click = dataset => listeners.click({target: {closest: () => ({dataset, closest: () => null})}});
        const pressed = id => nodes.get(id + "Toggle")["aria-pressed"] === "true";
        const activePanels = () => ["documents", "outline", "graph", "backlinks"].filter(pressed);
        assert.deepEqual(activePanels(), ["documents", "outline", "graph", "backlinks"]);
        collapsedLeft.matches = true;
        collapsedLeft.change();
        assert.deepEqual(activePanels(), ["graph", "backlinks"]);
        collapsedLeft.matches = false;
        collapsedLeft.change();
        click({dock: "graph"});
        assert.deepEqual(activePanels(), ["documents", "outline", "backlinks"]);
        click({dock: "graph"});
        assert.deepEqual(activePanels(), ["documents", "outline", "graph", "backlinks"]);
        function check(title, ...strings) {
            assert.equal(nodes.get("phoneTitle").textContent, title);
            assert.equal(nodes.get("breadcrumbTitle").textContent, title);
            for (const id of ["documentContent", "phoneDocument"]) {
                const content = nodes.get(id).innerHTML;
                for (const text of strings) assert.ok(content.includes(text), text);
                assert.doesNotMatch(content, /undefined|Please Start Here|请从这里开始/);
            }
        }
        const decision = zh ? "周六共读《海底两万里》前两章" : "Read Chapters 1 and 2 together on Saturday";
        const report = zh ? "读书会周报" : "Club update";
        const tree = nodes.get("documentTree").innerHTML;
        assert.ok(tree.includes(zh ? "海洋读书会" : "Ocean reading club"));
        assert.ok(nodes.get("documentContent").innerHTML.includes(zh ? "海底两万里" : "Twenty Thousand Leagues Under the Sea"));
        assert.equal((tree.match(/<details open>/g) || []).length, 3);
        const entries = Array.from(tree.matchAll(/data-page="(\w+)"/g), match => match[1]);
        assert.equal(new Set(entries).size, 10);
        assert.ok(!entries.includes("agent"));
        const icons = new Set();
        for (const page of entries) {
            click({page});
            const title = nodes.get("phoneTitle").textContent;
            assert.ok(title && tree.includes(title));
            const desktop = nodes.get("documentContent").innerHTML;
            const phone = nodes.get("phoneDocument").innerHTML;
            const icon = desktop.match(/class="document-emblem" aria-hidden="true">([^<]+)</)[1];
            assert.ok(icon && tree.includes(icon));
            assert.ok(phone.includes(icon));
            assert.doesNotMatch(phone, /<h1/);
            assert.ok(desktop.includes(`>${title}</h1>`));
            assert.equal(nodes.get("breadcrumbHeading").textContent, desktop.match(/<h2>([^<]+)<\/h2>/)[1]);
            assert.equal(nodes.get("phoneNext").dataset.page, nodes.get("nextDocument").dataset.page);
            assert.equal(nodes.get("phonePrevious").dataset.page, nodes.get("previousDocument").dataset.page);
            assert.ok(nodes.get("documentTabs").innerHTML.includes(icon));
            assert.ok(nodes.get("outlineList").innerHTML.includes(icon));
            icons.add(icon);
            check(title, "<section>");
            const tabCount = ["plan", "meeting", "report"].includes(page) ? 3 : 4;
            assert.equal((nodes.get("documentTabs").innerHTML.match(/class="tab-button"/g) || []).length, tabCount);
            assert.equal(nodes.get("phoneTabs").textContent, tabCount);
            const backlinks = nodes.get("contextContent").innerHTML;
            assert.equal((backlinks.match(/class="context-excerpt"/g) || []).length, nodes.get("backlinkCount").textContent);
            assert.doesNotMatch(backlinks, /<button[^>]*class="block-ref"|<\/?(?:table|tr|td)>/);
            for (const label of zh ? ["字符", "字", "块"] : ["Characters", "Words", "Blocks"]) {
                assert.ok(nodes.get("docStats").innerHTML.includes(label + " <b>"));
            }
        }
        assert.equal(icons.size, entries.length);
        click({page: "plan"});
        check(zh ? "本周共读计划" : "Reading plan", decision, 'data-page="meeting"', "<table>", 'data-page="passages"',
            'data-page="invite"', 'data-page="outline"', zh ? "共读结束后" : "After the session");
        assert.ok(nodes.get("contextContent").innerHTML.includes('data-page="invite"'));
        click({page: "outline"});
        check(zh ? "讨论提纲" : "Discussion outline", 'data-page="plan"');
        click({page: "plan"});
        click({page: "meeting"});
        check(zh ? "共读会议记录" : "Book club minutes", decision, 'data-page="plan"', 'data-page="report"');
        assert.equal(nodes.get("backlinkCount").textContent, 2);
        assert.ok(nodes.get("contextContent").innerHTML.includes(decision));
        assert.ok(nodes.get("documentContent").innerHTML.includes('data-refs="2"'));
        click({page: "plan"});
        for (const name of ["documentContent", "phoneDocument"]) {
            const content = nodes.get(name).innerHTML;
            assert.equal((content.match(/role="checkbox"/g) || []).length, 4);
            assert.equal((content.match(/aria-checked="true"/g) || []).length, 2);
            assert.doesNotMatch(content, /data-apply|data-dock|data-page="agent"|☑|□/);
        }
        click({task: "2"});
        click({page: "meeting"});
        click({page: "plan"});
        check(zh ? "本周共读计划" : "Reading plan", 'aria-checked="true" data-task="2"');
        listeners.message({source: context.window.parent, data: "show-weekly-update"});
        assert.equal(nodes.get("agentPanel").hidden, false);
        assert.ok(pressed("agent"));
        assert.deepEqual(activePanels(), ["documents", "outline"]);
        const chat = nodes.get("agentMessages").innerHTML;
        for (const text of [decision, 'data-page="meeting"', 'data-page="plan"', zh ? "待确认" : "Open"]) {
            assert.ok(chat.includes(text));
        }
        click({page: "report"});
        check(report, decision, 'data-page="plan"');
        click({dock: "agent"});
        assert.equal(nodes.get("agentPanel").hidden, true);
        assert.ok(!pressed("agent"));
        assert.deepEqual(activePanels(), ["documents", "outline", "graph", "backlinks"]);
    }
});

test("the SiYuan READMEs can link to both localized PNG previews and database screenshots", () => {
    // README 无法嵌入首页的交互演示，需保留同名的静态预览。
    for (const name of ["feature0.png", "feature2-5.png"]) {
        const preview = fs.readFileSync(path.join(root, "static", name));
        const localized = fs.readFileSync(path.join(root, "static", "zh", name));
        for (const png of [preview, localized]) {
            assert.equal(png.toString("hex", 0, 8), "89504e470d0a1a0a", name);
        }
        assert.ok(!preview.equals(localized), name);
    }
});

test("both homepages use platform-specific window controls and share identical screenshots", () => {
    for (const url of [siteRoot, siteRoot + "en/"]) {
        const {html} = documents.get(url);
        const base = "static/" + (url === siteRoot ? "zh/" : "");
        const screenshots = tags(html, "img").filter((image) => "data-screenshot" in image)
            .map((image) => ({...image, name: image["data-screenshot"]}));
        assert.ok(screenshots.every(image => image.src === siteRoot + base + image.name && image.loading === "lazy"));
        assert.equal(new Set(screenshots.map(({name}) => name)).size, 11);
        assert.doesNotMatch(html, /theme-gallery|data-theme=|home-img\.png/);
        const scripts = Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), (match) => match[1]);
        for (const [platform, userAgent, folder] of [
            ["Win32", "Windows", ""], ["MacIntel", "Macintosh", "macos/"], ["Linux x86_64", "Linux", "linux/"],
            ["iPhone", "iPhone", "macos/"], ["Linux armv8l", "Android", ""],
        ]) {
            const images = screenshots.map((item) => ({...item, dataset: {screenshot: item.name}, style: {}, getAttribute: (key) => item[key]}));
            const iframe = {dataset: {remoteSrc: "feature0.html"}};
            const download = {dataset: {}, querySelector: () => ({})};
            const context = {
                assetRoot: siteRoot + "static/", localPreview: false, lang: url === siteRoot ? "zh" : "en",
                document: {
                    documentElement: {dataset: {}},
                    getElementById: () => iframe,
                    querySelector: () => download,
                    querySelectorAll: (selector) => selector === "img[data-screenshot]" ? images : [],
                },
                window: {navigator: {platform, userAgent}, location: new URL(url)},
            };
            for (const script of scripts.filter((s) => s.includes("screenshotPlatform") || s.includes("function initDownload"))) {
                vm.runInNewContext(script, context);
            }
            assert.equal(iframe.src, "feature0.html?platform=" + (folder.slice(0, -1) || "windows") + "&lang=" + context.lang);
            const variants = new Set(folder ? fs.readdirSync(path.join(root, base, folder)).filter(file => file.endsWith(".png")) : []);
            if (folder) assert.ok(variants.has("feature1-1.png"));
            assert.ok(!variants.has("feature2-4.png"));
            for (const {src, name, width, height, alt} of images) {
                assert.ok(alt);
                const variant = variants.delete(name);
                assert.equal(src, siteRoot + base + (variant ? folder : "") + name);
                const png = fs.readFileSync(path.join(root, src.slice(siteRoot.length)));
                if (variant) assert.ok(!png.equals(fs.readFileSync(path.join(root, base, name))), src);
                assert.equal(png.readUInt32BE(16), Number(width), src);
                assert.equal(png.readUInt32BE(20), Number(height), src);
            }
            assert.deepEqual([...variants], [], "unreferenced screenshots in " + base + folder);
        }
    }
});

function downloadScript(html) {
    return Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g), (match) => match[1])
        .filter((source) => source.includes("initDownload")).join("\n");
}

test("both homepages offer the matching installer before screenshots load", async () => {
    for (const url of [siteRoot, siteRoot + "en/"]) {
        const {html} = documents.get(url);
        const card = tags(html, "a").find((link) => "data-home-download" in link);
        const dataset = Object.fromEntries(Object.entries(card).filter(([key]) => key.startsWith("data-"))
            .map(([key, value]) => [key.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase()), value]));
        const script = downloadScript(html);
        for (const [platform, userAgent, os, suffix] of [
            ["Win32", "Windows", "Windows", "-win.exe"],
            ["Win32", "Windows ARM64", "Windows", "-win-arm64.exe"],
            ["MacIntel", "Macintosh", "macOS", "download.html#download"],
            ["MacIntel", "Macintosh x86_64", "macOS", "-mac.dmg"],
            ["MacIntel", "Macintosh arm64", "macOS", "-mac-arm64.dmg"],
            ["Linux x86_64", "Linux", "Linux", "-linux.AppImage"],
            ["Linux aarch64", "Linux", "Linux", "-linux-arm64.AppImage"],
            ["iPhone", "iPhone", "iOS", "id1583226508"],
            ["Linux armv8l", "Android", "Android", ".apk"],
        ]) {
            const icon = {}, label = {};
            const button = {href: card.href, dataset, querySelector: (s) => s === "[data-home-download-icon]" ? icon : label};
            await vm.runInNewContext(script, {
                assetRoot: siteRoot + "static/", lang: url === siteRoot ? "zh" : "en",
                document: {querySelector: () => button, documentElement: {dataset: {}}},
                window: {navigator: {platform, userAgent}},
            });
            assert.ok(button.href.endsWith(suffix), button.href);
            assert.equal(icon.src, siteRoot + "static/logo-" + os.toLowerCase() + ".svg");
            assert.equal(label.textContent, (url === siteRoot ? "适用于 " : "Available for ") + os);
        }
    }
});

test("download pages highlight one matching package for each platform", async () => {
    for (const name of ["download.html", "en/download.html"]) {
        const html = fs.readFileSync(path.join(output, name), "utf8");
        const script = downloadScript(html);
        for (const [platform, userAgent, suffixes] of [
            ["Win32", "Windows", ["-win.exe", "9p7hpmxp73k4"]],
            ["Win32", "Windows ARM64", ["-win-arm64.exe", "9p7hpmxp73k4"]],
            ["MacIntel", "Macintosh", ["-mac-arm64.dmg", "-mac.dmg"]],
            ["MacIntel", "Macintosh x86_64", ["-mac.dmg"]],
            ["MacIntel", "Macintosh arm64", ["-mac-arm64.dmg"]],
            ["Linux aarch64", "Linux", ["-linux-arm64.AppImage"]],
            ["iPhone", "iPhone", ["id1583226508"]],
            ["Linux armv8l", "Android", [".apk"]],
        ]) {
            const buttons = tags(html, "a").filter((a) => a["data-os"]).map((a) => ({
                href: a.href,
                dataset: {os: a["data-os"], architecture: a["data-architecture"]},
                style: {},
                classList: {toggle(key, value) { this[key] = value; }},
            }));
            vm.runInNewContext(script, {
                document: {
                    querySelector: () => null,
                    querySelectorAll: (selector) => selector === "#download a" ? buttons : [],
                },
                window: {navigator: {platform, userAgent}, location: new URL(name, siteRoot)},
            });
            await new Promise((resolve) => setImmediate(resolve));
            const visible = buttons.filter((button) => button.style.display === "inline-block");
            assert.equal(visible.length, suffixes.length, userAgent);
            visible.forEach((button, index) => {
                assert.ok(button.href.endsWith(suffixes[index]), button.href);
                assert.equal(button.classList["download__button--outline"], index > 0);
            });
        }
    }
});

test("pricing distinguishes storage options and preserves regional billing and checkout", () => {
    for (const prefix of ["", "en/"]) {
        const {html} = documents.get(siteRoot + prefix + "pricing.html");
        const domain = prefix ? "https://liuyun.io" : "https://ld246.com";
        const buttons = tags(html, "a").filter(a => a.class?.includes("pricing__button"));
        assert.deepEqual(buttons.map(a => a.href), [
            "download.html", domain + "/one-time-pay/siyuan", domain + "/subscribe/siyuan",
        ]);
        const cards = html.match(/<article\b[^>]*pricing__card[^>]*>[\s\S]*?<\/article>/g);
        assert.equal(cards.length, 3);
        assert.match(cards[1], /S3/);
        assert.match(cards[1], /WebDAV/);
        const limitation = cards[1].indexOf(prefix ? "Nutstore" : "不支持坚果云");
        assert.ok(limitation >= 0 && limitation < cards[1].indexOf("pricing__button"));
        assert.match(cards[2], /8 GB/);
        assert.match(cards[2], prefix ? /Lifetime/ : /每年/);
        for (const feature of prefix ? ["Sync perception", "Attachment hosting", "Cloud Inbox"] : ["同步感知", "资源文件图床", "云端收集箱"]) {
            assert.ok(cards[2].includes(feature));
            assert.ok(!cards[1].includes(feature));
        }
        const questions = tags(html, "details");
        assert.deepEqual(questions.map(q => "open" in q), questions.map((_, i) => i === 0));
        assert.match(html, /<summary>[^<]*S3[^<]*WebDAV/);
        const summaries = Array.from(html.matchAll(/<summary>(.*?)<\/summary>/g), match => match[1]);
        for (const feature of prefix ? ["Sync perception", "Cloud Inbox"] : ["同步感知", "云端收集箱"]) {
            assert.ok(summaries.some(title => title.includes(feature)), feature);
        }
        if (prefix) {
            assert.doesNotMatch(summaries.join(" "), /renew/i);
        } else {
            assert.ok(summaries.some(title => title.includes("续订")));
        }
    }
});
