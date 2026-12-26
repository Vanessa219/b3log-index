import {decodeBytes} from "./bytes.js";
import {Box3, Frustum, InstancedBufferAttribute, InstancedMesh, Matrix4} from "three";
import {Patch, Surface, v} from "./geometry.js";
import {bend, beach, boulder, bridge, span, streamWidth, streamZ, trailWidth} from "./route.js";
import {at, makeRoom} from "./ground.js";
import {random, tau} from "./math.js";
import {birch, hazel} from "./broadleaf.js";
import {grove} from "./grove.js";
import {nettleStems, understory} from "./understory.js";
import data from "./maps/flora.bin";

const names = [
    "lupine",
    "clover",
    "parsley",
    "tongue",
    "nettle",
    "heather",
    "sedge",
    "bilberry",
    "oats",
    "hazel",
    "birch",
    "moss",
    "lily",
    "cattail",
    "reed",
    "fern",
];
const {abs} = Math;

// 每丛五朵，给宽叶旁的一朵上色。只取图集中的三排花瓣，瓣尖比瓣根更粉，保留金色花蕊。
const pinkLily = v(-0.12, 0.03, 0.48);
function lilyPigment(point, u, w) {
    if (u > 72 || w < 190 || point.distanceToSquared(pinkLily) > 0.12 ** 2) return 0xffffff;
    return w === 190 ? 0xff669e : 0xffe4ed;
}

// 只解码一次，每种植物共享顶点和叶片图集。桦树的枝干与叶片共用变换，分别进入实体和透光材质。
function nursery() {
    const bytes = decodeBytes(data);
    const raw = new Uint16Array(bytes.buffer),
        signed = new Int16Array(bytes.buffer),
        normal = new Int8Array(bytes.buffer);
    const stock = {};
    let cursor = 0;
    for (const [cell, name] of names.entries()) {
        const patch = new Patch(200 + cell, Surface.plain, name === "birch" ? 34 : name === "hazel" ? 26 : 17);
        const groups = raw[cursor++];
        let trunk;
        for (let m = 0; m < groups; m++) {
            const leaf = raw[cursor++],
                count = raw[cursor++],
                indices = raw[cursor++];
            const batch = leaf ? patch.sprays : patch.solid;
            const offset = batch.xyz.length / 3,
                point = v(),
                n = v();
            for (let i = 0; i < count; i++) {
                point.fromArray(signed, cursor).multiplyScalar(1 / 1536);
                n.fromArray(normal, 2 * cursor + 8).normalize();
                const info = bytes[2 * cursor + 11],
                    shade = (info >> 4) / 15,
                    flex = (info & 15) / 15;
                if (leaf) {
                    const x = bytes[2 * cursor + 6], y = bytes[2 * cursor + 7];
                    const u = ((cell % 4) + x / 255) / 4;
                    const w = (Math.floor(cell / 4) + y / 255) / 4;
                    const pigment = name === "lily" ? lilyPigment(point, x, y) : 0xffffff;
                    const wind =
                        name === "lily" || name === "moss" ? 0 : name === "reed" || name === "oats" ? 0.064 : 0.036;
                    batch.vertex(point, n, u, w, pigment, shade, 0, flex * wind, 24);
                } else {
                    const birch = name === "birch";
                    batch.vertex(
                        point,
                        n,
                        normal[2 * cursor + 6] / 12,
                        normal[2 * cursor + 7] / 12,
                        0xffffff,
                        shade,
                        birch ? 2 : 0,
                        flex * 0.05,
                        Surface.bark
                    );
                }
                cursor += 6;
            }
            for (let i = 0; i < indices; i++) batch.indices.push(offset + raw[cursor++]);
        }
        if (!groups) {
            // 越橘和蹄盖蕨按原来的冠幅与高度生成，不再解码废弃的交叉面。
            const width = raw[cursor++] / 1536, height = raw[cursor++] / 1536;
            understory(patch, name, width / 2, height);
        } else if (name === "nettle") {
            nettleStems(patch);
        } else if (name === "hazel" || name === "birch") {
            // 每簇只保留枝条两端的中点。高度非负，额外的一位精度保留原面片的半格偏移。
            const count = raw[cursor++], shoots = [];
            for (let i = 0; i < count * 2; i++, cursor += 3) {
                shoots.push(v(signed[cursor], raw[cursor + 1], signed[cursor + 2]).multiplyScalar(1 / 3072));
            }
            // 阳光下的主干和枝杈仍参与投影，叶簇内部的小枝比阴影贴图的一个像素还细。
            trunk = patch.solid.indices.length;
            if (name === "birch") birch(patch, shoots);
            else hazel(patch, shoots);
        }
        stock[name] = {patch, trunk, sites: []};
    }
    return stock;
}

function instances(scene, mat, {patch, sites, tones, distant, fine, trunk}) {
    const parts = [];
    let sway = 0;
    for (const [batch, material] of [
        [patch.solid, mat.solid],
        [patch.sprays, mat.foliage],
    ]) {
        if (!batch.indices.length) continue;
        const geometry = batch.geometry();
        for (let i = 0; i < batch.count; i++) sway = Math.max(sway, Math.abs(batch.effects[4 * i + 1]));
        const mesh = new InstancedMesh(geometry, material, sites.length);
        // 无色差的树干使用白色，所有植被共用带实例颜色的着色器，避免再编译整套材质。
        mesh.instanceColor = new InstancedBufferAttribute(new Float32Array(sites.length * 3).fill(1), 3);
        // 远岸在投影范围外。梢头的细枝比阴影贴图一个像素还窄，只让上面的叶片投影。
        if (!distant && (!fine || batch === patch.sprays)) mesh.layers.enable(1);
        // 在颜色阶段直接写入深度，跳过第 2 层的深度预绘制。下方按当前镜头逐块剔除。
        mesh.frustumCulled = false;
        if (batch === patch.sprays) mesh.renderOrder = 2;
        scene.add(mesh);
        const tinted = tones && (batch === patch.sprays || !patch.sprays.indices.length);
        const visible = new Int32Array(sites.length).fill(-1);
        parts.push({mesh, tinted, twig: fine && batch === patch.solid, visible, trunk: batch === patch.solid && trunk});
    }
    // 不同镜头共用同一批实例。先剔除整片林地，只检查剩余地块中的树和枝条。
    const reach = patch.solid.reach;
    const tiles = new Map();
    // 先旋转枝叶再求包围盒。旋转整块外接长方体会把树冠外的大片空隙也算进可见范围。
    const point = v();
    const margin = v(1.03, 0.15, 0.47).multiplyScalar(sway).addScalar(0.002);
    for (const [i, matrix] of sites.entries()) {
        const box = new Box3();
        for (const {mesh} of parts) {
            const xyz = mesh.geometry.attributes.position.array;
            for (let j = 0; j < xyz.length; j += 3) box.expandByPoint(point.fromArray(xyz, j).applyMatrix4(matrix));
        }
        box.expandByVector(margin);
        const position = matrix.elements;
        const key = Math.floor(position[12] / 8) + "," + Math.floor(position[14] / 8);
        if (!tiles.has(key)) tiles.set(key, {box: new Box3(), rows: []});
        const tile = tiles.get(key);
        tile.box.union(box);
        tile.rows.push({box, matrix, tone: tones?.[i]});
    }
    // 镜头始终朝步道前方。让近处枝叶先写入深度，三种视角都能跳过被挡住的片元。
    const blocks = Array.from(tiles.values()).sort((a, b) => b.box.max.z - a.box.max.z);
    // 按绘制顺序存成连续数组。包围盒保留双精度，变换和颜色与显卡中的实例属性同精度。
    const boxes = new Float64Array(sites.length * 6);
    const matrices = new Float32Array(sites.length * 16);
    const colors = tones && new Float32Array(sites.length * 3);
    let index = 0;
    for (const tile of blocks) {
        tile.rows.sort((a, b) => b.box.max.z - a.box.max.z);
        tile.first = index;
        for (const {box, matrix, tone} of tile.rows) {
            box.min.toArray(boxes, index * 6);
            box.max.toArray(boxes, index * 6 + 3);
            matrix.toArray(matrices, index * 16);
            if (tone) tone.toArray(colors, index * 3);
            index++;
        }
        tile.end = index;
        tile.rows = null;
    }
    // 按平面法向选最远的角，避免每帧把包围盒复制回临时对象。
    function inside(planes, at) {
        for (let i = 0; i < 6; i++) {
            const {normal: {x, y, z}, constant} = planes[i];
            if (x * boxes[at + (x > 0 ? 3 : 0)] + y * boxes[at + (y > 0 ? 4 : 1)] +
                z * boxes[at + (z > 0 ? 5 : 2)] + constant < 0) return false;
        }
        return true;
    }
    const upload = (attribute, count) => {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, count * attribute.itemSize);
        attribute.needsUpdate = true;
    };
    return (z, frustum, shadow, twigRange) => {
        if (distant && shadow) return;
        for (const part of parts) {
            part.count = 0;
            part.changed = false;
        }
        if (!distant || z < -36) {
            const front = distant || shadow ? -Infinity : z - reach;
            const back = distant ? Infinity : z + 4;
            for (const tile of blocks) {
                const b = tile.box;
                if (b.max.z <= front || b.min.z >= back || !frustum.intersectsBox(b)) continue;
                for (let row = tile.first; row < tile.end; row++) {
                    const at = row * 6;
                    if (boxes[at + 5] <= front || boxes[at + 2] >= back) continue;
                    if (!inside(frustum.planes, at)) continue;
                    for (const part of parts) {
                        // 细梢的叶片始终保留，只有亚像素宽的叶柄在远处省略。
                        if (part.twig && (shadow || boxes[at + 5] < z - twigRange)) continue;
                        const i = part.count++;
                        if (part.visible[i] === row) continue;
                        const matrix = part.mesh.instanceMatrix.array;
                        for (let k = 0; k < 16; k++) matrix[16 * i + k] = matrices[16 * row + k];
                        if (part.tinted) {
                            const tone = part.mesh.instanceColor.array;
                            for (let k = 0; k < 3; k++) tone[3 * i + k] = colors[3 * row + k];
                        }
                        part.visible[i] = row;
                        part.changed = true;
                    }
                }
            }
        }
        for (const {mesh, count, changed, tinted, trunk} of parts) {
            if (shadow && !mesh.layers.isEnabled(1)) continue;
            mesh.visible = count > 0;
            mesh.count = count;
            if (trunk) mesh.geometry.setDrawRange(0, shadow ? trunk : Infinity);
            if (changed) {
                upload(mesh.instanceMatrix, count);
                if (tinted) upload(mesh.instanceColor, count);
            }
        }
    };
}

export function botany(scene, mat) {
    const stock = nursery();
    const rand = random(9017);
    function plant(id, p, size, angle = tau * rand()) {
        const m = new Matrix4().makeRotationY(angle).scale(v(size, size, size));
        if (id === "birch") {
            // 小桦树向林隙舒展，成对的树冠向两侧分开，根部和附生苔藓共用同一个变换。
            const side = Math.sign(p.x - bend(p.z));
            const lean = side * (size > 0.5 ? 0.042 : -0.082) + 0.032 * Math.sin(angle);
            m.premultiply(new Matrix4().makeRotationZ(lean));
        }
        stock[id].sites.push(m.setPosition(p));
        if (id === "birch" && p.z < 9) {
            // 悬垂的苔藓挂在白桦最低的一处分枝，位置随树干旋转和缩放。
            const joint = v(-0.39, 7.08, -1.23).applyMatrix4(m);
            plant("moss", joint, 0.82 * size, angle + 0.81);
        }
        return m;
    }
    function verge(id, z, side, d, size) {
        const x = bend(z) + side * (trailWidth(z) + d);
        const p = makeRoom(at(x, z), id === "hazel" ? 0.91 : 0.42 * size);
        if (p.y < 0.085 || (abs(x) < 1.65 && abs(z - bridge) < span + 0.1)) return;
        if (Math.hypot(p.x - boulder.x, z - boulder.z) < 0.75) return;
        if (side < 0 && abs(z - 16.3) < 0.86 && d < 0.4) return;
        p.y -= Math.min(0.048, size * 0.021);
        plant(id, p, size);
    }
    // 成片的草穗和伞形花序留在向阳坡，树下从低矮地被过渡到蕨丛和多干榛树。
    for (const side of [-1, 1]) {
        for (let z = 31; z > -67; z -= 1.68 + rand() * 1.57) {
            const light = z > 17 || z < -58 || abs(z - bridge) < 8;
            if (light) {
                verge("oats", z, side, 0.59 + rand() * 2.31, 0.59 + 0.44 * rand());
                verge("heather", z + rand(), side, 0.26 + rand(), 0.79 + 0.43 * rand());
                if (rand() < 0.52) verge("parsley", z - 0.68, side, 0.54 + rand(), 0.48 + 0.43 * rand());
            } else {
                verge("bilberry", z, side, 1.72 + rand() * 1.73, 0.87 + rand());
                verge("fern", z - 0.74, side, 3.58 + rand() * 3.22, 0.54 + rand() * 0.39);
                if (rand() < 0.39) verge("nettle", z - 0.53, side, 0.34 + rand(), 0.63 + rand() * 0.52);
            }
        }
        for (let z = 32; z > -66; z -= 4.83 + rand() * 2.65) {
            verge("hazel", z, side, 2.5 + rand() * 2.15, 0.29 + rand() * 0.34);
            verge(z > 16 ? "clover" : "tongue", z - 2.11, side, 0.21 + rand() * 0.4, 0.86 + rand() * 0.51);
        }
    }
    // 白桦只在林缘或溪边成小群出现，树下留出透光的空隙。
    for (const [z, s, d, size] of [
        [22.57, -1, 3.1, 0.63],
        [22.1, -1, 3.96, 0.46],
        [17.92, 1, 4.96, 0.7],
        [1.38, -1, 3.09, 0.48],
        [-3.88, 1, 2.17, 0.54],
        [-4.26, 1, 2.78, 0.42],
        [-14.49, -1, 3.85, 0.5],
        [-25.7, 1, 3.36, 0.57],
        [-27.1, 1, 3.9, 0.37],
        [-36.4, -1, 3.5, 0.48],
        [-46.94, 1, 3.47, 0.58],
        [-59.3, -1, 4.75, 0.53],
        [-62.77, 1, 3.41, 0.64],
        [-64.76, 1, 3.96, 0.41],
    ]) {
        verge("birch", z, s, d, size);
    }
    for (const [z, s] of [
        [25.2, 1],
        [20.5, -1],
        [16.8, 1],
        [3.6, 1],
        [-7.8, -1],
        [-15.9, 1],
        [-34.3, -1],
        [-48.2, 1],
        [-61.5, -1],
        [-67.41, 1],
    ]) {
        verge("lupine", z, s, 0.63, 0.86);
        verge("lupine", z - 0.4, s, 1.05, 0.62);
        verge("clover", z + 0.21, s, 0.23, 0.94);
    }
    // 睡莲朝外宽叶的叶心用模型坐标记录，合并重复顶点或重排索引不影响蛙的落脚点。
    const leafCenter = v(69, 15, 724).multiplyScalar(1 / 1536);
    const lilyPads = [];
    function lilies(p, size, angle) {
        const matrix = plant("lily", p, size, angle);
        const center = leafCenter.clone().applyMatrix4(matrix);
        lilyPads.push({center, size});
    }
    // 岸边留出视线和浅滩。苔草、香蒲靠水扎根，睡莲只落在水面上。
    for (const s of [-1, 1]) {
        for (let i = 0; i < 10; i++) {
            const x = s * (1.91 + i * 0.82 + rand() * 0.49);
            for (const lake of [false, true]) {
                const side = lake ? 1 : i % 2 ? -1 : 1;
                const z = lake ? beach(x) : streamZ(x) + side * streamWidth(x);
                const bank = at(x, z + side * 0.44);
                if (bank.y > 0) plant("sedge", bank, 0.6 + rand() * 0.6);
                if (abs(x) > 3.1 && i % 2 === 0) plant("reed", v(x, -0.13, z - side * 0.17), 0.42 + rand() * 0.33);
                if (i % 3 === 1) plant("cattail", v(x, -0.09, z - side * 0.047), 0.39 + rand() * 0.26);
            }
        }
        // 左侧避开岸边的芦苇，右侧的叶丛稍靠近岸。
        if (s < 0) lilies(v(-2.58, 0.013, beach(-2.58) - 2.23), 0.82);
        else lilies(v(2.86, 0.013, beach(2.86) - 2.53), 0.96);
        plant("lily", v(s * 5.46, 0.019, beach(s * 5.46) - 1.73), 1.11);
        plant("lily", v(s * 3.56, 0.016, streamZ(s * 3.56) - s * 0.83), 0.8);
    }
    // 近岸这丛在竖屏视野内，中间留出月光的倒影。
    lilies(v(-1.24, 0.014, beach(-1.24) - 1.24), 1.03, 0.57);
    const groups = Object.values(stock)
        .filter((entry) => entry.sites.length)
        .map((entry) => instances(scene, mat, entry));
    const trees = grove();
    return {
        trees,
        lilyPads,
        finish() {
            for (const entry of trees.groups) {
                if (entry.sites.length) groups.push(instances(scene, mat, entry));
            }
            return drawGroups(groups);
        },
    };
}

// 绘制时只保留分组后的实例，不让每帧执行的闭包继续持有苗圃生成时的高精度顶点。
function drawGroups(groups) {
    const frustum = new Frustum(),
        projection = new Matrix4();
    return (z, camera, twigRange = Infinity) => {
        if (camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
        frustum.setFromProjectionMatrix(
            projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        );
        for (const draw of groups) draw(z, frustum, camera.isOrthographicCamera, twigRange);
    };
}
