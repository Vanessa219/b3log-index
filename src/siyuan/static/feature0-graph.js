// The demo uses SiYuan's desktop graph with the same block types and theme colors.
// Assemble the data from the book club notes only. No workspace or API access is needed.
// The feature section shows the same working graph at a larger scale.
const graphOnly = params.get("view") === "graph";
if (graphOnly) {
    byId("showcase").hidden = true;
    const panel = byId("graphPanel");
    panel.classList.add("graph-only");
    document.body.append(panel);
    byId("expandGraph").hidden = true;
    const note = byId("graphNote");
    note.append(byId("editorScroll"));
    note.querySelector("button").onclick = () => note.close();
    note.addEventListener("click", event => {
        if (event.target === note) note.close();
    });
    showPage("outline");
}

function graphData() {
    const nodes = [];
    const links = [];
    for (const page of pages) {
        nodes.push({id: page, type: "NodeDocument", title: titles[page], label: graphOnly ? titles[page] : ""});
        getDocument(page).sections.forEach(([heading, html], index) => {
            const parent = page + ":" + index;
            nodes.push({id: parent, type: "NodeHeading", title: heading});
            links.push({from: page, to: parent, ref: false});
            const block = document.createElement("div");
            block.innerHTML = html;
            const parts = block.children.length ? Array.from(block.children) : [block];
            parts.forEach((part, n) => {
                const id = parent + ":" + n;
                const type = {UL: "NodeList", TABLE: "NodeTable"}[part.tagName] || "NodeParagraph";
                nodes.push({id, type: part.classList.contains("decision") ? "NodeBlockquote" : type,
                    title: part.textContent.trim()});
                links.push({from: parent, to: id, ref: false});
                part.querySelectorAll("li").forEach((li, item) => {
                    const key = id + ":" + item;
                    nodes.push({id: key, type: "NodeListItem", title: li.textContent.trim()});
                    links.push({from: id, to: key, ref: false});
                });
                const refs = part.matches("[data-page]") ? [part] : part.querySelectorAll("[data-page]");
                for (const ref of refs) links.push({from: id, to: ref.dataset.page, ref: true});
            });
        });
    }
    const counts = new Map();
    for (const {to, ref} of links) if (ref) counts.set(to, (counts.get(to) || 0) + 1);
    for (const node of nodes) node.defs = counts.get(node.id) || 0;
    return {nodes, links};
}

// Settled coordinates from SiYuan's layout worker for the sidebar and the full graph.
// After editing the notes, an unknown layout runs normally. In each view, once settled,
// copy [layoutKey(graphData().nodes, graphData().links, previewGraph.options), Array.from(previewGraph.positions, Math.round)].
const layouts = {
    2638792353: [
        -1571, 134, -1438, -385, -1285, -826, -1552, 545, -1355, 933, -1619, -265, -1499, -662, -1253, -32, -874, 353, -869, -311,
        -164, 617, 118, 37, 498, -408, -338, 1112, -508, 1478, -607, -98, -883, -607, 203, 1167, -174, 1034, 660, 1321,
        -48, -264, 488, -298, 989, -555, -542, 146, -800, 578, -382, -885, -593, -1287, -126, -856, 308, -851, -439, -655,
        -109, -523, -655, -589, -1095, -562, -304, -1119, -304, -1504, 331, -91, 676, 357, 508, 83, 1094, 24, 438, 708,
        -324, -253, -844, -40, -1264, 189, -291, 672, 258, 948, -600, 1167, -663, -824, -884, -1159, 102, -687, 517, -895,
        588, -737, 689, 969, 1020, 1155, 1267, 925, 462, 1406, 38, 1594, 487, 567, 100, 424, -18, 234, 790, -551,
        648, -1149, 121, -1043, 510, -1560, 1346, -533, 1430, 90, 1291, 486, 1215, -144, 1493, 495, 1004, 58, 728, -34,
        312, 225, 792, -1035, 388, -1366, 1060, -827, 1495, -352, 1632, 92, 515, -1199, 75, -1366, 1221, -1127, 958, -1389,
        878, -364, 1254, -419, 248, -371, 76, 879, -509, 575, -408, -17, -1014, 657, 671, 739, 905, 249, 253, 447,
        -614, 822, -387, 390, -176, 22, -268, 1335, 145, 1519, -1030, 423, -1097, -24, -1035, 1048, -688, 970, -1352, 645,
    ],
    801390674: [
        -687, 118, -655, -132, -635, -330, -686, 334, -584, 506, -752, -51, -732, -227, -495, 264, -403, 479, -255, 210,
        15, 328, 220, 88, 426, -81, 12, 572, -114, 716, -56, 58, -145, -201, 188, 488, -13, 446, 377, 592,
        123, -125, 303, -304, 498, -364, -160, 6, -351, 93, -57, -395, -176, -578, -1, -269, 205, -411, -60, -41,
        -117, -529, -345, -576, -506, -479, -209, -697, -61, -758, 107, -390, 227, -190, 50, -446, 293, -470, 33, -107,
        43, 209, -255, 295, -482, 385, -64, 486, 179, 572, -271, 564, -154, -112, -233, -369, 344, 115, 361, -96,
        558, 87, 410, 462, 557, 484, 634, 357, 313, 650, 170, 741, 320, 392, 177, 317, 146, 395, 401, -318,
        373, -570, 119, -594, 277, -715, 62, -314, -270, -296, -385, -157, -411, -429, -289, -116, -471, -240, 474, -27,
        313, 189, 274, -562, 108, -685, 692, -98, 771, 17, 739, 173, 546, -235, 335, -234, 682, -316, 588, -480,
        623, 107, 583, -132, 394, 248, -143, 115, -378, -47, -343, -337, -545, 34, 176, 170, 368, -8, 121, 54,
        -251, 384, -82, 168, -39, -106, -196, 608, -35, 700, -454, 177, -579, -15, -408, 379, -199, 444, -608, 266,
    ],
};

function layoutKey(nodes, links, options) {
    // Translated labels and the viewport do not affect the force simulation.
    const shape = JSON.stringify([nodes.map(({id, type}) => [id, type]), links, options]);
    let hash = 0;
    for (let i = 0; i < shape.length; i++) hash = (Math.imul(hash, 31) + shape.charCodeAt(i)) >>> 0;
    return hash;
}

function mountGraph(container) {
    const dark = matchMedia(graphOnly ? "all" : "(prefers-color-scheme: dark)");
    const colors = () => ({
        background: dark.matches ? "#dadada" : "#222",
        document: dark.matches ? "#e8eaed" : "#202124",
        heading: dark.matches ? "hsl(254,80%,74.8%)" : "#8250df",
        paragraph: "#076f7e", blockquote: "#8d48e3", table: "#37a2ff", list: "#ff0087", listItem: "#f65b00",
        line: dark.matches ? "rgba(255,255,255,.55)" : "rgba(0,0,0,.6)",
        highlightPoint: dark.matches ? "#f2c14e" : "#c98a00",
        referenceLine: "#d23f31", highlightLine: "#d23f31",
    });
    // A normal wheel gesture over the embedded preview should keep scrolling the homepage.
    container.addEventListener("wheel", event => {
        if (!container.matches(":focus") && !event.ctrlKey) event.stopImmediatePropagation();
    }, {passive: true});
    const graph = new SiYuanGraph.GraphEngine(container, {
        onPointerDown: () => container.focus({preventScroll: true}),
        onNodeClick({node}) {
            const [id, index] = node.id.split(":");
            showPage(id);
            if (graphOnly) byId("graphNote").showModal();
            if (index !== undefined) scrollSection(index);
            previewGraph.selectNode(node.id);
        },
    });
    const options = {
        lineOpacity: .55, centerStrength: .02, collideStrength: .08, arrow: true,
        ...(graphOnly
            ? {nodeSize: 14, linkWidth: 3, collideRadius: 130, linkDistance: 102}
            : {nodeSize: 39, linkWidth: 5, collideRadius: 600, linkDistance: 230}),
    };
    const {nodes, links} = graphData();
    const saved = layouts[layoutKey(nodes, links, options)];
    const positions = saved?.length === nodes.length * 2 ? new Float32Array(saved) : undefined;
    const reset = () => graph.setData(nodes, links, options, colors(), {
        resetLayout: true, selectedId: currentPage, positions,
    });
    byId("graphCount").textContent = nodes.length;
    byId("refreshGraph").addEventListener("click", reset);
    dark.addEventListener("change", () => graph.updateOptions(options, colors()));
    reset();
    // The parent keeps the real screenshot visible if scripts or canvas are unavailable.
    if (graphOnly) requestAnimationFrame(() => window.parent.postMessage("siyuan-graph-ready", "*"));
    return graph;
}

function startGraph() {
    try {
        previewGraph = mountGraph(byId("graph"));
    } catch {
        showBacklinks();
    }
}

// The mobile showcase has no graph panel. Leave it unmounted until desktop layout is visible.
const mobile = matchMedia("(max-width: 680px)");
if (graphOnly || !mobile.matches) startGraph();
else mobile.addEventListener("change", startGraph, {once: true});
