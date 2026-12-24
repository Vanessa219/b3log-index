import {Block, finish, v} from "./geometry.js";
import {random, tau} from "../forest/math.js";
import {furnish, partition} from "./interiors.js";
import {frond, grove} from "./trees.js";

const {metal, interior, blind, spandrel, curtainWall} = finish;
const seal = 0x19252a, alloy = 0x708087;
const {ceil, cos, hypot, max, min, sin} = Math;

// 沿拐角的圆弧和两段直墙分别分窗。窗距与端点固定，不让圆角处切掉半扇窗。
function perimeter(w, d, radius, pitch) {
    const dx = w / 2 - radius, dz = d / 2 - radius;
    const arc = max(3, ceil(radius * 1.571 / 0.647));
    const outline = [];
    for (let side = 0; side < 4; side++) {
        const x = side === 0 || side === 3 ? dx : -dx;
        const z = side < 2 ? dz : -dz;
        for (let j = 0; j < arc; j++) {
            const a = (side + j / arc) * tau / 4;
            outline.push([x + radius * cos(a), z + radius * sin(a)]);
        }
        const count = Math.round(2 * (side % 2 ? dz : dx) / pitch);
        for (let j = 0; j < count; j++) {
            const f = 1 - 2 * j / count;
            outline.push(side % 2 ? [x + Math.sign(x) * radius, z * f] : [x * f, z + Math.sign(z) * radius]);
        }
    }
    return outline;
}

// 每个楼层有独立的外圈、楼板、内圈核心筒。外墙与桌椅之间保留空间，倾斜或旋转的楼体也能使用。
export function glazedFloors(b, x, y, z, w, h, d, radius, levels, style, seed, taper = 1, lean = 0) {
    const edge = perimeter(w, d, radius, style.pitch);
    buildFloors(b, (t) => {
        const k = 1 + (taper - 1) * t;
        return edge.map(([px, pz]) => v(x + px * k + lean * t, y + h * t, z + pz * k));
    }, levels, style, seed);
}

function floorSection(path) {
    const size = path.length;
    const center = path.reduce((sum, p) => sum.add(p), v()).multiplyScalar(1 / size);
    return path.map((p, i) => {
        const prev = path[(i + size - 1) % size], next = path[(i + 1) % size];
        const axis = next.clone().sub(p).normalize().add(p.clone().sub(prev).normalize()).normalize();
        const outward = v(axis.z, 0, -axis.x);
        const core = p.clone().lerp(center, 0.681);
        const at = (rise, off = 0, slide = 0) =>
            v(p.x + outward.x * off + axis.x * slide, p.y + rise, p.z + outward.z * off + axis.z * slide);
        return {p, core, at};
    });
}

// 竖梃的黑色密封垫和阳极氧化压盖分开成型。主肋更深，投影会随弧面转向。
function mullion(b, lower, upper, color, rib) {
    const w = rib ? 0.061 : 0.029;
    const d = rib ? 0.208 : 0.083;
    const profile = [[-0.053, -w], [d - 0.014, -w], [d, -w + 0.012], [d, w - 0.012], [d - 0.014, w], [-0.053, w]];
    for (let i = 1; i < profile.length; i++) {
        const a = profile[i - 1], c = profile[i];
        b.quad(lower.at(0, ...a), lower.at(0, ...c), upper.at(0, ...c), upper.at(0, ...a),
            i === 1 || i === 5 ? (rib ? color : seal) : i === 3 ? color : 0xbfbbac, metal);
    }
    if (!rib) return;
    for (const t of [-1, 1]) {
        const u = (r) => r.at(0, -0.009, t * 0.091);
        const q = (r) => r.at(0, 0.021, t * 0.049);
        b.quad(u(lower), q(lower), q(upper), u(upper), seal, metal);
    }
}

function shade(b, a, c, top, end, level, power, tint) {
    const last = a.clone().lerp(top, level), far = c.clone().lerp(end, level);
    b.quad(last, far, end, top, tint, blind, 0.71, power, 0.98, power);
    const down = v(0, -0.036, 0);
    b.quad(last, far, far.clone().add(down), last.clone().add(down), 0x8a8377, interior, 0.76, power, 0.85, power);
}

// 窗台花槽跟随实际窗宽和弧面朝向，有伸出墙面的托臂和向下垂落的枝条。
function windowBox(b, a, c, rand) {
    const span = a.p.distanceTo(c.p);
    const along = c.p.clone().sub(a.p).normalize();
    const out = v(along.z, 0, -along.x);
    const p = (t, y, off) => a.p.clone().lerp(c.p, t).addScaledVector(out, off).add(v(0, y, 0));
    const color = rand() > 0.44 ? 0xc4bcaa : 0x50646a;
    const wall = (t, d) => [p(t, 0.13, d), p(t, 0.391, d)];
    const [A, B] = wall(0.033, 0.479), [C, D] = wall(0.967, 0.479);
    const [E, F] = wall(0.033, 0.035), [G, H] = wall(0.967, 0.035);
    b.quad(A, B, D, C, color, finish.mineral);
    b.quad(E, A, C, G, 0x3b4043, metal);
    b.quad(B, F, H, D, 0x443125, finish.soil);
    b.quad(E, F, B, A, color, metal);
    b.quad(C, D, H, G, color, metal);
    for (const t of [0.12, 0.88])
        b.rod(p(t, -0.08, 0.01), p(t, 0.17, 0.4), 0.043, alloy, metal, 0.027, 5);
    b.rod(B, D, 0.022, 0x826c51, metal, 0.022, 6);
    const kind = Math.floor(rand() * 4);
    for (let k = 0; k < 8; k++) {
        const t = 0.08 + k * 0.12;
        const height = 0.179 + 0.387 * rand();
        const root = p(t, 0.387, 0.284);
        const top = p(t + (rand() - 0.5) * 0.161, 0.39 + height, 0.283 + rand() * 0.163);
        frond(b, root, top, min(span * 0.139, 0.204), kind, rand, 12);
        if (k % 3 || rand() < 0.279) continue;
        const bend = p(t, 0.452, 0.54);
        frond(b, root, bend, 0.09, 2, rand, 6);
        frond(b, bend, p(t + 0.1, -0.167 - 0.914 * rand(), 0.597), 0.122, 2, rand, 22);
    }
}

// 外侧两层之间的旋转、收分由建筑提供。落地玻璃沿立面分扇，楼板边封闭到上一层挑檐。
export function curvedFloors(b, rim, floor, sides, style, seed) {
    const path = (t) => Array.from({length: sides}, (_, i) => rim(floor + t, i, -0.851 * t, 0));
    buildFloors(b, path, 2, style, seed);
    for (let i = 0; i < sides; i++) {
        const at = (u, rise) => rim(floor + 1, u, rise, 0);
        b.quad(at(i, -0.936), at(i + 1, -0.936), at(i + 1, 0.015), at(i, 0.015), style.trim, metal);
    }
}

function buildFloors(b, ring, levels, style, seed) {
    const glass = b.panes ??= new Block();
    const rand = random(seed), plant = random(seed + 1771);
    const {frame, trim, coating, lining} = style;
    let base = floorSection(ring(0));
    let lamp, plan, paint, shadeLevel;
    for (let j = 0; j < levels; j++) {
        const crown = floorSection(ring((j + 1) / levels));
        const h = crown[0].p.y - base[0].p.y;
        const room = h - 0.382;
        let remaining = 0;
        for (let i = 0; i < base.length; i++) {
            const next = (i + 1) % base.length;
            const a = base[i], c = base[next], top = crown[i], end = crown[next];
            const floor = a.p.y, len = a.p.distanceTo(c.p);
            const dx = (c.p.x - a.p.x) / len, dz = (c.p.z - a.p.z) / len;
            const px = (a.p.x + c.p.x) / 2, pz = (a.p.z + c.p.z) / 2;
            const near = hypot(px - 2.5, max(0, pz, -pz - 93), floor - 1.61);
            const visible = dz * (2.5 - px) + dx * pz + max(0, 93 * dx) > -3.2;
            const detailed = visible && near < 33;
            const divide = remaining < len * 0.46;
            if (divide) {
                remaining = 3.1 + rand() * 2.76;
                lamp = (rand() > 0.46 ? 0.61 + 0.39 * rand() : 0.037 + 0.072 * rand()) *
                    (rand() > style.cool ? 1 : -1);
                plan = Math.floor(rand() * 4);
                paint = rand() < 0.5 ? lining : rand() < 0.6 ? 0xab8868 : 0xb7c0b9;
                shadeLevel = rand() < 0.279 ? 0.12 + 0.709 * rand() : 1;
            }
            remaining -= len;

            // 不同层的内墙会随塔身收分。顶板与地板接到内墙，不从转角露出另一面楼皮。
            const A = a.at(0.115), B = c.at(0.115), C = end.at(-0.267), D = top.at(-0.267);
            const core = (p, d) => v(p.core.x, p.p.y + d, p.core.z);
            const P = core(a, 0.115), Q = core(c, 0.115), S = core(end, -0.267), T = core(top, -0.267);
            b.quad(P, T, S, Q, paint, interior, 0.279, lamp, 0.525, lamp);
            b.quad(A, P, Q, B, 0x927964, interior, 0.83, lamp, 0.46, lamp);
            b.quad(D, T, S, C, 0xdfdcd2, interior, 1.17, lamp, 0.707, lamp);
            if (divide && visible) partition(b, A, P, T, D, lamp, plan, detailed);
            const shift = (D.x - A.x) * dz - (D.z - A.z) * dx;
            if (detailed && len > 0.944 && room > 2.287 && A.distanceTo(P) > 2.04 && shift > -0.736) {
                const suite = rand() < 0.588 ? plan : Math.floor(rand() * 4);
                if (shadeLevel > 0.337 && rand() < 0.82) furnish(b, A, B, room, lamp, suite, rand);
            }
            if (visible && near < 43 && len > 1.09 && style.boxes && shift < 0.64 && plant() < style.boxes)
                windowBox(grove(b, a.p), a, c, plant);
            if (shadeLevel < 1 && visible) {
                shade(b, a.at(0.115, -0.173), c.at(0.115, -0.173), top.at(-0.267, -0.173),
                    end.at(-0.267, -0.173), shadeLevel + rand() * 0.054, lamp,
                    plan === 1 ? 0xb29271 : 0xddd6c2);
            }

            // 玻璃独立走透明通道，不把室内画在玻璃上。
            glass.quad(A, D, C, B, coating, curtainWall);
            b.quad(a.at(-0.012, 0.025), c.at(-0.012, 0.025), c.at(0.119, 0.025), a.at(0.119, 0.025), trim, spandrel);
            b.quad(top.at(-0.274, 0.025), end.at(-0.274, 0.025), end.at(0, 0.025), top.at(0, 0.025), trim, spandrel);
            if (!visible) continue;
            mullion(b, a, top, i % 3 === 0 ? frame : alloy, i % 3 === 0 && len > 0.97);
            // 面向步道的压顶、窗台、滴水边各有独立进深。在较宽的面上留出上悬通风窗。
            for (const [left, right, rise, size] of [[a, c, 0.104, 0.067], [top, end, -0.309, 0.06]]) {
                b.quad(left.at(rise, 0.081), right.at(rise, 0.081), right.at(rise + size, 0.081),
                    left.at(rise + size, 0.081), frame, metal);
                b.quad(left.at(rise, -0.046), right.at(rise, -0.046), right.at(rise, 0.081),
                    left.at(rise, 0.081), seal, metal);
                b.quad(left.at(rise + size, -0.046), right.at(rise + size, -0.046), right.at(rise + size, 0.081),
                    left.at(rise + size, 0.081), alloy, metal);
            }
            if (room > 2.57 && (style.transom || (divide && len > 1.21))) {
                const rail = (low, high, dy) => low.at(0.115, 0.039).lerp(high.at(-0.267, 0.039), 1 - dy / room);
                b.quad(rail(a, top, 0.592), rail(c, end, 0.592), rail(c, end, 0.552),
                    rail(a, top, 0.552), seal, metal);
            }
        }
        base = crown;
    }
}
