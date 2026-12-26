import {test} from "node:test";
import assert from "node:assert/strict";
import {Box3, Mesh, Triangle} from "three";
import {axis, railX, stops, viewpoint} from "../src/solarpunk/route.js";
import {hiddenByDeck} from "../src/solarpunk/walkway.js";
import {behindWall, shopCenters, Store} from "../src/solarpunk/retail.js";
import {airTrafficSound, corridors, flightPose, landingPose, pad} from "../src/solarpunk/airways.js";
import {random} from "../src/forest/math.js";
import {
    bedWidth, crossings, cycleHalfWidth, cycleOffset, footingLip, piers, railPiers, roadCenter, treeBeds,
} from "../src/solarpunk/street.js";
import {curvedTower} from "../src/solarpunk/terraces.js";
import {buildingDepth, lots} from "../src/solarpunk/skyline.js";
import {lifts} from "../src/solarpunk/lifts.js";
import {streetPose, vehicleCount} from "../src/solarpunk/port.js";
import {consist, timetable} from "../src/solarpunk/transit.js";
import {bouquets} from "../src/solarpunk/bouquets.js";
import {gardens} from "../src/solarpunk/gardens.js";
import {seedCarrier} from "../src/solarpunk/robots.js";
import {Block, detailBands, finish, v} from "../src/solarpunk/geometry.js";
import {ambientVolume, raster} from "../src/solarpunk/ambient.js";
import {avenueTree, treeDetail} from "../src/solarpunk/trees.js";
import {Indices} from "../src/vertices.js";

test("the skyline depth pass reuses only large faces without reordering the color pass", () => {
    const b = new Block();
    const panel = side => b.quad(v(), v(side, 0, 0), v(side, side, 0), v(0, side, 0), 0xffffff);
    panel(1);
    buildingDepth(b);
    assert.equal(b.depthStart, undefined);
    panel(3);
    panel(0.1);
    const original = b.faces.array.slice(0, b.faces.length);
    buildingDepth(b);
    assert.equal(b.depthStart, original.length);
    const indices = b.faces.array.subarray(0, b.faces.length);
    assert.deepEqual(indices.subarray(0, b.depthStart), original);
    assert.deepEqual(indices.subarray(b.depthStart), original.subarray(6, 12));
});

test("both lift counterweights clear the landings along their entire travel", () => {
    const solids = [];
    const update = lifts((block, shade, glass) => {
        const mesh = new Mesh(block.geometry());
        if (!glass) solids.push(mesh);
        return mesh;
    });
    const {geometry: {attributes: {position}, index}} = solids.pop();
    const triangle = new Triangle();
    for (const [car, weight] of [[solids[0], solids[1]], [solids[2], solids[3]]]) {
        const travel = new Box3();
        for (let t = 0; t <= 40; t++) {
            update(t);
            const load = new Box3().setFromObject(weight);
            assert.ok(!load.intersectsBox(new Box3().setFromObject(car)));
            travel.union(load);
        }
        // Allow the back of the weight to engage its guide rail.
        travel.min.z += 0.01;
        for (let i = 0; i < index.count; i += 3) {
            triangle.setFromAttributeAndIndices(position, index.getX(i), index.getX(i + 1), index.getX(i + 2));
            assert.ok(!travel.intersectsTriangle(triangle));
        }
    }
});

test("deck culling keeps exposed corners, the curved bridge and the edge of the lookout", () => {
    const box = new Box3(v(-4, -30, -63), v(9, -8, -30));
    const eye = v(0, 1.61, -10);
    assert.ok(hiddenByDeck(box, eye));
    box.max.y = -0.1;
    assert.ok(!hiddenByDeck(box, eye));
    box.max.y = 0;
    assert.ok(!hiddenByDeck(box, eye));
    box.max.y = -8;
    assert.ok(!hiddenByDeck(box, v(axis(43), 1.61, -43)));
    assert.ok(hiddenByDeck(box, v(5, 1.61, -73)));
    box.min.z = -106;
    assert.ok(hiddenByDeck(box, v(5, 1.61, -92)));
    assert.ok(!hiddenByDeck(box, v(5, 1.61, -94)));
    assert.ok(!hiddenByDeck(box, v(5, -1.61, -92)));
});

test("the market partition conceals the rear rack without hiding goods in the doorway", () => {
    const {opening} = new Store(shopCenters[2]);
    const frustum = {intersectsBox: () => true};
    const rack = new Box3(v(4.638, 1.329, -30.76), v(5.137, 1.677, -26.985));
    assert.ok(behindWall(opening, rack, v(0, 1.61, -10), frustum));
    assert.ok(!behindWall(opening, rack, v(0, 1.61, -11), frustum));
    assert.ok(!behindWall(opening, rack, v(0, 1.61, shopCenters[2]), frustum));
    rack.min.x = 3.4;
    assert.ok(!behindWall(opening, rack, v(0, 1.61, 0), frustum));
});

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
    let leaves = 0, roots = 0;
    for (let i = 0; i < position.count; i++) {
        if (tint.getW(i) !== finish.canopyLeaf) continue;
        if (uv.getY(i) === 0 || uv.getY(i) === 1) {
            assert.equal(uv.getX(i), 0.5);
            assert.ok(used.has(i));
            if (uv.getY(i)) leaves++;
            else roots++;
        }
    }
    assert.equal(leaves, roots);
    assert.ok(leaves > 100);

    let last = count;
    for (const distance of [8.5, 10, 11.5, 13]) {
        treeDetail(tree, distance, 10);
        const slice = tree.drawRange;
        assert.ok(slice.count < last && slice.count >= far.length);
        assert.equal(slice.count % 3, 0);
        const visible = new Set(tree.index.array.subarray(slice.start, slice.start + slice.count));
        for (const i of used) {
            if (tint.getW(i) === finish.canopyLeaf && uv.getY(i) === 1) assert.ok(visible.has(i));
        }
        last = slice.count;
    }
    assert.equal(last, far.length);
    treeDetail(tree, 13, Infinity);
    assert.deepEqual(tree.drawRange, {start: 0, count});
});

test("detail bands keep whole triangles in their original winding and leave no gaps", () => {
    const block = new Block();
    for (const z of [-12, -26, -17, -8]) block.box(0, 1, z, 0.2, 0.1, 0.3, 0xababab, finish.metal);
    const geometry = block.geometry();
    geometry.computeBoundingBox();
    const faces = geometry.index.array;
    const triangles = () => {
        const result = [];
        for (let i = 0; i < faces.length; i += 3) result.push(faces.subarray(i, i + 3).join(","));
        return result.sort();
    };
    const before = triangles();
    const cuts = detailBands(geometry);
    assert.equal(cuts[0], 0);
    assert.equal(cuts.at(-1), faces.length);
    assert.deepEqual(triangles(), before);
    for (let i = 1; i < cuts.length; i++) {
        assert.ok(cuts[i] >= cuts[i - 1] && cuts[i] % 3 === 0);
        for (let j = cuts[i - 1]; j < cuts[i]; j++) {
            const z = geometry.attributes.position.getZ(faces[j]) - geometry.boundingBox.min.z;
            assert.equal(Math.floor(2 * z), i - 1);
        }
    }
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

test("the vine climbs above the handrail before trailing down outside the glass", () => {
    const b = new Block();
    gardens(771).vine(b, 0.52, 0.314, 0, 1.79, v(-0.23, 0.482, 0), v(0, 1.11, 0));
    const {attributes: {position, tint}, index} = b.geometry();
    let crosses = 0, hanging = false;
    for (let i = 0; i < index.count; i++) {
        const a = index.getX(i), c = index.getX(i % 3 === 2 ? i - 2 : i + 1);
        if (tint.getW(a) !== finish.stem) continue;
        const x = position.getX(a), end = position.getX(c);
        if (x > 0 && position.getY(a) < -1) hanging = true;
        if (x < 0 && end >= 0) {
            const t = -x / (end - x);
            assert.ok((1 - t) * position.getY(a) + t * position.getY(c) > 1.11 + 0.051);
            crosses++;
        }
    }
    assert.ok(hanging && crosses);
});

test("rooftop branches stay below the solar wings above the aquarium billboard", () => {
    const b = new Block(), top = lots[15][4];
    curvedTower(b, lots[15], 15, gardens(771));
    const {attributes: {position, tint}, index} = b.geometry();
    const panels = [];
    for (let i = 0; i < index.count; i += 3) {
        if (tint.getW(index.getX(i)) !== finish.solar) continue;
        const points = [0, 1, 2].map(k => v().fromBufferAttribute(position, index.getX(i + k)));
        const heights = v(...points.map(p => p.y));
        panels.push({heights, plane: new Triangle(...points.map(p => p.setY(0)))});
    }
    const flat = v(), weights = v();
    let under = 0;
    for (let i = 0; i < position.count; i++) {
        const y = position.getY(i);
        if (y < top + 2 || ![finish.stem, finish.canopyLeaf, finish.bough, finish.bark].includes(tint.getW(i))) continue;
        flat.set(position.getX(i), 0, position.getZ(i));
        for (const {heights, plane} of panels) {
            if (!plane.getBarycoord(flat, weights) || Math.min(weights.x, weights.y, weights.z) < 0) continue;
            assert.ok(heights.dot(weights) - y > 0.18);
            under++;
        }
    }
    assert.ok(under > 100);
});

test("light volume combines separate blocks and cancels during scene switches", async () => {
    const gl = {getParameter: () => 112};
    const volume = ambientVolume({getContext: () => gl});
    const b = new Block();
    b.box(0, 3.8, -4, 4, 0.5, 4, 0x999999);
    const mesh = new Mesh(b.geometry());
    mesh.geometry.computeBoundingBox();
    volume.add(mesh, mesh.geometry.boundingBox);
    b.light(v(0, 2, -4), 0xff0000, 3, 1);
    mesh.material.transparent = true;
    volume.add(mesh, mesh.geometry.boundingBox, b.lights);
    const controller = new AbortController();
    const map = await volume.finish(controller.signal);
    const {data} = map.image;
    assert.ok(data.some((value, i) => i % 4 === 0 && value > 0));
    assert.ok(data.some((value, i) => i % 4 === 1 && value > 0));
    assert.ok(data.every((value, i) => i % 4 < 2 || value === 0));
    const {width, height, depth} = map.image;
    map.onUpdate(map);
    assert.equal(map.image.data, null);
    assert.equal(width * height * depth * 4, data.length);
    assert.deepEqual([map.image.width, map.image.height, map.image.depth], [width, height, depth]);
    const pending = volume.finish(controller.signal);
    controller.abort();
    assert.equal(await pending, undefined);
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
        let previous = viewpoint(-1, aspect);
        assert.equal(previous.s, 0);
        for (const stop of stops) assert.equal(viewpoint(stop, aspect).s, stop);
        for (let i = 1; i <= 9300; i++) {
            const p = viewpoint(i / 100, aspect);
            assert.equal(p.s, i / 100);
            assert.ok(Math.abs(p.x - axis(p.s)) < 0.81);
            assert.ok(Math.abs(p.yaw - previous.yaw) < 0.0011);
            assert.ok(Math.abs(p.pitch - previous.pitch) < 0.0006);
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

test("bridge footings and planting beds leave cycle lanes and pedestrian crossings clear", () => {
    function clearance(site, width, depth) {
        const {x, s} = site;
        const d = Math.abs(x - roadCenter);
        assert.ok(d - width > 6.01, "curb at " + s);
        assert.ok(Math.abs(d - cycleOffset) > width + cycleHalfWidth, "cycle lane at " + s);
        if (d < 12.7) for (const at of crossings) assert.ok(Math.abs(s - at) > depth + 1.96, "crossing at " + s);
        for (const p of piers) {
            if (site === p) continue;
            assert.ok(Math.max(Math.abs(p.x - x) - width, Math.abs(p.s - s) - depth) > p.r + footingLip,
                "overlap at " + s);
        }
    }
    for (const pier of piers) clearance(pier, pier.r + footingLip, pier.r + footingLip);
    for (const {x, s, r} of railPiers.values()) {
        for (let height = 0; height <= 5; height += 0.5) {
            const t = height / 25.72;
            const d = Math.abs(x + (railX(s) - x) * t - roadCenter);
            const radius = r + (0.824 - r) * t;
            assert.ok(d - radius > 5.79 && Math.abs(d - cycleOffset) > radius + cycleHalfWidth);
        }
    }
    for (let seed = 1; seed <= 20; seed++) {
        const beds = treeBeds(random(seed));
        assert.ok(beds.length > 0);
        for (const bed of beds) {
            assert.ok(bed.depth / 2 - Math.abs(bed.offset) > 0.4);
            clearance(bed, bedWidth / 2, bed.depth / 2);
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
