import {CanvasTexture} from "three";
import {finish, v} from "./geometry.js";

// 同一张印刷图集供弧形瓶标、烘焙袋、价签与菜单使用。商品轮廓由各自的网格提供。
const drinks = [
    ["Yuzu", "CITRUS", "#f5ca3c", "#213939"],
    ["Root", "CARROT", "#f77631", "#47211e"],
    ["Ruby", "GUAVA", "#f76e7c", "#540f30"],
    ["Moss", "GREENS", "#b1c554", "#123423"],
    ["Berry", "ACAI", "#a084da", "#391a48"],
    ["Mist", "PEAR", "#d8edc6", "#255747"],
    ["Oat", "VANILLA", "#e7bd96", "#543221"],
    ["Dew", "BOTANICAL", "#78d4ca", "#043940"],
];
const origins = [
    ["YIRGA", "JASMINE   /   PEACH", "#ebd8ad", "#7f411c"],
    ["TARRAZU", "COCOA   /   PLUM", "#6c2b24", "#ffe5be"],
    ["NARINO", "FIG   /   CHERRY", "#e29c57", "#311c14"],
    ["KIVU", "BERRY   /   HONEY", "#345353", "#e3ebcf"],
    ["JAVA", "CLOVE   /   MALT", "#233444", "#e8b87f"],
    ["CIELO", "ORANGE   /   TEA", "#ebbcaa", "#581c37"],
];
const prices = [
    ["MELON", "7.50"], ["KABOCHA", "4.60"], ["AUBERGINE", "6.20"], ["CAPSICUM", "3.90"],
    ["CITRUS", "4.90"], ["ENVY", "5.50"], ["PITAYA", "4.20"], ["MUSCAT", "9.20"],
    ["CARROTS", "2.30"], ["CABBAGE", "3.50"], ["ASPARAGUS", "6.80"], ["BUTTERHEAD", "4.40"],
    ["VERDE", "5.90"], ["PRESSED", "4.60"], ["ORGANIC", "3.50"], ["TONIC", "3.90"],
    ["LILIUM", "8.60"], ["RANUNCULUS", "9.40"], ["SALVIA", "6.30"], ["SOL", "7.20"],
    ["CHERRY", "4.20"], ["BASIL", "4.80"], ["CHIVES", "3.50"], ["TOMATO", "4.30"],
];
const size = 1536;
const ink = "#102d2a", paper = "#fff9df";
const products = {};
function slot(key, x, y, w, h) {
    products[key] = [x, y, w, h];
}
drinks.forEach((d, i) => slot("juice" + i, i * 192, 0, 192, 224));
origins.forEach((d, i) => slot("bean" + i, i * 256, 224, 256, 256));
prices.forEach((d, i) => slot("tag" + i, (i % 8) * 192, 480 + 82 * Math.floor(i / 8), 192, 82));
slot("cold", 0, 728, 940, 132);
slot("flower", 940, 728, 596, 132);
slot("menu", 0, 864, 532, 662);
slot("orbit", 540, 864, 980, 155);
slot("origin", 540, 1024, 460, 280);

export function stockLabels() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d");
    function box(x, y, w, h, color) {
        g.fillStyle = color;
        g.fillRect(x, y, w, h);
    }
    function text(str, x, y, font, color, align = "center") {
        g.fillStyle = color;
        g.font = font;
        g.textAlign = align;
        g.fillText(str, x, y);
    }
    function region(key, bg, draw) {
        const [x, y, w, h] = products[key];
        g.save();
        g.translate(x, y);
        g.beginPath();
        g.rect(0, 0, w, h);
        g.clip();
        box(0, 0, w, h, bg);
        draw();
        g.restore();
    }
    function orbit(x, y, color) {
        g.lineWidth = 3;
        g.strokeStyle = color;
        for (let i = 0; i < 3; i++) {
            g.beginPath();
            g.ellipse(x, y, 45, 17, (i * Math.PI) / 3, 0, 2 * Math.PI);
            g.stroke();
        }
    }
    drinks.forEach(([name, flavor, tone, dark], i) => region("juice" + i, i > 3 ? dark : paper, () => {
        const label = i > 3 ? paper : dark;
        box(0, 0, 192, 9, tone);
        box(0, 211, 192, 13, tone);
        g.fillStyle = tone;
        g.beginPath();
        g.arc(100, 104, 52, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = label;
        g.beginPath();
        g.ellipse(116, 51, 6, 17, 1.04, 0, 2 * Math.PI);
        g.fill();
        text("V E R D E", 96, 37, "bold 15px Arial", label);
        text(name, 96, 122, "italic 46px Georgia", dark);
        text(flavor, 96, 178, "bold 16px Arial", label);
        text("330 ml", 96, 200, "13px Arial", label);
    }));
    origins.forEach(([name, note, bg, color], i) => region("bean" + i, bg, () => {
        text("O  R  B  I  T", 128, 36, "bold 20px Arial", color);
        orbit(128, 96, color);
        text(name, 128, 178, "bold 34px Georgia", color);
        box(28, 193, 200, 1, color);
        text(note, 128, 221, "14px Arial", color);
    }));
    prices.forEach(([name, amount], i) => region("tag" + i, ink, () => {
        box(0, 0, 6, 82, i > 15 ? "#ffbf86" : "#d2ea85");
        text(name, 17, 29, "bold 17px Arial", paper, "left");
        text(amount, 173, 69, "bold 38px Georgia", paper, "right");
        text("V", 23, 65, "italic 20px Georgia", "#b7d798");
    }));
    region("cold", ink, () => {
        text("V E R D E", 45, 84, "46px Georgia", paper, "left");
        text("COLD   PRESSED", 565, 79, "bold 39px Arial", "#c2ebcb");
        text("4 °C", 838, 81, "bold 42px Arial", "#95ffef");
    });
    region("flower", ink, () => {
        text("V E R D E", 305, 89, "55px Georgia", paper);
    });
    region("menu", "#ffdfab", () => {
        const coffee = "#462414";
        text("Orbit", 169, 104, "italic 84px Georgia", coffee);
        text("ROASTERS", 459, 95, "bold 22px Arial", coffee, "right");
        box(53, 139, 426, 4, coffee);
        const list = [["Espresso", "4.00"], ["Americano", "4.50"], ["Cortado", "5.00"], ["Flat white", "5.50"],
            ["Latte", "5.50"], ["Mocha", "6.00"], ["Citrus cold brew", "7.00"], ["Drip of the day", "6.50"]];
        list.forEach(([name, amount], i) => {
            text(name, 54, 195 + i * 55, "31px Georgia", coffee, "left");
            text(amount, 476, 195 + i * 55, "bold 27px Arial", coffee, "right");
        });
        box(53, 611, 426, 2, coffee);
    });
    region("orbit", "#291d19", () => {
        orbit(130, 77, "#fed491");
        text("O R B I T     /     S E R I E S   0 5", 574, 96, "bold 40px Arial", "#ffe6be");
    });
    region("origin", "#eee4c3", () => {
        text("ROASTED   TODAY", 230, 66, "bold 28px Arial", "#342217");
        text("Single Origin", 230, 155, "italic 54px Georgia", "#874430");
        text("250 g     /     No. 07", 230, 226, "29px Arial", "#342217");
    });
    const map = new CanvasTexture(canvas);
    map.anisotropy = 8;
    return map;
}

// 圆瓶的纸标绕瓶身包裹，侧面观察时字距随圆弧收缩，纸边也能挡住瓶身。
export function wrap(b, key, x, y, z, radius, h, turn = 0, arc = 2.54) {
    const [u, w, du, dw] = products[key];
    let index = b.xyz.length / 3;
    for (let i = 0; i <= 14; i++, index += 2) {
        const angle = turn + (i / 14 - 0.5) * arc;
        const n = v(-Math.cos(angle), 0, Math.sin(angle));
        const p = v(x, y, z).addScaledVector(n, radius);
        const s = (u + 3 + ((du - 6) * i) / 14) / size;
        b.point(p, n, 0xffffff, finish.print, s, 1 - (w + dw - 3) / size);
        b.point(p.clone().add(v(0, h, 0)), n, 0xffffff, finish.print, s, 1 - (w + 3) / size);
        if (i < 14) b.faces.push(index, index + 2, index + 1, index + 2, index + 3, index + 1);
    }
}

export function print(b, key, x, y, z, width, height) {
    const [u, t, w, h] = products[key];
    const p = (a, k) => v(x, y + height * k, z + width * a);
    b.quad(p(-0.5, -0.5), p(0.5, -0.5), p(0.5, 0.5), p(-0.5, 0.5), 0xffffff, finish.print,
        (u + 3) / size, 1 - (t + h - 3) / size, (u + w - 3) / size, 1 - (t + 3) / size);
}
