import {BufferGeometry, Float32BufferAttribute, MathUtils} from "three";
import {Patch, Surface, v} from "./geometry.js";
import {streamZ, streamWidth, beach} from "./route.js";
import {at, ground} from "./ground.js";
import {bush, fir} from "./wood.js";
import {yieldToPage} from "./math.js";
import {footbridge} from "./footbridge.js";

const {sin, cos, abs} = Math;

// 近岸水深取自种植草木的同一块地表。只细分溪岸和脚下的沙滩，远处仍用完整的湖面。
export function waterSurface() {
    const geometry = new BufferGeometry();
    const xyz = [],
        depths = [],
        channel = [],
        indices = [];
    function strip(x, rows, first, center) {
        const width = rows.length;
        for (const [i, z] of rows.entries()) {
            const k = depths.length;
            xyz.push(x, 0, z);
            channel.push(center === undefined ? 0 : z - center);
            depths.push(Math.abs(x) < 13 && z > -74 ? -ground(x, z) : 1);
            if (!first && i) indices.push(k - width - 1, k - 1, k, k, k - width, k - width - 1);
        }
    }
    for (let i = -49; i <= 49; i++) {
        const x = Math.abs(i) === 49 ? Math.sign(i) * 920 : i * 0.25;
        const z = beach(x);
        strip(x, [-65, z + 1.2, z + 0.6, z + 0.3, z, z - 0.3, z - 0.75, -74, -940], i === -49);
    }
    for (let i = 0; i <= 112; i++) {
        const x = i * 0.5 - 28,
            z = streamZ(x),
            w = streamWidth(x);
        strip(x, [z + w + 0.93, z + w, z + w - 0.58, z, z - w + 0.58, z - w, z - w - 0.93], i === 0, z);
    }
    geometry.setAttribute("position", new Float32BufferAttribute(xyz, 3));
    geometry.setAttribute("waterDepth", new Float32BufferAttribute(depths, 1));
    geometry.setAttribute("channel", new Float32BufferAttribute(channel, 1));
    geometry.setIndex(indices);
    return geometry;
}

function waterside(patch, lake) {
    const r = patch.rand;
    for (const side of [-1, 1]) {
        const edge = (x) => (lake ? beach(x) : streamZ(x) + side * streamWidth(x));
        const sign = lake ? 1 : side;
        for (let i = 0; i < 145; i++) {
            const x = lake ? side * r() * 10 : r() * 23 - 11.5;
            if (!lake && abs(x) < 1.35) continue;
            // 砂质水湾留白，卵石只在河道转弯和两岸的草丛旁成小簇散落。
            const gravel = sin(x * 1.21 + side) + 0.48 * cos(x * 2.6);
            if (lake ? abs(x) < 2.58 || gravel < 0.51 : gravel < -0.24) continue;
            const z = edge(x) + sign * (r() ** 2 * 1.58 - 0.09);
            const p = at(x, z);
            const size = 0.034 + (lake ? 0.164 : 0.37) * r() ** 3;
            p.y -= size * 0.25;
            patch.oval(
                p,
                size * 1.23,
                size * (0.46 + 0.32 * r()),
                size,
                0x928371,
                0.39,
                size > 0.22 ? 11 : 6,
                0.48,
                Surface.rock
            );
            if (i % 3 === 0)
                patch.grass(
                    at(x, z + sign * 0.39),
                    0.22 + r() * 0.45,
                    0x91a442,
                    i % 24 === 0 && (!lake || abs(x) > 1.95)
                );
        }
    }
}

// 在水线两端和几处浅凹里留下成簇的卵石。贴着真实的坡面半埋，中央仍能看见连续的湿沙。
function shingle(patch) {
    const r = patch.rand;
    const colors = [0x8e745b, 0xb19b7a, 0x575953, 0x57483c, 0x918776];
    for (const [center, reach, size] of [
        [-2.25, 0.8, 0.13], [-1.18, 0.26, 0.064], [-0.58, 0.23, 0.042],
        [0.32, 0.38, 0.044], [1.03, 0.43, 0.095], [1.93, 0.86, 0.14],
    ]) {
        const offset = 0.09 + r() * 0.26;
        for (let j = 0; j < 12 + reach * 26; j++) {
            const x = center + reach * (r() + r() - 1);
            const p = at(x, beach(x) + offset + 0.62 * (r() + r() - 1));
            if (p.y < -0.29 || p.y > 0.28) continue;
            const width = 0.016 + size * r() ** 2.4;
            const height = width * (0.32 + 0.42 * r());
            p.y -= height * 0.17;
            const tint = colors[Math.floor(r() * colors.length)];
            patch.oval(p, width, height, width * (0.61 + 0.43 * r()), tint, -1, width > 0.073 ? 8 : 5,
                0.35, Surface.rock, 0.62 * (r() - 0.5));
        }
    }
}

// 两岸以水线为原点。湾内沙洲舒缓，岬角坡陡，多留几块直达水边的植被。
function shore(side, j) {
    const head = Math.exp(-(((j - (side > 0 ? 56 : 44)) / 12.3) ** 2));
    const edge =
        7.3 +
        j * 0.39 +
        0.93 * Math.max(0, j - 63) +
        2.52 * sin(j * 0.108 + side * 1.47) +
        0.72 * sin(j * 0.275 + side) +
        1.3 * cos(j * 0.189) +
        0.16 * cos(j * 0.84 + side) +
        0.083 * sin(j * 1.41) -
        (side > 0 ? 16.5 : 6.8) * head;
    const bank = 0.5 + 0.29 * sin(j * 0.207 + side * 2.1) + 0.21 * cos(j * 0.38);
    const width = 0.23 + 1.76 * bank ** 2 + head * (side < 0 ? 2.3 : 1.01);
    return {edge, width};
}

// 朝水的岩脊从林缘断续伸进湖里。水面以下的部分留给水体遮挡，露出的岩面也能进入倒影。
function outcrops(patch) {
    const rand = patch.rand;
    for (const [side, center, size] of [
        [-1, 37, 0.56], [-1, 44, 0.32], [-1, 49, 0.21],
        [1, 36, 0.42], [1, 46, 0.64], [1, 54, 1.09], [1, 57, 0.37],
    ]) {
        for (let i = 0; i < 13; i++) {
            const row = center + 5 * (rand() + rand() - 1);
            const d = (2.3 * rand() - 0.97) * size;
            const width = size * (i ? 0.13 + 0.68 * rand() ** 2 : 1);
            const height = width * (0.53 + 0.41 * rand());
            const x = side * (shore(side, row).edge + d);
            const p = v(x, 0.114 * d - 0.17 * height, -66 - row * 0.57);
            const tint = rand() < 0.56 ? 0x817966 : 0x656452;
            patch.oval(p, width, height, width * 0.81, tint, width < 0.3 ? -1 : 0, width < 0.3 ? 5 : 8,
                0.47, Surface.rock, side * (0.08 + 0.31 * rand()));
            if (d > 0.24 && width > 0.21)
                patch.grass(v(x + side * width, p.y, p.z), 0.27 + 0.48 * rand(), 0x899447);
        }
    }
}

function headlands(patch) {
    const r = patch.rand;
    for (const side of [-1, 1]) {
        let previous;
        for (let j = 0; j <= 81; j++) {
            const row = [];
            const z = -66 - j * 0.57;
            const {edge, width} = shore(side, j);
            const slope = 0.19 + 0.087 * cos(z * 0.35 + side);
            const curve = (shore(side, j + 1).edge - shore(side, j - 1).edge) / 1.14;
            for (let i = 0; i <= 21; i++) {
                const d = (i - 2) * 0.52 + 0.048 * Math.max(0, i - 6) ** 1.87;
                const x = side * (edge + d);
                const margin = d - width;
                const woodland = MathUtils.smoothstep(margin, -0.57, 1.18);
                const ridge = 0.16 * sin(x * 0.84 + z * 0.35) + 0.087 * cos(x * 0.31 - z * 1.1);
                const sand = 0.043 * sin(x * 1.33 + z * 1.27) + 0.014 * cos(x * 2.9 - z * 1.35);
                const y = 0.114 * d + sand + woodland * (ridge + Math.max(0, margin) * (slope - 0.067));
                const p = v(x, y, z);
                const incline = 0.114 + woodland * (slope - 0.067);
                const normal = v(-side * incline, 1, -curve * incline).normalize();
                const k = patch.solid.vertex(p, normal, margin, 0, 0xb69b74, 1, 0, 0, Surface.earth);
                row.push(k);
                if (i && j) patch.solid.quad(previous[i - 1], previous[i], row[i - 1], k);
                if (margin < -0.14 || y < 0.071) continue;
                if (margin < 1.09) {
                    if (r() < 0.36) bush(patch, p, 0.29 + 0.81 * r());
                    else if (r() < 0.73) patch.grass(p, 0.13 + 0.47 * r(), 0x849545);
                } else if (r() < 0.59) {
                    const spot = p.clone().add(v((r() - 0.5) * 0.57, -0.126, (r() - 0.5) * 0.5));
                    const height =
                        1.06 + (1.33 + Math.min(1, margin / 7)) * r() ** 1.52 + 0.46 * sin(z * 0.25 + x * 0.48);
                    fir(patch, spot, height, margin < 1.88 && j < 18);
                }
            }
            previous = row;
        }
    }
}

// 河道拐入林中后，沿坡脚再长一层低矮的灌木和水草，打散坡面与水线交界处的轮廓。
function riverBend(patch) {
    const r = patch.rand;
    for (const side of [-1, 1]) {
        for (let j = 0; j < 25; j++) {
            const x = side * (5.68 + j * 0.79 + r() * 0.63);
            const bank = j % 2 ? 1 : -1;
            const edge = streamZ(x) + bank * streamWidth(x);
            const p = at(x, edge + bank * (0.48 + 0.87 * r()));
            p.y -= 0.18;
            bush(patch, p, 0.83 + r() * 1.41);
            const size = 0.24 + r() ** 2 * 0.55;
            const rock = at(x, edge + bank * 0.55 * r());
            rock.y -= 0.12;
            patch.oval(rock, size * 1.3, size * 0.8, size, 0x776957, 0.39, 8, 0.37, Surface.rock);
            for (let i = 0; i < 5; i++) {
                const tuft = at(x + (r() - 0.5) * 0.8, edge + bank * (0.37 + r()));
                tuft.y -= 0.12;
                patch.grass(tuft, 0.37 + 0.62 * r(), 0x799034);
            }
        }
    }
    // 弯道外侧几块大石伸到水里，周围的碎石顺坡散开。按河床标高埋入，水线由水面自然切出。
    for (const [x, size] of [[-6.12, 0.46], [-4.86, 0.28], [-2.47, 0.33], [1.84, 0.24], [4.27, 0.37], [5.52, 0.57]]) {
        for (let i = 0; i < 7; i++) {
            const dx = i ? x + (r() - 0.5) * size * 3.8 : x;
            const p = at(dx, streamZ(dx) - streamWidth(dx) + (i ? 0.57 * r() : 0.136));
            const radius = i ? size * (0.16 + 0.48 * r()) : size;
            p.y -= radius * 0.144;
            patch.oval(p, radius * 1.42, radius * (0.622 + 0.364 * r()), radius, 0x84725a,
                0.39, i ? 6 : 11, 0.49, Surface.rock, 0.57 * (r() - 0.5));
        }
    }
}

export async function terrain(scene, mat, trees, signal) {
    const brook = new Patch(412, Surface.plain, 35, trees);
    const ropes = footbridge(brook, scene, mat);
    waterside(brook, false);
    riverBend(brook);
    const stream = brook.plant(scene, mat);
    await yieldToPage(signal);
    const lake = new Patch(132, Surface.plain, 28);
    waterside(lake, true);
    shingle(lake);
    const bank = lake.plant(scene, mat);
    const ridge = new Patch(5751, Surface.plain, 0, trees);
    headlands(ridge);
    outcrops(ridge);
    const horizon = ridge.mesh(mat);
    // 两侧岬角的林地只进入画面与水中倒影，超出近景阴影的范围。
    horizon.traverse((object) => object.layers.disable(1));
    scene.add(horizon);
    return (z) => {
        ropes(z);
        stream(z);
        bank(z);
        horizon.visible = z < -36;
    };
}
