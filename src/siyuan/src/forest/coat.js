import {CatmullRomCurve3} from "three";
import {Surface, v} from "./geometry.js";
import {tau, random} from "./math.js";

const {sin, cos} = Math;

// 沿不同高度的椭圆截面拟合身体，胸前白斑与鼻梁上的花纹都随表面生长。
export function coat(patch, profile, pigment, n = 24, density = 23600) {
    const count = profile.length * 2;
    const strips = [];
    for (let j = 0; j < n; j++) {
        const a = (tau * j) / n;
        const path = profile.map(([y, z, w, d, x = 0]) => v(x + w * sin(a), y, z + d * cos(a)));
        strips.push(new CatmullRomCurve3(path).getPoints(count));
    }
    // 短毛贴着曲面生长，头部顺着鼻尖到耳后。与底层表皮共用网格和动画。
    const skin = new Uint32Array((n + 1) * (count + 1));
    const fur = random(7783 + n);
    const size = profile[profile.length - 1][0] - profile[0][0];
    const length = Math.min(0.018, size * 0.055);
    const across = v(),
        alongHair = v();
    for (let i = 0; i <= count; i++) {
        for (let j = 0; j <= n; j++) {
            const row = strips[j % n],
                p = row[i];
            const along = strips[(j + 1) % n][i].clone().sub(strips[(j + n - 1) % n][i]);
            const slope = row[Math.min(count, i + 1)].clone().sub(row[Math.max(0, i - 1)]);
            const normal = along.cross(slope).normalize();
            const color = typeof pigment === "function" ? pigment(p, cos((tau * j) / n), i / count) : pigment;
            const k = patch.solid.vertex(
                p,
                normal,
                j / n,
                i / count,
                color,
                0.91 + 0.1 * patch.rand(),
                0,
                0,
                Surface.pelt
            );
            const index = i * (n + 1) + j;
            skin[index] = k;
            if (i && j) patch.solid.quad(skin[index - n - 2], skin[index - n - 1], skin[index - 1], k);
            if (i === count || j === n) continue;
            const next = strips[(j + 1) % n];
            const area = across
                .subVectors(next[i], p)
                .cross(alongHair.subVectors(row[i + 1], p))
                .length();
            const tufts = Math.floor(area * density + fur());
            for (let h = 0; h < tufts; h++) {
                const x = fur(),
                    y = fur();
                const root = p
                    .clone()
                    .lerp(next[i], x)
                    .lerp(across.copy(row[i + 1]).lerp(next[i + 1], x), y);
                const flow = size < 0.2 ? v(3 * root.x, 0.04, -1) : v(0.22 * root.x, -1, -0.36);
                flow.addScaledVector(normal, -flow.dot(normal)).normalize();
                const side = across.crossVectors(normal, flow).normalize();
                const len = length * (0.46 + 0.71 * fur());
                const tip = root
                    .clone()
                    .addScaledVector(normal, len * (0.19 + 0.29 * fur()))
                    .addScaledVector(flow, len)
                    .addScaledVector(side, len * (fur() - 0.5) * 0.6);
                side.multiplyScalar(0.00048 + 0.00048 * fur());
                const tone = 0.76 + 0.36 * fur();
                const blade = (point, t) =>
                    patch.solid.vertex(
                        point,
                        normal,
                        j / n,
                        (i + t) / count,
                        color,
                        tone + 0.065 * t,
                        0,
                        0,
                        Surface.pelt
                    );
                patch.solid.indices.push(blade(root.clone().sub(side), 0), blade(root.add(side), 0), blade(tip, 1));
            }
        }
    }
}
