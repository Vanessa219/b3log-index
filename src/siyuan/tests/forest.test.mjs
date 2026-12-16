import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {registerHooks} from "node:module";
import {test} from "node:test";
import {Box3, DoubleSide, Group, Mesh, MeshBasicMaterial, Raycaster, Vector3} from "three";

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
const {grove} = await import("../src/forest/grove.js");
const {Surface} = await import("../src/forest/geometry.js");
const {frameBudget} = await import("../src/forest/performance.js");
const {compileForest} = await import("../src/forest/precompile.js");
const {materials} = await import("../src/forest/materials.js");
const {lakeBirds} = await import("../src/forest/gulls.js");
const {mountains} = await import("../src/forest/range.js");
const {grazers} = await import("../src/forest/grazers.js");
const {insects} = await import("../src/forest/insects.js");
const {ground} = await import("../src/forest/ground.js");
const {waterSurface} = await import("../src/forest/terrain.js");
const {beach, streamWidth, streamZ, walk} = await import("../src/forest/route.js");
const {monkeys} = await import("../src/forest/monkeys.js");
const {visitors} = await import("../src/forest/visitors.js");
const {nocturnal} = await import("../src/forest/nocturnal.js");
const {botany} = await import("../src/forest/botany.js");
const {lakeFrogs} = await import("../src/forest/frogs.js");
const {animalVoices} = await import("../src/forest/recordings.js");
hooks.deregister();

const mat = {solid: new MeshBasicMaterial({side: DoubleSide}), foliage: new MeshBasicMaterial()};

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

test("precompilation covers tinted trees, shadows and depth without adding meshes to the scene", async () => {
    const scene = new Group();
    const depth = new MeshBasicMaterial(), shadow = new MeshBasicMaterial();
    const passes = new Map();
    const renderer = {
        async compileAsync(group, camera, target = group) {
            assert.equal(target, scene);
            group.traverse(mesh => {
                if (!mesh.isMesh) return;
                if (!passes.has(mesh.material)) passes.set(mesh.material, new Set());
                passes.get(mesh.material).add(mesh.instanceColor ? "tinted" : mesh.isInstancedMesh ? "instanced" : "plain");
            });
        },
    };
    await compileForest(renderer, scene, null, {...mat, depth}, shadow);
    assert.equal(scene.children.length, 0);
    for (const material of [mat.solid, mat.foliage, shadow]) assert.ok(passes.get(material).has("tinted"));
    for (const material of [depth, shadow]) {
        assert.ok(passes.get(material).has("plain"));
        assert.ok(passes.get(material).has("instanced"));
    }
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

test("monkeys retreat at different distances and the squirrel starts climbing over four metres away", () => {
    const day = new Group();
    const swing = monkeys(new Group(), mat, day);
    const woods = new Group();
    const visit = visitors(new Group(), mat, woods);
    // 按每秒 1.4 米走近，量取身体离开原位时的实际视距，计入抬头、蓄力所用的时间。
    function distance(animate, body, from, displacement) {
        animate(0, 33);
        animate(1, from);
        const start = body.getWorldPosition(new Vector3());
        const position = new Vector3();
        for (let frame = 1; frame <= 120; frame++) {
            const t = frame / 30;
            const z = from - 1.4 * t;
            animate(1 + t, z);
            body.getWorldPosition(position);
            if (position.distanceTo(start) < displacement) continue;
            const {x, y, yaw} = walk(z, 390 / 844, true);
            const bearing = Math.atan2(x - position.x, z - position.z);
            assert.ok(Math.abs(bearing - yaw) < 0.3, `animal out of portrait view at ${z}`);
            return position.distanceTo(new Vector3(x, y, z));
        }
        assert.fail("animal did not retreat");
    }
    const [first, last] = [15, -37].map((z, i) => distance(swing, day.children[i], z, 0.2));
    assert.ok(last > 8.5 && first < 11 && first > last + 0.8, `monkey distances ${first}, ${last}`);
    const squirrel = distance(visit, woods.children[1].children[0], -48, 0.025);
    assert.ok(squirrel > 4 && squirrel < 4.6, `squirrel distance ${squirrel}`);
});

const sites = [12.3, -39.8];

test("the right bank retains its unloaded branch without a monkey or a camera turn", () => {
    const scene = new Group();
    const day = new Group();
    const animate = monkeys(scene, mat, day);
    assert.equal(day.children.length, 2);
    const branch = scene.children[1];
    const wood = branch.geometry.getAttribute("position");
    const initial = wood.array.slice();
    assert.equal(animate(0, 33), false);
    animate(1, 12);
    assert.equal(animate(6, -0.5), false);
    assert.equal(animate(7, -2.7), false);
    assert.ok(branch.visible);
    assert.deepEqual(wood.array, initial);
    assert.equal(walk(-2.7, 0.46, true).yaw, walk(-2.7, 0.46, true, true).yaw);
});

test("monkeys travel into the woods and release the branch before the next approach", () => {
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
        animate(18, z);
        assert.ok(body.visible && body.position.distanceTo(start) < 0.2);
    }
});

// 从实际绘制的网格还原关节。每圈最后一点与首点重合，左右肢体之后是 24 圈尾巴。
function monkeyPose(body) {
    const {position} = body.children[2].geometry.attributes;
    const half = (position.count - 24 * 9) / 2;
    function center(start, count = 8) {
        const joint = new Vector3();
        for (let i = 0; i < count; i++) joint.add(new Vector3().fromBufferAttribute(position, start + i));
        return joint.divideScalar(count);
    }
    return [0, half].map((start, index) => {
        const ring = (i) => center(start + 9 * i);
        const shoulder = ring(0),
            elbow = ring(3),
            wrist = ring(6),
            palm = ring(8);
        // 11 圈手臂之后是四根手指，取中指末节。
        const tip = center(start + 11 * 9 + 6 * 6 + 5 * 6, 5);
        const side = index * 2 - 1;
        assert.ok(side * palm.x > 0, "wrist crossed the body");
        assert.ok(side * (palm.x - tip.x) > 0, "fingers curled away from the branch");
        const length = shoulder.distanceTo(wrist);
        assert.ok(length < 0.505, "arm stretched");
        const bend = elbow.clone().sub(shoulder).angleTo(wrist.clone().sub(elbow));
        // 腿在每侧网格的最后十圈，取髋、膝和踝。
        const leg = start + half - 10 * 9;
        const hip = center(leg);
        const knee = center(leg + 3 * 9);
        const ankle = center(leg + 6 * 9);
        return {height: palm.applyQuaternion(body.quaternion).y, length, bend, elbow, hip, knee, ankle};
    });
}

test("a swinging monkey hangs from a straight supporting arm and hooks its fingers inward", () => {
    const day = new Group();
    const animate = monkeys(new Group(), mat, day);
    for (const [i, z] of sites.entries()) {
        const body = day.children[i];
        animate(0, 33);
        let airborne = 0;
        for (let frame = 0; frame < 330; frame++) {
            animate(1 + frame / 50, z);
            if (!body.visible) break;
            const [support, free] = monkeyPose(body).sort((a, b) => b.height - a.height);
            if (support.height - free.height < 0.145) continue;
            assert.ok(support.bend < Math.PI / 60 && support.length > 0.503, `bent elbow at site ${i}, frame ${frame}`);
            airborne++;
        }
        assert.ok(airborne > 30);
    }
});

test("monkeys pump both legs through the swing without snapping their elbows at handover", () => {
    const day = new Group();
    const animate = monkeys(new Group(), mat, day);
    for (const [i, z] of sites.entries()) {
        const body = day.children[i];
        animate(0, 33);
        animate(1, z);
        let previous, back = 0, forward = 0;
        for (let frame = 0; frame <= 360; frame++) {
            animate(1 + frame / 120, z);
            const pose = monkeyPose(body);
            for (const [side, {hip, knee, ankle, elbow}] of pose.entries()) {
                assert.ok(Math.abs(hip.distanceTo(knee) - 0.166) < 0.001);
                assert.ok(Math.abs(knee.distanceTo(ankle) - 0.166) < 0.001);
                body.localToWorld(elbow);
                if (previous) assert.ok(elbow.distanceTo(previous[side].elbow) < 0.06, `elbow jump at frame ${frame}`);
            }
            previous = pose;
            if (frame < 90) continue;
            // 两腿只做反向踏步时，双踝中点相对骨盆的前后位移接近零。
            const swing = pose.reduce((sum, {hip, ankle}) => sum + ankle.z - hip.z, 0) / 2;
            back = Math.min(back, swing);
            forward = Math.max(forward, swing);
        }
        assert.ok(back < -0.07 && forward > 0.06, `leg swing at site ${i}: ${back} to ${forward}`);
    }
});

test("each handover carries the body forward until the monkey springs down into cover", () => {
    const day = new Group();
    const animate = monkeys(new Group(), mat, day);
    const rate = 80;
    for (const [i, z] of sites.entries()) {
        const body = day.children[i];
        animate(0, 32);
        animate(1.37, z);
        const previous = body.position.clone();
        const velocity = new Vector3();
        let descending = 0;
        for (let frame = 1; frame <= 7 * rate; frame++) {
            animate(1.37 + frame / rate, z);
            if (!body.visible) break;
            const previousY = velocity.y;
            velocity.subVectors(body.position, previous).multiplyScalar(rate);
            previous.copy(body.position);
            if (frame > 1) {
                const acceleration = Math.abs(velocity.y - previousY) * rate;
                assert.ok(acceleration < 18, `abrupt change in swing at site ${i}, frame ${frame}: ${acceleration}`);
            }
            if (frame < rate * 0.5) continue;
            if (velocity.y < -1.5) {
                // 离枝后继续向林内下落，不能在一次换手中突然上下跳动。
                assert.ok(velocity.z < -1);
                descending++;
            } else {
                assert.equal(descending, 0);
                assert.ok(Math.abs(velocity.y) < 1.5, `vertical jolt at site ${i}, frame ${frame}`);
                assert.ok(Math.hypot(velocity.x, velocity.z) > 0.3, `stalled at site ${i}, frame ${frame}`);
            }
        }
        assert.ok(descending > rate * 0.25);
    }
});

test("the kittens keep their supporting feet planted and bend the raised wrist before reaching", () => {
    const day = new Group();
    const visit = visitors(new Group(), mat, day);
    const [tuxedo, tabby] = day.children[0].children;
    const supports = [tuxedo.children[1], tuxedo.children[2], tabby.children[1]];
    const fixed = supports.map((leg) => leg.geometry.attributes.position.array.slice());
    const {position, normal} = tabby.children[2].geometry.attributes;
    const rest = position.clone();
    const tip = new Vector3(), elbow = new Vector3(), shoulder = new Vector3();
    function nearest(x, y, z) {
        const p = new Vector3(x, y, z), sample = new Vector3();
        let best = Infinity, index;
        for (let i = 0; i < rest.count; i++) {
            const d = sample.fromBufferAttribute(rest, i).distanceToSquared(p);
            if (d < best) {
                best = d;
                index = i;
            }
        }
        return index;
    }
    const toe = nearest(0.043, 0.017, 0.169);
    const joint = nearest(0.079, 0.164, 0.079);
    const top = nearest(0.043, 0.266, 0.105);
    const previous = new Vector3().fromBufferAttribute(rest, toe);
    for (let i = 0; i <= 120; i++) {
        visit(1.5 + i / 60, -28);
        tip.fromBufferAttribute(position, toe);
        elbow.fromBufferAttribute(position, joint);
        shoulder.fromBufferAttribute(position, top);
        assert.ok(tip.distanceTo(previous) < 0.021, "paw motion should be continuous");
        assert.ok(tip.y > 0.009, "toes should clear the stone");
        if (i === 45) {
            assert.ok(tip.z > 0.26 && tip.y > 0.17);
            assert.ok(elbow.y < Math.min(tip.y, shoulder.y) - 0.025, "the elbow should stay below the paw");
            assert.ok(Math.abs(new Vector3().fromBufferAttribute(normal, toe).length() - 1) < 1e-5);
        }
        previous.copy(tip);
    }
    supports.forEach((leg, i) => assert.deepEqual(leg.geometry.attributes.position.array, fixed[i]));
    assert.deepEqual(position.array, rest.array);
});

test("the squirrel keeps climbing across each foothold while its supporting paws stay put", () => {
    const day = new Group();
    const animate = visitors(new Group(), mat, day);
    const site = day.children[1];
    // 躯干之后每条腿依次是上段、下段和爪子。爪子使用树干坐标，躯干在两次落脚间持续经过。
    const [body] = site.children;
    const paws = site.children.filter((_, index) => index > 0 && index % 3 === 0);
    assert.equal(paws.length, 4);
    animate(0, -45);
    animate(1, -52);
    const previous = body.position.clone();
    let moving = 0;
    for (let frame = 1; frame <= 200; frame++) {
        const time = 1 + frame / 80;
        animate(time, -52);
        assert.ok(site.visible);
        if (frame > 24) {
            const speed = 80 * previous.distanceTo(body.position);
            assert.ok(speed > 0.42 && speed < 2, `body speed ${speed} at frame ${frame}`);
        }
        previous.copy(body.position);
        const feet = paws.map((paw) => paw.position.clone());
        animate(time + 0.0005, -52);
        const planted = paws.filter((paw, j) => paw.position.distanceTo(feet[j]) < 0.000001);
        assert.ok(planted.length >= 2, `lost support at frame ${frame}`);
        if (planted.length < 4) moving++;
    }
    assert.ok(moving > 120);
});

test("the rabbit and squirrel retreat once and wait until the viewer has left", () => {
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
        assert.ok(animal.visible && subject.position.distanceTo(initial) < 0.05);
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

test("calling frogs stay on the lily pads and smaller than adjacent blooms", () => {
    const {lilyPads} = botany(new Group(), mat);
    const night = new Group();
    const frogs = lakeFrogs(night, mat, lilyPads);
    assert.equal(frogs.voices.length, 3);
    for (const {samples} of frogs.voices) {
        assert.equal(samples.length, 4320);
        assert.ok(samples.every(x => Math.abs(x) <= 1) && samples.some(x => Math.abs(x) > 0.8));
        assert.ok(Math.abs(samples[0]) + Math.abs(samples.at(-1)) < 0.001);
    }
    frogs.animate(0, -35);
    assert.ok(night.children.every(frog => !frog.visible));
    frogs.animate(1, -64.66);
    night.updateMatrixWorld();
    for (const [i, frog] of night.children.entries()) {
        const {center, size} = lilyPads[i];
        assert.ok(frog.visible && frog.position.equals(center));
        assert.ok(ground(center.x, center.z) < 0);
        const [legs, body, sac] = frog.children;
        const foot = new Box3().setFromObject(legs, true).min.y;
        assert.ok(Math.abs(foot - center.y) < 0.001);
        frogs.voices[i].call(0.35);
        frogs.animate(1.15 + i, -64.66);
        const inflated = sac.scale.y;
        // 只量青蛙本身，不计叶面上渐隐的投影。
        const bounds = new Box3();
        for (const part of [legs, body, sac]) bounds.expandByObject(part, true);
        const span = bounds.getSize(new Vector3());
        assert.ok(Math.max(span.x, span.z) < 0.12 * size);
        frogs.animate(2 + i, -64.66);
        assert.ok(inflated > 1.5 * sac.scale.y);
        assert.equal(new Box3().setFromObject(legs, true).min.y, foot);
    }
});

test("the hedgehog's brow clears its shoulders while looking up", () => {
    const night = new Group();
    const animate = nocturnal(new Group(), mat, night);
    const torso = night.children[1].children[0];
    const head = torso.children[0];
    const {position, effect} = head.geometry.attributes;
    const nose = [];
    let width = 0;
    for (let i = 0; i < position.count; i++) {
        const p = new Vector3().fromBufferAttribute(position, i);
        if (p.z < 0.04) width = Math.max(width, Math.abs(p.x) * 2);
        if (effect.getZ(i) !== Surface.eye) continue;
        if (p.z > 0.05) nose.push(p);
        else assert.ok(Math.abs(p.x) < 0.025);
    }
    assert.ok(width <= 0.072 && nose.length > 0);
    let lowest = Infinity,
        highest = -Infinity;
    const ray = new Raycaster();
    const up = new Vector3(0, 0, 1);
    for (let frame = 0; frame <= 100; frame++) {
        animate(frame / 10, -28);
        night.updateMatrixWorld();
        let gap = Infinity;
        for (const p of nose) {
            const world = head.localToWorld(p.clone());
            gap = Math.min(gap, world.y - ground(world.x, world.z));
        }
        lowest = Math.min(lowest, gap);
        highest = Math.max(highest, gap);
        for (const side of [-1, 1]) {
            const eye = head.localToWorld(new Vector3(side * 0.019, -0.0005, 0.033));
            const ear = head.localToWorld(new Vector3(side * 0.027, 0.02, 0.008));
            for (const point of [eye, ear]) {
                ray.set(point, up.clone().transformDirection(head.matrixWorld));
                assert.equal(ray.intersectObject(torso, false).length, 0, `shoulder overlap at frame ${frame}`);
            }
        }
    }
    assert.ok(lowest > 0 && lowest < 0.015 && highest - lowest > 0.05);
});

test("pine crowns and leafy shoots retain depth at every azimuth", () => {
    const trees = grove();
    trees.pine(new Vector3(4, 0, 29), 12, 5, 0, 0x385735, false);
    trees.pine(new Vector3(13, 0, 29), 8, 4, 0, 0x385735, false);
    trees.pine(new Vector3(2, 0, -92), 3, 1, 0, 0x385735, true);
    trees.pine(new Vector3(9, 0, -73), 1, 0.4, 0, 0x385735, true);
    trees.pine(new Vector3(2, 0, -108), 1, 0.4, 0, 0x385735, true);
    for (const x of [1, 12]) {
        trees.shoot(new Vector3(x, 4, 29), new Vector3(0, 1, 0), new Vector3(1, 0, 0), 0x61883c, 1, false);
    }
    const samples = trees.groups.filter((g) => g.sites.length);
    assert.ok(samples.length >= 6);
    const bank = samples.find((g) => g.distant && g.patch.sprays.indices.length);
    assert.equal(bank.sites.length, 2);
    for (const {patch} of samples) {
        assert.ok(patch.solid.indices.length > 0);
        const {xyz} = patch.sprays.indices.length ? patch.sprays : patch.solid;
        let narrow = Infinity,
            wide = 0;
        for (let step = 0; step < 24; step++) {
            const yaw = (Math.PI * step) / 24;
            let min = Infinity,
                max = -Infinity;
            for (let i = 0; i < xyz.length; i += 3) {
                const x = xyz[i] * Math.cos(yaw) + xyz[i + 2] * Math.sin(yaw);
                min = Math.min(x, min);
                max = Math.max(x, max);
            }
            narrow = Math.min(narrow, max - min);
            wide = Math.max(wide, max - min);
        }
        assert.ok(narrow > 0.55 * wide, `projected widths ${narrow} ... ${wide}`);
    }
});
