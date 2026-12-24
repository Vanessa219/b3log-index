import {CanvasTexture} from "three";
import {finish, steel, v} from "./geometry.js";

// 导视、柜台小屏与价签共用图集。稳定的站点编号与实际行号分开。
const labels = [
    [0, "07", "Central", "MAGLEV    /    EASTBOUND", "#ffb041"],
    [1, "01", "Skywalk", "TRANSFER    /    GATES A–D", "#69edda"],
    [2, "03", "Botanics", "URBAN FARM    /    LEVEL 3", "#dcff99"],
    [3, "+", "Charge", "INDUCTION   /   45 W", "#9be7ff"],
    [5, "Orbit", "COFFEE    ROASTERS", "#301f1d", "#ffe4ad"],
    [7, "09", "Outlook", "PANORAMA    /   80 M", "#fecc84"],
    [8, "A7", "Meridian", "SOLAR   EXPRESS    /    04", "#ffc45a"],
    [9, "06", "Departures", "AIR TAXI    /    BOARDING", "#97efff"],
    [10, "B2", "Fertigation", "FLOW    1.8 L/M      /      pH 6.1", "#82ffae"],
    [11, "A1", "Growing", "LIGHT    6400 K     /     22 °C", "#e2ff99"],
    [12, "A7", "East Yard", "MERIDIAN   /   TRACK   02", "#ffb448"],
    [13, "R2", "Skywalk", "GUIDE   /   STATION   07", "#82ffea"],
    [14, "B4", "Baggage", "MERIDIAN   /   EXPRESS", "#ffbb52"],
    [15, "V8", "Verdant", "FARM   /   INSPECTION", "#baff93"],
    [16, "02", "Exit", "STREET    /    LIFTS   A–B", "#89f5c6"],
    [17, "04", "Arcade", "MARKET    /    CENTRAL", "#ffcf8a"],
    [18, "L", "Lifts", "PLAZA    /    STREET    /    −30 M", "#8ad9ff"],
];
const rows = new Map(labels.map(([id], row) => [id, row]));
const produce = [
    ["GALA", 4.8],
    ["BOSC", 4.2],
    ["ORANGE", 3.6],
    ["PLUM", 5.4],
    ["KIWI", 4.6],
    ["PEACH", 5.2],
    ["LIME", 3.4],
    ["LEMON", 3.9],
];
const bakery = [
    ["CACAO", 4],
    ["TARTE", 5.5],
    ["BRIOCHE", 3.5],
    ["CROISSANT", 3],
    ["MATCHA", 4.5],
    ["BERRY", 5],
];
// 在导视图集的空余高度内排两行价签，连同导览图保持在 4096 像素以内。
const tagHeight = 56;
function tickets(g) {
    for (const [row, items] of [produce, bakery].entries()) {
        for (const [i, [name, price]] of items.entries()) {
            g.save();
            g.translate(112 * i, tagHeight * row);
            const background = row ? "#faf0da" : "#142c29";
            const ink = row ? "#462d1a" : "#ffffed";
            line(g, 0, 0, 112, tagHeight, background);
            g.textAlign = "center";
            label(g, name, 56, 20, 14, ink, "Arial", "bold");
            label(g, price.toFixed(2), 56, 45, 21, ink, "Georgia", "bold");
            g.restore();
        }
    }
    g.translate(0, tagHeight * 2);
}
export function ticket(b, x, y, z, i, baked = false) {
    const width = baked ? 0.113 : 0.156;
    const u = (112 * i + 2) / 896;
    const t = 1 - (header + tagHeight * (baked ? 2 : 1) - 2) / atlasHeight;
    const p = (s, h) => v(x, y + h * width * 0.236, z + s * width * 0.5);
    b.casing(x + 0.006, y, z, 0.011, width * 0.534, width + 0.009, 0.004, 0x353a36);
    b.quad(
        p(-1, -1),
        p(1, -1),
        p(1, 1),
        p(-1, 1),
        0xffffff,
        finish.ticket,
        u,
        t,
        u + 108 / 896,
        t + (tagHeight - 4) / atlasHeight
    );
}
const header = labels.length * 196,
    mapHeight = 832,
    atlasHeight = header + 2 * tagHeight + mapHeight;

// 导向牌与桥头导览图放在同一画布上。线路和刻度按屏幕的物理比例绘制。
function directory(g) {
    const white = "#f0fcff",
        mint = "#6fffd4",
        gold = "#ffbe66";
    line(g, 0, 0, 896, mapHeight, "#081926");
    g.textAlign = "left";
    line(g, 40, 42, 13, 92, mint);
    label(g, "Skywalk", 85, 110, 69, white, "Arial", "bold");
    label(g, "+30 m", 613, 114, 68, mint, "Arial", "bold");
    line(g, 42, 163, 812, 3, "#63969c");
    // 半透明楼层轮廓与步行道的转折方向相同。
    g.save();
    g.translate(0, 30);
    for (let j = 0; j < 9; j++)
        for (let k = 0; k < 7; k++) {
            const x = 30 + 92 * j,
                y = 163 + 76 * k;
            if ((j + 2 * k) % 5 === 0) continue;
            line(
                g,
                x,
                y,
                71 - ((j * 23 + k * 11) % 21),
                58 - ((j * 11 + k * 13) % 29),
                (j + k) % 3 ? "#102b3a" : "#143645"
            );
        }
    g.restore();
    g.lineJoin = "round";
    for (const [color, points] of [
        [
            "#51c1ff",
            [
                [45, 636],
                [299, 636],
                [401, 534],
                [853, 534],
            ],
        ],
        [
            gold,
            [
                [659, 203],
                [499, 363],
                [471, 363],
                [302, 532],
                [42, 532],
            ],
        ],
        [
            mint,
            [
                [132, 721],
                [132, 462],
                [285, 309],
                [285, 206],
            ],
        ],
    ]) {
        g.beginPath();
        g.moveTo(...points[0]);
        for (const p of points.slice(1)) g.lineTo(...p);
        g.strokeStyle = color;
        g.lineWidth = color === mint ? 15 : 7;
        g.stroke();
    }
    for (const [name, x, y] of [
        ["Central", 132, 636],
        ["Skywalk", 132, 462],
        ["Botanics", 285, 309],
        ["Outlook", 285, 216],
    ]) {
        g.beginPath();
        g.arc(x, y, 17, 0, Math.PI * 2);
        g.fillStyle = "#061829";
        g.fill();
        g.lineWidth = 8;
        g.strokeStyle = white;
        g.stroke();
        line(g, x + 28, y - 37, 210, 64, "#091d2b");
        label(g, name, x + 46, y + 15, 40, name === "Skywalk" ? mint : white, "Arial", "bold");
    }
    label(g, "YOU ARE HERE", 184, 517, 24, mint, "Arial", "bold");
    line(g, 43, 741, 810, 2, "#567c88");
    label(g, "A7    MERIDIAN", 48, 795, 29, "#58ceff", "Arial", "bold");
    label(g, "06    AIR TAXI", 616, 795, 29, gold, "Arial", "bold");
}
function label(g, word, left, baseline, size, color, font = "Arial", weight = "normal") {
    g.fillStyle = color;
    g.font = weight + " " + size + "px " + font + ", sans-serif";
    g.fillText(word, left, baseline);
}
function line(g, x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
}
export function signs(maxSize) {
    const c = document.createElement("canvas");
    c.width = 896;
    c.height = Math.min(atlasHeight, maxSize);
    const g = c.getContext("2d");
    g.scale(1, c.height / atlasHeight);
    const white = "#eaf6fc";
    for (const [id, number, name, detail, accent] of labels) {
        if (id === 5) {
            line(g, 0, 0, 896, 196, detail);
            g.textAlign = "center";
            g.lineWidth = 7;
            g.strokeStyle = accent;
            for (const angle of [0.426, 2.086]) {
                g.beginPath();
                g.ellipse(246, 99, 67, 32, -angle, 0, 2 * Math.PI);
                g.stroke();
            }
            g.beginPath();
            g.ellipse(246, 99, 17, 26, 0.421, 0, 2 * Math.PI);
            g.fillStyle = accent;
            g.fill();
            label(g, number, 518, 123, 120, accent, "Georgia", "italic");
            label(g, name, 520, 165, 22, accent);
        } else {
            line(g, 0, 0, 896, 196, "#09121b");
            g.textAlign = "center";
            line(g, 21, 23, 144, 149, accent);
            label(g, number, 93, 130, 88, "#12171b", "Arial", "bold");
            g.textAlign = "left";
            label(g, name, 201, 108, 84, white, "Arial", "bold");
            label(g, detail, 206, 155, 25, accent);
            line(g, 721, 28, 2, 140, "#567183");
            line(g, 801, 51, 12, 99, white);
            g.lineWidth = 12;
            g.strokeStyle = white;
            g.beginPath();
            g.moveTo(760, 93);
            g.lineTo(807, 46);
            g.lineTo(854, 93);
            g.stroke();
        }
        g.translate(0, 196);
    }
    tickets(g);
    directory(g);
    const texture = new CanvasTexture(c);
    texture.anisotropy = 10;
    return texture;
}

// 倒计时与开关门完全使用同一时钟。只有显示的文字变动才上传新像素。
export function departures() {
    const c = document.createElement("canvas");
    c.width = 768;
    c.height = 234;
    const g = c.getContext("2d"),
        map = new CanvasTexture(c);
    map.anisotropy = 10;
    let last = "";
    function update(eta, open, warning) {
        const status = warning
            ? "CLOSING"
            : open > 0.05
              ? "BOARDING"
              : eta === 0
                ? "AT GATE"
                : eta < 4
                  ? "ARRIVING"
                  : eta + " s";
        if (status === last) return;
        last = status;
        const glow = warning ? "#ff7952" : eta === 0 ? "#67ffce" : "#ffd06e";
        line(g, 0, 0, 768, 234, "#07111d");
        line(g, 18, 18, 732, 2, "#597384");
        label(g, "A7   /   MERIDIAN   EXPRESS", 24, 68, 37, "#e7f8fc", "Arial", "bold");
        label(g, "EAST", 628, 66, 30, "#87c6e4");
        line(g, 21, 93, 723, 2, "#526679");
        label(g, status, 20, 174, 68, glow, "Consolas", "bold");
        label(g, "PLATFORM   07", 518, 159, 27, "#e6ebf0");
        line(g, 28, 204, 704, 3, "#546879");
        for (let j = 0; j < 9; j++) {
            g.fillStyle = j === 0 ? glow : "#83bad1";
            g.beginPath();
            g.arc(30 + 87 * j, 205, j === 0 ? 12 : 6, 0, Math.PI * 2);
            g.fill();
        }
        map.needsUpdate = true;
    }
    return {map, update};
}

export function sign(b, index, x, y, z, width, side = 0, reverse = false) {
    const h = width * 0.109;
    const p = (i, j) => v(x + (side ? 0 : (i * width * (reverse ? -1 : 1)) / 2), y + j * h, z + (side * i * width) / 2);
    plaque(b, index, p);
}

function plaque(b, index, p) {
    const u = 1 - ((rows.get(index) + 1) * 196) / atlasHeight;
    b.quad(
        p(-1, -1),
        p(1, -1),
        p(1, 1),
        p(-1, 1),
        0xffffff,
        finish.sign,
        0.003,
        u + 0.002,
        0.997,
        u + 196 / atlasHeight - 0.002
    );
}

export function wayfinding(b, glass, x, z) {
    const point = (dx, y, d = 0) => v(x + 0.82 * dx + 0.572 * d, y, z - 0.572 * dx + 0.82 * d);
    const panel = (block, w, h, d, color, type, end = 1) => {
        const p = (i, j) => point(w * i, 1.679 + j * h, d);
        block.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), color, type, 0.002, 0.001, 0.998, end - 0.001);
    };
    const dark = 0x1c3444;
    b.slab(x, 0, z, 0.417, 0.13, 0.411, 0.118, dark, finish.metal);
    b.rod(point(0, 0.098), point(0, 1.432), 0.081, dark, finish.metal, 0.061);
    panel(b, 0.569, 0.544, -0.044, dark, finish.metal);
    panel(b, 0.538, 0.5, 0, 0xffffff, finish.directory, mapHeight / atlasHeight);
    panel(glass, 0.593, 0.589, 0.023, 0x8bced3, finish.glass);
    // 背向种植区的一面按返程顺序显示商街、车站和街面电梯。
    for (const [i, index] of [17, 0, 16].entries()) {
        const y = 1.983 - i * 0.303;
        plaque(b, index, (a, j) => point(-a * 0.508, y + j * 0.111, -0.058));
        b.rod(point(-0.49, y - 0.146, -0.051), point(0.49, y - 0.146, -0.051), 0.005, steel, finish.metal);
    }
    for (const k of [-1, 1]) {
        b.rod(point(0.55 * k, 1.143), point(0.55 * k, 2.211), 0.022, dark, finish.metal);
        b.rod(point(-0.57, 1.679 + k * 0.521), point(0.57, 1.679 + k * 0.521), 0.031, dark, finish.metal);
        b.rod(point(0.555 * k, 1.84, 0.019), point(0.555 * k, 2.196, 0.019), 0.009, 0x74ffdc, finish.lamp);
    }
}
