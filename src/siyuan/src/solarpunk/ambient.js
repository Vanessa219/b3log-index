import {Data3DTexture, LinearFilter, RGBAFormat} from "three";
import {yieldToPage} from "../forest/math.js";
import {finish} from "./geometry.js";

// 只覆盖能走到的近景。每个格点存天空被周围结构遮挡的比例，和定向阳光的阴影分开。
export const extent = [20, 112, 8],
    start = [-7, -16, -0.8];
const directions = [
    [0, 0],
    [2, 0],
    [-2, 0],
    [0, 2],
    [0, -2],
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
];

// 从三角形的顶点扫向最短边，细栏杆只需要沿长边采样。玻璃和移动物件不进入静态体积。
export function raster(geometry, volume, width, length, height, scale, origin = start) {
    const peak = volume instanceof Uint8Array ? 255 : 1;
    const {position, tint} = geometry.attributes,
        index = geometry.index.array;
    const p = position.array,
        colors = tint.array;
    const plot = (x, s, y, density) => {
        if (x < 0 || x >= width || s < 0 || s >= length || y < 0 || y >= height) return;
        const key = ((y | 0) * length + (s | 0)) * width + (x | 0);
        if (volume[key] < density * peak) volume[key] = density * peak;
    };
    const span = (a, b) =>
        Math.max(Math.abs(p[a] - p[b]), Math.abs(p[a + 1] - p[b + 1]), Math.abs(p[a + 2] - p[b + 2]));
    const {start: first, count: size} = geometry.drawRange;
    const end = Math.min(index.length, first + size);
    for (let j = first; j < end; j += 3) {
        let a = index[j] * 3,
            b = index[j + 1] * 3,
            c = index[j + 2] * 3;
        const type = colors[index[j] * 4 + 3];
        if (type === finish.paving || type === finish.lamp || type === finish.sky) continue;
        if (
            Math.min(p[a + 1], p[b + 1], p[c + 1]) > 7.2 ||
            Math.max(p[a + 1], p[b + 1], p[c + 1]) < 0.035 ||
            Math.min(p[a], p[b], p[c]) > 13 ||
            Math.max(p[a], p[b], p[c]) < -7 ||
            Math.max(p[a + 2], p[b + 2], p[c + 2]) < -96 ||
            Math.min(p[a + 2], p[b + 2], p[c + 2]) > -start[1]
        )
            continue;
        const ab = span(a, b),
            ac = span(a, c),
            bc = span(b, c);
        const shortest = Math.min(ab, ac, bc);
        const count = Math.ceil(Math.max(ab, ac, bc) * scale * 1.24);
        if (!count) continue;
        const edge = shortest * scale;
        const fraction = type === finish.bough ? 0.18 : type === finish.crop ? 0.28 :
            type === finish.sprig ? 0.21 : Math.min(0.94, 0.19 + edge * 1.06);
        // 小于格距的叶片、细枝只需要三个顶点。这与下方扫描在 count=1 时的三个采样点一致。
        if (count === 1) {
            plot((p[a] - origin[0]) * scale, (-p[a + 2] - origin[1]) * scale, (p[a + 1] - origin[2]) * scale, fraction);
            plot((p[b] - origin[0]) * scale, (-p[b + 2] - origin[1]) * scale, (p[b + 1] - origin[2]) * scale, fraction);
            plot((p[c] - origin[0]) * scale, (-p[c + 2] - origin[1]) * scale, (p[c + 1] - origin[2]) * scale, fraction);
            continue;
        }
        if (shortest === ab) {
            const t = c;
            c = a;
            a = t;
        } else if (shortest === ac) {
            const t = b;
            b = a;
            a = t;
        }
        const x = (p[a] - origin[0]) * scale,
            s = (-p[a + 2] - origin[1]) * scale,
            y = (p[a + 1] - origin[2]) * scale;
        const dx = (p[b] - p[a]) * scale,
            ds = (p[a + 2] - p[b + 2]) * scale,
            dy = (p[b + 1] - p[a + 1]) * scale;
        const ex = (p[c] - p[b]) * scale,
            es = (p[b + 2] - p[c + 2]) * scale,
            ey = (p[c + 1] - p[b + 1]) * scale;
        plot(x, s, y, fraction);
        for (let row = 1; row <= count; row++) {
            const t = row / count;
            const steps = Math.max(1, Math.ceil(t * edge * 1.22));
            for (let k = 0; k <= steps; k++) {
                const f = (t * k) / steps;
                plot(x + t * dx + ex * f, s + t * ds + es * f, y + t * dy + ey * f, fraction);
            }
        }
    }
}

// 格点的 R 通道存天空遮挡，GBA 存局部灯光的 RGB。每盏灯只访问能照到的盒子。
function illuminate(lights, volume, solid, width, length, height, scale) {
    const stride = width * length;
    for (const {point, aim, color, reach, power} of lights) {
        const x0 = (point.x - start[0]) * scale - 0.5;
        const s0 = (-point.z - start[1]) * scale - 0.5;
        const y0 = (point.y - start[2]) * scale - 0.5;
        const radius = reach * scale;
        const r2 = radius * radius;
        const r = color >> 16,
            g = (color >> 8) & 255,
            b = color & 255;
        const begin = (p) => Math.max(0, Math.ceil(p - radius));
        const limit = (p, n) => Math.min(n, Math.floor(p + radius) + 1);
        const xMin = begin(x0),
            xEnd = limit(x0, width);
        const sMin = begin(s0),
            sEnd = limit(s0, length);
        const top = limit(y0, height);
        for (let y = begin(y0); y < top; y++) {
            const dy = y - y0;
            for (let s = sMin; s < sEnd; s++) {
                const ds = s - s0;
                const span = dy * dy + ds * ds;
                if (span >= r2) continue;
                for (let x = xMin; x < xEnd; x++) {
                    const dx = x - x0;
                    const d2 = span + dx * dx;
                    if (d2 >= r2) continue;
                    const angle = Math.max(0, (aim.x * dx + aim.y * dy - aim.z * ds) / Math.sqrt(d2 + 0.22));
                    const f = d2 / r2;
                    let flux = (power * (0.15 + 0.85 * angle) * (1 - f) * (1 - f)) / (1 + 3.6 * f);
                    // 采样灯具和受光点之间的遮挡，保留一小部分间接光。
                    for (let j = 1; j <= 3 && flux > 0.004; j++) {
                        const t = j * 0.25;
                        const u = Math.round(x0 + dx * t),
                            v = Math.round(s0 + ds * t),
                            h = Math.round(y0 + dy * t);
                        if (u >= 0 && u < width && v >= 0 && v < length && h >= 0 && h < height)
                            flux *= 1 - 0.576 * solid[h * stride + v * width + u];
                    }
                    const k = 4 * (y * stride + s * width + x);
                    volume[k + 1] = Math.min(255, volume[k + 1] + Math.round(flux * r));
                    volume[k + 2] = Math.min(255, volume[k + 2] + Math.round(flux * g));
                    volume[k + 3] = Math.min(255, volume[k + 3] + Math.round(flux * b));
                }
            }
        }
    }
}

// 场景和店铺的光照体积都是一次性烘焙。保留尺寸和采样方式，显卡接收后释放体素数组。
export function volumeTexture(data, size, format = RGBAFormat) {
    const map = new Data3DTexture(data, ...size);
    map.format = format;
    map.magFilter = map.minFilter = LinearFilter;
    map.onUpdate = (texture) => { texture.image.data = null; };
    map.needsUpdate = true;
    return map;
}

// 近景分批生成时顺手写入遮挡，和远景线程、贴图加载并行，避免首帧前集中遍历全部三角形。
export function ambientVolume(renderer) {
    const gl = renderer.getContext();
    const scale = Math.min(5, Math.floor(gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) / extent[1]));
    const [width, length, height] = extent.map((size) => Math.round(size * scale));
    const solid = new Float32Array(width * length * height);
    const lamps = [];
    function add(mesh, bounds, lights) {
        if (lights?.length) lamps.push(lights);
        if (
            mesh.material.transparent ||
            bounds.min.y > 7.2 ||
            bounds.max.y <= 0.035 ||
            bounds.min.x > 13 ||
            bounds.max.x < -7 ||
            bounds.max.z < -96 ||
            bounds.min.z > -start[1]
        )
            return;
        raster(mesh.geometry, solid, width, length, height, scale);
    }
    return {add, finish: signal => integrate(solid, lamps, width, length, height, scale, signal)};
}

async function integrate(solid, lamps, width, length, height, scale, signal) {
    const stride = width * length;
    // 沿九个倾角由顶至底积分透光率。只需两层工作缓冲，锥形采样让遮挡随距离变软。
    const result = new Uint8Array(solid.length);
    let upper = new Float32Array(stride),
        lower = new Float32Array(stride);
    for (const [dx, ds] of directions) {
        await yieldToPage();
        if (signal.aborted) return;
        const offset = dx + ds * width;
        const decay = Math.exp(-Math.hypot(1, dx, ds) / (scale * 2.55));
        upper.fill(0);
        for (let y = height - 1; y >= 0; y--) {
            for (let s = 3; s < length - 3; s++) {
                let at = y * stride + s * width + 3;
                const end = s * width + width - 3;
                for (let i = s * width + 3; i < end; i++, at++) {
                    const k = i + offset;
                    const shadow =
                        decay *
                        (upper[k] * 0.52 + (upper[k - 1] + upper[k + 1] + upper[k - width] + upper[k + width]) * 0.12);
                    const occluder = solid[at];
                    lower[i] = shadow + (1 - shadow) * occluder;
                    result[at] += Math.round(28 * shadow);
                }
            }
            const t = upper;
            upper = lower;
            lower = t;
        }
    }
    const probes = new Uint8Array(4 * result.length);
    for (let i = 0; i < result.length; i++) probes[i * 4] = result[i];
    for (const lights of lamps) {
        if (signal.aborted) return;
        illuminate(lights, probes, solid, width, length, height, scale);
        await yieldToPage();
    }
    return volumeTexture(probes, [width, length, height]);
}
