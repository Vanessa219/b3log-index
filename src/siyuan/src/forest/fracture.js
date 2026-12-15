import {Vector3} from "three";
import {random, tau} from "./math.js";

// 倒木沿木纤维折断。外圈沿用树皮的顶点，局部残存的边材高出受潮凹陷的髓心。
export function fracture(batch, offset, center, axis, n, radius, kind) {
    const seed = Math.round(9537 * center.x + 46293 * center.z);
    const rand = random(seed);
    const phase = tau * rand();
    const turn = tau * rand();
    const depth = 0.2 + 0.65 * rand();
    const cavity = 0.24 + 0.36 * rand();
    const rings = [0.19, 0.37, 0.55, 0.72, 0.84, 0.94, 1];
    const core = center.clone().addScaledVector(axis, -depth * radius);
    const grain = -2 - rand();
    const add = (p, normal, u, v, tint, shade) => batch.vertex(p, normal, u, v, tint, shade, grain, 0, kind);
    const middle = add(core, axis, 0, 0, 0x524536, 0.72);
    const spokes = [];
    for (let j = 0; j < n; j++) {
        const a = (j * tau) / n;
        const radial = new Vector3().fromArray(batch.xyz, (offset + j) * 3).sub(center);
        const d = radial.length() / radius;
        const x = Math.cos(a) * d,
            y = Math.sin(a) * d;
        const up = radial.y / radius;
        const wet = Math.max(0, -up);
        const hollow = cavity + 0.26 * Math.sin(a + turn) + 0.12 * Math.sin(3 * a + phase) + 0.22 * (rand() - 0.5);
        const erosion = Math.max(
            0,
            0.24 * Math.sin(a * 2 + turn) + 0.13 * Math.cos(5 * a + phase) + 0.18 * (rand() - 0.52)
        );
        const tooth = rand() ** 5;
        const step =
            0.25 * Math.sin(a + phase) + 0.15 * Math.cos(5 * a + turn) + 0.32 * (rand() - 0.5) + 0.29 * tooth;
        // 朝上的潮湿树皮与贴地一侧都有苔藓，侵入断面的深浅沿外缘变化。
        const moss = 0.56 * up + 0.77 * wet + 0.23 * Math.cos(4 * a + phase) + 0.24 * rand();
        const streak = (0.77 + 0.33 * rand()) * (1 - 0.32 * wet);
        const row = [];
        for (const ring of rings) {
            const rim = ring === 1;
            const r = rim ? 1 : ring + (rand() - 0.5) * 0.083;
            const fiber = Math.min(1, Math.max(0, (r - hollow) * 3.4 + 0.5));
            const ridge = 1 - Math.abs(2 * fiber - 1);
            const split = (rand() - 0.5) * (rim ? 0.065 : 0.16 + ridge * 0.21);
            const height = step * r - depth * (1 - fiber) * (1 - 0.36 * r) + split;
            const p = center.clone().addScaledVector(radial, r * (1 - erosion)).addScaledVector(axis, radius * height);
            if (rim) {
                p.toArray(batch.xyz, (offset + j) * 3);
                if (j === 0) p.toArray(batch.xyz, (offset + n) * 3);
            }
            const bark = ring > 0.89;
            const overgrown = r > 1.12 - 0.54 * moss;
            const tint = overgrown ? 0x596135 : rim ? 0x413a2c : bark ? 0x655744 : 0x978771;
            row.push({p, u: x * r, v: y * r, tint, shade: streak * (0.46 + 0.54 * fiber), ridge});
        }
        spokes.push(row);
    }

    // 依据相邻纤维的实际落差计算法线，木刺随断面转向，根部埋进边材。
    const cross = new Vector3();
    const slope = new Vector3();
    for (let j = 0; j < n; j++) {
        const row = spokes[j];
        const prev = spokes[(j + n - 1) % n];
        const next = spokes[(j + 1) % n];
        for (const [i, point] of row.entries()) {
            cross.subVectors(next[i].p, prev[i].p);
            slope.subVectors(row[i + 1]?.p || point.p, row[i - 1]?.p || core);
            const normal = slope.cross(cross).normalize();
            if (normal.dot(axis) < 0) normal.negate();
            point.id = add(point.p, normal, point.u, point.v, point.tint, point.shade);
        }
    }
    for (let j = 0; j < n; j++) {
        const row = spokes[j];
        const next = spokes[(j + 1) % n];
        batch.indices.push(middle, row[0].id, next[0].id);
        for (let i = 1; i < row.length; i++) {
            const a = row[i - 1],
                b = row[i],
                c = next[i - 1];
            batch.quad(a.id, b.id, c.id, next[i].id);
            if (i < 2 || i > 5 || rand() > 0.18 + 0.14 * b.ridge) continue;
            const tip = b.p.clone().lerp(a.p, 0.3).addScaledVector(axis, radius * (0.07 + 0.22 * rand()));
            tip.addScaledVector(slope.subVectors(b.p, center).normalize(), radius * (rand() * 0.28 - 0.09));
            const k = add(tip, axis, b.u, b.v, 0xa0937e, 0.76 + rand() * 0.21);
            const root = add(a.p, axis, a.u, a.v, 0x574b3a, a.shade);
            batch.indices.push(root, b.id, k, b.id, c.id, k, c.id, root, k);
        }
    }
}
