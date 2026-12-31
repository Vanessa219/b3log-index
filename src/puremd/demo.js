(() => {
    "use strict";

    const find = selector => document.querySelector(selector);
    const all = selector => document.querySelectorAll(selector);
    const compact = matchMedia("(max-width: 760px)");
    const editor = find("#editor");
    const page = find("#page");
    const mirror = find("#mirror");
    const phoneSource = find("#phone-source");
    const source = find("#source");
    const mode = find("#mode");
    const files = find("#files");
    const filter = find("#filter");
    const tabs = find("#tabs");
    const en = () => document.documentElement.lang === "en";
    const t = (zh, english) => en() ? english : zh;

    const samples = [
        [
            `# 产品宣言

Markdown 的可贵之处，在于以极少的符号，赋予纯文本清晰的结构。

我们希望，使用 Markdown 也能如此简单。

## Markdown，简单如初

一份文档的寿命，往往长于一款软件。

纯文本让人读懂原稿，**标准 Markdown 让不同的软件读懂同一份文档。**

> 一字之改，应止于一字。

## 多端同步，无需云端

本地，不应止于一台设备。

文档在局域网内直接传递，留在自己选择的设备上。`,
            `# Manifesto

The beauty of Markdown is how a handful of symbols give plain text a clear structure.

We want using Markdown to feel just as simple.

## Keep Markdown simple

A document often outlives the software that created it.

Plain text lets people read the original. **Standard Markdown lets different apps read the same document.**

> Change one character, and only that character should change.

## Keep sync local

Local shouldn’t mean confined to one device.

Documents travel directly over your local network and stay on the devices you choose.`
        ],
        [
            `# 局域网同步

已保存的 Markdown 文件在设备间直接传输。

## 配对与同步

- [ ] 在两台设备上核对配对码
- [ ] 选择共享文件夹
- [ ] 核对文件清单并开启同步

授权有效时，即使外网断开，设备也能在同一局域网内同步。`,
            `# Local sync

Saved Markdown files transfer directly between devices.

## Pair and sync

- [ ] Check the pairing code on both devices
- [ ] Choose the folders to share
- [ ] Review the file list and enable sync

With a valid license, devices on the same local network can sync without internet access.`
        ],
        [
            `# 本地文件

直接打开本地 Markdown 文件或文件夹，无需导入。

## 文件格式

文件以 **UTF-8 纯文本**保存，扩展名为 .md 或 .markdown。

其他 Markdown 编辑器也可以打开这些文件。`,
            `# Local files

Open local Markdown files or folders without importing them.

## File format

Files are saved as **UTF-8 plain text** with a .md or .markdown extension.

Other Markdown editors can open the same files.`
        ],
        [
            `# 编辑模式

同一份 Markdown 文件可以用不同的视图打开。

## 即时渲染与源码

即时渲染在编辑时显示排版效果，源码视图显示原始 Markdown 文本。

## 桌面端

桌面端还支持所见即所得和分屏预览。`,
            `# Editing modes

Open the same Markdown file in different views.

## Instant rendering and source

Instant rendering displays formatting as you edit. Source view displays the original Markdown text.

## Desktop

The desktop app also supports WYSIWYG editing and split preview.`
        ]
    ];
    const folders = [
        {name: ["产品", "Product"], entries: [0, 1], open: true},
        {name: ["编辑器", "Editor"], entries: [2, 3], open: true}
    ];
    const folderFor = index => folders.find(folder => folder.entries.includes(index));

    const sessions = [0, 1].map(lang => ({
        docs: samples.map(pair => {
            const text = pair[lang];
            return {name: text.split("\n", 1)[0].slice(2), text};
        }),
        open: [0, 1], index: 0
    }));
    let session;
    let file;

    function icon(id) {
        const svg = find("#sidebar-toggle svg").cloneNode(true);
        svg.querySelector("use").setAttribute("href", "#" + id);
        return svg;
    }

    // Match the client toolbars without exposing any document mutations.
    const tools = {
        "undo-icon": ["撤销", "Undo"], "redo-icon": ["重做", "Redo"],
        headings: ["标题", "Heading"], bold: ["加粗", "Bold"], italic: ["斜体", "Italic"],
        strike: ["删除线", "Strikethrough"], "outline-icon": ["无序列表", "Bullet list"],
        "ordered-list": ["有序列表", "Numbered list"], check: ["任务列表", "Task list"],
        outdent: ["减少缩进", "Outdent"], indent: ["增加缩进", "Indent"],
        quote: ["引用", "Quote"], line: ["分隔线", "Divider"], code: ["代码块", "Code block"],
        "inline-code": ["行内代码", "Inline code"], "inline-math": ["行内公式", "Inline math"],
        "math-block": ["公式块", "Math block"], link: ["链接", "Link"], image: ["图片", "Image"],
        table: ["表格", "Table"], more: ["更多格式", "More formatting"]
    };
    function toolbar(selector, layout) {
        const bar = find(selector);
        bar.replaceChildren();
        for (const key of layout.split(" ")) {
            if (key === "|") {
                bar.append(document.createElement("i"));
                continue;
            }
            const tool = document.createElement("button");
            tool.disabled = true;
            tool.title = t(...tools[key]);
            tool.setAttribute("aria-label", tool.title);
            tool.append(icon(key.endsWith("-icon") || key === "code" ? key : "fmt-" + key));
            bar.append(tool);
        }
    }

    function button(label, action, glyph) {
        const node = document.createElement("button");
        if (glyph) node.append(icon(glyph));
        const name = document.createElement("span");
        name.textContent = label;
        node.append(name);
        node.title = label;
        node.onclick = action;
        return node;
    }

    function renderNote() {
        const rows = document.createDocumentFragment();
        file.text.split("\n").forEach((raw, index) => {
            if (!raw.trim()) return;
            const marker = raw.match(/^(#{1,6} |> |- \[[ xX]\] )/)?.[0] || "";
            const text = raw.slice(marker.length);
            const tag = {"# ": "h3", "## ": "h4", "> ": "blockquote"}[marker] || "p";
            const row = document.createElement(tag);
            row.dataset.line = index;
            if (marker.startsWith("- [")) {
                row.className = "task";
                const input = document.createElement("input");
                input.type = "checkbox";
                input.defaultChecked = marker[3] !== " ";
                input.disabled = true;
                input.setAttribute("aria-label", text);
                row.append(input);
            } else if (marker) {
                row.dataset.mark = marker;
            }
            text.split("**").forEach((part, i) => {
                if (i % 2 === 0) row.append(part);
                else {
                    const bold = document.createElement("strong");
                    bold.textContent = part;
                    row.append(bold);
                }
            });
            rows.append(row);
        });
        phoneSource.textContent = source.textContent = file.text;
        mirror.replaceChildren(rows.cloneNode(true));
        page.replaceChildren(rows);
        const count = Array.from(file.text.replace(/\s/g, "")).length;
        find("#count").textContent = count + t(" 字符", " chars");
    }

    function setMode(value) {
        mode.value = value;
        editor.dataset.mode = value;
        source.hidden = value !== "source" && value !== "split";
        page.hidden = value === "source";
    }
    mode.onchange = () => setMode(mode.value);
    find("#toggle-source").onclick = () => setMode(source.hidden ? "source" : "ir");
    find("#toggle-format").onclick = event => {
        const bar = find(".desktop .format-bar");
        bar.hidden = !bar.hidden;
        event.currentTarget.setAttribute("aria-pressed", !bar.hidden);
    };
    find("#phone-mode").onclick = () => {
        mirror.hidden = !mirror.hidden;
        phoneSource.hidden = !mirror.hidden;
    };

    // Navigation and file actions use the same document on both devices.
    function listFiles(list, indices = session.docs.keys(), summary = false) {
        list.replaceChildren();
        for (const index of indices) {
            const {name, text} = session.docs[index];
            const entry = button(name, () => openFile(index), "file");
            entry.setAttribute("aria-current", index === session.index);
            if (summary) {
                const excerpt = document.createElement("small");
                excerpt.textContent = text.split("\n")[2].replaceAll("**", "");
                entry.querySelector("span").append(excerpt);
            }
            list.append(entry);
        }
        if (!list.childElementCount) list.textContent = t("未找到文件", "No matches");
    }

    function drawFolder() {
        const documents = find("#documents");
        const query = filter.value.trim().toLowerCase();
        if (query || files.dataset.view === "summary") {
            const matches = folders.flatMap(group => group.entries)
                .filter(index => (session.docs[index].name + ".md").toLowerCase().includes(query));
            listFiles(documents, matches, true);
            return;
        }
        documents.replaceChildren();
        for (const folder of folders) {
            const group = document.createElement("div");
            const header = button(t(...folder.name), () => {
                folder.open = !folder.open;
                group.hidden = !folder.open;
                header.setAttribute("aria-expanded", folder.open);
            }, "folder");
            header.prepend(icon("down"));
            header.className = "folder";
            header.setAttribute("aria-expanded", folder.open);
            group.hidden = !folder.open;
            listFiles(group, folder.entries);
            documents.append(header, group);
        }
    }
    all("#view-menu button").forEach(option => option.onclick = () => {
        files.dataset.view = option.value;
        all("#view-menu button").forEach(item => item.setAttribute("aria-pressed", item === option));
        showFiles(true);
        drawFolder();
    });

    function drawTabs() {
        tabs.replaceChildren();
        for (const index of session.open) {
            const {name} = session.docs[index];
            const tab = document.createElement("div");
            tab.className = "tab";
            const select = button(name, () => openFile(index), "file");
            select.setAttribute("aria-current", session.index === index);
            tab.append(select);
            if (session.open.length > 1) {
                const close = button("", () => {
                    session.open.splice(session.open.indexOf(index), 1);
                    if (session.index === index) openFile(session.open.at(-1));
                    else drawTabs();
                }, "close");
                close.className = "close-tab";
                close.title = t("关闭 ", "Close ") + name;
                close.setAttribute("aria-label", close.title);
                tab.append(close);
            }
            tabs.append(tab);
        }
        const active = tabs.querySelector("[aria-current=true]").parentElement;
        tabs.scrollLeft = active.offsetLeft + active.offsetWidth - tabs.clientWidth;
    }

    function showFiles(show) {
        files.hidden = !show;
        if (!show && !filter.hidden) search(false);
        find("#sidebar-toggle").setAttribute("aria-expanded", show);
    }
    find("#sidebar-toggle").onclick = () => showFiles(files.hidden);
    compact.onchange = () => {
        showFiles(!compact.matches);
        switchView("desktop");
    };
    showFiles(!compact.matches);
    function search(show) {
        filter.hidden = !show;
        find("#folder-view").hidden = show;
        const searchButton = find("#search-files");
        const label = show ? t("关闭查找", "Close search") : t("查找文件", "Find a file");
        searchButton.setAttribute("aria-label", label);
        searchButton.title = label;
        searchButton.querySelector("use").setAttribute("href", show ? "#close" : "#search");
        if (show) {
            showFiles(true);
            filter.focus();
        } else {
            filter.value = "";
            drawFolder();
        }
    }
    find("#search-files").onclick = () => search(filter.hidden || files.hidden);
    filter.oninput = drawFolder;
    filter.onkeydown = event => {
        if (event.key === "Enter") find("#documents button[aria-current]")?.click();
    };

    function openFile(index) {
        session.index = index;
        file = session.docs[index];
        const folder = folderFor(index);
        folder.open = true;
        if (!session.open.includes(index)) session.open.push(index);
        search(false);
        drawTabs();
        listFiles(find("#phone-files"));
        listFiles(find("#samples"));
        find(".file-name").textContent = file.name;
        find("#doc-path").textContent = [find("#folder-view span").textContent, t(...folder.name), file.name + ".md"].join(" / ");
        renderNote();
        phoneSource.scrollTop = source.scrollTop = page.scrollTop = mirror.scrollTop = 0;
        if (compact.matches) showFiles(false);
    }
    find("#phone-next").onclick = find("#next-file").onclick = () => openFile((session.index + 1) % session.docs.length);

    function outline() {
        const list = find("#outline");
        list.replaceChildren();
        file.text.split("\n").forEach((line, index) => {
            const match = /^(#{1,6}) (.+)$/.exec(line);
            if (!match) return;
            const heading = button(match[2], () => {
                if (page.hidden) setMode("ir");
                const target = page.querySelector('[data-line="' + index + '"]');
                target.scrollIntoView({block: "nearest"});
                page.focus({preventScroll: true});
            });
            heading.style.paddingLeft = 12 * match[1].length + "px";
            list.append(heading);
        });
        if (!list.childElementCount) list.textContent = t("文档中还没有标题", "No headings yet");
    }

    const toggleSelector = "#editor [aria-controls]:not(#sidebar-toggle)";
    const toggles = all(toggleSelector);
    function popup(id) {
        if (id === "outline") outline();
        if (id === "samples") {
            const left = Math.min(find("#open-sample").offsetLeft, find(".desktop").clientWidth - 198);
            find("#samples").style.left = left + "px";
        }
        all("#editor .popup").forEach(panel => panel.hidden = panel.id !== id);
        toggles.forEach(toggle => toggle.setAttribute("aria-expanded", toggle.getAttribute("aria-controls") === id));
    }
    toggles.forEach(toggle => {
        const id = toggle.getAttribute("aria-controls");
        toggle.onclick = () => popup(find("#" + id).hidden ? id : null);
    });
    document.addEventListener("click", event => {
        if (!event.target.closest(toggleSelector + ", #sync .text-link")) popup(null);
        if (compact.matches && event.target.closest(".paper")) showFiles(false);
    });
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        popup(null);
        search(false);
        if (compact.matches) showFiles(false);
    });
    editor.addEventListener("keydown", event => {
        // Some browsers navigate back on Backspace outside an editable field.
        if (event.key === "Backspace" && event.target.closest(".note, pre")) {
            event.preventDefault();
            return;
        }
        if (event.isComposing || !(event.ctrlKey || event.metaKey)) return;
        const key = event.key.toLowerCase();
        if (key === "s" || key === "p") {
            event.preventDefault();
            if (key === "p" && compact.matches && editor.dataset.view === "mobile") popup("phone-files");
            else if (key === "p") search(true);
            else find("#save").click();
        }
    });

    find("#phone-save").onclick = find("#save").onclick = () => {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(new Blob([file.text], {type: "text/markdown;charset=utf-8"}));
        link.download = file.name + ".md";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    };
    const zoom = find("#zoom");
    zoom.hidden = !document.fullscreenEnabled;
    zoom.onclick = () => document.fullscreenElement ? document.exitFullscreen() : editor.requestFullscreen();
    document.onfullscreenchange = () => {
        zoom.setAttribute("aria-pressed", !!document.fullscreenElement);
        zoom.querySelector("use").setAttribute("href", document.fullscreenElement ? "#close" : "#expand");
    };

    function switchView(view) {
        editor.dataset.view = view;
        all("#switch-view button").forEach(b => b.setAttribute("aria-pressed", b.value === view));
    }
    all("#switch-view button").forEach(b => b.onclick = () => switchView(b.value));
    switchView("desktop");
    find("#sync .text-link").onclick = event => {
        event.preventDefault();
        editor.scrollIntoView({block: "center"});
        switchView("desktop");
        openFile(0);
        setMode("ir");
        popup("sync-panel");
        find("#next-file").focus({preventScroll: true});
    };
    document.addEventListener("languagechange", () => {
        session = sessions[Number(en())];
        toolbar(".desktop .format-bar", "headings bold italic strike | outline-icon ordered-list check outdent indent | quote line | code inline-code inline-math math-block | link image table");
        toolbar(".mobile .format-bar", "undo-icon redo-icon headings bold outline-icon check more");
        filter.placeholder = t("查找文件", "Find a file");
        openFile(session.index);
        setMode(mode.value);
    });
})();
