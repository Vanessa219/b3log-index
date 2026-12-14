import {Group, MathUtils} from "three";
import {Patch, Surface, v} from "./geometry.js";
import {at} from "./ground.js";
import {bend, bridge, streamZ, trailWidth} from "./route.js";
import {wildflower} from "./wildflowers.js";
import {tau} from "./math.js";

const {sin, cos, abs} = Math;
const {smoothstep, lerp} = MathUtils;
const dark = 0x342230;
const tipWind = 0.016;

function butterfly(body, wing, s, blue) {
    const ink = blue ? 0x192335 : dark;
    if (s === 1) body.oval(v(0, 0, 0), 0.053, 0.008, 0.008, ink);
    body.limb(v(0.034, 0.004, 0), v(0.073, 0.021, s * 0.025), 0.0018, 0.0006, ink, 4);
    for (const x of [-0.016, 0.002, 0.017]) {
        body.limb(v(x, 0, 0), v(x * 1.65, -0.024, s * 0.015), 0.0014, 0.0006, ink, 3);
    }
    // 前翅和后翅的轮廓独立。深色翅脉从翅根放射到外缘，落下时沿身体两侧合翅。
    for (const front of [true, false]) {
        const x = front ? 0.028 : -0.023;
        const w = front ? 0.041 : 0.034,
            h = front ? 0.057 : 0.043;
        for (let i = 0; i <= 36; i++) {
            const a = (i * tau) / 36;
            const tip = i % 4 === 0 ? 0.955 : 1;
            const len = h * (1 + 0.91 * sin(a)) * tip;
            const dx = x + w * cos(a) + x * 0.52 * sin(a);
            for (let j = 0; j < 4; j++) {
                const f = [0, 0.38, 0.82, 1][j];
                const p = v(lerp(x * 0.24, dx, f), 0.007 * f * f, s * (0.004 + f * len));
                const tint =
                    i % 4 === 0
                        ? blue
                            ? 0x106794
                            : 0xad451a
                        : blue
                          ? j === 1
                              ? 0x50f5ff
                              : 0x3669e6
                          : j === 1
                            ? 0xffce3a
                            : 0xff7915;
                const k = wing.solid.vertex(
                    p,
                    v(0, 0.88, s * 0.24),
                    0,
                    0,
                    j === 0 || j === 3 ? ink : tint,
                    1.2,
                    0,
                    0,
                    0
                );
                if (i && j) wing.solid.quad(k - 5, k - 4, k - 1, k);
            }
            if (i > 1 && i < 16 && i % 2 === 0)
                wing.oval(v(dx * 0.93, 0.007, s * (0.004 + len * 0.92)), 0.0024, 0.0011, 0.0024, 0xfffadd, 0, 5);
        }
    }
}

function insectBody(body, dragon) {
    const black = 0x2a251e;
    const shell = dragon ? 0x12888a : 0xf4ab15;
    body.oval(v(0, 0, 0), 0.021, 0.017, 0.016, shell);
    body.oval(v(0.021, 0.003, 0), 0.012, 0.013, 0.014, black);
    if (dragon) {
        for (let i = 0; i < 10; i++) {
            const a = -(i + 0.75) * 0.017;
            body.oval(
                v(a, 0.002, 0),
                0.0107,
                0.0082 - 0.00032 * i,
                0.0081 - 0.00032 * i,
                i % 3 ? 0x21b6cb : 0x164a67,
                0,
                7
            );
        }
    } else {
        for (let i = 0; i <= 5; i++) {
            const r = 0.015 * (1 - (i - 2) ** 2 * 0.055);
            body.oval(v(-0.011 - 0.0058 * i, -0.003 - i * 0.001, 0), 0.0086, r, r, i % 2 ? black : 0xffc22b);
        }
    }
    for (const s of [-1, 1]) {
        const size = dragon ? 0.011 : 0.005;
        body.oval(v(0.024, 0.005, 0.009 * s), size, size, size, dragon ? 0x65cc9c : 0x352429);
        if (!dragon) body.limb(v(0.028, 0.01, 0), v(0.042, 0.021, s * 0.013), 0.0014, 0.0007, black, 4);
        for (let i = 0; i < 3; i++) {
            const dx = (i - 1) * 0.013;
            body.tube(
                [v(dx, 0, 0), v(dx * 1.44, -0.012, s * 0.019), v(dx * 1.91, -0.025, s * 0.018)],
                [0.0018, 0.0014, 0.0009],
                black,
                4,
                3
            );
        }
    }
}

// 薄翼用半透明的双面曲面。前后两对翅膀以不同的展角生长，蜻蜓翅尖带有小翅痣。
function glassWing(wing, s, dragon) {
    for (const front of [true, false]) {
        const length = dragon ? 0.139 : 0.052;
        const spread = front ? 0.13 : -0.35;
        for (let j = 0; j <= 15; j++) {
            const t = j / 15;
            const w = (dragon ? 0.018 : 0.012) * sin(Math.PI * t) ** 0.54;
            for (const side of [-1, 1]) {
                const p = v(
                    (front ? 0.009 : -0.009) + t * length * spread + side * w,
                    0.009 + 0.009 * t * t,
                    s * t * length
                );
                const k = wing.solid.vertex(p, v(0, 1, 0), 0, t, dragon && j === 13 ? 0x304863 : 0xfffbeb, 1, 0, 0, 0);
                if (j && side === 1) wing.solid.quad(k - 3, k - 2, k - 1, k);
            }
        }
    }
}

function insect(mat, type) {
    const group = new Group();
    const body = new Patch(443);
    const dragon = type === "dragonfly";
    const bee = type === "bee";
    // 访花昆虫在花心附近和花冠受同一阵风影响，飞离后自然过渡到空中的风场。
    const attach = (patch, material) => {
        const batch = patch.solid;
        if (!dragon) {
            for (let i = 1; i < batch.effects.length; i += 4) batch.effects[i] = tipWind;
        }
        const mesh = batch.mesh(material);
        mesh.layers.disable(1);
        group.add(mesh);
        return mesh;
    };
    if (dragon || bee) insectBody(body, dragon);
    const wings = [-1, 1].map((s) => {
        const wing = new Patch(984);
        if (dragon || bee) glassWing(wing, s, dragon);
        else butterfly(body, wing, s, type === "blue");
        return attach(wing, dragon || bee ? mat.wings : mat.solid);
    });
    attach(body, mat.solid);
    return {group, wings};
}

function fly({group, wings}, position, heading, roll, beat) {
    group.position.copy(position);
    group.rotation.set(roll, heading, roll * 0.46, "YXZ");
    wings[0].rotation.x = beat;
    wings[1].rotation.x = -beat;
}

// 花朵和访花昆虫共享花心坐标。夜间昆虫离开，沿路的花丛仍保留在原处。
export function insects(scene, mat, uniforms) {
    const creatures = [];
    const add = (z, type, move) => {
        const specimen = insect(mat, type);
        scene.add(specimen.group);
        creatures.push({z, specimen, move});
    };
    const flowers = [];
    const blossoms = (z, side, color, cup) => {
        const flowersPatch = new Patch(279 + flowers.length, Surface.plain, 17);
        const x = bend(z) + side * (trailWidth(z) + 0.31);
        const blooms = [];
        for (let i = 0; i < 7; i++) {
            const a = i * 2.4;
            const p = at(x + side * 0.24 * cos(a), z + 0.44 * sin(a));
            const size = 0.385 + 0.37 * flowersPatch.rand();
            const daisy = i === 3 && flowers.length % 2 === 1;
            const batch = flowersPatch.solid;
            const begin = batch.xyz.length / 3;
            const center = daisy
                ? flowersPatch.flower(p, size, 0xffefd2, tipWind)
                : wildflower(flowersPatch, p, size, color, cup);
            if (!daisy) batch.bendStem(begin, p.y, size, tipWind);
            center.y += 0.015 + size * (cup && !daisy ? 0.023 : 0.015);
            blooms.push(center);
        }
        flowers.push(flowersPatch.plant(scene, mat));
        return blooms;
    };
    const beds = [
        [25.23, -1, 0xef7255, true],
        [19.82, 1, 0xe6b2dd, false],
        [6.7, -1, 0xc4b8ff, false],
        [-5.25, 1, 0xf27468, true],
        [-14.94, -1, 0xf7dce5, false],
        [-30.47, -1, 0xa5a5f9, false],
        [-34.71, 1, 0xe7834b, true],
        [-67.27, -1, 0xe8a6b9, false],
        [-67.73, 1, 0xc0a3ed, false],
    ];
    for (const [i, [z, s, color, cup]] of beds.entries()) {
        const blooms = blossoms(z, s, color, cup);
        const headings = blooms.map((flower, j) => {
            const next = blooms[(j + 1) % blooms.length];
            return Math.atan2(flower.z - next.z, next.x - flower.x);
        });
        const phase = i * 2.13;
        const p = v(0, 0, 0);
        add(z, "bee", (bee, t) => {
            const interval = t * 0.34 + phase;
            const j = Math.floor(interval);
            const f = interval - j;
            const k = smoothstep(f, 0.37, 0.94);
            const lift = sin(k * Math.PI);
            const current = j % blooms.length;
            const last = headings.at(current - 1);
            const turn = headings[current] - last;
            const heading = last + Math.atan2(sin(turn), cos(turn)) * smoothstep(f, 0.04, 0.35);
            p.copy(blooms[current]).lerp(blooms[(j + 1) % blooms.length], k);
            p.x += lift * (sin(11 * f) * 0.083 - s * 0.23);
            p.z += sin(t * 5) * lift * 0.14;
            p.y += lift * (0.32 + 0.08 * cos(13 * f)) + 0.002 * sin(4 * t);
            fly(
                bee,
                p,
                heading + sin(3 * t) * 0.26,
                0.19 * sin(5 * t),
                0.52 + (0.07 + 0.55 * lift) * sin(81 * t + phase)
            );
        });
        const q = v(0, 0, 0);
        add(z, i % 3 === 2 ? "blue" : "orange", (m, t, viewerZ) => {
            const u = t * (0.79 + 0.09 * (i % 3)) + phase;
            const rise = smoothstep(0.5 - 0.5 * cos(u), 0.006, 0.26);
            q.copy(blooms[4]);
            q.x += rise * (-s * (0.45 + 0.79 * sin(u * 2)) + 0.19 * sin(3.5 * t));
            q.y += rise * (0.64 + 0.26 * cos(2.7 * t + phase) + 0.18 * sin(u));
            q.z += rise * (1.24 * sin(u) + 0.25 * sin(3.12 * t));
            // 有人走近时从身旁让过，保持贴近花心时的落点。
            const clear = (1 - smoothstep(abs(viewerZ - q.z), 0.58, 2.24)) * rise;
            const avoid = clear * Math.max(0, 1.04 - s * (q.x - bend(viewerZ)));
            q.x += s * avoid;
            q.y += 0.23 * avoid;
            const direction = Math.atan2(-1.24 * cos(u), -s * 1.58 * cos(2 * u));
            const wave = sin(19 * t + phase + 0.65 * sin(t * 2.16));
            fly(m, q, direction, 0.38 * sin(u * 2.6) * rise, lerp(1.14 + 0.15 * wave, 0.27 + 0.97 * wave, rise));
        });
    }
    for (const [i, [z, s]] of [
        [bridge, 1],
        [bridge, -1],
        [-70.34, 1],
        [-70.91, -1],
    ].entries()) {
        const p = v(0, 0, 0);
        add(z, "dragonfly", (d, t) => {
            const u = t * 0.83 + i * 1.36;
            const f = u + 0.32 * sin(u * 3);
            p.x = s * (2.42 + 0.84 * cos(f));
            p.y = 0.39 + 0.11 * sin(t * 2.87 + i) + 0.29 * (1 + sin(u));
            p.z = (z === bridge ? streamZ(p.x) : z) + 0.71 * sin(f);
            fly(d, p, Math.atan2(-0.71 * cos(f), -s * 0.84 * sin(f)), 0.11 * cos(f), 0.05 + 0.41 * sin(t * 61 + i));
        });
    }
    return (t, z) => {
        for (const show of flowers) show(z);
        const warmth = 1 - uniforms.night.value;
        for (const {z: place, specimen, move} of creatures) {
            const delta = z - place;
            specimen.group.visible = warmth > 0.05 && delta > -3 && delta < 16;
            if (!specimen.group.visible) continue;
            specimen.group.scale.setScalar(0.62 * warmth * (1 - smoothstep(delta, 10, 16)));
            move(specimen, t, z);
        }
    };
}
