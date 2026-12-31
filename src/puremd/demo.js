(() => {
    "use strict";

    const find = selector => document.querySelector(selector);
    const all = selector => document.querySelectorAll(selector);
    const compact = matchMedia("(max-width: 760px)");
    const editor = find("#editor");
    const page = find("#page");
    const mirror = find("#mirror");
    const source = find("#source");
    const mode = find("#mode");
    const files = find("#files");
    const filter = find("#filter");
    const tabs = find("#tabs");
    const receipt = find("#receipt");
    const en = () => document.documentElement.lang === "en";
    const t = (zh, english) => en() ? english : zh;

    const samples = [
        [
            "# 春日茶山行\n\n趁着清明前的好天气，去云南的茶山走一走。\n\n## 出发前的准备\n\n- [x] 订好山脚的民宿\n- [ ] 给相机充好电\n- [ ] 带上手账和一支钢笔\n\n> 早些出发，赶在晨雾散去之前。",
            "# Spring in the tea hills\n\nA trip to see the first tea leaves of spring.\n\n## Before we go\n\n- [x] Book the guesthouse\n- [x] Pack the camera and spare batteries\n- [ ] Bring a notebook and a fountain pen\n\n> Leave early, before the mist lifts."
        ],
        [
            "# 徒步路线\n\n从村口的古树出发，沿石阶上山。\n\n## 沿途停留\n\n- [x] 在溪边接水\n- [ ] 到观景台看日出\n- [ ] 顺着茶垄去老茶坊\n\n> 雨后的青石路很滑，记得慢一点。",
            "# Walking route\n\nTake the stone steps by the old tree at the village gate.\n\n## Stops along the way\n\n- [x] Fill up by the stream\n- [ ] Catch sunrise from the lookout\n- [ ] Follow the tea rows to the old teahouse"
        ],
        [
            "# 山间随笔\n\n昨夜落了一场小雨，早起推开木窗，屋檐还在滴水。\n\n## 晨雾\n\n山那边有人说话，没见到人。过了一会儿，雾里慢慢露出一把蓝伞。\n\n> 这段路，明年春天再来走一遍。",
            "# Field notes\n\nRain tapped on the roof all night. Water was still dripping from the eaves when I opened the shutters.\n\n## Morning mist\n\nI could hear voices on the hillside. A blue umbrella slowly appeared in the mist.\n\n> Walk this path again next spring."
        ],
        [
            "# 一杯春茶\n\n午后，借了窗边一张小木桌。\n\n## 泡茶笔记\n\n第一泡有一点青草的香气。第二泡放凉了些，反倒更甜。\n\n- [ ] 给家里捎一小包新茶",
            "# A cup of tea\n\nI borrowed the little table by the window.\n\n## Tasting notes\n\nThe first cup smelled of grass. The second was cooler and sweeter.\n\n- [ ] Bring some tea home"
        ]
    ];
    function createFile(original) {
        return {name: original.split("\n")[0].slice(2), original, text: original, undo: [], redo: []};
    }

    // Each language gets its own temporary documents and undo history.
    const sessions = [0, 1].map(lang => ({
        docs: samples.map(pair => createFile(pair[lang])),
        open: [0, 1], index: 0
    }));
    let session;
    let file;
    let typing;
    let feedbackTimer;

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

    function updateStatus() {
        find("#undo").disabled = !file.undo.length;
        find("#redo").disabled = !file.redo.length;
        const count = Array.from(file.text.replace(/\s/g, "")).length;
        find("#count").textContent = count + t(" 字符", " chars");
    }

    function feedback(from, line) {
        clearTimeout(feedbackTimer);
        const target = from === mirror ? page : mirror;
        const block = target.querySelector('[data-line="' + line + '"]');
        receipt.hidden = true;
        if (block && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
            block.animate([{backgroundColor: "var(--soft)"}, {backgroundColor: "transparent"}], 850);
        }
        const state = find("#save-state");
        state.textContent = t("正在同步…", "Syncing…");
        editor.classList.add("syncing");
        feedbackTimer = setTimeout(() => {
            editor.classList.remove("syncing");
            state.textContent = from === mirror ? t("已从手机接收", "From phone") : t("已同步到手机", "Synced to phone");
            receipt.textContent = from === mirror ? t("已同步到电脑", "Sent to desktop") : t("已从电脑接收", "From desktop");
            receipt.hidden = false;
            feedbackTimer = setTimeout(() => receipt.hidden = true, 1700);
        }, 360);
    }

    function render(from, line, focusTarget) {
        if (from !== source) source.value = file.text;
        for (const target of [page, mirror]) {
            if (target !== from) renderNote(target, target === focusTarget ? line : undefined);
        }
        updateStatus();
        feedback(focusTarget || from, line);
    }

    function commit(text, from, line, field, focusTarget) {
        if (text === file.text) return;
        const now = performance.now();
        if (!field || typing?.field !== field || now - typing.time > 750) {
            file.undo.push(file.text);
            if (file.undo.length > 60) file.undo.shift();
        }
        typing = field ? {field, time: now} : null;
        file.redo.length = 0;
        file.text = text;
        render(from, line, focusTarget);
    }

    function restore(stack, opposite) {
        if (!stack.length) return;
        typing = null;
        opposite.push(file.text);
        file.text = stack.pop();
        render();
    }
    find("#undo").onclick = () => restore(file.undo, file.redo);
    find("#redo").onclick = () => restore(file.redo, file.undo);

    // Only create known DOM elements. Pasted HTML and unrecognised Markdown stay plain text.
    function inline(span, text) {
        const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|==[^=]+==)/g);
        span.replaceChildren();
        tokens.forEach((token, index) => {
            if (index % 2 === 0) {
                span.append(token);
                return;
            }
            const tag = token[0] === "*" ? "strong" : token[0] === "=" ? "mark" : "code";
            const length = tag === "code" ? 1 : 2;
            const part = document.createElement(tag);
            part.textContent = token.slice(length, -length);
            span.append(part);
        });
    }

    function focusLine(target, index, end = false) {
        const field = target.querySelector('[data-line="' + index + '"] .line');
        if (!field) return;
        field.focus({preventScroll: true});
        const range = document.createRange();
        range.selectNodeContents(field);
        range.collapse(!end);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        field.scrollIntoView({block: "nearest", behavior: "instant"});
    }

    function block(target, raw, index) {
        const marker = raw.match(/^(#{1,6} |> |- \[[ xX]\] |- )/)?.[0] || "";
        const task = marker.startsWith("- [");
        const tag = marker.startsWith("#") ? marker === "# " ? "h3" : "h4" : marker === "> " ? "blockquote" : "p";
        const row = document.createElement(tag);
        row.dataset.line = index;
        if (task) {
            row.className = "task";
            const input = document.createElement("input");
            input.type = "checkbox";
            input.checked = marker[3] !== " ";
            input.setAttribute("aria-label", raw.slice(marker.length) || t("待办", "Task"));
            input.onchange = () => {
                const lines = file.text.split("\n");
                lines[index] = (input.checked ? "- [x] " : "- [ ] ") + lines[index].slice(marker.length);
                commit(lines.join("\n"), target, index);
            };
            row.append(input);
        }
        const field = document.createElement("span");
        field.className = "line";
        field.contentEditable = "plaintext-only";
        field.setAttribute("role", "textbox");
        field.setAttribute("aria-label", t("编辑第 " + (index + 1) + " 行", "Edit line " + (index + 1)));
        if (marker === "- ") row.className = "bullet";
        if (marker && !task) row.dataset.mark = marker;
        const text = raw.slice(marker.length);
        inline(field, text);
        row.append(field);

        field.onfocus = () => {
            if (field.childElementCount) field.textContent = text;
        };
        field.oninput = () => {
            const lines = file.text.split("\n");
            lines[index] = lines[index].slice(0, marker.length) + field.textContent;
            commit(lines.join("\n"), target, index, field);
        };
        field.onblur = () => {
            const latest = file.text.split("\n")[index];
            if (latest !== undefined) row.replaceWith(block(target, latest, index));
        };
        // Split at the caret, including a subsequent checkbox when continuing a task list.
        function insert(value) {
            const lines = file.text.split("\n");
            const range = window.getSelection().getRangeAt(0);
            const start = range.startOffset;
            const end = range.endOffset;
            const prefix = lines[index].slice(0, marker.length);
            const before = field.textContent.slice(0, start);
            const after = field.textContent.slice(end);
            lines[index] = prefix + before + value + after;
            const last = index + value.split("\n").length - 1;
            commit(lines.join("\n"), null, last, null, target);
            focusLine(target, last, !after);
        }
        field.onpaste = event => {
            const value = event.clipboardData.getData("text/plain").replace(/\r\n?/g, "\n");
            if (value.includes("\n")) {
                event.preventDefault();
                insert(value);
            }
        };
        field.onkeydown = event => {
            if (event.isComposing) return;
            if (event.key === "Enter") {
                event.preventDefault();
                insert("\n" + (task ? "- [ ] " : marker === "- " ? "- " : ""));
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp" ||
                (event.key === "Backspace" && !field.textContent)) {
                const back = event.key !== "ArrowDown";
                const other = back ? row.previousElementSibling : row.nextElementSibling;
                if (!other) return;
                if (event.key === "Backspace") {
                    event.preventDefault();
                    const lines = file.text.split("\n");
                    lines.splice(index, 1);
                    commit(lines.join("\n"), null, index - 1);
                }
                focusLine(target, other.dataset.line, back);
            }
        };
        return row;
    }

    function renderNote(target, activeLine) {
        const rows = document.createDocumentFragment();
        const lines = file.text.split("\n");
        lines.forEach((raw, index) => {
            if (raw.trim() || !index || index === activeLine || (!lines[index - 1].trim() && activeLine !== index - 1) || index === lines.length - 1) {
                rows.append(block(target, raw, index));
            }
        });
        target.replaceChildren(rows);
    }

    source.oninput = () => commit(source.value, source, source.value.slice(0, source.selectionStart).split("\n").length - 1, source);
    function setMode(value) {
        mode.value = value;
        editor.dataset.mode = value;
        source.hidden = value !== "source" && value !== "split";
        page.hidden = value === "source";
    }
    mode.onchange = () => setMode(mode.value);
    find("#edit").onclick = () => setMode(source.hidden ? "source" : "ir");

    // Navigation and file actions use the same document on both devices.
    function listFiles(list, query = "") {
        list.replaceChildren();
        session.docs.forEach(({name}, index) => {
            if (!(name + ".md").toLowerCase().includes(query.trim().toLowerCase())) return;
            const entry = button(name, () => openFile(index), "file");
            entry.setAttribute("aria-current", index === session.index);
            list.append(entry);
        });
        if (!list.childElementCount) list.textContent = t("未找到文稿", "No matches");
    }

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

    function expandFolder(open) {
        find("#documents").hidden = !open;
        find(".folder").setAttribute("aria-expanded", open);
    }
    find(".folder").onclick = () => expandFolder(find("#documents").hidden);
    function showFiles(show) {
        files.hidden = !show;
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
        if (show) {
            showFiles(true);
            expandFolder(true);
            filter.focus();
        } else {
            filter.value = "";
            listFiles(find("#documents"));
        }
    }
    find("#search-files").onclick = () => search(filter.hidden || files.hidden);
    filter.oninput = () => listFiles(find("#documents"), filter.value);
    filter.onkeydown = event => {
        if (event.key === "Enter") find("#documents button")?.click();
    };

    function openFile(index) {
        typing = null;
        clearTimeout(feedbackTimer);
        editor.classList.remove("syncing");
        receipt.hidden = true;
        session.index = index;
        file = session.docs[index];
        if (!session.open.includes(index)) session.open.push(index);
        search(false);
        drawTabs();
        listFiles(find("#phone-files"));
        find(".file-name").textContent = file.name;
        find("#save-state").textContent = t("示例文稿", "Sample file");
        source.value = file.text;
        renderNote(page);
        renderNote(mirror);
        updateStatus();
        source.scrollTop = page.scrollTop = mirror.scrollTop = 0;
        if (compact.matches) showFiles(false);
    }
    find("#new-file").onclick = () => {
        const number = session.docs.length - samples.length + 1;
        session.docs.push(createFile("# " + t("未命名 ", "Untitled ") + number + "\n\n"));
        openFile(session.docs.length - 1);
        expandFolder(true);
        if (source.hidden) focusLine(page, 2);
        else {
            source.focus();
            source.setSelectionRange(file.text.length, file.text.length);
        }
    };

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
                focusLine(page, index, true);
            });
            heading.style.paddingLeft = 12 * match[1].length + "px";
            list.append(heading);
        });
        if (!list.childElementCount) list.textContent = t("文稿中还没有标题", "No headings yet");
    }

    const toggles = all(".app-tools [aria-controls], .mobile-bar [aria-controls]");
    function popup(id) {
        if (id === "outline") outline();
        all("#editor .popup").forEach(panel => panel.hidden = panel.id !== id);
        toggles.forEach(toggle => toggle.setAttribute("aria-expanded", toggle.getAttribute("aria-controls") === id));
    }
    toggles.forEach(toggle => {
        const id = toggle.getAttribute("aria-controls");
        toggle.onclick = () => popup(find("#" + id).hidden ? id : null);
    });
    document.addEventListener("click", event => {
        if (!event.target.closest(".app-tools [aria-controls], .mobile-bar [aria-controls], #sync .text-link")) popup(null);
        if (compact.matches && event.target.closest(".paper")) showFiles(false);
    });
    document.addEventListener("keydown", event => {
        if (event.key !== "Escape") return;
        popup(null);
        search(false);
        if (compact.matches) showFiles(false);
    });
    editor.addEventListener("keydown", event => {
        if (event.isComposing || !(event.ctrlKey || event.metaKey)) return;
        const key = event.key.toLowerCase();
        if (key === "z" || key === "y") {
            event.preventDefault();
            const note = event.target.closest(".note");
            const index = event.target.closest("[data-line]")?.dataset.line;
            find(event.shiftKey || key === "y" ? "#redo" : "#undo").click();
            if (note && !event.target.isConnected) {
                const fallback = note.lastElementChild.dataset.line;
                focusLine(note, note.querySelector('[data-line="' + index + '"]') ? index : fallback, true);
            }
        }
        if (key === "s" || key === "p") {
            event.preventDefault();
            if (key === "p") search(true);
            else find("#save").click();
        }
    });

    find("#add-task").onclick = () => {
        const items = [t("带上雨伞", "Pack an umbrella"), t("装好水壶", "Fill the water bottle"), t("下载离线地图", "Download offline maps")];
        const lines = file.text.split("\n");
        const item = items.find(value => !file.text.includes(value)) || t("新待办", "New task");
        const line = "- [ ] " + item;
        const lastTask = lines.findLastIndex(raw => /^- \[[ xX]\] /.test(raw));
        const index = lastTask === -1 ? lines.length : lastTask + 1;
        lines.splice(index, 0, line);
        commit(lines.join("\n"), null, index);
        if (compact.matches && !document.fullscreenElement) switchView("mobile");
        for (const note of [page, mirror]) {
            const row = note.querySelector('[data-line="' + index + '"]');
            if (row && note.clientHeight) {
                note.scrollTop += row.getBoundingClientRect().top - note.getBoundingClientRect().top - note.clientHeight / 2;
            }
        }
    };
    find("#reset").onclick = () => {
        commit(file.original);
        setMode("ir");
        openFile(session.index);
    };
    find("#save").onclick = () => {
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
        find("#add-task").focus({preventScroll: true});
    };
    document.addEventListener("languagechange", () => {
        session = sessions[Number(en())];
        filter.placeholder = t("查找文稿", "Find a file");
        openFile(session.index);
        setMode(mode.value);
    });
})();
