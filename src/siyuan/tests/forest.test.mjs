import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import {test} from "node:test";
import {DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3} from "three";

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
const {Surface} = await import("../src/forest/geometry.js");
const {cityDensity, frameBudget} = await import("../src/forest/performance.js");
const {compileForest} = await import("../src/forest/precompile.js");
const {materials} = await import("../src/forest/materials.js");
const {lakeBirds} = await import("../src/forest/gulls.js");
const {wildlife} = await import("../src/forest/life.js");
const {mountains} = await import("../src/forest/range.js");
const {grazers} = await import("../src/forest/grazers.js");
const {insects} = await import("../src/forest/insects.js");
const {ground} = await import("../src/forest/ground.js");
const {waterSurface} = await import("../src/forest/terrain.js");
const {beach, streamWidth, streamZ} = await import("../src/forest/route.js");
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
        for (const limit of [29, 14.5, 29]) {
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
    for (const limit of [14.5, 29]) {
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
