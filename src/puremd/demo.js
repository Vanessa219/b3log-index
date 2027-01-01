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
            `# 纯粹的 Markdown

Markdown 的可贵之处，在于以极少的符号，赋予纯文本清晰的结构。

我们希望，使用 Markdown 也能如此简单。

## Markdown，简单如初

一份文档的寿命，往往长于一款软件。

纯文本让人读懂原稿，**标准 Markdown 让不同的软件读懂同一份文档。**

> 一字之改，应止于一字。

## 跨设备同步，无需上云

本地，不应止于一台设备。

文档在局域网内直接传递，留在自己选择的设备上。`,
            `# Pure Markdown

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

    const session = {open: [0, 1], index: 0};
    let file;

    function icon(id) {
        const svg = find("#sidebar-toggle svg").cloneNode(true);
        svg.querySelector("use").setAttribute("href", "#" + id);
        return svg;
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
            const marker = raw.match(/^(#{1,2} |> |- \[ \] )/)?.[0] || "";
            const text = raw.slice(marker.length);
            const tag = {"# ": "h3", "## ": "h4", "> ": "blockquote"}[marker] || "p";
            const row = document.createElement(tag);
            row.dataset.line = index;
            if (marker.startsWith("- [")) {
                row.className = "task";
                const input = document.createElement("input");
                input.type = "checkbox";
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
        find("#count").textContent = file.text.length.toLocaleString(document.documentElement.lang) + t(" 字符", " characters");
    }

    function setMode(value) {
        mode.value = value;
        editor.dataset.mode = value;
        source.hidden = value !== "source" && value !== "split";
        page.hidden = value === "source";
    }
    mode.onchange = () => setMode(mode.value);
    find("#toggle-source").onclick = () => setMode(source.hidden ? "source" : "ir");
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
            entry.dataset.file = index;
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
            select.dataset.file = index;
            select.setAttribute("aria-current", session.index === index);
            tab.append(select);
            if (session.open.length > 1) {
                const close = button("", () => {
                    session.open.splice(session.open.indexOf(index), 1);
                    drawTabs();
                    openFile(session.index === index ? session.open.at(-1) : session.index);
                    tabs.querySelector("[aria-current=true]").focus({preventScroll: true});
                }, "close");
                close.className = "close-tab";
                close.title = t("关闭 ", "Close ") + name;
                close.setAttribute("aria-label", close.title);
                tab.append(close);
            }
            tabs.append(tab);
        }
    }

    function showFiles(show) {
        files.hidden = !show;
        if (!show && !filter.hidden) search(false);
        find("#sidebar-toggle").setAttribute("aria-expanded", show);
    }
    find("#sidebar-toggle").onclick = () => showFiles(files.hidden);
    compact.onchange = () => {
        closePopup();
        tabFrame ??= requestAnimationFrame(revealTab);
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
        searchButton.setAttribute("aria-expanded", show);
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
        if (event.key !== "Enter" || event.isComposing) return;
        const result = find("#documents > [data-file], #documents > div:not([hidden]) > [data-file]");
        if (result) openFile(Number(result.dataset.file));
    };

    // Measure the tab strip once after the new tab and sidebar state have settled.
    let tabFrame;
    function revealTab() {
        tabFrame = null;
        const active = tabs.querySelector("[aria-current=true]").parentElement;
        if (active.offsetLeft < tabs.scrollLeft) tabs.scrollLeft = active.offsetLeft;
        else if (active.offsetLeft + active.offsetWidth > tabs.scrollLeft + tabs.clientWidth) {
            tabs.scrollLeft = active.offsetLeft + active.offsetWidth - tabs.clientWidth;
        }
    }

    function openFile(index) {
        const folder = folderFor(index);
        const collapsed = !folder.open;
        folder.open = true;
        session.index = index;
        if (!session.open.includes(index)) {
            session.open.push(index);
            drawTabs();
        }
        const focusDocument = document.activeElement === filter || (compact.matches && files.contains(document.activeElement));
        if (!filter.hidden) search(false);
        else if (collapsed) drawFolder();
        if (compact.matches) showFiles(false);
        if (file !== session.docs[index]) {
            file = session.docs[index];
            for (const entry of all("#editor [data-file]")) {
                const current = String(Number(entry.dataset.file) === index);
                if (entry.getAttribute("aria-current") !== current) entry.setAttribute("aria-current", current);
            }
            find(".file-name").textContent = file.name;
            find("#doc-path").textContent = t(...folder.name) + " › " + file.name;
            renderNote();
            phoneSource.scrollTop = source.scrollTop = page.scrollTop = mirror.scrollTop = 0;
        }
        if (focusDocument) (page.hidden ? source : page).focus({preventScroll: true});
        tabFrame ??= requestAnimationFrame(revealTab);
    }
    find("#phone-next").onclick = find("#next-file").onclick = () => openFile((session.index + 1) % session.docs.length);

    function outline() {
        const list = find("#outline");
        list.replaceChildren();
        file.text.split("\n").forEach((line, index) => {
            const match = /^(#{1,2}) (.+)$/.exec(line);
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
    }

    const toggleSelector = "#editor [aria-controls]:not(#sidebar-toggle, #search-files)";
    const toggles = all(toggleSelector);
    let popup;
    let opener;

    function closePopup() {
        if (!popup) return;
        const restoreFocus = popup.contains(document.activeElement);
        popup.hidden = true;
        popup = null;
        opener.setAttribute("aria-expanded", false);
        if (restoreFocus) opener.focus({preventScroll: true});
    }

    function openPopup(toggle) {
        closePopup();
        const id = toggle.getAttribute("aria-controls");
        if (id === "outline") outline();
        if (id === "samples") {
            const left = Math.min(toggle.offsetLeft, find(".desktop").clientWidth - 198);
            find("#samples").style.left = left + "px";
        }
        opener = toggle;
        popup = find("#" + id);
        popup.hidden = false;
        opener.setAttribute("aria-expanded", true);
        popup.querySelector("button").focus({preventScroll: true});
    }
    toggles.forEach(toggle => {
        toggle.setAttribute("aria-expanded", false);
        toggle.onclick = () => {
            if (popup && opener === toggle) closePopup();
            else openPopup(toggle);
        };
    });
    document.addEventListener("click", event => {
        if (popup && !event.target.closest(toggleSelector + ", #sync .text-link")) closePopup();
        if (compact.matches && !files.hidden && event.target.closest(".paper")) showFiles(false);
    });
    document.addEventListener("focusin", event => {
        if (popup && !popup.contains(event.target) && !opener.contains(event.target)) closePopup();
    });
    editor.addEventListener("keydown", event => {
        if (event.isComposing) return;
        if (event.key === "Escape") {
            if (popup) closePopup();
            else if (!filter.hidden) {
                search(false);
                find(compact.matches ? "#sidebar-toggle" : "#search-files").focus();
            } else if (compact.matches && !files.hidden) {
                showFiles(false);
                find("#sidebar-toggle").focus();
            }
            return;
        }
        // Some browsers navigate back on Backspace outside an editable field.
        if (event.key === "Backspace" && event.target.closest(".note, pre")) {
            event.preventDefault();
            return;
        }
        if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
        const key = event.key.toLowerCase();
        if (key === "s" || key === "p") {
            event.preventDefault();
            if (key === "p" && event.target.closest(".mobile")) openPopup(find("#choose-file"));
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
    const fullscreenStatus = find("#fullscreen-status");
    let statusTimer;
    zoom.hidden = !document.fullscreenEnabled;
    zoom.onclick = async () => {
        clearTimeout(statusTimer);
        fullscreenStatus.hidden = true;
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else await editor.requestFullscreen();
        } catch {
            fullscreenStatus.hidden = false;
            statusTimer = setTimeout(() => fullscreenStatus.hidden = true, 3500);
        }
    };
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
        switchView("desktop");
        openFile(0);
        setMode("ir");
        mirror.hidden = false;
        phoneSource.hidden = true;
        page.scrollTop = mirror.scrollTop = 0;
        editor.scrollIntoView({block: "center"});
        openPopup(find(".desktop .sync-toggle"));
    };
    document.addEventListener("languagechange", () => {
        closePopup();
        session.docs = samples.map(pair => {
            const text = t(...pair);
            return {name: text.split("\n", 1)[0].slice(2), text};
        });
        listFiles(find("#phone-files"));
        listFiles(find("#samples"));
        drawTabs();
        if (filter.hidden) drawFolder();
        filter.placeholder = t("查找文件", "Find a file");
        openFile(session.index);
        setMode(mode.value);
    });
})();
