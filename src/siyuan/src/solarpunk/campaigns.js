import {CanvasTexture} from "three";

// 每块屏按实际展开尺寸排字，横向橱窗、撕口票、拱门和屋顶圆盘不再共用竖版比例。
// 图集只存印刷内容。两层可以是对话双方、唱片封套和唱臂、或登机牌和翻页数字。
const sans = 'Arial,"Microsoft YaHei","PingFang SC",sans-serif';
const serif = 'Georgia,"Songti SC",SimSun,serif';
const heavy = '"Arial Black",' + sans;
const mono = 'Consolas,"Courier New","Microsoft YaHei",monospace';
const paper = "#fff8e9";
const ink = "#101825";

function artwork(g, id, layer, en) {
    const tr = (cn, latin) => en ? latin : cn;
    function line(str, x, y, px, color, limit, font = sans, align = "center", weight = 800) {
        g.fillStyle = color;
        g.textAlign = align;
        g.textBaseline = "middle";
        g.font = weight + " " + px + "px " + font;
        g.fillText(str, x, y, limit);
    }
    function box(x, y, w, h, color, r = 0) {
        g.fillStyle = color;
        g.beginPath();
        g.roundRect(x, y, w, h, r);
        g.fill();
    }
    function disk(x, y, r, color) {
        g.fillStyle = color;
        g.beginPath();
        g.arc(x, y, r, 0, 2 * Math.PI);
        g.fill();
    }
    function rule(x, y, x1, y1, width, color) {
        g.strokeStyle = color;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x1, y1);
        g.stroke();
    }
    function rotated(x, y, angle, draw) {
        g.save();
        g.translate(x, y);
        g.rotate(angle);
        draw();
        g.restore();
    }
    function shade(top, bottom, color) {
        const ramp = g.createLinearGradient(0, top, 0, bottom);
        ramp.addColorStop(0, color);
        ramp.addColorStop(1, color + "00");
        g.fillStyle = ramp;
        g.fillRect(0, Math.min(top, bottom), 1000, Math.abs(top - bottom));
    }
    // AXIOM：两句能直接读懂的现场翻译，橙色气泡从机器人的嘴边发出。
    if (id === 0) {
        if (!layer) {
            box(39, 108, 726, 238, "#fffdf9", 40);
            box(66, 327, 48, 44, "#fffdf9", [0, 0, 40, 0]);
            line(tr("こんにちは", "Bonjour !"), 79, 228, 126, ink, 639, sans, "left");
            box(0, 1308, 1000, 292, "#fc4c0b");
            line(tr("随行翻译", "Speak freely"), 51, 1402, 124, paper, 597, heavy, "left");
            line(tr("一楼体验店   免费试用", "Free demo on Level 1"), 56, 1529, 61, paper, 618, sans, "left");
            line("42", 934, 1406, 138, ink, 246, heavy, "right");
            line(tr("种语言", "languages"), 922, 1524, 49, ink, 212, sans, "right");
        } else {
            box(476, 977, 482, 228, ink, [63, 63, 63, 4]);
            line(tr("你好！", "Hello!"), 724, 1096, 136, paper, 368);
        }
    } else if (id === 9) {
        if (!layer) {
            shade(0, 616, "#09091c");
            line(tr("把城市静音", "Mute the city"), 499, 216, 158, "#f8edff", 878, sans, "center", 500);
            line("E C H O     /     A N C", 500, 371, 52, "#d0b7ff", 820, mono);
        } else {
            box(136, 1431, 728, 156, "#d0adff", 78);
            line(tr("一楼  ·  降噪试听", "Listen in silence   /   L1"), 500, 1514, 74, "#210e30", 609);
        }
    } else if (id === 1) {
        // 海洋馆的入场章与远处鲸群隔水相望，中央不压字。
        if (!layer) {
            shade(0, 244, "#003357");
            line("P E L A G I C", 937, 99, 46, "#9af2ff", 327, sans, "right", 500);
            line(tr("鲸歌夜潜", "Whale song"), 64, 103, 96, "#e8fcff", 491, serif, "left");
        } else {
            line("19:30", 949, 574, 122, "#b8fcff", 434, serif, "right", 500);
            line(tr("海洋馆夜潜   /   B2 入口", "Night dive   /   Entry B2"), 945, 665, 50, "#ffffff", 646, sans, "right");
        }
    } else if (id === 10) {
        if (!layer) {
            line(tr("极光专列", "Aurora Line"), 55, 124, 100, "#f1fffe", 613, serif, "left");
            line("A U R O R A     /     07", 56, 212, 37, "#b7edff", 579, mono, "left");
            box(0, 564, 1000, 165, "#061729");
            box(38, 593, 182, 108, "#f9c56c", 9);
            line("A7", 129, 649, 81, ink, 152, mono);
            line(tr("观测台末班", "Last ascent"), 246, 651, 59, "#ffe8c1", 326, sans, "left");
        } else line("21:40", 944, 652, 109, "#ffd89c", 350, mono, "right");
    } else if (id === 2) {
        if (!layer) {
            shade(0, 672, "#2b021b");
            line(tr("一束给你", "One for you"), 68, 188, 163, "#ffe5e8", 680, serif, "left");
            line(tr("一束给自己", "One for me"), 68, 379, 149, "#ffb9cd", 697, serif, "left", 500);
            line(tr("鲜花现包    A2 出口", "Fresh bouquets   /   A2"), 74, 532, 65, "#fff4de", 633, sans, "left");
        } else rotated(695, 1022, -0.184, () => {
            disk(0, 0, 212, "#ffeab7");
            disk(0, 0, 198, "#912040");
            disk(0, 0, 192, "#ffeab7");
            line(tr("第二束", "SECOND"), 0, -71, 73, "#79243a", 304);
            line(tr("半价", "50%"), 0, 51, 133, "#79243a", 304, serif);
        });
    } else if (id === 11) {
        if (!layer) {
            shade(0, 311, "#210409");
            line("O P E R A", 501, 93, 87, "#fff5d0", 877, serif, "center", 400);
            line(tr("红舞鞋", "Red Shoes"), 493, 1147, 200, "#ffebc1", 872, serif);
        } else {
            box(103, 1291, 794, 126, "#ffdd9c");
            line(tr("今晚加演   20:30", "Encore   20:30"), 500, 1358, 82, "#630e22", 722, serif);
        }
    } else if (id === 3) {
        if (!layer) {
            line(tr("飞 越 土 星", "RINGS OF SATURN"), 511, 95, 104, "#ffe7b8", 637, serif, "center", 600);
            line("K  E  P  L  E  R", 512, 179, 37, "#eeb372", 627, sans, "center", 500);
        } else {
            box(0, 750, 1000, 133, "#f9c574");
            line(tr("球幕厅", "DOME"), 181, 822, 54, "#442310", 238, heavy);
            disk(338, 822, 9, "#622f1a");
            line(tr("今日两人一票", "TWO FOR ONE TODAY"), 627, 824, 74, "#231324", 496, sans);
        }
    } else if (id === 12) {
        if (!layer) {
            line("S O L I S", 479, 101, 130, "#ffead5", 639, serif, "center", 400);
            line(tr("日食之夜", "NIGHT OF TOTALITY"), 487, 202, 51, "#ff9441", 480, sans);
        } else {
            line("22:00", 226, 825, 102, "#ffaf68", 324, mono);
            line(tr("穹顶剧场    C2 出口", "THE DOME   /   C2"), 661, 823, 48, "#fff3dc", 439);
        }
    } else if (id === 4) {
        // 拱门底座用展览铭牌，顶端的文字沿拱线逐字转向。
        if (!layer) {
            [..."PULSE"].forEach((letter, i) => {
                const a = (i - 2) * 0.437;
                rotated(500 + 373 * Math.sin(a), 505 - 373 * Math.cos(a), a, () =>
                    line(letter, 0, 0, 116, "#ffe8ba", 126, serif, "center", 500));
            });
            shade(1857, 1155, "#001727");
            line(tr("会发光的海", "Living light"), 500, 1382, 166, "#ffffea", 922, serif);
            line(tr("水母光影展    03 馆", "Jellies in light   /   03"), 500, 1543, 70, "#87f8ef", 827);
        } else {
            box(201, 1645, 598, 144, "#e8d49b", 72);
            line(tr("学生半价", "Students  50%"), 500, 1721, 88, "#002a30", 519, heavy);
        }
    } else if (id === 13) {
        if (!layer) {
            line("L U M A", 500, 323, 141, "#d0edff", 755, sans, "center", 300);
            line(tr("夜光蝶园", "Night wings"), 500, 1426, 192, "#fff6eb", 876, serif);
        } else {
            line(tr("双人票  7 折", "Pairs   −30%"), 504, 1629, 114, "#efadff", 818);
            line(tr("植物园夜游入口", "Botanical garden   /   03"), 504, 1752, 62, "#c6dfff", 812, serif);
        }
    } else if (id === 5 || id === 14) {
        const race = id === 5;
        if (!layer) {
            rotated(492, 314, -0.221, () => {
                line(race ? "STRIDE" : "VOLT", 0, 0, race ? 208 : 232, "#fff4d4", 908, heavy, "center", "italic 900");
            });
            // 跑道下的两条独立媒体条，字符始终跟着倾角。
            rotated(500, 1235, -0.221, () => {
                line(race ? tr("碳板竞速新款", "CARBON SERIES") : tr("纯电轿跑", "ELECTRIC GT"), 0, 0, 105,
                    race ? ink : "#95ecff", 823, sans, "center", "italic 900");
            });
        } else rotated(500, 1496, -0.221, () => {
            line(race ? tr("试穿享八折   A1", "20% OFF   /   A1") : tr("西广场   免费试驾", "TEST DRIVE   /   WEST"),
                0, 0, 100, race ? "#fff8dd" : ink, 891, heavy);
        });
    } else if (id === 6) {
        if (!layer) {
            rotated(495, 217, -0.119, () => {
                line("Crema", 8, 10, 201, "#14204c", 703, serif, "center", "italic 800");
                line("Crema", 0, 0, 216, "#fff4c9", 721, serif, "center", "italic 800");
            });
            line(tr("燕麦拿铁   买一送一", "OAT LATTE   2 FOR 1"), 501, 1153, 104, "#ffe99a", 892, heavy);
            line(tr("10 点前    B1 咖啡铺", "BEFORE 10 AM   /   B1"), 500, 1251, 59, paper, 842, mono);
        } else rotated(732, 665, 0.208, () => {
            for (let i = 0; i < 18; i++) {
                const a = Math.PI * i / 9;
                disk(115 * Math.cos(a), 115 * Math.sin(a), 30, "#ffd857");
            }
            disk(0, 0, 121, "#ffd857");
            line("2×1", 0, 9, 117, "#172565", 239, heavy);
        });
    } else if (id === 15) {
        if (!layer) {
            line("EMBER", 500, 187, 127, "#ffe8b2", 598, serif, "center", 400);
            line(tr("琥珀入夜", "Amber dusk"), 500, 906, 82, "#ffd9a4", 545, serif, "center", 500);
        } else {
            line(tr("凭当日车票领试香礼", "Your ticket, a free sample"), 500, 1147, 89, "#ffd485", 866, serif);
            line(tr("香氛首发    1F", "FRAGRANCE   /   L1"), 500, 1241, 51, paper, 858);
        }
    } else if (id === 7) {
        if (!layer) {
            box(0, 0, 1000, 278, "#ffcf45");
            line("SAIL", 48, 111, 157, ink, 575, heavy, "left", "italic 900");
            line(tr("机场快线", "AIRPORT"), 58, 219, 71, ink, 499, sans, "left");
            line("06", 795, 193, 100, ink, 176, mono);
            line("GATE", 791, 107, 42, ink, 125, mono);
            box(0, 1153, 1000, 463, "#f6eed7");
            line(tr("直飞", "DIRECT"), 702, 1482, 83, ink, 384, mono);
            for (let j = 0; j < 35; j++) box(53 + j * 24, 1552, j % 3 === 0 ? 17 : 6, 31, ink);
            line(tr("分钟", "MIN"), 686, 1317, 140, ink, 387, heavy);
        } else {
            box(55, 1228, 411, 272, ink, 19);
            line("12", 256, 1370, 293, paper, 348, mono);
            rule(55, 1361, 466, 1361, 9, "#08090a");
        }
    } else if (id === 16) {
        if (!layer) {
            line("360°", 56, 162, 193, "#ffd9f4", 695, heavy, "left");
            line(tr("云上观景台", "OBSERVATORY"), 67, 346, 100, "#6cfbff", 783, sans, "left");
            line("A P E X", 498, 1323, 144, "#f6f9ff", 874, sans, "center", 400);
        } else line(tr("北塔入口    至 24:00", "NORTH TOWER   /   24:00"), 504, 1500, 77, "#ff9ce3", 838, mono);
    } else if (id === 8) {
        if (!layer) {
            rotated(117, 1038, -Math.PI / 2, () => line(tr("春季轻织系列", "AIR  /  WEAVE"), 0, 0, 119,
                "#440589", 1118, sans, "center", 500));
            box(0, 1704, 1000, 360, "#31154d");
            line(tr("首发 7 折", "Launch  −30%"), 52, 1823, 136, "#f7eaff", 894, heavy, "left");
            line(tr("设计师店     二层中庭", "Designer store   /   L2"), 63, 1961, 66, "#d0b2fe", 888, mono, "left");
        } else {
            for (let j = 0; j < 3; ++j)
                disk(886, 1359 + j * 99, 40, ["#ff885f", "#b84fb9", "#672cfc"][j]);
        }
    } else {
        if (!layer) {
            line("TIDE", 488, 216, 302, "#e3f7fb", 901, serif, "center", 500);
            line(tr("入海听潮", "Listen deep"), 61, 483, 91, "#acd7de", 845, serif, "left");
            line(tr("深海录音    黑胶首发", "Ocean recordings on vinyl"), 61, 1614, 85, paper, 877, serif, "left");
        } else {
            line("33 ⅓   RPM", 946, 474, 58, "#d1e2ee", 383, mono, "right");
            rule(70, 1743, 930, 1743, 4, "#9dbaab");
            line(tr("B1 唱片店     免费试听", "B1 RECORDS   /   LISTEN FREE"), 61, 1867, 65, "#b8efab", 878, mono, "left");
        }
    }
}

export function campaignCopy(maxSize) {
    const canvas = document.createElement("canvas");
    const size = Math.min(512, Math.floor(maxSize / 6));
    canvas.width = canvas.height = 6 * size;
    const g = canvas.getContext("2d");
    const en = document.documentElement.lang.startsWith("en");
    const heights = [1992, 729, 2004, 883, 1857, 1705, 1307, 1616, 2047];
    for (let id = 0; id < 18; id++) {
        for (let layer = 0; layer < 2; layer++) {
            const col = (id % 3) + (id >= 9 ? 3 : 0);
            const row = Math.floor((id % 9) / 3) * 2 + layer;
            g.save();
            g.translate(size * col + 4, size * row + 4);
            g.beginPath();
            g.rect(0, 0, size - 8, size - 8);
            g.clip();
            g.scale((size - 8) / 1000, (size - 8) / heights[id % 9]);
            artwork(g, id, layer, en);
            g.restore();
        }
    }
    const map = new CanvasTexture(canvas);
    map.anisotropy = 8;
    map.premultiplyAlpha = true;
    return map;
}
