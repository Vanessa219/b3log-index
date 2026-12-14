import {Color, Matrix4} from "three";
import {Patch, Surface, v} from "./geometry.js";
import {blade, twig} from "./broadleaf.js";
import {bend, boughClearance, boughs, level, stops} from "./route.js";
import {Sprig} from "./textures.js";

const {cos, sin} = Math;
const radial = (angle, length, up) => v(cos(angle) * length, up, sin(angle) * length);

// 每组叶子围着真正的细枝互生。叶柄与枝条共用风摆，转到边缘时仍能看见前后两层叶子。
function shoot(seed, reach, small = false) {
    const patch = new Patch(seed, Surface.plain, reach);
    const r = patch.rand;
    const p = v(0, 0, 0),
        elbow = v(r() * 0.064, 0.48, 0.09),
        tip = v(0.04, 0.91, -0.024);
    twig(patch, p, elbow, tip, [0, 0.018, 0.034], 0.63);
    const phase = r() * 6.28;
    const stems = small ? 4 : 5;
    for (let j = 0; j < stems; j++) {
        const angle = phase + j * 2.4;
        const t = 0.17 + (j * 0.77) / stems;
        const root = t < 0.48 ? p.clone().lerp(elbow, t / 0.48) : elbow.clone().lerp(tip, (t - 0.48) / 0.43);
        const reach = (0.21 + 0.146 * r()) * (1.14 - 0.45 * t);
        const end = root.clone().add(radial(angle, reach, reach * (0.22 + 0.33 * r())));
        const flex = t * 0.038;
        twig(patch, root, end, null, [flex, flex + 0.012], 0.32);
        for (let i = 0; i < 4; i++) {
            const distance = (i + 1) / 4;
            const a = angle + (i % 2 ? 1 : -1) * (1.4 - 1.2 * distance + 0.28 * r());
            const from = root.clone().lerp(end, distance);
            const light = 0.72 + 0.24 * t + 0.17 * distance + r() * 0.18;
            blade(
                patch,
                from,
                a,
                r() * 1.28 - 0.39,
                (small ? 0.207 : 0.151) + 0.073 * r(),
                light,
                flex + 0.012 * distance,
                0xffffff,
                small || i !== 3
            );
        }
    }
    return patch;
}

// 从弯曲的树干沿螺旋抽出松枝。下层长枝下垂，树梢上翘，每个小枝有独立朝向和折起的针叶。
function spruce(seed, shore, compact, mature = false) {
    const patch = new Patch(seed, Surface.bark, shore ? 0 : 35);
    const r = patch.rand;
    const sway = 0.016 + 0.028 * r();
    const trunk = patch.tube(
        [v(0, -0.018, 0), v(-0.015, 0.37, 0.006), v(sway, 0.72, -0.01), v(sway, 1, 0)],
        [0.041, 0.027, 0.018, 0.0014],
        0x644632,
        shore ? 4 : 7,
        shore ? 4 : 9,
        Surface.bark
    );
    // 模板按单位高度生成，树皮按实际尺寸取样，以免年轮沿树干拉成长条。
    for (let k = 1; k < patch.solid.uv.length; k += 2) patch.solid.uv[k] *= shore ? 2.5 : 9.7;
    const count = shore ? 26 : compact ? 32 : 43;
    const start = (mature ? 0.406 : 0.064) + r() * 0.084;
    const phase = 6.28 * r();
    for (let i = 0; i < count; i++) {
        const t = (i + 0.82 * r()) / count;
        const origin = trunk.getPoint(start + (0.982 - start) * t);
        const a = phase + i * 2.4 + r() * 0.29;
        const l = (0.376 + r() * 0.177) * (1 - 0.84 * t);
        const pitch = 0.54 * t - 0.31 + (r() - 0.5) * 0.59;
        const span = radial(a, l, 0.48 * l * pitch);
        const end = origin.clone().add(span);
        const bend = origin.clone().lerp(end, 0.54);
        if (!compact) bend.y -= 0.044 * l;
        const shade = 0.83 + 0.27 * t + 0.17 * r();
        if (compact) twig(patch, origin, end, null, [0, 0.014], l * 0.51);
        else twig(patch, origin, bend, end, [0, 0.007, 0.014], l * 0.51);
        const n = compact ? 4 : 5;
        for (let j = 0; j < n; j++) {
            const u = j / n;
            const node = u < 0.5 ? origin.clone().lerp(bend, u * 2) : bend.clone().lerp(end, u * 2 - 1);
            const angle = a + (j % 2 ? -1 : 1) * (0.65 + r() * 0.56) * (1 - u);
            const length = l * (0.96 - 0.33 * u) * (compact ? 1.07 : 1);
            const dir = radial(angle, length, length * (0.48 * pitch + 0.2 * r() - 0.084));
            const width = radial(angle + 1.571, length * (compact ? 1.13 : 0.9), (r() - 0.5) * length * 0.83);
            patch.spray(
                node,
                dir,
                width,
                Sprig.needles,
                0xffffff,
                shade * (0.91 + 0.23 * u),
                0.1,
                0.018,
                -0.051 * length,
                compact || j !== 1 ? 1 : 2,
                radial(angle, 0.59, 0.52 + t * 0.33),
                0.014 * u
            );
        }
    }
    return patch;
}

// 对岸林线的树只有几像素高。用偏心且错开角度的枝层连接成一棵闭合树冠，避免整排等距的锥形。
function ridgeTree() {
    const patch = new Patch(431);
    const {solid, rand} = patch;
    const vertex = (p, n, shade) => solid.vertex(p, n, 0, 0, 0xffffff, shade, 0, 0, Surface.plain);
    const base = vertex(v(0, -0.12, 0), v(0, -1, 0), 0.29);
    const top = vertex(v(0.068, 1, -0.026), v(0, 1, 0), 1.03);
    for (const [j, radius] of [0.51, 0.39, 0.426, 0.237].entries()) {
        const start = solid.xyz.length / 3;
        for (let i = 0; i < 5; i++) {
            const a = (i * Math.PI * 2) / 5 + j * 0.54;
            const h = j * 0.225 + 0.176 * rand() - 0.042;
            const p = radial(a, radius * (0.54 + 0.63 * rand()), h);
            p.x += 0.068 * h;
            const k = vertex(p, radial(a, 0.93, 0.46), 0.47 + 0.39 * h + 0.24 * rand());
            const next = i === 4 ? start : k + 1;
            if (j) solid.quad(k - 5, next - 5, k, next);
            else solid.indices.push(base, k, next);
            if (j === 3) solid.indices.push(k, top, next);
        }
    }
    return patch;
}

// 同类树和枝簇共享网格。每个实例只记录姿态、大小和叶色，主相机、水面和阴影各自裁剪。
export function grove() {
    const groups = [];
    function stock(patch, distant = false, fine = false) {
        const group = {patch, distant, fine, sites: [], tones: []};
        groups.push(group);
        return (matrix, color, shade = 1) => {
            group.sites.push(matrix);
            group.tones.push(
                new Color().setRGB(color >> 16, (color >> 8) & 255, color & 255).multiplyScalar(shade / 255)
            );
        };
    }
    const pine = stock(spruce(23709, false, false));
    const slope = stock(spruce(652329, false, true));
    const tall = stock(spruce(97816, false, false, true));
    const bank = stock(spruce(4840, true, true), true);
    const ridge = stock(ridgeTree(), true);
    const sprays = stock(shoot(54848, 34), false, true);
    const outer = stock(shoot(124892, 33, true), false, true);
    const scrub = stock(shoot(48522, 0, true), true);
    return {
        groups,
        pine(origin, height, width, angle, color, distant) {
            const space = distant ? Infinity : boughClearance(origin, false);
            if (space < 0.82) return;
            const near = Math.abs(origin.x - bend(origin.z)) < 10.9;
            // 湖边的小松树近看也能分辨出针叶，只有从终点看仍很小的远树才用轮廓模型。
            const plant = distant
                ? Math.hypot(origin.x, origin.z - stops.at(-1)) > height * 42
                    ? ridge
                    : bank
                : space < width * 0.72 + 0.68
                  ? tall
                  : near
                    ? pine
                    : slope;
            if (plant === tall && height < 9.3) width = Math.min(width, 1.1 * space);
            // 过桥后的坡面较高，矮松即使收窄树冠，垂下的针叶也会扫到长枝下面。
            if (plant === tall && origin.z < -44 && space < 3.7) {
                // 保留承重的主树，避开紧贴主树的第二根树干。松冠下缘在树高约三成处。
                const [x, y, z] = boughs[2][0];
                const root = Math.hypot(origin.x - x, origin.z - z);
                if (root > 0.1 && root < 0.82) return;
                height = Math.max(height, (y + 1.02 - origin.y) / 0.3);
            }
            if (plant === slope) width *= 0.88;
            if (plant === ridge) width *= 1.22;
            const matrix = new Matrix4().makeRotationY(angle).scale(v(width, height, width));
            plant(matrix.setPosition(origin), color, 1.13);
        },
        shoot(origin, span, across, color, light, distant) {
            const normal = v()
                .crossVectors(across, span)
                .normalize()
                .multiplyScalar(0.81 * across.length());
            const matrix = new Matrix4().makeBasis(across, span, normal).setPosition(origin);
            if (!distant && boughClearance(origin, true) < 0.68 + 0.56 * span.length()) return;
            const close = Math.abs(origin.x - bend(origin.z)) < 4.7 && origin.y < level(origin.z) + 7.35;
            const place = distant ? scrub : close ? sprays : outer;
            place(matrix, color, light);
        },
    };
}
