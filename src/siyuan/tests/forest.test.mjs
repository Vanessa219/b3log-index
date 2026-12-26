import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import {test} from "node:test";
import {
    Box3, Color, DoubleSide, DynamicDrawUsage, Group, Matrix4, Mesh, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera,
    Quaternion, Raycaster, Vector2, Vector3, Vector4,
} from "three";

// 还原 webpack.forest.js 的内联资源规则，在 Node 中直接执行场景的蒙皮和运动代码。
const forest = new URL("../src/forest/", import.meta.url).href;
const hooks = registerHooks({
    load(url, context, next) {
        if (!url.startsWith(forest)) return next(url, context);
        if (url.endsWith(".bin")) {
            const data = readFileSync(new URL(url), "base64");
            return {
                format: "module",
                source: `export default "data:application/octet-stream;base64,${data}";`,
                shortCircuit: true,
            };
        }
        return next(url, {...context, format: "module"});
    },
});
const {releaseStaticBuffers} = await import("../src/vertices.js");
const {bindSections, Patch, Surface} = await import("../src/forest/geometry.js");
const {cityDensity, frameBudget} = await import("../src/forest/performance.js");
const {compileForest} = await import("../src/forest/precompile.js");
const {materials} = await import("../src/forest/materials.js");
const {lakeBirds} = await import("../src/forest/gulls.js");
const {trail} = await import("../src/forest/trail.js");
const {wildlife} = await import("../src/forest/life.js");
const {mountains} = await import("../src/forest/range.js");
const {grazers} = await import("../src/forest/grazers.js");
const {insects} = await import("../src/forest/insects.js");
const {ground} = await import("../src/forest/ground.js");
const {frameReflection} = await import("../src/forest/lake.js");
const {lens} = await import("../src/forest/lens.js");
const {school} = await import("../src/forest/koi.js");
const {waterSurface} = await import("../src/forest/terrain.js");
const {footbridge} = await import("../src/forest/footbridge.js");
const {beach, bend, bridge, level, stops, streamWidth, streamZ, walk} = await import("../src/forest/route.js");
const {cameraTrack, dolly, lookAlong} = await import("../src/forest/travel.js");
const {nocturnal} = await import("../src/forest/nocturnal.js");
const {monkeys} = await import("../src/forest/monkeys.js");
const {visitors} = await import("../src/forest/visitors.js");
const {botany} = await import("../src/forest/botany.js");
const {animalVoices} = await import("../src/forest/recordings.js");
hooks.deregister();

const mat = {solid: new MeshBasicMaterial({side: DoubleSide}), foliage: new MeshBasicMaterial()};

test("daytime pollen stays in the woods while lakeside fireflies still appear at night", async () => {
    const scene = new Group();
    const uniforms = {night: {value: 0}};
    const {lilyPads} = botany(new Group(), mat);
    const life = await wildlife(scene, materials(uniforms), uniforms, lilyPads);
    const motes = scene.children.find(child => child.isPoints);
    life.animate(0, -40, 0);
    const pollen = motes.geometry.attributes.position;
    assert.ok(motes.visible);
    life.animate(1, -64.66, 1);
    assert.equal(motes.visible, false);
    uniforms.night.value = 1;
    life.animate(2, -64.66, 1);
    assert.ok(motes.visible && motes.geometry.attributes.position !== pollen);
    uniforms.night.value = 0;
    life.animate(3, -64.66, 1);
    assert.equal(motes.visible, false);
    life.animate(4, -40, 0);
    assert.ok(motes.visible && motes.geometry.attributes.position === pollen);
});

test("the stream and lake meet the banks without gaps and follow the shallows", () => {
    const water = new Mesh(waterSurface(), new MeshBasicMaterial());
    const depth = water.geometry.attributes.waterDepth;
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    const probe = (x, z) => {
        ray.ray.origin.set(x, 1, z);
        const [hit] = ray.intersectObject(water);
        assert.ok(hit, `water missing at ${x}, ${z}`);
        const {a, b, c} = hit.face;
        const weights = hit.barycoord;
        const bed = weights.x * depth.getX(a) + weights.y * depth.getX(b) + weights.z * depth.getX(c);
        const {channel} = water.geometry.attributes;
        const across = weights.x * channel.getX(a) + weights.y * channel.getX(b) + weights.z * channel.getX(c);
        assert.ok(Math.abs(across - (z < -60 ? 0 : z - streamZ(x))) < 0.012);
        assert.ok(Math.abs(bed + ground(x, z)) < 0.09, `wrong depth at ${x}, ${z}`);
    };
    for (let x = -8; x <= 8; x += 0.25) {
        for (const d of [-0.23, 0, 0.26, 0.64]) {
            probe(x, beach(x) - d);
            for (const side of [-1, 1]) probe(x, streamZ(x) + side * (streamWidth(x) - d));
        }
        ray.ray.origin.set(x, 1, -43);
        assert.equal(ray.intersectObject(water).length, 0);
    }
});

test("switching scenes during forest assembly cancels the next patch before it allocates geometry", async () => {
    const controller = new AbortController(), scene = new Group();
    const pending = trail(scene, mat, null, controller.signal);
    controller.abort();
    await assert.rejects(pending, {name: "AbortError"});
    assert.equal(scene.children.length, 0);
});

test("packed plant attributes preserve overbright leaves, bending and signed material IDs", () => {
    const patch = new Patch(31, Surface.bark, 35);
    patch.solid.vertex(new Vector3(), new Vector3(0, 1, 0), 0, 1, 0xff8050, 1.36, -0.43, 0.035, Surface.skin);
    const {pigment, effect} = patch.solid.geometry().attributes;
    assert.equal(pigment.array.byteLength + effect.array.byteLength, 14);
    assert.ok(Math.abs(pigment.getX(0) - 1.36) < 0.001);
    assert.ok(Math.abs(effect.getX(0) + 0.43) < 0.001 && Math.abs(effect.getY(0) - 0.035) < 0.0001);
    assert.equal(effect.getZ(0), Surface.skin);
    assert.equal(effect.getW(0), 35);
});

test("only uploaded static geometry releases CPU arrays, retaining the bounds and draw count", () => {
    const patch = new Patch(75), scene = new Group();
    for (const point of [new Vector3(), new Vector3(1, 0, 0), new Vector3(0, 1, 0)]) {
        patch.solid.vertex(point, new Vector3(0, 0, 1), 0, 1, 0xffffff, 1, 0, 0, Surface.bark);
    }
    patch.solid.indices.push(0, 1, 2);
    const fixed = patch.mesh(mat), moving = patch.mesh(mat, DynamicDrawUsage);
    scene.add(fixed, moving);
    releaseStaticBuffers(scene);
    assert.ok(fixed.geometry.boundingSphere.containsPoint(new Vector3(0, 1, 0)));
    for (const {geometry} of scene.children) {
        for (const attr of [geometry.index, ...Object.values(geometry.attributes)]) {
            assert.ok(attr.array);
            attr.onUploadCallback();
            assert.equal(attr.array === null, geometry === fixed.geometry);
            assert.equal(attr.count, 3);
        }
    }
});

test("moving branches and tail fur rotate around the rest pose without accumulating drift", () => {
    const patch = new Patch(75);
    const base = new Vector3(2, 5, -3), center = new Vector3(5, 3, -3);
    const axis = new Vector3(0, 1, 2).normalize(), direction = new Vector3(1, 0, 0);
    const rotation = new Quaternion().setFromAxisAngle(axis, 0.74);
    const root = new Vector3(3, 1, -2);
    for (let i = 0; i < 4; i++) patch.solid.vertex(root, direction, 0, 1, 0xffffff, 1, 0, 0, Surface.pelt);
    const {attributes} = patch.solid.geometry(DynamicDrawUsage);
    const {position, normal} = attributes;
    const move = bindSections(attributes);
    for (let i = 0; i < 2; i++) {
        move(base, rotation, center, 1, 2);
        move(base, rotation, center, 0, 2, [3, 0]);
    }
    for (const k of [0, 1, 3]) {
        const p = root.clone().sub(base).applyQuaternion(rotation).add(center);
        assert.ok(new Vector3().fromBufferAttribute(position, k).distanceTo(p) < 1e-6);
        const n = direction.clone().applyQuaternion(rotation);
        assert.ok(new Vector3().fromBufferAttribute(normal, k).distanceTo(n) < 1e-6);
    }
    assert.deepEqual(new Vector3().fromBufferAttribute(position, 2), root);
    assert.deepEqual(new Vector3().fromBufferAttribute(normal, 2), direction);
});

test("frogs still land on the outward lily leaf after packing the plant meshes", () => {
    const scene = new Group(), camera = new PerspectiveCamera(78, 2, 0.07, 1100);
    const {lilyPads, finish} = botany(scene, mat);
    camera.position.set(0, 1.75, -64.66);
    finish()(-64.66, camera);
    const anchors = [
        [-2.6331, 0.021, -72.7559],
        [2.4063, 0.0224, -71.7084],
        [-0.9391, 0.0241, -70.2641],
    ];
    assert.equal(lilyPads.length, anchors.length);
    const matrix = new Matrix4(), p = new Vector3();
    for (const [i, {center}] of lilyPads.entries()) {
        assert.ok(center.distanceTo(new Vector3(...anchors[i])) < 0.0001);
        assert.ok(scene.children.some(mesh => {
            if (!mesh.visible || mesh.material !== mat.foliage) return false;
            const {index, attributes: {position}} = mesh.geometry;
            for (let j = 0; j < mesh.count; j++) {
                mesh.getMatrixAt(j, matrix);
                if (p.setFromMatrixPosition(matrix).distanceTo(center) > 1) continue;
                for (const k of index.array) {
                    if (p.fromBufferAttribute(position, k).applyMatrix4(matrix).distanceTo(center) < 1e-5) return true;
                }
            }
            return false;
        }));
    }
});

test("nettle stems join both leaf bases at each wind-animated node", () => {
    const scene = new Group();
    botany(scene, mat);
    const leaves = scene.children.findIndex(({geometry: {attributes: {uv, effect}}}) =>
        effect.getZ(0) === 24 && Math.floor(4 * uv.getX(0)) === 0 && Math.floor(4 * uv.getY(0)) === 1);
    assert.ok(leaves > 0);
    const stem = scene.children[leaves - 1], plant = scene.children[leaves];
    assert.equal(stem.material, mat.solid);
    assert.equal(stem.instanceMatrix.count, plant.instanceMatrix.count);
    const leaf = plant.geometry.attributes, branch = stem.geometry.attributes;
    const node = (attrs, indices) => {
        const p = new Vector4(0, 0, 0, 0);
        for (const k of indices) {
            const {position, effect} = attrs;
            p.add(new Vector4(position.getX(k), position.getY(k), position.getZ(k), effect.getY(k)));
        }
        return p.multiplyScalar(1 / indices.length);
    };
    let i = 0, roots = 0;
    for (let j = 0; j < branch.position.count; j += 3) {
        const p = node(branch, [j, j + 1, j + 2]);
        if (p.y < 0) roots++;
        else {
            const join = node(leaf, [i + 2, i + 3, i + 6, i + 7]);
            assert.ok(p.sub(join).length() < 0.00005);
            i += 8;
        }
    }
    assert.equal(roots, 13);
    assert.equal(i, leaf.position.count);
});

test("only tree shadows omit the finest twigs and both perspective views restore them", () => {
    const scene = new Group(), show = botany(scene, mat).finish();
    const sun = new OrthographicCamera(-50, 50, 50, -50, 0.1, 140);
    sun.position.set(0, 5, 36);
    const camera = new PerspectiveCamera(65, 1.8, 0.07, 120);
    for (const y of [-1.7, 1.7]) {
        show(34, sun);
        const trunks = scene.children.filter(m => m.geometry.drawRange.count < m.geometry.index.count);
        assert.equal(trunks.length, 2);
        for (const mesh of trunks) {
            assert.equal(mesh.material, mat.solid);
            assert.ok(mesh.geometry.drawRange.count > 0);
            assert.equal(mesh.geometry.drawRange.count % 3, 0);
        }
        camera.position.set(0, y, -13);
        show(-13, camera);
        for (const mesh of trunks) assert.ok(mesh.geometry.drawRange.count >= mesh.geometry.index.count);
    }
});

test("forest culling keeps each tint with its transform when switching camera views", () => {
    const scene = new Group(), camera = new PerspectiveCamera(55, 1, 0.07, 100);
    const {trees, finish} = botany(scene, mat);
    const patch = new Patch(343, Surface.bark, 45);
    for (const point of [new Vector3(), new Vector3(0.3, 0, 0), new Vector3(0, 0.3, 0)]) {
        patch.solid.vertex(point, new Vector3(0, 0, 1), 0, 1, 0xffffff, 1, 0, 0, Surface.bark);
    }
    patch.solid.indices.push(0, 1, 2);
    const sites = [[0, 0, -8], [3.6, 0, -4], [0, 0, -3]].map(p => new Matrix4().makeTranslation(...p));
    const tones = [new Color(1, 0, 0), new Color(0, 1, 0), new Color(0, 0, 1)];
    trees.groups.push({patch, sites, tones});
    const show = finish(), mesh = scene.children.at(-1);
    for (const [x, expected] of [[0, [2, 0]], [4, [1, 0]], [0, [2, 0]]]) {
        camera.position.x = x;
        show(0, camera);
        assert.equal(mesh.count, expected.length);
        for (const [i, row] of expected.entries()) {
            const matrix = new Matrix4(), tone = new Color();
            mesh.getMatrixAt(i, matrix);
            mesh.getColorAt(i, tone);
            assert.ok(Math.abs(matrix.elements[12] - sites[row].elements[12]) < 1e-6);
            assert.equal(matrix.elements[14], sites[row].elements[14]);
            assert.ok(tone.equals(tones[row]));
        }
    }
});

test("bridge piles reach the streambed and ropes recover their full detail up close", () => {
    const scene = new Group();
    const patch = new Patch(412, Surface.plain, 35);
    const show = footbridge(patch, scene, mat);
    const {xyz, effects} = patch.solid;
    for (const side of [-1, 1]) {
        let bottom = Infinity;
        for (let i = 0; i < patch.solid.count; i++) {
            if (effects[4 * i + 2] !== Surface.post) continue;
            const x = xyz[3 * i], z = xyz[3 * i + 2];
            if (x * side > 0 && Math.abs(z - bridge) < 0.25)
                bottom = Math.min(bottom, xyz[3 * i + 1] - ground(x, z));
        }
        assert.ok(bottom < -0.1);
    }
    show(-13);
    assert.equal(scene.children.length, 2);
    for (const mesh of scene.children) {
        const {geometry} = mesh;
        const {index, attributes: {position}, drawRange} = geometry;
        const full = drawRange.count;
        assert.ok(index.array instanceof Uint16Array && position.count <= 65535);
        assert.ok(index.array.every(i => i < position.count));
        const draw = (z, y) => mesh.onBeforeRender(null, scene, {position: {z, y}}, geometry);
        for (const [z, y] of [[0, 2], [-13, -2]]) {
            draw(z, y);
            assert.equal(drawRange.start, full);
            assert.ok(drawRange.count > 0 && drawRange.count < full / 3);
            assert.equal(full + drawRange.count, index.count);
        }
        draw(-13, 2);
        assert.deepEqual(drawRange, {start: 0, count: full});
    }
    show(-33);
    assert.ok(scene.children.every(mesh => !mesh.visible));
});

test("forest light shafts follow the render viewport without reallocating or sampling stale pixels", () => {
    const camera = new PerspectiveCamera(), scene = new Group();
    const frameSize = {value: new Vector2(1153, 649)};
    let settings, film, scatter;
    const render = lens({
        compile(pass) { settings = pass.children[0].material.uniforms; },
        setRenderTarget(target) {
            if (target?.depthTexture) film = target;
            else if (target) scatter = target;
        },
        render() {},
    }, {frameSize}, camera, mat.solid);
    render(scene, 0, 1);
    let disposals = 0;
    for (const target of [film, scatter]) target.addEventListener("dispose", () => disposals++);
    for (const scale of [0.84, 0.68, 1]) {
        render(scene, 0, scale);
        for (const [target, uniform] of [[film, settings.renderScale], [scatter, settings.scatterScale]]) {
            const actual = uniform.value.clone().multiply(new Vector2(target.width, target.height));
            assert.ok(Math.abs(actual.x - target.viewport.z) < 1e-6);
            assert.ok(Math.abs(actual.y - target.viewport.w) < 1e-6);
            assert.ok(Math.abs(actual.x / target.width - scale) < 0.004);
            assert.ok(Math.abs(actual.y / target.height - scale) < 0.004);
        }
    }
    assert.equal(disposals, 0);
    assert.deepEqual(settings.scatterScale.value, new Vector2(1, 1));
});

test("the cropped mirror keeps every visible water sample at its original pixel", () => {
    const points = waterSurface().attributes.position;
    const mirror = new Matrix4(), target = {width: 768, height: 448, viewport: new Vector4()};
    const point = new Vector3(), ndc = new Vector3();
    for (const aspect of [0.48, 1, 1.78, 2.4, 3.3]) {
        const camera = new PerspectiveCamera(62, aspect, 0.07, 1100);
        camera.zoom = 0.91;
        camera.updateProjectionMatrix();
        for (const [z, y, pitch, yaw] of [[-40, 5, 0.14, -0.3], [-52.58, 3, -0.08, 0.29],
            [-64.66, 1.6, 0.29, -0.16], [-13, 2.1, 0.12, 0], [-38, 4.3, 0.29, 0.52], [-40, 5, 0.14, -0.3],
            [-5, 2.1, 0.24, 0.22], [bridge, 2.6, 0.43, -0.24], [bridge - 3.9, 2.4, 0.13, 0]]) {
            camera.position.set(0, -y, z);
            camera.rotation.set(pitch, yaw, 0, "YXZ");
            const draw = frameReflection(camera, target, mirror);
            if (z === -40 || z === -5) assert.ok(target.viewport.w < target.height);
            if (z === bridge - 3.9 && aspect <= 1) assert.equal(draw, false);
            let visible = 0;
            for (let i = 0; i < points.count; i++) {
                point.fromBufferAttribute(points, i);
                if (z >= -36 && (point.z < -60 || point.distanceTo(camera.position) >= 23)) continue;
                ndc.copy(point).applyMatrix4(mirror);
                if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1 || ndc.z > 1) continue;
                assert.ok(draw, "skipped visible water at " + z);
                const row = (ndc.y + 1) * target.height / 2;
                ndc.copy(point).project(camera);
                assert.ok(Math.abs(ndc.y) <= 1 && ndc.z >= -1, "clipped water at " + z);
                assert.ok(Math.abs(target.viewport.y + (ndc.y + 1) * target.viewport.w / 2 - row) < 1e-8);
                visible++;
            }
            if (z !== bridge - 3.9) assert.ok(visible > 0);
        }
    }
});

test("fish stay submerged, clear the sloping banks and turn without crossing one another", () => {
    const scene = new Group(), move = school(scene, {});
    const p = new Vector3();
    for (const z of [bridge, -64.66]) {
        for (let t = 0; t < 180; t += 0.25) {
            move(t, z);
            for (const [i, fish] of scene.children.entries()) {
                for (const x of [-0.246, 0, 0.176]) {
                    p.set(x * fish.scale.x, 0, 0).applyQuaternion(fish.quaternion).add(fish.position);
                    assert.ok(p.y > ground(p.x, p.z) + 0.08);
                }
                assert.ok(p.y + 0.073 * fish.scale.y < 0);
                for (let j = 0; j < i; j++) assert.ok(fish.position.distanceTo(scene.children[j].position) > 0.5);
            }
        }
    }
});

test("a fish leaves an expanding ripple behind, independent of frame rate and scene position", () => {
    const scene = new Group(), uniforms = {};
    const move = school(scene, uniforms);
    move(0.35, -64.66);
    const ring = uniforms.rings.value[0], first = ring.clone(), fish = scene.children[0].position.clone();
    move(0.8, -64.66);
    assert.ok(scene.children[0].position.distanceTo(fish) > 0.01);
    assert.ok(Math.hypot(ring.x - first.x, ring.y - first.y) < 1e-8 && ring.z > first.z);
    move(0.35, -64.66);
    assert.deepEqual(ring, first);
    move(0.35, -40);
    assert.equal(ring.w, 0);
    move(0.35, -20.6);
    assert.ok(Math.abs(ring.y + 20.6) < 2 && ring.w > 0);
});

test("precompilation covers tinted trees, shadows and depth without adding meshes to the scene", () => {
    const scene = new Group();
    const depth = new MeshBasicMaterial(), shadow = new MeshBasicMaterial();
    const passes = new Map();
    const renderer = {
        compile(group, camera, target = group) {
            assert.equal(target, scene);
            group.traverse(mesh => {
                if (!mesh.isMesh) return;
                if (!passes.has(mesh.material)) passes.set(mesh.material, new Set());
                passes.get(mesh.material).add(mesh.instanceColor ? "tinted" : mesh.isInstancedMesh ? "instanced" : "plain");
            });
        },
    };
    compileForest(renderer, scene, null, {...mat, depth}, shadow);
    assert.equal(scene.children.length, 0);
    for (const material of [mat.solid, mat.foliage, shadow]) {
        assert.deepEqual(passes.get(material), new Set(["plain", "tinted"]));
    }
    assert.deepEqual(passes.get(depth), new Set(["plain", "instanced"]));
});

test("uneven chapter heights share a continuous, forward-only camera track", () => {
    for (const pixels of [
        [0, 975, 3141, 4910, 6162, 8674, 11115],
        [0, 794, 3869, 6760, 8018, 11443, 15060],
    ]) {
        const at = cameraTrack(pixels, stops);
        assert.equal(at(-1), stops[0]);
        assert.equal(at(pixels.at(-1) + 100), stops.at(-1));
        for (const [i, y] of pixels.entries()) {
            assert.equal(at(y), stops[i]);
            if (!i) continue;
            const mid = (y + pixels[i - 1]) / 2;
            assert.equal(at(mid - 1, true), stops[i - 1]);
            assert.equal(at(mid + 1, true), stops[i]);
            const left = at(y) - at(y - 0.01), right = at(y + 0.01) - at(y);
            assert.ok(Math.abs(left - right) < 1e-7);
        }
        for (let y = 1; y <= pixels.at(-1); y++) {
            const step = at(y) - at(y - 1);
            assert.ok(step >= 0 && step < 0.03);
        }
    }
});

test("a uniform scroll produces the same ride across uneven frames, then brakes before reversing", () => {
    function run(rate, frames) {
        const move = dolly(0);
        let time = 0;
        for (const dt of frames) {
            time += dt;
            move.follow(time * rate, dt);
        }
        return move;
    }
    const reference = run(1, Array(60).fill(1 / 60));
    assert.ok(reference.gait > 0.9);
    for (const frames of [Array(30).fill(1 / 30), Array(144).fill(1 / 144), Array(20).fill([0.01, 0.04]).flat()]) {
        const move = run(1, frames);
        assert.ok(Math.abs(move.position - reference.position) < 1e-9);
        assert.ok(Math.abs(move.velocity - reference.velocity) < 1e-9);
    }
    const fast = run(10, Array(60).fill(1 / 60));
    assert.ok(fast.gait < 0.02 && fast.radius > 2);
    // 过桥后掉头最快的一段，平滑视线不应改变脚下位置。
    const turn = (radius) => {
        const a = lookAlong(walk, -31, radius, 0.46, 0);
        const b = lookAlong(walk, -32, radius, 0.46, 0);
        assert.equal(a.x, walk(-31, 0.46, 0).x);
        return Math.abs(a.yaw - b.yaw);
    };
    assert.ok(turn(fast.radius) < turn(0));
    fast.follow(9.9, 0.01);
    assert.ok(fast.velocity > 0 && fast.velocity < 10);
    for (let i = 0; i < 90; i++) {
        fast.follow(2, 1 / 60);
        assert.ok(fast.position >= 2 && fast.position < 10);
    }
    assert.equal(fast.position, 2);
    assert.deepEqual(lookAlong(walk, -32, fast.radius, 0.46, 0), walk(-32, 0.46, 0));
    fast.jump(11);
    fast.follow(11, 0);
    assert.deepEqual([fast.position, fast.velocity, fast.gait, fast.radius], [11, 0, 0, 0]);
});

test("the eye stays on the trail through the turns, bridge ramps and animal encounters", () => {
    for (const aspect of [0.46, 16 / 9]) {
        let prev = walk(33.86, aspect, 0);
        for (let i = 3385; i >= -6466; i--) {
            const z = i / 100, p = walk(z, aspect, 0);
            assert.ok(Math.abs(p.x - bend(z)) < 0.21);
            assert.ok(Math.abs(p.y - level(z) - 1.61) < 0.06);
            assert.ok(Math.abs(p.yaw - prev.yaw) < 0.0025);
            assert.ok(Math.abs(p.pitch - prev.pitch) < 0.0007);
            prev = p;
        }
    }
});

test("night walks frame the owl and the hedgehog on either side of the trail", () => {
    const night = new Group();
    const show = nocturnal(new Group(), mat, night);
    const [owl, hedgehog] = night.children;
    for (const aspect of [0.46, 16 / 9, 2.66]) {
        const fov = Math.max(40, Math.min(78, (360 / Math.PI) * Math.atan(0.9 / aspect)));
        const camera = new PerspectiveCamera(fov, aspect, 0.07, 1100);
        for (const [animal, z] of [[owl, 9], [hedgehog, -28.5]]) {
            show(4, z);
            assert.ok(animal.visible);
            const pose = walk(z, aspect, 0, 1);
            camera.position.set(pose.x, pose.y, z);
            camera.rotation.set(pose.pitch, pose.yaw, 0, "YXZ");
            camera.updateMatrixWorld();
            const target = new Box3().setFromObject(animal).getCenter(new Vector3()).project(camera);
            assert.ok(Math.abs(target.x) < 0.6 && Math.abs(target.y) < 0.6 && Math.abs(target.z) < 1);
        }
    }
});

test("a slow city view sheds extra samples and restores full detail on pause or recovery", () => {
    const budget = frameBudget();
    const density = (ratio, active = true) => cityDensity(ratio, budget.scale, active);
    assert.equal(density(1.35), 1.35);
    for (let i = 0; i < 30; i++) budget.sample(25);
    const intermediate = density(1.35);
    assert.ok(intermediate > 1 && intermediate < 1.35);
    for (let i = 0; i < 25; i++) budget.sample(50);
    assert.ok(density(1.35) >= 1 && density(1.35) < intermediate);
    assert.equal(density(1.1), 1);
    assert.equal(density(0.8), 0.8);
    assert.equal(density(2, false), 2);
    for (let i = 0; i < 330; i++) budget.sample(1000 / 60);
    assert.equal(density(1.35), 1.35);
});

test("intentional frame caps preserve full resolution on smooth displays", () => {
    for (const hz of [60, 75, 90, 120, 144]) {
        const budget = frameBudget();
        for (const limit of [29, 13, 29]) {
            let ms = 0;
            for (let i = 0; i < 2 * hz; i++) {
                ms += 1000 / hz;
                const result = budget.sample(ms, limit);
                assert.equal(result === "skip", ms < limit);
                if (result !== "skip") ms = 0;
                assert.equal(budget.scale, 1);
            }
        }
    }
});

test("an early refresh cannot hide slow draws or promote a busy GPU", () => {
    for (const limit of [13, 29]) {
        const budget = frameBudget();
        let suggestions = 0;
        for (let i = 0; i < 48; i++) {
            assert.equal(budget.sample(8, limit), "skip");
            if (budget.sample(67, limit) === "suggest") suggestions++;
        }
        assert.ok(budget.economical);
        assert.equal(suggestions, 1);
        // 恢复后，主动跳过的三次刷新仍然只算一帧。
        for (let t = 0; t < 2500; t += 32) {
            for (const ms of [8, 16, 24]) assert.equal(budget.sample(ms, 29), "skip");
            budget.sample(32, 29);
            if (t < 1900) assert.ok(budget.economical);
        }
        assert.equal(budget.scale, 0.84);
    }
});

test("forest measures warm frames, reduces resolution and effects, then recovers gradually", () => {
    const budget = frameBudget();
    function window(ms) {
        let result;
        for (let t = 0; t < 500; t += ms) result = budget.sample(ms);
        return result;
    }
    for (let i = 0; i < 3; i++) assert.equal(budget.sample(500), undefined);
    assert.equal(window(16), "ready");
    assert.equal(budget.scale, 1);
    assert.equal(window(25), "ready");
    assert.equal(budget.scale, 0.84);
    assert.equal(budget.economical, false);
    assert.equal(window(33), "ready");
    assert.equal(budget.economical, true);
    assert.equal(budget.scale, 0.68);
    for (let i = 0; i < 4; i++) window(16);
    assert.equal(budget.scale, 0.84);
    for (let i = 0; i < 4; i++) window(16);
    assert.equal(budget.scale, 1);
});

test("only sustained slow frames suggest a still image once, even on very slow devices", () => {
    for (const ms of [50, 250]) {
        const budget = frameBudget();
        const frames = 500 / Math.min(ms, 125);
        for (let i = 0; i < 3 + 2 * frames; i++) assert.equal(budget.sample(ms), undefined);
        budget.reset();
        budget.sample(10000);
        for (let i = 0; i < 2 + 3 * frames - 1; i++) assert.equal(budget.sample(ms), undefined);
        assert.equal(budget.sample(ms), "suggest");
        budget.reset();
        for (let i = 0; i < 60; i++) assert.notEqual(budget.sample(ms), "suggest");
    }
    const budget = frameBudget();
    for (let i = 0; i < 100; i++) assert.notEqual(budget.sample(i === 10 ? 1200 : 16), "suggest");
});

test("the entire gull flock clears the far slope and treetops on every turn", () => {
    const range = new Group();
    // 按一米网格记录实际山体顶点和树梢，检查鸟身周围的余量，覆盖翼展和采样间隔。
    const heights = new Map();
    function record(x, y, z) {
        const key = `${Math.round(x)},${Math.round(z)}`;
        if (y > (heights.get(key) ?? 0)) heights.set(key, y);
    }
    mountains(range, {}, {pine: (p, height) => record(p.x, p.y + height, p.z)});
    const {position} = range.children[0].geometry.attributes;
    for (let i = 0; i < position.count; i++) record(position.getX(i), position.getY(i), position.getZ(i));

    const day = new Group();
    const fly = lakeBirds(day, materials({}));
    const body = day.children[0].children[0];
    const bird = new Vector3();
    for (let frame = 0; frame <= 900; frame++) {
        fly(frame / 10, -64);
        for (let i = 0; i < body.count; i++) {
            bird.fromArray(body.instanceMatrix.array, 16 * i + 12);
            let top = 0;
            for (let z = Math.round(bird.z) - 2; z <= Math.round(bird.z) + 2; z++) {
                for (let x = Math.round(bird.x) - 2; x <= Math.round(bird.x) + 2; x++) {
                    top = Math.max(top, heights.get(`${x},${z}`) ?? 0);
                }
            }
            assert.ok(bird.y > top + 1.5, `gull ${i} at ${frame / 10}s: ${bird.y} above obstacle at ${top}`);
        }
    }
});

test("flower visitors follow the blooms, turn smoothly and leave the flowers at night", () => {
    const scene = new Group();
    const night = {value: 0};
    const animate = insects(scene, {...mat, wings: new MeshBasicMaterial({transparent: true})}, {night});
    const [flowers, bee, butterfly] = scene.children;
    animate(0, 26);
    const {effect, position} = flowers.geometry.attributes;
    let root = 0,
        disk = 0;
    for (let i = 0; i < position.count; i++) {
        if (position.getY(i) < position.getY(root)) root = i;
        if (effect.getZ(i) === Surface.pollen && effect.getY(i) > effect.getY(disk)) disk = i;
    }
    assert.ok(effect.getY(root) < 0.00001);
    assert.ok(effect.getY(disk) > 0);
    for (const visitor of [bee, butterfly]) {
        assert.ok(visitor.visible);
        for (const part of visitor.children) {
            assert.equal(part.geometry.attributes.effect.getY(0), effect.getY(disk));
        }
    }
    const pose = bee.quaternion.clone();
    for (let frame = 1; frame <= 2100; frame++) {
        animate(frame / 100, 26);
        assert.ok(pose.angleTo(bee.quaternion) < 0.08);
        pose.copy(bee.quaternion);
    }
    night.value = 1;
    animate(22, 26);
    assert.ok(flowers.visible && !bee.visible && !butterfly.visible);
});

test("grazing normals follow the animated surface and remain continuous across deer UV seams", () => {
    const scene = new Group();
    const animate = grazers(scene, mat);
    const [deer, hare] = scene.children;
    const {pigment, normal} = deer.geometry.attributes;
    const first = new Map(), pairs = [];
    for (let i = 0; i < pigment.count; i++) {
        const key = Array.from(pigment.array.subarray(i * 3, i * 3 + 3)).join();
        if (first.has(key)) pairs.push([i, first.get(key)]);
        else first.set(key, i);
    }
    assert.ok(pairs.length > 0);
    for (const time of [0, 0.7, 2.3]) {
        animate(time, 27);
        const reference = hare.geometry.clone();
        reference.computeVertexNormals();
        assert.deepEqual(hare.geometry.attributes.normal.array, reference.attributes.normal.array);
        assert.ok(normal.array.every(Number.isFinite));
        for (const [a, b] of pairs) {
            assert.deepEqual(new Vector3().fromBufferAttribute(normal, a), new Vector3().fromBufferAttribute(normal, b));
        }
    }
});

test("all four hooves stay planted through both grazing transitions", () => {
    const scene = new Group();
    const animate = grazers(scene, mat);
    const [deer] = scene.children;
    deer.updateMatrixWorld();
    const {position, pigment} = deer.geometry.attributes;
    const world = (i) => new Vector3().fromBufferAttribute(position, i).applyMatrix4(deer.matrixWorld);
    const feet = [[], [], [], []];
    let nose = 0;
    // pigment 保留未蒙皮时的坐标。按左右和前后分别检查四个蹄底，避免一只脚着地就通过。
    for (let i = 0; i < pigment.count; i++) {
        if (pigment.getZ(i) > pigment.getZ(nose)) nose = i;
        if (pigment.getY(i) >= -0.98) continue;
        const side = (pigment.getX(i) > 0 ? 1 : 0) + (pigment.getZ(i) > 0 ? 2 : 0);
        feet[side].push({i, rest: world(i)});
    }
    const upright = world(nose);
    let lowest = upright.y;
    for (let frame = 0; frame <= 270; frame++) {
        animate(frame / 20, 31);
        lowest = Math.min(lowest, world(nose).y);
        for (const foot of feet) {
            let gap = Infinity;
            for (const {i, rest} of foot) {
                const p = world(i);
                assert.ok(p.distanceTo(rest) < 0.004, `hoof moved at frame ${frame}`);
                gap = Math.min(gap, p.y - ground(p.x, p.z));
            }
            assert.ok(Math.abs(gap) < 0.006, `ground clearance ${gap} at frame ${frame}`);
        }
    }
    assert.ok(upright.y - lowest > 0.75);
    assert.ok(world(nose).distanceTo(upright) < 0.001);
});

const sites = [12.3, -39.8];

test("monkeys stay hidden and leave their branches unloaded on every return", () => {
    const scene = new Group();
    const day = new Group();
    const animate = monkeys(scene, mat, day);
    const branches = [scene.children[0], scene.children[2]];
    const rests = branches.map((branch) => branch.geometry.getAttribute("position").array.slice());
    for (const [i, z] of sites.entries()) {
        const body = day.children[i];
        const wood = branches[i].geometry.getAttribute("position");
        const unloaded = rests[i];
        animate(0, 33);
        assert.equal(animate(1, z), true);
        const start = body.position.clone();
        assert.ok(body.visible);
        assert.ok(wood.array.some((p, j) => Math.abs(p - unloaded[j]) > 0.05));
        for (let step = 1; step <= 72; step++) {
            animate(1 + step / 10, z);
            if (!body.visible) break;
            assert.ok(body.position.distanceTo(start) > step * 0.07 - 0.49);
        }
        assert.ok(Math.abs(body.position.x) > Math.abs(start.x) + 3);
        assert.ok(body.position.z < start.z - 1);
        assert.equal(body.visible, false);
        assert.deepEqual(wood.array, unloaded);
        assert.equal(animate(15, z + 4), false);
        animate(16, z);
        assert.equal(body.visible, false);
        animate(17, 31.15);
        assert.equal(animate(18, z), false);
        assert.equal(body.visible, false);
        assert.deepEqual(wood.array, unloaded);
    }
});

// 每侧依次为手臂、四指、拇指、五趾和腿。尾巴和随动毛束排在左右肢体之后。
test("only a fresh page restores animals that fled before a scene rebuild", () => {
    function scene(fled) {
        const day = new Group();
        const animate = monkeys(new Group(), mat, day, fled);
        day.visible = false;
        animate(0, -52);
        day.visible = true;
        return animate;
    }
    const fled = new Set();
    const first = scene(fled);
    assert.equal(first(1, sites[0]), true);
    assert.equal(first(10, sites[0]), false);
    const rebuilt = scene(fled);
    assert.equal(rebuilt(1, sites[0]), false);
    assert.equal(rebuilt(2, sites[1]), true);
    assert.equal(scene(new Set())(1, sites[0]), true);
});

test("the rabbit and squirrel stay hidden even after returning to the clearing", () => {
    const meadow = new Group();
    const day = new Group();
    const graze = grazers(meadow, mat);
    const visit = visitors(new Group(), mat, day);
    const hare = meadow.children[1];
    const squirrel = day.children[1];
    for (const [animate, animal, z] of [
        [graze, hare, 19.9],
        [visit, squirrel, -52],
    ]) {
        animate(0, z + 2);
        assert.ok(animal.visible);
        const subject = animal === hare ? animal : animal.children[0];
        const initial = subject.position.clone();
        animate(1, z);
        animate(3, z);
        assert.ok(animal.visible && subject.position.distanceTo(initial) > 0.7);
        animate(5, z);
        assert.equal(animal.visible, false);
        animate(19, z + 2);
        assert.equal(animal.visible, false);
        animate(20, 31.15);
        animate(22, z + 2);
        assert.equal(animal.visible, false);
        animate(23, z);
        assert.equal(animal.visible, false);
    }
});

test("recorded visitors have distinct calls with quiet edges", () => {
    const {kitten, monkey, hillMonkey} = animalVoices;
    for (const voice of [kitten, monkey, hillMonkey]) {
        const {samples} = voice;
        assert.equal(voice.samples, samples);
        assert.ok(samples.every(x => Math.abs(x) <= 1) && samples.some(x => Math.abs(x) > 0.8));
        assert.ok(Math.abs(samples[0]) + Math.abs(samples.at(-1)) < 0.001);
    }
    assert.notDeepEqual(monkey.samples, hillMonkey.samples);
});
