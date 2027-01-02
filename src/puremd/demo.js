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
    const outline = find("#outline");
    const outlineToggle = find("#outline-toggle");
    const headings = find("#headings");
    const filter = find("#filter");
    const tabs = find("#tabs");
    let copy;
    const folders = [
        {name: "essays", entries: [0, 1, 2], open: true},
        {name: "guides", entries: [3, 4, 5], open: true}
    ];
    const folderFor = index => folders.find(folder => folder.entries.includes(index));

    const session = {open: folders.map(folder => folder.entries[0]), index: 0};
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
        const lines = document.createDocumentFragment();
        headings.replaceChildren();
        file.text.split("\n").forEach((raw, index) => {
            if (index) lines.append("\n");
            const line = document.createElement("span");
            line.textContent = raw;
            lines.append(line);
            if (!raw.trim()) return;
            const marker = raw.match(/^(#{1,2} |> |- \[ \] )/)?.[0] || "";
            const text = raw.slice(marker.length);
            const tag = {"# ": "h3", "## ": "h4", "> ": "blockquote"}[marker] || "p";
            const row = document.createElement(tag);
            if (marker.startsWith("- [")) {
                row.className = "task";
                const input = document.createElement("input");
                input.type = "checkbox";
                input.disabled = true;
                input.setAttribute("aria-label", text);
                row.append(input);
            }
            text.split("**").forEach((part, i) => {
                if (i % 2 === 0) row.append(part);
                else {
                    const bold = document.createElement("strong");
                    bold.textContent = part;
                    row.append(bold);
                }
            });
            if (marker.startsWith("#")) {
                const level = marker.trim();
                row.dataset.mark = level;
                const link = button(row.textContent, () => {
                    headings.querySelector("[aria-current]")?.removeAttribute("aria-current");
                    link.setAttribute("aria-current", "location");
                    if (!page.hidden) revealHeading(page, row);
                    if (!source.hidden) revealHeading(source, line);
                    (page.hidden ? source : page).focus({preventScroll: true});
                });
                link.dataset.level = level.length;
                headings.append(link);
            }
            rows.append(row);
        });
        phoneSource.textContent = file.text;
        source.replaceChildren(lines);
        mirror.replaceChildren(rows.cloneNode(true));
        page.replaceChildren(rows);
        page.querySelectorAll("[data-mark], strong").forEach(node => node.tabIndex = -1);
        find("#count").textContent = file.text.length.toLocaleString(document.documentElement.lang) + " " + copy.characters;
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
        if (!list.childElementCount) list.textContent = copy.noMatches;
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
            const header = button(copy[folder.name], () => {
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
                close.title = copy.close + " " + name;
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
        const label = show ? copy.closeSearch : copy.findFile;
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
        const bounds = tabs.getBoundingClientRect();
        const tab = active.getBoundingClientRect();
        if (tab.left < bounds.left) tabs.scrollLeft += tab.left - bounds.left;
        else if (tab.right > bounds.right) tabs.scrollLeft += tab.right - bounds.right;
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
            find("#doc-path").textContent = copy[folder.name] + " › " + file.name;
            renderNote();
            phoneSource.scrollTop = source.scrollTop = page.scrollTop = mirror.scrollTop = 0;
        }
        if (focusDocument) (page.hidden ? source : page).focus({preventScroll: true});
        tabFrame ??= requestAnimationFrame(revealTab);
    }
    find("#phone-next").onclick = find("#next-file").onclick = () => openFile((session.index + 1) % session.docs.length);

    function revealHeading(pane, target) {
        pane.scrollTop += target.getBoundingClientRect().top - pane.getBoundingClientRect().top - 16;
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
            target.animate([{backgroundColor: "var(--accent-soft)"}, {backgroundColor: "transparent"}], 800);
        }
    }

    outlineToggle.setAttribute("aria-expanded", "false");
    outlineToggle.onclick = () => {
        outline.hidden = !outline.hidden;
        outlineToggle.setAttribute("aria-expanded", !outline.hidden);
        if (compact.matches) showFiles(false);
        if (!outline.hidden) (headings.querySelector("[aria-current]") || headings.firstElementChild)?.focus({preventScroll: true});
    };
    headings.onkeydown = event => {
        if (event.key === "Escape") {
            (page.hidden ? source : page).focus({preventScroll: true});
        } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            const next = event.key === "ArrowDown" ? event.target.nextElementSibling : event.target.previousElementSibling;
            next?.focus();
        }
    };

    const toggleSelector = "#editor [aria-controls]:not(#sidebar-toggle, #search-files, #outline-toggle)";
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
        if (id === "samples") {
            const width = find(".desktop").clientWidth;
            const start = document.documentElement.dir === "rtl" ?
                width - toggle.offsetLeft - toggle.offsetWidth : toggle.offsetLeft;
            find("#samples").style.insetInlineStart = Math.min(start, width - 198) + "px";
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
        if (!(event.ctrlKey || event.metaKey) || event.shiftKey) return;
        if (event.altKey) {
            if (event.code === "Digit2" && !event.target.closest(".mobile")) {
                event.preventDefault();
                outlineToggle.click();
            }
            return;
        }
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
        if (!outline.hidden) outlineToggle.click();
        openFile(0);
        setMode("ir");
        mirror.hidden = false;
        phoneSource.hidden = true;
        page.scrollTop = mirror.scrollTop = 0;
        editor.scrollIntoView({block: "center"});
        openPopup(find(".desktop .sync-toggle"));
    };
    document.addEventListener("languagechange", event => {
        copy = event.detail;
        closePopup();
        session.docs = copy.documents.map(text => ({name: text.split("\n", 1)[0].slice(2), text}));
        listFiles(find("#phone-files"));
        listFiles(find("#samples"));
        drawTabs();
        filter.placeholder = copy.findFile;
        if (!filter.hidden) search(false);
        else drawFolder();
        openFile(session.index);
        setMode(mode.value);
    });
})();
