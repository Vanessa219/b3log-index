import {grow, Indices, Vertices} from "../vertices.js";
import {
    BufferGeometry, CatmullRomCurve3, DataUtils, DynamicDrawUsage, Float16BufferAttribute,
    Float32BufferAttribute, Matrix4, Mesh, StaticDrawUsage, Vector3,
} from "three";
import {fracture} from "./fracture.js";
import {random, tau} from "./math.js";
import {shadowReach} from "./sun.js";
import {Sprig} from "./textures.js";

export const v = (x, y, z) => new Vector3(x, y, z);
const up = v(0, 1, 0);
export const Surface = {
    skin: -1,
    plain: 0,
    bark: 1,
    rock: 2,
    earth: 3,
    fur: 4,
    fungus: 5,
    hare: 6,
    trail: 7,
    timber: 8,
    petal: 9,
    pollen: 10,
    rope: 11,
    endgrain: 12,
    post: 13,
    pelt: 14,
    eye: 15,
};

// 树叶背光的亮度可以超过 1，树皮的材质参数也有负值。半精度保留范围和整数编号。
function halfAttribute(data, count, size) {
    const attribute = new Float16BufferAttribute(count * size, size);
    const {array} = attribute;
    if (typeof Float16Array === "function") {
        new Float16Array(array.buffer).set(data.subarray(0, array.length));
    } else {
        for (let i = 0; i < array.length; i++) array[i] = DataUtils.toHalfFloat(data[i]);
    }
    return attribute;
}

// 受力弯曲的枝干、松鼠的尾巴都是逐节转动。每节只展开一次旋转矩阵，法线不受平移影响。
export function bindSections({position, normal}) {
    const points = position.array, vectors = normal.array;
    const rest = points.slice(), normals = vectors.slice();
    const matrix = new Matrix4();
    return (base, rotation, center, start, end, vertices) => {
        const m = matrix.makeRotationFromQuaternion(rotation).elements;
        for (let i = start; i < end; i++) {
            const k = 3 * (vertices ? vertices[i] : i);
            const x = rest[k] - base.x, y = rest[k + 1] - base.y, z = rest[k + 2] - base.z;
            points[k] = m[0] * x + m[4] * y + m[8] * z + center.x;
            points[k + 1] = m[1] * x + m[5] * y + m[9] * z + center.y;
            points[k + 2] = m[2] * x + m[6] * y + m[10] * z + center.z;
            const a = normals[k], b = normals[k + 1], c = normals[k + 2];
            vectors[k] = m[0] * a + m[4] * b + m[8] * c;
            vectors[k + 1] = m[1] * a + m[5] * b + m[9] * c;
            vectors[k + 2] = m[2] * a + m[6] * b + m[10] * c;
        }
    };
}

// 将同一片林地的实体和透光的枝叶分别合批。相邻面共享顶点，细分轮廓时避免重复上传属性。
class Batch extends Vertices {
    constructor(reach) {
        super();
        this.reach = reach;
        this.nearest = -Infinity;
        this.farthest = Infinity;
        this.colors = new Float32Array();
        this.effects = new Float32Array();
        this.indices = new Indices();
    }
    reserve(size) {
        super.reserve(size);
        this.colors = grow(this.colors, size * 3);
        this.effects = grow(this.effects, size * 4);
    }
    vertex(p, n, u, w, color, shade, green, wind, kind) {
        const i = this.append(p, n, u, w);
        const k = shade / 255;
        this.colors[3 * i] = ((color >> 16) & 255) * k;
        this.colors[3 * i + 1] = ((color >> 8) & 255) * k;
        this.colors[3 * i + 2] = (color & 255) * k;
        this.effects[4 * i] = green;
        this.effects[4 * i + 1] = wind;
        this.effects[4 * i + 2] = kind;
        this.effects[4 * i + 3] = this.reach;
        this.nearest = Math.max(this.nearest, p.z);
        this.farthest = Math.min(this.farthest, p.z);
        return i;
    }
    quad(a, b, c, d) {
        this.indices.push(a, b, c, b, c, d);
    }
    // 从根到梢逐渐增加弯曲量。花盘保持完整，茎上的叶片还可在自身的连接点上摆动。
    bendStem(begin, ground, height = 1, tip = 0.042) {
        for (let i = begin; i < this.count; i++) {
            const h = Math.max(0, Math.min(1, (this.positions[i * 3 + 1] - ground) / height));
            this.effects[i * 4 + 1] += tip * h * h;
        }
    }
    geometry(usage = StaticDrawUsage) {
        const geom = new BufferGeometry();
        // 位置和跨地块的展开坐标保留全精度，着色时法线还会再次归一化。
        geom.setAttribute("position", new Float32BufferAttribute(this.xyz, 3).setUsage(usage));
        // 动物蒙皮和受力的树枝每帧都要读写法线，在 CPU 上直接使用浮点数，避免逐点拆装半精度。
        const normals = usage === DynamicDrawUsage
            ? new Float32BufferAttribute(this.normals.subarray(0, this.count * 3), 3)
            : halfAttribute(this.normals, this.count, 3);
        geom.setAttribute("normal", normals.setUsage(usage));
        geom.setAttribute("uv", new Float32BufferAttribute(this.uv, 2));
        geom.setAttribute("pigment", halfAttribute(this.colors, this.count, 3));
        geom.setAttribute("effect", halfAttribute(this.effects, this.count, 4));
        geom.setIndex(this.indices.attribute(this.count));
        return geom;
    }
    mesh(mat, usage) {
        const mesh = new Mesh(this.geometry(usage), mat);
        mesh.layers.enable(1);
        // 半透明的翅膀和水下游鱼需与身后景物混合，不能提前写入深度。
        if (!mat.transparent) mesh.layers.enable(2);
        return mesh;
    }
}

export class Patch {
    constructor(seed, surface = Surface.plain, reach = 0, grove) {
        this.grove = grove;
        this.rand = random(seed);
        this.surface = surface;
        this.solid = new Batch(reach);
        this.sprays = new Batch(reach);
    }
    mesh(mat, usage) {
        const mesh = this.solid.mesh(mat.solid, usage);
        if (this.sprays.indices.length) {
            const leaves = this.sprays.mesh(mat.foliage, usage);
            leaves.renderOrder = 2;
            mesh.add(leaves);
        }
        return mesh;
    }
    // 以实际枝梢和草尖为界，等整片地块在着色器中完全淡出后才停止绘制。
    plant(scene, mat) {
        return this.plantMesh(scene, this.mesh(mat));
    }
    plantMesh(scene, mesh) {
        scene.add(mesh);
        const near = Math.max(this.solid.nearest, this.sprays.nearest) + 0.25;
        const back = Math.min(this.solid.farthest, this.sprays.farthest) - 4;
        const limit = near + this.solid.reach;
        // 远处的小物件直接随颜色写深度。进入渐隐区后，预绘制本来也会丢弃这些片元。
        const depthLimit = near + Math.min(13, this.solid.reach * 0.63);
        const shadowLimit = shadowReach(this.solid, this.sprays);
        return (z) => {
            const visible = z < limit;
            const casts = z < shadowLimit;
            const depth = z < depthLimit;
            mesh.visible = z > back && (visible || casts);
            if (!mesh.visible || (mesh.layers.isEnabled(0) === visible && mesh.layers.isEnabled(1) === casts &&
                mesh.layers.isEnabled(2) === depth)) return;
            mesh.traverse((part) => {
                part.layers.disableAll();
                if (visible) part.layers.enable(0);
                if (depth) part.layers.enable(2);
                if (casts) part.layers.enable(1);
            });
        };
    }
    face(a, b, c, color, shade = 1, green = 0) {
        const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
        const add = (p) => this.solid.vertex(p, normal, 0, 0, color, shade, green, 0, this.surface);
        this.solid.indices.push(add(a), add(b), add(c));
    }
    // 旋转椭球用于卵石、花蕊和动物细部。石块的形变在经线接缝处连续。
    oval(o, rx, ry, rz, color, green = 0, n = 10, rough = 0, kind = this.surface, tilt = 0) {
        const steps = Math.max(3, Math.ceil(n * 0.57));
        const seed = this.rand() * tau;
        const dir = v(0, 0, 1);
        for (let i = 0; i <= steps; i++) {
            const t = i / steps,
                lat = Math.PI * (t - 0.5),
                h = Math.sin(lat),
                r = Math.cos(lat);
            for (let j = 0; j <= n; j++) {
                const a = (tau * j) / n,
                    x = r * Math.cos(a),
                    z = r * Math.sin(a);
                const d =
                    1 +
                    rough *
                        r *
                        (0.35 * Math.sin(3 * a + seed + lat) +
                            0.18 * Math.cos(5 * a + 2 * lat) +
                            0.39 * Math.sin(2 * a - 3 * lat));
                const p = v(x * rx * d, ry * h * (0.66 + 0.34 * d), rz * z * d);
                const normal = v(x / rx, h / ry, z / rz).normalize();
                if (tilt) {
                    p.applyAxisAngle(dir, tilt);
                    normal.applyAxisAngle(dir, tilt);
                }
                const shade = kind === Surface.rock ? 0.76 + 0.23 * t : 1;
                const k = this.solid.vertex(p.add(o), normal, j / n, t, color, shade, green, 0, kind);
                if (i && j) {
                    // 两极的顶点重合，每格只保留有面积的三角形。
                    if (i !== 1) this.solid.indices.push(k - n - 2, k - n - 1, k - 1);
                    if (i !== steps) this.solid.indices.push(k - n - 1, k - 1, k);
                }
            }
        }
    }
    // 沿曲线平行移动截面，保持弯曲树枝的纹路连续。腿部和颈部使用同样的变径曲面。
    tube(path, radii, color, n = 8, segments = path.length * 2, kind = this.surface, cut = false) {
        const curve = new CatmullRomCurve3(path);
        let tangent = curve.getTangent(0);
        let right = tangent
            .clone()
            .cross(Math.abs(tangent.z) > 0.88 ? v(1, 0, 0) : v(0, 0, 1))
            .normalize();
        const tree = kind === Surface.bark;
        const post = kind === Surface.post;
        // 树干环向恰好绕回整数个纹理周期，避免迎光面出现纵向接缝。
        const repeat = post ? 1 : tree ? Math.max(1, Math.round(tau * radii[0] * 0.67)) : Math.max(0.15, tau * radii[0]);
        const phase = tree ? path[0].z * 3.8 + path[0].x * 4.5 : 0;
        let length = 0,
            first,
            prev;
        for (let i = 0; i <= segments; i++) {
            const t = i / segments,
                p = curve.getPoint(t),
                scaled = t * (radii.length - 1),
                j = Math.min(Math.floor(scaled), radii.length - 2);
            const r = radii[j] + (radii[j + 1] - radii[j]) * (scaled - j);
            tangent = curve.getTangent(t);
            const side = tangent.clone().cross(right).normalize();
            right = side.clone().cross(tangent).normalize();
            if (prev) length += p.distanceTo(prev);
            prev = p;
            for (let k = 0; k <= n; k++) {
                const a = (k * tau) / n;
                const normal = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a));
                // 树干横截面的纵向起伏随枝干延伸，树根附近轮廓更深。
                const old = tree && n >= 9;
                const angle = a + phase + 0.061 * length;
                const knots = Math.sin(3 * angle + 1.26 * length);
                const folds = old
                    ? 0.073 * Math.sin(5 * angle + 0.6 * knots) +
                      0.036 * Math.cos(3 * angle - length * 0.86) +
                      0.024 * Math.sin(8 * angle + length * 0.54 + phase)
                    : post
                      ? 0.039 * Math.sin(5 * a + path[0].z * 2.71 + length) + 0.021 * Math.sin(8 * a - length)
                      : 0;
                const point = p.clone().addScaledVector(normal, r * (1 + folds));
                if (old) {
                    const slope =
                        0.29 * Math.cos(5 * angle + 0.6 * knots) -
                        0.106 * Math.sin(3 * angle - length * 0.86) +
                        0.155 * Math.cos(8 * angle + length * 0.54 + phase);
                    normal
                        .addScaledVector(right, Math.sin(a) * slope)
                        .addScaledVector(side, -Math.cos(a) * slope)
                        .normalize();
                }
                const idx = this.solid.vertex(
                    point,
                    normal,
                    (repeat * k) / n + phase,
                    post ? p.y - path[1].y : length + phase,
                    color,
                    1,
                    tree ? (cut ? -1 : 0.5 + 0.5 * Math.sin(phase)) : post ? Math.sin(path[0].z * 1.3 + path[0].x) : 0,
                    0,
                    kind
                );
                if (i && k) this.solid.quad(idx - n - 2, idx - n - 1, idx - 1, idx);
            }
            if (cut && (i === 0 || i === segments)) {
                // 等侧面连完再封口，避免把末端的顶点接到下一圈树皮上。
                const offset = this.solid.xyz.length / 3 - n - 1;
                if (!i) first = {offset, p, tangent: tangent.clone().negate()};
                else {
                    this.end(first.offset, first.p, first.tangent, n, radii[0], tree);
                    this.end(offset, p, tangent, n, r, tree);
                }
            }
        }
        return curve;
    }
    end(offset, center, normal, n, radius, bark) {
        if (bark) {
            fracture(this.solid, offset, center, normal, n, radius, Surface.endgrain);
            return;
        }
        // 桥桩顶面沿年轮开裂，外圈磨圆的程度随切面方位变化。
        const seed = Math.sin(center.x * 17.57 + center.z * 33.41);
        const color = 0xac916e;
        const add = (p, u, w, tint, shade) =>
            this.solid.vertex(p, normal, u, w, tint, shade, seed, 0, Surface.endgrain);
        const middle = add(center, 0, 0, color, 1);
        for (let j = 0; j <= n; j++) {
            const a = (j * tau) / n;
            const edge = v().fromArray(this.solid.xyz, (offset + j) * 3);
            const d = edge.distanceTo(center) / radius,
                x = Math.cos(a) * d,
                y = Math.sin(a) * d;
            const rim = 0.89 + 0.041 * Math.sin(5 * a + seed * 4.71);
            const inset = center.clone().lerp(edge, rim);
            const ridge = inset.clone().addScaledVector(normal, radius * (0.043 + 0.032 * Math.sin(6 * a + seed)));
            const k = add(inset, x * rim, y * rim, color, 1);
            add(ridge, x * rim, y * rim, color, 0.9);
            add(edge, x, y, 0x896748, 0.89);
            if (j) {
                this.solid.indices.push(middle, k - 3, k);
                this.solid.quad(k - 3, k - 2, k, k + 1);
                this.solid.quad(k - 2, k - 1, k + 1, k + 2);
            }
        }
    }
    limb(a, b, ra, rb, color, n = 6) {
        this.tube([a, b], [ra, rb], color, n, 1);
    }
    // 一个叶簇沿枝条方向生长。中脊弯曲且两侧略向下折，风对根部的作用为零。
    spray(p, span, across, kind, color, shade, green, wind, bend = 0, steps = 1, normal = up, baseWind = 0) {
        const alternate = Math.sin(p.z * 52.1 + p.x * 77.1 + span.x * 16.4 + across.z * 87.3) > 0;
        const u0 = (kind % 4) * 0.25,
            v0 = (kind < 4 ? 0 : 0.25) + (alternate ? 0.5 : 0);
        const lean = Math.sin(p.x * 52 + p.z * 35 + span.y * 17);
        const left = across.clone().normalize();
        // 针叶丛沿中轴隆起，两翼向下垂。即使最远的小枝也沿着枝条扭转，侧看仍有起伏。
        const needles = kind === Sprig.needles;
        const ridge = needles
            ? v()
                  .crossVectors(across, span)
                  .normalize()
                  .multiplyScalar(across.length() * 0.17)
            : null;
        if (ridge && ridge.y < 0) ridge.negate();
        const count = steps > 1 || (needles && this.sprays.reach) ? 2 : 1;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const mid = p.clone().addScaledVector(span, t);
            mid.y += 4 * t * (1 - t) * bend;
            for (let j = 0; j <= count; j++) {
                const s = j / count - 0.5;
                const spot = mid.clone().addScaledVector(across, s);
                if (ridge) spot.addScaledVector(ridge, s * (t - 0.5) * lean - 1.48 * Math.abs(s));
                else if (count > 1) spot.y -= Math.abs(s) * bend * 0.35;
                const dir = normal
                    .clone()
                    .addScaledVector(left, s * 0.95)
                    .normalize();
                const k = this.sprays.vertex(
                    spot,
                    dir,
                    u0 + 0.001 + (0.248 * j) / count,
                    v0 + 0.001 + 0.248 * t,
                    color,
                    shade * (0.71 + 0.37 * t + 0.056 * lean),
                    green,
                    baseWind + wind * t * (0.73 + 0.16 * lean),
                    kind + 16
                );
                if (i && j) this.sprays.quad(k - count - 2, k - count - 1, k - 1, k);
            }
        }
    }
    grass(pos, size, tint, flowers = false) {
        const a = this.rand() * Math.PI;
        for (let i = 0; i < 2; i++) {
            const b = a + Math.PI * 0.5 * i;
            const width = size * (1.29 + this.rand() * 0.93);
            this.spray(
                pos,
                v(0.073 * Math.cos(3 * b), size, 0.065 * Math.sin(3 * b)),
                v(Math.cos(b) * width, 0, Math.sin(b) * width),
                flowers ? Sprig.flowers : Sprig.grass,
                tint,
                0.95 + this.rand() * 0.26,
                0.58,
                0.036
            );
        }
    }
    leaf(at, angle, len, rise, color, breadth = 0.3) {
        const dx = Math.cos(angle),
            dz = Math.sin(angle);
        const w = len * breadth * 2.48;
        this.spray(
            at,
            v(dx * len, rise, dz * len),
            v(-dz * w, w * 0.22, dx * w),
            Sprig.leaf,
            color,
            1.02,
            0.9,
            0.035,
            len * 0.28,
            6,
            v(dx * 0.15, 1, dz * 0.77)
        );
    }
    fern(pos, size) {
        for (let j = 0; j < 10; j++) {
            const a = j * 2.4,
                dx = Math.cos(a),
                dz = Math.sin(a),
                len = size * (0.55 + this.rand() * 0.55);
            this.spray(
                pos,
                v(dx * len, len * (0.26 + this.rand() * 0.56), dz * len),
                v(-dz * len * 0.34, len * 0.09, dx * len * 0.34),
                Sprig.fern,
                0x799943,
                0.85 + this.rand() * 0.58,
                0.88,
                0.045,
                len * 0.33,
                3
            );
        }
    }
    flower(p, size, color, tipWind = 0.042 * size * size) {
        const start = this.solid.xyz.length / 3;
        const leaf = this.sprays.xyz.length / 3;
        const k = Math.min(0.029, size * (0.045 + 0.006 * Math.cos(p.x * 4 + p.z * 8))),
            center = p.clone().add(v(size * 0.16, size, 0));
        this.limb(p, center, k * 0.079, k * 0.043, 0x567c36, 4);
        this.leaf(p.clone().lerp(center, 0.44), this.rand() * tau, 0.34 * size, size * 0.18, 0x86a54d);
        const count = 10 + Math.floor(this.rand() * 7);
        const axis = this.rand() * tau;
        const tilt = 0.99 + 0.56 * Math.sin(p.x * 5.33 + p.z * 3.45);
        for (let j = 0; j < count; j++) {
            const a = (j * tau) / count + axis;
            const end = v(Math.cos(a), Math.sin(a) * Math.cos(tilt), -Math.sin(a) * Math.sin(tilt));
            const side = v(-Math.sin(a), Math.cos(a) * Math.cos(tilt), -Math.cos(a) * Math.sin(tilt));
            let last;
            const steps = size < 0.39 ? 3 : 4;
            for (let i = 0; i <= steps; i++) {
                const r = i / steps;
                const pos = center.clone().addScaledVector(end, k * r * (1.49 + 0.125 * Math.sin(a * 7 + axis)));
                pos.y += k * r * r * (0.11 + 0.26 * Math.sin(a * 4 + axis));
                const w = k * (0.054 + 0.225 * Math.sin(Math.PI * r) ** 0.56);
                for (const s of [-1, 1]) {
                    const n = v(end.x * 0.46 * r, Math.sin(tilt) + end.y * 0.34 * r, Math.cos(tilt) + end.z * 0.41 * r);
                    last = this.solid.vertex(
                        pos.clone().addScaledVector(side, s * w),
                        n,
                        s,
                        r,
                        color,
                        0.75 + 0.31 * r,
                        0,
                        0,
                        Surface.petal
                    );
                }
                if (i) this.solid.quad(last - 3, last - 2, last - 1, last);
            }
        }
        this.oval(center, k * 0.43, k * 0.37, k * 0.43, 0xe69713, 0, size < 0.39 ? 5 : 7, 0.13, Surface.pollen);
        this.solid.bendStem(start, p.y, size, tipWind);
        this.sprays.bendStem(leaf, p.y, size, tipWind);
        return center;
    }
}
