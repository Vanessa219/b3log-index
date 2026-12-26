import {grow, Indices, Vertices} from "../vertices.js";
import {BufferGeometry, Float32BufferAttribute, Int16BufferAttribute, Uint8BufferAttribute, Vector3} from "three";
import {tau} from "../forest/math.js";

export const v = (x, y, z) => new Vector3(x, y, z);
export const finish = {
    solid: 0,
    paving: 1,
    glass: 2,
    tower: 3,
    solar: 4,
    lamp: 5,
    leaf: 6,
    sign: 7,
    window: 8,
    road: 9,
    shadow: 10,
    screen: 11,
    sky: 12,
    sprig: 13,
    windshield: 14,
    fabric: 15,
    shell: 16,
    machinery: 17,
    metal: 18,
    poster: 20,
    beacon: 21,
    rotor: 22,
    enamel: 23,
    trim: 24,
    garden: 25,
    utility: 26,
    mirror: 27,
    timber: 28,
    optic: 29,
    indicator: 30,
    departures: 31,
    glazing: 32,
    seat: 34,
    strap: 35,
    crop: 36,
    fluid: 37,
    rain: 38,
    signal: 39,
    apronRotor: 40,
    approach: 41,
    apron: 42,
    directory: 43,
    laneGlow: 44,
    cockpit: 45,
    doorGlass: 46,
    barrier: 47,
    lining: 48,
    plank: 49,
    mineral: 50,
    soil: 51,
    bark: 52,
    bough: 53,
    paint: 54,
    spoke: 55,
    undercar: 56,
    autoGlass: 57,
    tactile: 58,
    leather: 59,
    viaduct: 60,
    ceramic: 61,
    tyre: 62,
    canvas: 63,
    lid: 64,
    grate: 65,
    ticket: 66,
    crust: 67,
    orchard: 68,
    coach: 69,
    plinth: 70,
    print: 71,
    petal: 72,
    blade: 73,
    juice: 74,
    chrome: 75,
    porcelain: 76,
    coolerDoor: 77,
    ribbed: 78,
    wax: 79,
    rind: 80,
    canopyLeaf: 81,
    stem: 82,
    curtainWall: 83,
    interior: 84,
    roomLight: 85,
    blind: 86,
    spandrel: 87,
    glazedTile: 88,
    perforated: 89,
    signFace: 90,
    inscription: 91,
    stoneLetter: 92,
    impeller: 93,
    precast: 94,
    turf: 95,
    handrail: 96,
    mulch: 97,
    soffit: 98,
};
export const ivory = 0xf5f5eb,
    steel = 0x8aa5b2,
    ink = 0x203649,
    gold = 0xff9327,
    ice = 0x86fff0;

// 沿步道将长排小构件的三角面按半米分段。只重排一次索引，不拆网格也不复制顶点。
export function detailBands(geometry) {
    const {min, max} = geometry.boundingBox;
    const base = min.z;
    const cuts = new Uint32Array(Math.floor(2 * (max.z - base)) + 2);
    const p = geometry.attributes.position.array;
    const indices = geometry.index.array;
    const band = (i) => Math.floor(2 * ((p[indices[i] * 3 + 2] + p[indices[i + 1] * 3 + 2] +
        p[indices[i + 2] * 3 + 2]) / 3 - base));
    for (let i = 0; i < indices.length; i += 3) cuts[band(i)] += 3;
    for (let i = 1; i < cuts.length; i++) cuts[i] += cuts[i - 1];
    const sorted = new indices.constructor(indices.length);
    for (let i = indices.length - 3; i >= 0; i -= 3) {
        const j = cuts[band(i)] -= 3;
        sorted[j] = indices[i];
        sorted[j + 1] = indices[i + 1];
        sorted[j + 2] = indices[i + 2];
    }
    indices.set(sorted);
    return cuts;
}

// 同一街区的构件共用一份顶点缓冲区。材质编号跟随顶点，不为每扇窗单独提交绘制。
export class Block extends Vertices {
    colors = new Uint8Array();
    faces = new Indices();
    lights = [];

    light(point, color, reach, power, aim = v(0, -1, 0)) {
        this.lights.push({point, color, reach, power, aim: aim.normalize()});
    }

    reserve(size) {
        super.reserve(size);
        this.colors = grow(this.colors, size * 4);
    }
    point(p, n, color, type, u, w) {
        const k = 4 * this.append(p, n, u, w);
        this.colors[k] = color >> 16;
        this.colors[k + 1] = color >> 8;
        this.colors[k + 2] = color;
        this.colors[k + 3] = type;
    }
    quad(a, b, c, d, color, type = 0, u = 0, w = 0, endU = 1, endW = 1) {
        const n = b.clone().sub(a).cross(c.clone().sub(a));
        const i = this.count;
        // 车头和车尾在中轴线上收为一个点。首个三角形退化时，从另一半取法线和对应的 UV。
        if (n.lengthSq() === 0) {
            n.subVectors(c, a).cross(d.clone().sub(a));
            if (n.lengthSq() === 0) return;
            n.normalize();
            this.point(a, n, color, type, u, w);
            this.point(c, n, color, type, endU, endW);
            this.point(d, n, color, type, u, endW);
            this.faces.push(i, i + 1, i + 2);
            return;
        }
        n.normalize();
        this.point(a, n, color, type, u, w);
        this.point(b, n, color, type, endU, w);
        this.point(c, n, color, type, endU, endW);
        this.faces.push(i, i + 1, i + 2);
        if (!a.equals(d) && !c.equals(d)) {
            this.point(d, n, color, type, u, endW);
            this.faces.push(i, i + 2, i + 3);
        }
    }
    box(x, y, z, width, height, depth, color, type) {
        const a = x - width / 2,
            b = x + width / 2,
            m = y - height / 2,
            n = y + height / 2;
        const f = z + depth / 2,
            r = z - depth / 2;
        const A = v(a, m, f),
            B = v(b, m, f),
            C = v(b, m, r),
            D = v(a, m, r);
        const E = v(a, n, f),
            F = v(b, n, f),
            G = v(b, n, r),
            H = v(a, n, r);
        this.quad(A, B, F, E, color, type);
        this.quad(B, C, G, F, color, type);
        this.quad(C, D, H, G, color, type);
        this.quad(D, A, E, H, color, type);
        this.quad(E, F, G, H, color, type);
        this.quad(D, C, B, A, color, type);
    }
    // 机壳与冲压盖板使用真实圆角，六个面的接缝共享同方向的法线。
    casing(x, y, z, width, height, depth, radius, color, type = finish.metal) {
        const half = [width / 2, height / 2, depth / 2];
        const r = Math.min(radius, ...half.map((t) => t * 0.98));
        const center = [x, y, z];
        for (let axis = 0; axis < 3; axis++) {
            const u = (axis + 1) % 3,
                w = (axis + 2) % 3;
            for (const side of [-1, 1]) {
                const n = [0, 0, 0],
                    p = [...center];
                n[axis] = side;
                for (let i = 0; i < 4; i++)
                    for (let j = 0; j < 4; j++) {
                        n[u] = i === 0 ? -1 : i === 3 ? 1 : 0;
                        n[w] = j === 0 ? -1 : j === 3 ? 1 : 0;
                        const normal = v(...n).normalize();
                        p[axis] = center[axis] + side * (half[axis] - r);
                        p[u] = center[u] + (i < 2 ? -1 : 1) * (half[u] - r);
                        p[w] = center[w] + (j < 2 ? -1 : 1) * (half[w] - r);
                        const vertex = v(...p).addScaledVector(normal, r);
                        const a = this.count;
                        this.point(
                            vertex,
                            normal,
                            color,
                            type,
                            0.5 + (vertex.getComponent(u) - center[u]) / (2 * half[u]),
                            0.5 + (vertex.getComponent(w) - center[w]) / (2 * half[w])
                        );
                        if (i && j) {
                            if (side > 0) this.faces.push(a - 5, a - 1, a, a - 5, a, a - 4);
                            else this.faces.push(a - 5, a, a - 1, a - 5, a - 4, a);
                        }
                    }
            }
        }
    }
    // 圆角楼层的上沿可以收窄、偏移，幕墙的横向纹理坐标沿周长连续。
    slab(x, y, z, width, height, depth, radius, color, type = 0, taper = 1, lean = 0, steps = 4) {
        const r = Math.min(radius, width / 2, depth / 2);
        const dx = width / 2 - r,
            dz = depth / 2 - r;
        const cap = type === finish.timber || type === finish.plank || type === finish.soil ||
            type === finish.mineral || type === finish.seat || type === finish.turf ? type : finish.solid;
        const down = v(0, -1, 0), up = v(0, 1, 0);
        const center = this.count;
        this.point(v(x, y, z), down, color, finish.solid, 0.5, 0.5);
        this.point(v(x + lean, y + height, z), up, color, cap, 0.5, 0.5);
        let last, u = 0;
        for (let j = 0; j <= 4; j++) {
            const a = j % 4;
            for (let k = 0; k <= (j === 4 ? 0 : steps); k++) {
                const angle = ((a + k / steps) * tau) / 4;
                const nx = Math.cos(angle), nz = Math.sin(angle);
                const px = (a === 0 || a === 3 ? dx : -dx) + r * nx;
                const pz = (a < 2 ? dz : -dz) + r * nz;
                const p = v(x + px, y, z + pz);
                const length = last ? last.distanceTo(p) : 0;
                if (last && length < 0.0001 && r > 0) continue;
                u += length;
                const q = v(x + lean + px * taper, y + height, z + pz * taper);
                // 侧面法线垂直于上下沿的连线，圆弧在切点平滑接入直段。盖板另留一圈硬边。
                const rise = (1 - taper) * (px * nx + pz * nz) - lean * nx;
                const normal = v(height * nx, rise, height * nz).normalize();
                const i = this.count;
                this.point(p, normal, color, type, u, 0);
                this.point(q, normal, color, type, u, height);
                this.point(p, down, color, finish.solid, 0.5 + px / width, 0.5 + pz / depth);
                this.point(q, up, color, cap, 0.5 + px / width, 0.5 + pz / depth);
                if (length > 0) {
                    this.faces.push(i - 4, i + 1, i, i - 4, i - 3, i + 1);
                    this.faces.push(i - 2, i + 2, center, i - 1, center + 1, i + 3);
                }
                last = p;
            }
        }
    }
    rod(a, b, r, color, type = 0, end = r, steps = 8) {
        const dir = b.clone().sub(a).normalize();
        const u = Math.abs(dir.y) > 0.95 ? v(1, 0, 0) : v(0, 1, 0);
        u.cross(dir).normalize();
        const w = dir.clone().cross(u);
        // 细叶柄和裸金属不读取环向 UV，合并圆周首尾两点，保留实际截面与光滑法线。
        const wrap = type === finish.stem || type === finish.metal;
        const first = this.count;
        for (let h = 0, i = first; h <= steps - Number(wrap); h++, i += 2) {
            const t = (tau * h) / steps;
            const n = u.clone().multiplyScalar(Math.cos(t)).addScaledVector(w, Math.sin(t));
            this.point(a.clone().addScaledVector(n, r), n, color, type, h / steps, 0);
            this.point(b.clone().addScaledVector(n, end), n, color, type, h / steps, 1);
            if (h < steps) {
                const next = wrap && h === steps - 1 ? first : i + 2;
                this.faces.push(i, i + 1, next, i + 1, next, next + 1);
            }
        }
    }
    ball(x, y, z, rx, ry, rz, color, type = 0, steps = 8) {
        const rows = Math.ceil(steps * 0.55);
        let i = this.count;
        for (let row = 0; row <= rows; row++) {
            const t = Math.PI * (row / rows - 0.5);
            for (let j = 0; j <= steps; j++, i++) {
                const h = (tau * j) / steps;
                const a = Math.cos(h) * Math.cos(t),
                    b = Math.sin(t),
                    c = Math.sin(h) * Math.cos(t);
                this.point(
                    v(x + rx * a, y + ry * b, z + rz * c),
                    v(a / rx, b / ry, c / rz).normalize(),
                    color,
                    type,
                    j / steps,
                    row / rows
                );
                const k = i + steps + 1;
                if (j < steps && row < rows) {
                    // 极点处一圈收拢为同一点，只保留占有面积的半格。
                    if (row > 0) this.faces.push(i, k, i + 1);
                    if (row + 1 < rows) this.faces.push(k, k + 1, i + 1);
                }
            }
        }
    }
    // 由半径和高度描述车削件截面。不同截面可分别指定漆层、包边和五金。
    lathe(x, z, profile, sides = 16) {
        this.loft(
            profile.length,
            sides,
            (i, j) => {
                const [radius, y] = profile[i],
                    a = (tau * j) / sides;
                return v(x + radius * Math.sin(a), y, z + radius * Math.cos(a));
            },
            (i) => [profile[i][2], profile[i][3]]
        );
    }
    // 根据相邻截面的切线计算连续法线，接缝左右可使用不同材质。
    loft(rings, sides, sample, finishAt, length = (i) => i) {
        const rows = Array.from({length: rings}, (_, i) => Array.from({length: sides}, (_, j) => sample(i, j)));
        // 封口收束到轴心时，整圈只有一个点。用相邻截面的平面法线，保持圆心处的高光连续。
        const cap = rows.map((row) => row.every((p) => p.equals(row[0])));
        const normal = rows.map((row, i) => {
            if (cap[i]) {
                const rim = rows[i ? i - 1 : i + 1];
                const n = rim[1].clone().sub(rim[0]).cross(rim[sides - 1].clone().sub(rim[0]));
                n.normalize().multiplyScalar(i ? 1 : -1);
                return row.map(() => n);
            }
            return row.map((_, j) => {
                const u = row[(j + 1) % sides].clone().sub(row[(j + sides - 1) % sides]);
                const w = rows[Math.min(i + 1, rings - 1)][j].clone().sub(rows[Math.max(i - 1, 0)][j]);
                return u.cross(w).normalize();
            });
        });
        // 相邻面共享平滑顶点。图集首尾或跨材质时另起顶点，保留两侧的 UV 和颜色。
        const cache = new Int32Array(rings * (sides + 1)).fill(-1);
        const finishes = new Int32Array(cache.length);
        const vertex = (i, j, color, type) => {
            const slot = i * (sides + 1) + j;
            const key = (type << 24) | color;
            if (cache[slot] >= 0 && finishes[slot] === key) return cache[slot];
            finishes[slot] = key;
            cache[slot] = this.count;
            this.point(rows[i][j % sides], normal[i][j % sides], color, type, j / sides, length(i));
            return cache[slot];
        };
        for (let i = 0; i < rings - 1; i++) {
            for (let j = 0; j < sides; j++) {
                const surface = finishAt(i, j);
                if (!surface) continue;
                const [color, type = 0] = surface;
                const a = vertex(i, j, color, type),
                    c = vertex(i + 1, j + 1, color, type);
                if (!cap[i]) this.faces.push(a, vertex(i, j + 1, color, type), c);
                if (!cap[i + 1]) this.faces.push(a, c, vertex(i + 1, j, color, type));
            }
        }
    }
    geometry() {
        const g = new BufferGeometry();
        g.setAttribute("position", new Float32BufferAttribute(this.xyz, 3));
        // 位置和展开坐标保留浮点精度。单位法线压成有符号定点，读取时由显卡归一化。
        const normal = new Int16BufferAttribute(this.count * 3, 3, true);
        for (let i = 0; i < normal.array.length; i++) normal.array[i] = Math.round(this.normals[i] * 32767);
        g.setAttribute("normal", normal);
        // 三通道原色和材质编号均为字节。保留编号的整数值，只在顶点着色器里换算颜色。
        g.setAttribute("tint", new Uint8BufferAttribute(this.colors.subarray(0, this.count * 4), 4));
        g.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
        g.setIndex(this.faces.attribute(this.count));
        return g;
    }
}
