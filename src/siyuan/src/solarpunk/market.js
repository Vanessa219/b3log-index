import {random, tau, yieldToPage} from "../forest/math.js";
import {Block, finish, v} from "./geometry.js";
import {Store, shopCenters} from "./retail.js";
import {print} from "./packaging.js";
import {fruitStand} from "./goods.js";
import {blade, bouquets, dye} from "./bouquets.js";
import {fillTray} from "./produce.js";
import {cooler} from "./cooler.js";

const {sin, cos} = Math;
const {metal, chrome, timber, wax} = finish;
const bronze = 0xb39359, frame = 0x273936, steelGray = 0x687570;

function truss(b, root, rng) {
    let last = root;
    const count = 6 + Math.floor(6 * rng());
    for (let j = 0; j < count; j++) {
        const p = last.clone().add(v((rng() - 0.5) * 0.036, -0.029, (rng() - 0.34) * 0.037));
        b.rod(last, p, 0.003, 0x45622a, 0, 0.0024, 5);
        const angle = 2.398 * j + 13 * root.z;
        const q = p.clone().add(v(-0.039 + 0.031 * cos(angle), -0.048 - 0.019 * rng(), 0.047 * sin(angle)));
        const r = 0.021 + 0.01 * rng(), h = r * (1.036 + 0.148 * cos(angle));
        const cap = q.clone().add(v(0, h * 0.978, 0));
        b.rod(p, cap, 0.0029, 0x597327, 0, 0.0022, 5);
        b.ball(q.x, q.y, q.z, r, h, r, dye(0xb6230b, 0xffb51a, rng() * (j / count)), wax, 14);
        for (let k = 0; k < 5; k++) {
            const a = angle + k * tau / 5;
            blade(b, cap, v(r * cos(a) * 0.79, -h * 0.192, r * sin(a) * 0.79), r * 0.152, 0.004, 0x537021);
        }
        if (j % 4 === 1) blade(b, p, v(-0.056, -0.023, -0.08), 0.034, 0.026, 0x719438, 0.6, true);
        last = p;
    }
}

function herbs(b, x, y, z, rng, kind) {
    const pot = [0x905232, 0x934c2b, 0x457253, 0x455c57][Math.floor(4 * rng())];
    const height = 0.154 + rng() * 0.04;
    const wide = kind === 2 ? 0.109 : 0.124;
    b.lathe(x, z, [
        [wide * 0.71, y, pot], [wide * 0.91, y + height - 0.031, pot],
        [wide, y + height - 0.026, pot], [wide, y + height, pot],
        [wide - 0.009, y + height + 0.004, 0x73513c], [wide - 0.01, y + height - 0.013, 0x382718],
        [0, y + height - 0.013],
    ], 20);
    const soil = y + height - 0.018;
    const hue = dye(0x20502d, 0x89a742, rng() * 0.69);
    if (kind === 2) {
        const level = 0.191 + rng() * 0.083;
        for (let i = 0; i < 59; i++) {
            const a = rng() * tau, r = 0.085 * Math.sqrt(rng());
            const p = v(x + r * cos(a), soil, z + r * sin(a));
            const reach = v(1.148 * r * cos(a), level + 0.117 * rng() - 2 * r * rng(), 1.099 * r * sin(a));
            blade(b, p, reach, 0.006 + 0.005 * rng(), 0.061, dye(hue, 0xbad652, rng() * 0.332), a);
        }
        return;
    }
    const basil = kind === 1;
    const rise = 0.191 + rng() * 0.141;
    for (let i = 0; i < 10; i++) {
        const a = 2.4 * i + rng() * 0.491;
        const p = v(x + 0.061 * cos(a), soil, z + 0.061 * sin(a));
        const dir = v(0.128 * cos(a), rise * (0.481 + rng() * 0.58), 0.107 * sin(a));
        b.rod(p, p.clone().add(dir), 0.0033, hue, 0, 0.0019, 5);
        for (let j = 0; j < 6; j++) {
            const t = j / 6;
            const q = p.clone().addScaledVector(dir, t);
            const angle = a + j * 2.4 + 0.744 * rng();
            const length = 0.13 - t * 0.032;
            const edge = v(length * cos(angle), 0.129 * rng() - 0.084, length * sin(angle));
            const tone = dye(hue, 0xabbf45, rng() * 0.462);
            blade(b, q, edge, basil ? 0.042 : 0.023, 0.037, tone, rng() * 1.81 - 0.943, basil);
            if (!basil) for (const turn of [-1, 1]) {
                const along = angle + turn * 0.787;
                blade(b, q.clone().addScaledVector(edge, 0.309), v(0.072 * cos(along), -0.025, 0.082 * sin(along)),
                    0.017, 0.039, tone, turn * 0.525);
            }
        }
    }
}

function trail(b, x, y, z, length, rng) {
    let last = v(x, y + 0.225, z);
    for (let i = 0; i < 12; i++) {
        const t = i / 11;
        const q = v(x - (0.235 + 0.089 * t), y + 0.194 - length * t, z + sin(t * 8.1) * 0.037);
        b.rod(last, q, 0.0028, 0x668430, 0, 0.002, 5);
        for (const side of [-1, 1]) {
            const r = (0.7 + 0.391 * rng()) * (1 - t * 0.364);
            blade(b, q, v(-0.056, -0.067 * r, side * 0.073 * r), 0.028 * r, 0.026, 0x638831, side * 0.673, true);
        }
        last = q;
    }
}

// 搁板由后墙轨槽和两侧斜撑承重。托盘随层高逐层向后退，灯带藏在上层前沿。
async function rack(b, center, signal) {
    const layers = [];
    const low = center - 2.648, high = center + 1.202;
    const mid = (low + high) / 2, width = high - low;
    const levels = [0.903, 1.339, 1.776, 2.311, 3.056];
    const rng = random(1871);
    b.box(5.761, 1.715, center, 0.294, 3.438, 5.481, 0x213836, metal);
    for (let j = 0; j < 43; j++) {
        b.box(5.59, 1.994, low + 0.062 + j * 0.089, 0.053, 2.934, 0.051, j % 4 ? 0x365044 : 0x485846, metal);
    }
    b.casing(5.071, 0.411, mid, 1.093, 0.819, width, 0.025, frame);
    for (let i = 0; i <= 4; i++) {
        const c = low + width * i / 4;
        b.box(5.498, 1.956, c, 0.068, 2.438, 0.036, 0x485552, metal);
        for (let j = 0; j < 13; j++)
            b.box(5.461, 0.927 + j * 0.166, c, 0.009, 0.053, 0.013, 0x132121);
    }
    for (let row = 0; row < levels.length; row++) {
        const y = levels[row];
        const x = 4.531 + 0.116 * Math.min(3, row);
        const edge = x - 0.05;
        b.casing((x + 5.556) / 2, y - 0.062, mid, 5.556 - x + 0.051, 0.066, width, 0.009, frame);
        b.box(edge + 0.016, y - 0.058, mid, 0.042, 0.077, width, bronze, chrome);
        b.box(edge - 0.008, y - 0.056, mid, 0.018, 0.052, width, 0x273432, metal);
        for (const end of [-1, 1]) {
            const c = mid + (width / 2 + 0.005) * end;
            b.box((edge + 5.532) / 2, y - 0.083, c, 5.532 - edge, 0.053, 0.041, steelGray, metal);
            b.rod(v(5.477, y - 0.3, c), v(x + 0.109, y - 0.107, c), 0.016, 0x7f9188, chrome);
        }
        if (row) b.strip(x + 0.005, y - 0.122, low, high, row === 3 ? 0xffe8d6 : row === 4 ? 0xf4ffd4 : 0xffedce, 0.958);
        if (row === 4) break;
        await yieldToPage();
        if (signal.aborted) return;
        const goods = b.section();
        layers.push(goods);
        for (let col = 0; col < 4; col++) {
            const id = row * 4 + col;
            const c = low + (col + 0.5) * width / 4;
            const wood = col % 2 ? 0x956134 : 0xb77c43;
            b.box(x + 0.25, y - 0.014, c, 0.528, 0.028, 0.941, 0x374432);
            for (const s of [-1, 1]) {
                const lateral = c + s * 0.467;
                b.casing(x + 0.267, y + 0.047, lateral, 0.57, 0.146, 0.018, 0.005, wood, timber);
                b.box(x - 0.012, y + 0.007, lateral - 0.012 * s, 0.03, 0.084, 0.039, 0x3e4f3e, metal);
                b.rod(v(x - 0.016, y + 0.012, lateral - s * 0.039), v(x - 0.03, y + 0.012, lateral - s * 0.039),
                    0.006, bronze, chrome, 0.006, 7);
            }
            b.casing(x - 0.013, y + 0.009, c, 0.023, 0.076, 0.905, 0.004, wood, timber);
            b.box(x + 0.533, y + 0.048, c, 0.019, 0.141, 0.912, 0x434635);
            b.casing(edge - 0.018, y - 0.042, c, 0.039, 0.107, 0.241, 0.009, 0x445652);
            print(b, "tag" + (row < 3 ? id : 20 + col), edge - 0.039, y - 0.042, c, 0.226, 0.094);
            if (row < 3) fillTray(goods, x, y, c, id);
            else {
                for (let i = 0; i < 3; i++) herbs(goods, x + 0.161 + rng() * 0.168, y, c + (i - 1) * 0.311, rng, col);
                if (col === 1) {
                    trail(goods, x + 0.174, y, c - 0.272, 0.456, rng);
                    trail(goods, x + 0.207, y, c - 0.391, 0.582, rng);
                }
                if (col !== 0 && col !== 3) continue;
                for (const d of col ? [-0.291, 0.22] : [-0.32, 0.168, 0.294]) {
                    const p = v(x + 0.25, y + 0.362, c + d);
                    const tip = v(x - 0.092, y + 0.108, c + d);
                    goods.rod(p, tip, 0.0046, 0x4f7928, 0, 0.0034, 5);
                    truss(goods, tip, rng);
                }
            }
        }
    }
    return layers;
}

export async function market(place, signal) {
    const center = shopCenters[2];
    const b = new Store(center), glass = new Block();
    const layers = await rack(b, center, signal);
    if (signal.aborted) return;
    const fridge = b.section();
    cooler(fridge, glass, center);
    b.box(3.722, 2.889, center, 0.204, 0.086, 5.397, frame, metal);
    b.strip(3.737, 2.829, center - 2.604, center + 0.969, 0xffedc9, 3.263);
    b.strip(3.664, 2.827, center + 1.09, center + 2.614, 0xffeddc, 2.914);
    place(b);
    place(glass, false, true);
    for (const layer of [fridge, ...layers]) {
        await yieldToPage();
        if (signal.aborted) return;
        place(layer);
    }
    for (const display of [fruitStand, bouquets]) {
        await yieldToPage();
        if (signal.aborted) return;
        const stock = b.section();
        display(stock, center);
        place(stock);
    }
}
