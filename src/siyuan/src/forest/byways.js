import {CatmullRomCurve3, MathUtils, Vector3} from "three";

// 岔路只占据林下的地表，不参与滚动路线。控制点依次为横向位置、纵向位置、小径半宽和路面标高。
function footpath(points) {
    const path = new CatmullRomCurve3(points.map(([x, z, r]) => new Vector3(x, r, z)));
    const samples = path.getPoints(32);
    const grades = new CatmullRomCurve3(points.map(([x, z, , height]) => new Vector3(x, height, z))).getPoints(32);
    const segments = samples.slice(1).map((b, i) => {
        const a = samples[i];
        const x = b.x - a.x,
            z = b.z - a.z;
        return {a, x, z, lengthSq: x * x + z * z, dr: b.y - a.y, h: grades[i].y, dh: grades[i + 1].y - grades[i].y};
    });
    return {start: samples[0].z + 2, end: samples[samples.length - 1].z - 2, segments};
}

const paths = [
    footpath([
        [0.34, 14.72, 0.64, 1.034],
        [1.71, 13.84, 0.54, 0.921],
        [2.64, 13.33, 0.47, 0.832],
        [2.99, 12.28, 0.42, 0.788],
        [3.52, 11.45, 0.39, 0.821],
        [4.85, 10.75, 0.33, 0.957],
        [5.07, 9.43, 0.24, 1.103],
        [5.82, 8.57, 0, 1.14],
    ]),
    footpath([
        [-1.56, -42.31, 0.55, 2.076],
        [-3.11, -43.51, 0.495, 1.991],
        [-4.48, -44.48, 0.45, 1.959],
        [-4.82, -45.23, 0.42, 1.928],
        [-4.68, -46.26, 0.37, 1.906],
        [-4.82, -47.1, 0.34, 1.897],
        [-5.57, -47.69, 0.265, 1.916],
        [-6.75, -48.12, 0, 1.93],
    ]),
];

// 只在生成场景时计算。土壤的过渡带、石块和植被共用同一条弯曲的路肩。
export function nearest(x, z) {
    let squared = 4,
        near;
    for (const path of paths) {
        if (z > path.start || z < path.end) continue;
        for (const segment of path.segments) {
            const {a, x: dx, z: dz, lengthSq, dr, h, dh} = segment;
            const t = MathUtils.clamp(((x - a.x) * dx + (z - a.z) * dz) / lengthSq, 0, 1);
            const u = a.x + t * dx,
                w = a.z + t * dz;
            const d = (x - u) ** 2 + (z - w) ** 2;
            if (d >= squared) continue;
            near = {x: u, z: w, r: a.y + t * dr, height: h + t * dh};
            squared = d;
        }
    }
    if (near) near.distance = Math.sqrt(squared);
    return near;
}

export function pathEdge(x, z) {
    const p = nearest(x, z);
    return p ? p.distance - p.r : 2;
}
