import {test} from "node:test";
import assert from "node:assert/strict";
import {Mesh} from "three";
import {axis, railX, viewpoint} from "../src/solarpunk/route.js";
import {airTrafficSound, corridors, flightPose, landingPose, pad} from "../src/solarpunk/airways.js";
import {lots} from "../src/solarpunk/skyline.js";
import {streetPose, vehicleCount} from "../src/solarpunk/port.js";
import {consist, timetable} from "../src/solarpunk/transit.js";
import {bouquets} from "../src/solarpunk/bouquets.js";
import {gardens} from "../src/solarpunk/gardens.js";
import {seedCarrier} from "../src/solarpunk/robots.js";
import {Block, finish, v} from "../src/solarpunk/geometry.js";
import {raster} from "../src/solarpunk/ambient.js";
import {avenueTree} from "../src/solarpunk/trees.js";
import {Indices} from "../src/vertices.js";

test("rounded slabs have continuous tapered sides and separate flat caps", () => {
    for (const [width, depth] of [[4, 3], [2, 3], [2, 2]]) {
        const b = new Block();
        b.slab(0, 0, 0, width, 2, depth, 1, 0xffffff, finish.mineral, 0.81, 0.23);
        const {attributes: {position, normal, uv}, index} = b.geometry();
        // The caps share one centre each. The side seam repeats only for the perimeter UV.
        assert.ok(position.count < index.count / 2);
        const seam = [];
        for (let i = 0; i < position.count; i++) {
            const p = v().fromBufferAttribute(position, i);
            const n = v().fromBufferAttribute(normal, i);
            assert.ok(Math.abs(n.length() - 1) < 0.0001);
            if (Math.abs(n.y) === 1) {
                assert.equal(n.y, p.y ? 1 : -1);
            } else if (!p.y) {
                const slope = v(0.23 - 0.19 * p.x, 2, -0.19 * p.z);
                assert.ok(Math.abs(n.dot(slope)) < 0.0001);
                assert.ok(n.dot(p) > 0);
                seam.push({p, n, u: uv.getX(i)});
            }
        }
        assert.ok(seam.length > 4);
        assert.ok(seam[0].p.distanceTo(seam.at(-1).p) < 0.0001);
        assert.deepEqual(seam[0].n, seam.at(-1).n);
        for (let j = 1; j < seam.length; j++) assert.ok(seam[j].u > seam[j - 1].u);
        for (let j = 0; j < index.count; j += 3) {
            const point = (k) => v().fromBufferAttribute(position, index.getX(j + k));
            const face = point(1).sub(point(0)).cross(point(2).sub(point(0)));
            assert.ok(face.dot(v().fromBufferAttribute(normal, index.getX(j))) > 0);
        }
    }
});

test("nearby crop leaves share the same canopy and atlas cells as distant plants", () => {
    const near = new Block(), far = new Block();
    near.detail = new Block();
    const a = gardens(317), b = gardens(317);
    for (let kind = 0; kind < 16; kind++) {
        const first = near.count;
        for (const [plants, block] of [[a, near], [b, far]]) plants.crop(block, kind, 0, 0, 0.75, kind);
        assert.ok(near.count - first <= 27);
        for (let i = first; i < near.count; i++) {
            assert.equal(Math.floor(near.uv[i * 2] * 4), kind % 4);
            assert.equal(3 - Math.floor(near.uv[i * 2 + 1] * 4), Math.floor(kind / 4));
        }
    }
    const canopy = (block) => {
        const {position, tint} = block.geometry().attributes;
        const points = [];
        for (let i = 0; i < position.count; i++)
            if (tint.getW(i) === finish.crop) points.push(v().fromBufferAttribute(position, i));
        return points;
    };
    assert.ok(near.detail.faces.length > 0);
    assert.deepEqual(canopy(near), canopy(far));
});

test("all three seed carriers keep their foliage inside the glass and below the lid", () => {
    for (let seed = 0; seed < 3; seed++) {
        const {root} = seedCarrier((block) => new Mesh(block.geometry()), seed);
        const {position, tint} = root.geometry.attributes;
        let leaves = 0;
        for (let i = 0; i < position.count; i++) {
            if (![finish.leaf, finish.crop].includes(tint.getW(i))) continue;
            assert.ok(Math.hypot(position.getX(i), position.getZ(i)) < 0.206);
            assert.ok(position.getY(i) < 0.981);
            leaves++;
        }
        assert.ok(leaves > 0);
    }
});

test("distant avenue trees keep every leaf tip and share the original vertices", () => {
    const tree = avenueTree(1, 0, -14, 4.5, 0, 43);
    const {tint, uv, position} = tree.attributes;
    const {start, count} = tree.drawRange;
    assert.equal(start, 0);
    const far = tree.index.array.subarray(count);
    assert.ok(far.length > 0 && far.length < count / 2);
    assert.equal(far.length % 3, 0);
    const used = new Set(far);
    for (const i of used) assert.ok(i < position.count);
    let leaves = 0;
    for (let i = 0; i < position.count; i++) {
        if (tint.getW(i) !== finish.canopyLeaf || uv.getX(i) !== 0.5 || uv.getY(i) !== 1) continue;
        assert.ok(used.has(i));
        leaves++;
    }
    assert.ok(leaves > 100);
});

test("tower planters retain layered branches and individual leaves out to the skyline", () => {
    const plants = gardens(771);
    let previous = Infinity;
    for (const [x, y, z, height] of [
        [26.38, 15.44, -134.82, 3.07],
        [33.44, -2.56, -131.68, 1.86],
        [77, 54, -184, 2.2],
    ]) {
        const b = new Block();
        plants.tree(b, x, y, z, height);
        const tree = b.geometry();
        const {position, tint, uv} = tree.attributes;
        const tips = [];
        let trunk = 0;
        for (const i of new Set(tree.index.array)) {
            const level = (position.getY(i) - y) / height;
            if (tint.getW(i) === finish.bark) trunk = Math.max(trunk, level);
            if (tint.getW(i) === finish.canopyLeaf && uv.getY(i) === 1) tips.push(level);
        }
        assert.ok(trunk > 0.6);
        assert.ok(tips.length > 20);
        assert.ok(Math.max(...tips) - Math.min(...tips) > 0.3);
        assert.ok(position.count < previous);
        previous = position.count;
    }
});

test("ambient occlusion only samples the selected index range", () => {
    const b = new Block();
    for (const x of [1, 5]) b.quad(v(x, 1, -1), v(x, 2, -1), v(x, 2, -2), v(x, 1, -2), 0xffffff);
    const geometry = b.geometry();
    for (const first of [0, 6]) {
        geometry.setDrawRange(first, 6);
        const volume = new Uint8Array(8 * 4 * 4);
        raster(geometry, volume, 8, 4, 4, 1, [0, 0, 0]);
        assert.ok(volume.some(Boolean));
        assert.ok(volume.every((value, i) => !value || i % 8 === (first ? 5 : 1)));
    }
});

test("mesh indices grow without truncating large vertex numbers", () => {
    const indices = new Indices();
    for (let i = 0; i < 400; i++) indices.push(i, i + 1, i + 2);
    const small = indices.attribute(65535).array;
    assert.ok(small instanceof Uint16Array);
    assert.equal(small[1199], 401);
    indices.push(65534, 65535, 65536);
    const large = indices.attribute(65537).array;
    assert.ok(large instanceof Uint32Array);
    assert.deepEqual([...large.slice(-3)], [65534, 65535, 65536]);
    assert.deepEqual([...large.subarray(0, small.length)], [...small]);
});

test("the four flower stands have a single exposed wooden top above each cabinet", () => {
    const cabinets = new Map();
    const tops = [];
    class Display extends Block {
        casing(x, y, z, width, height, depth, radius, color, type) {
            const key = [x, z].join();
            if (type === finish.timber) tops.push({key, bottom: y - height / 2, top: y + height / 2});
            else cabinets.set(key, y + height / 2);
        }
    }
    bouquets(new Display(), 0);
    assert.equal(tops.length, 4);
    for (const {key, bottom, top} of tops) {
        const cabinet = cabinets.get(key);
        assert.ok(cabinet >= bottom && cabinet < top - 0.001, `cabinet at ${key} must end inside the wood`);
    }
});

test("the station walk keeps the eye on the deck and the maglev outside it", () => {
    for (const aspect of [0.46, 1, 16 / 9, 2.35]) {
        let previous = viewpoint(-1.12, aspect);
        assert.equal(previous.s, 0);
        for (let i = -1119; i <= 6000; i++) {
            const p = viewpoint(i / 1000, aspect);
            assert.ok(p.s >= previous.s && p.s - previous.s < 0.024);
            assert.ok(Math.abs(p.x - axis(p.s)) < 0.81);
            assert.ok(Math.abs(p.yaw - previous.yaw) < 0.004);
            assert.ok(Math.abs(p.pitch - previous.pitch) < 0.003);
            assert.ok(p.x - railX(p.s) > 4.9);
            previous = p;
        }
        assert.equal(previous.s, 93);
    }
});

test("the train only opens its doors at the matching platform gate and repeats outside the view", () => {
    let last = timetable(0),
        stops = 0,
        cycles = 0;
    for (let i = 1; i < 8400; i++) {
        const next = timetable(i / 100);
        const distance = last.center - next.center;
        if (distance < -0.001) {
            assert.ok(last.center < -70 && next.center > 150);
            cycles++;
        } else assert.ok(distance >= 0 && distance <= 0.121);
        if (next.open > 0) {
            assert.ok(Math.abs(next.center + 2.34 - 7.74) < 1e-8);
            assert.equal(distance, 0);
            if (!last.open) stops++;
        }
        assert.ok(Math.abs(next.open - last.open) < 0.013);
        last = next;
    }
    assert.ok(stops >= 2 && cycles >= 2);
    assert.equal(timetable(7).open, 1);
});

test("all four rigid carriages share their couplers on the curved guideway", () => {
    const half = 9.79 / 2;
    let previous;
    for (let n = -500; n <= 1900; n++) {
        const cars = consist(n / 10);
        let rear;
        for (const {x, s, yaw} of cars) {
            const dx = half * Math.sin(yaw),
                dz = half * Math.cos(yaw);
            const front = {x: x + dx, s: s - dz};
            assert.ok(Math.abs(railX(front.s) - front.x) < 1e-6);
            if (rear) assert.ok(Math.hypot(rear.x - front.x, rear.s - front.s) < 1e-6);
            else {
                if (previous)
                    assert.ok(Math.abs(Math.hypot(previous.x - front.x, previous.s - front.s) - 0.1) < 0.0004);
                previous = front;
            }
            rear = {x: x - dx, s: s + dz};
            assert.ok(Math.abs(railX(rear.s) - rear.x) < 1e-6);
        }
    }
    assert.deepEqual(consist(5.4)[0], {x: -5.4, s: 5.4, yaw: 0});
});

test("the airport shuttle lifts off, clears the buildings and flight corridors, then settles on the pad", () => {
    const routes = corridors.map(({from, to, at}) =>
        Array.from({length: 601}, (_, i) => at(from + ((to - from) * i) / 600))
    );
    let last = landingPose(0);
    for (let i = 0; i <= 920; i++) {
        const p = landingPose(i / 20);
        if (i <= 120 || i === 920) {
            assert.equal(p.x, pad.x);
            assert.equal(p.y, pad.y + 0.996);
            assert.equal(p.z, -pad.s);
        }
        assert.ok(p.y >= pad.y + 0.996);
        assert.ok(Math.hypot(p.x - last.x, p.y - last.y, p.z - last.z) < 0.9);
        assert.ok(Math.cos(p.yaw - last.yaw) > 0.98);
        for (const [x, s, w, d, top] of lots)
            assert.ok(Math.abs(p.x - x) > w / 2 + 4.6 || Math.abs(p.z + s) > d / 2 + 4.6 || p.y > top + 2.1);
        for (const [j, route] of routes.entries()) {
            const radius = j >= 7 ? 8.5 : 6.32,
                height = j >= 7 ? 3.5 : 2.8;
            for (const [x, y, z] of route) {
                if (Math.abs(p.y - y) < height) assert.ok((p.x - x) ** 2 + (p.z - z) ** 2 > radius ** 2);
            }
        }
        last = p;
    }
});

test("flight audio pans relative to the camera, passes behind it and drops in pitch on departure", () => {
    const aircraft = {x: 0, y: 1.61, z: -10, vx: 0, vy: 0, vz: 12};
    const hear = (yaw) => {
        const listener = airTrafficSound(0, 1.61, 0, yaw);
        listener.listen(aircraft, 32, 1, 136);
        return listener.mix();
    };
    const approaching = hear(0);
    assert.equal(approaching.pan, 0);
    assert.ok(approaching.rotorHz > 136);
    assert.ok(hear(Math.PI / 2).pan > 0.99);
    assert.ok(hear(-Math.PI / 2).pan < -0.99);
    aircraft.z = 10;
    const leaving = hear(0);
    assert.equal(leaving.flyby, approaching.flyby);
    assert.ok(leaving.rotorHz < 136);
    aircraft.z = 32;
    assert.equal(hear(0).flyby, 0);
    const mix = airTrafficSound(0, 0, 0, 0);
    mix.listen({x: 10, y: 0, z: 0}, 32, 1, 140);
    mix.listen({x: -10, y: 0, z: 0}, 32, 1, 180);
    assert.equal(mix.mix().pan, 0);
    assert.equal(mix.mix().rotorHz, 160);
    for (let i = 0; i <= 920; i++) {
        const t = i / 20;
        const f = landingPose(t);
        const turn = landingPose(t + 0.0005).spin - landingPose(t - 0.0005).spin;
        const velocity = Math.atan2(Math.sin(turn), Math.cos(turn)) / 0.001;
        assert.ok(Math.abs(velocity / ((484 * 2 * Math.PI) / 42.5) - f.thrust) < 0.001);
    }
});

test("traffic in each flight corridor stays separated and faces along its trajectory", () => {
    for (const route of corridors) {
        for (let t = 0; t < 51; t += 0.25) {
            const fleet = Array.from({length: route.count}, (_, i) => flightPose(route, i, t));
            for (const [i, p] of fleet.entries()) {
                const q = flightPose(route, i, t + 0.01);
                for (const other of fleet.slice(i + 1)) assert.ok(Math.hypot(p.x - other.x, p.z - other.z) > 45);
                assert.ok(Math.abs(p.roll) <= 0.37);
                if (Math.hypot(q.x - p.x, q.z - p.z) < 1)
                    assert.ok(Math.cos(p.yaw - Math.atan2(q.x - p.x, q.z - p.z)) > 0.9999);
            }
        }
    }
});

test("the two road levels keep lane spacing, opposing headings and clearance beneath the depot", () => {
    for (let time = 0; time < 72; time += 0.27) {
        const lanes = new Map();
        for (let i = 0; i < vehicleCount; i++) {
            const {lane, at, x, y, yaw} = streetPose(i, time);
            const key = [y, lane].join("/");
            if (!lanes.has(key)) lanes.set(key, []);
            const stream = lanes.get(key);
            for (const other of stream) assert.ok(Math.abs(at - other) > 10);
            stream.push(at);
            if (y === -30 && at > 135 && at < 155) assert.ok(x - 1.13 > -4.8);
            const next = streetPose(i, time + 0.01);
            if (Math.abs(next.at - at) < 1) assert.ok(Math.cos(yaw - Math.atan2(next.x - x, at - next.at)) > 0.999);
        }
        assert.equal(lanes.size, 6);
    }
});
