import {Box3, Frustum, MathUtils, Matrix4} from "three";
import {releaseStaticBuffers} from "../vertices.js";
import {uploadTexture} from "../forest/textures.js";
import {lookAlong} from "../forest/travel.js";
import {yieldToPage} from "../forest/math.js";
import {ambientVolume} from "./ambient.js";
import {railX, stops, viewpoint} from "./route.js";
import {lighting} from "./light.js";
import {observer} from "./observer.js";
import {optics} from "./lens.js";
import {prepareSkyline} from "./district.js";
import {lifts} from "./lifts.js";
import {workshop} from "./fixtures.js";
import {market} from "./market.js";
import {behindWall} from "./retail.js";
import {roastery} from "./roastery.js";
import {storefronts} from "./storefronts.js";
import {station, avenue, crossing, farm, terrace, hiddenByDeck} from "./walkway.js";
import {irrigation} from "./nursery.js";
import {vertiport} from "./port.js";
import {platformGate, timetable, transit} from "./transit.js";
import {aviation} from "./aircraft.js";
import {streetRobots} from "./service.js";
import {detailBands, v} from "./geometry.js";
import {avenueTree, treeDetail} from "./trees.js";

export async function createCity(scene, renderer, camera, signal, redraw) {
    if (signal.aborted) return;
    // 个别驱动即使能创建 WebGL 2 上下文，也可能无法链接复杂材质。把错误交给页面的静态回退。
    renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
        throw new Error(gl.getShaderInfoLog(fragment) || gl.getShaderInfoLog(vertex) || gl.getProgramInfoLog(program));
    };
    const skyline = prepareSkyline(signal);
    const images = {
        leaves: import(/* webpackChunkName: "forest-plants", webpackPreload: true */ "../forest/maps/plants.webp"),
        walls: import(/* webpackChunkName: "city-cladding", webpackPreload: true */ "./maps/cladding.webp"),
        retail: import(/* webpackChunkName: "city-shops", webpackPreload: true */ "./maps/shops.webp"),
        panels: import(/* webpackChunkName: "city-works", webpackPreload: true */ "./maps/works.webp"),
        daySky: import(/* webpackChunkName: "city-meridian", webpackPreload: true */ "./maps/meridian.webp"),
        nightSky: import(/* webpackChunkName: "city-afterglow", webpackPreload: true */ "./maps/afterglow.webp"),
        posters: import(/* webpackChunkName: "city-posters", webpackPreload: true */ "./maps/posters.webp"),
        crops: import(/* webpackChunkName: "city-planting", webpackPreload: true */ "./maps/plants.webp"),
        dayAds: import(/* webpackChunkName: "city-day-screens", webpackPreload: true */ "./maps/dayAds.webp"),
        nightAds: import(/* webpackChunkName: "city-night-screens", webpackPreload: true */ "./maps/nightAds.webp"),
        wood: import(/* webpackChunkName: "forest-wood", webpackPreload: true */ "../forest/maps/wood.webp"),
        branches: import(/* webpackChunkName: "city-canopies", webpackPreload: true */ "./maps/branches.webp"),
    };
    const {place, placeFixed, bake, depth, uniforms, silhouettes, reflections, updateBoard} = lighting(
        scene,
        renderer,
        Object.keys(images)
    );
    const lens = optics(renderer, camera, uniforms, depth);
    const anisotropy = Math.min(12, renderer.capabilities.getMaxAnisotropy() || 1);
    const loading = Object.entries(images).map(([name, source]) => uploadTexture(renderer, signal, uniforms[name], source, {
        anisotropy, alpha: name === "leaves" || name === "crops" || name === "branches",
    }));
    // 站台和种植舱长度远大于宽度。用包围盒分别检查视锥和镜像视锥，避免背后整段重绘。
    let volume = ambientVolume(renderer);
    const plantings = [],
        trees = [],
        blocks = [],
        nearby = [],
        wetBounds = new Box3(),
        projected = new Box3(),
        frustum = new Frustum(),
        projection = new Matrix4();
    // 包住铺装材质中的两处回水槽和两侧花池。只在附近能看到潮湿边缘时绘制镜像。
    const drains = [
        [2.86, 63.8],
        [7.49, 71.9],
        [0.78, 89.13],
        [9.22, 89.13],
    ].map(([x, s]) => new Box3(v(x - 0.9, -0.13, -s - 1.4), v(x + 0.9, 0.13, -s + 1.4)));
    function fixed(...args) {
        if (args[0].plantings) plantings.push(...args[0].plantings);
        if (args[0].groves) {
            for (const part of args[0].groves.values()) fixed(part, args[1], false, args[3]);
        }
        const mesh = placeFixed(...args);
        // 幕墙在站台与护栏玻璃之前合成，不写入室内的深度、日照和接触阴影。
        if (args[0].panes) fixed(args[0].panes, false, true, false).renderOrder = -2;
        if (!mesh.material.transparent) mesh.layers.enable(4);
        // 一条街区很长，价签、果实和连接件按各自的位置裁剪，不随整个街区常驻。
        for (const [part, range] of [
            [args[0].detail, 23],
            [args[0].close, 13],
        ]) {
            if (!part?.faces.length) continue;
            const object = placeFixed(part, false, false, false);
            object.geometry.computeBoundingBox();
            const bounds = object.geometry.boundingBox.clone().expandByScalar(0.08);
            const cuts = bounds.max.z - bounds.min.z > 5 ? detailBands(object.geometry) : null;
            nearby.push({object, range, bounds, cuts});
        }
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
        const bounds = mesh.geometry.boundingBox.clone().expandByScalar(0.12);
        const mirror = bounds.clone();
        mirror.min.y = -bounds.max.y;
        mirror.max.y = -bounds.min.y;
        const shop = args[0].opening;
        // 先画近景，再画天际线。大楼和整条车道的包围盒常与镜头相交，中心深度不能代表实际遮挡顺序。
        const near = mesh.layers.isEnabled(1);
        if (!near && !mesh.material.transparent) mesh.renderOrder = 1;
        const {depthStart} = args[0];
        if (depthStart) {
            mesh.geometry.setDrawRange(0, depthStart);
            // 日照烘焙也使用 depth，只在主镜头预写深度时切到大面片，随后立即恢复。
            mesh.onBeforeRender = (_, world, view, geometry) => {
                if (view === camera && world.overrideMaterial === depth)
                    geometry.setDrawRange(depthStart, geometry.index.count - depthStart);
            };
            mesh.onAfterRender = (_, world, view, geometry) => {
                if (geometry.drawRange.start) geometry.setDrawRange(0, depthStart);
            };
        }
        const occluder = depthStart ? 155 : near && !shop ? 27 : 0;
        volume.add(mesh, bounds, args[0].lights);
        blocks.push({mesh, bounds, mirror, shop, occluder, reflective: mesh.layers.isEnabled(3)});
        return mesh;
    }
    // 模型生成、贴图解码与着色器编译可以并行，第一次烘焙才需要所有贴图。
    async function buildDistrict() {
        for (const build of [station, avenue, storefronts, market, roastery, crossing, farm, terrace, vertiport]) {
            await yieldToPage();
            if (signal.aborted) return;
            await build(fixed, signal);
            if (signal.aborted) return;
            if (build === station || build === market) renderer.compile(scene, camera);
            // 树冠按株建立紧致网格，便于独立裁剪；分帧生成以便切换主题时立即中止。
            for (const args of plantings.splice(0)) {
                await yieldToPage();
                if (signal.aborted) return;
                const tree = avenueTree(...args);
                fixed(tree);
                trees.push(tree);
            }
        }
        const flights = aviation(place),
            service = irrigation(place),
            elevators = lifts(place),
            assemble = workshop(place);
        await yieldToPage(signal);
        const trains = await transit(place, updateBoard, signal);
        if (signal.aborted) return;
        const robots = streetRobots(place, camera.position);
        await skyline(fixed);
        return {flights, service, elevators, assemble, trains, robots};
    }
    const [district] = await Promise.all([buildDistrict(), ...loading]);
    if (signal.aborted) return;
    const {flights, service, elevators, assemble, trains, robots} = district;
    // 日照深度只依赖几何和叶片贴图。显卡烘焙时，CPU 同步生成局部光照体积。
    releaseStaticBuffers(scene);
    renderer.compile(scene, camera);
    bake();
    uniforms.irradiance.value = await volume.finish(signal);
    volume = null;
    if (signal.aborted) return;

    const gaze = observer(camera, signal, redraw);
    let phase, lastClock;
    function render({path, gait, radius, clock, px, py, night, active, exploring}) {
        const {x, s, yaw, pitch} = lookAlong(viewpoint, path, radius, camera.aspect);
        const dt = MathUtils.clamp(clock - (lastClock ?? clock), 0, 0.12);
        const freedom = gaze.update(exploring, active, dt);
        // 脚步只由沿路行程驱动。停下、暂停时不再摆动，视线也不自动巡游。
        const stride = s * 2.1;
        const shift = Math.sin(stride) * 0.013 * freedom * gait;
        const step = Math.sin(stride * 2) * 0.007 * gait;
        // 阅读时保持小幅响应。靠近屏幕边缘可抬头看到高层花园，或俯瞰桥下街道。
        const glance = 0.548 + 0.647 * px * px * (1 - Math.abs(yaw) * 0.81);
        const tilt = py < 0 ? 0.464 + 0.461 * py * py : 0.319 + 0.357 * py * py;
        gaze.orient(
            pitch + py * MathUtils.lerp(0.15, tilt, freedom),
            yaw - px * MathUtils.lerp(0.26, glance, freedom),
            active, dt
        );
        // 只有面向露台前沿俯身时才向栏杆靠近，长按放大不会改变眼睛的位置。
        const lean = freedom * MathUtils.smoothstep(s, 89, 93) *
            MathUtils.smoothstep(-camera.rotation.x, 0, 0.76) *
            MathUtils.smoothstep(Math.cos(camera.rotation.y), 0.08, 0.62);
        camera.position.set(x + px * 0.21 + shift, 1.61 + step + py * 0.065, -s - lean * 1.68);
        camera.updateMatrixWorld();
        frustum.setFromProjectionMatrix(
            projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        );
        // 只给入镜的湿润区域留下反射绘制范围，越过近裁面时保守地画满缓冲区。
        wetBounds.makeEmpty();
        for (const area of drains) {
            if (area.distanceToPoint(camera.position) >= 14 || !frustum.intersectsBox(area)) continue;
            projected.copy(area).applyMatrix4(projection);
            if (projected.max.z >= 1 || projected.min.z < -1) {
                wetBounds.min.setScalar(-1);
                wetBounds.max.setScalar(1);
                break;
            }
            wetBounds.union(projected);
        }
        const mirrorVisible = !wetBounds.isEmpty();
        // 长按时放大镜的视距也随之延伸。沿步道逐段带入栏杆接头、花池和种植架细节。
        const magnification = camera.view?.enabled ? camera.view.fullWidth / camera.view.width : 1;
        for (const {object, range, bounds, cuts} of nearby) {
            const limit = range * magnification;
            object.visible = bounds.distanceToPoint(camera.position) < limit && frustum.intersectsBox(bounds);
            if (!object.visible || !cuts) continue;
            const z = camera.position.z - object.geometry.boundingBox.min.z;
            const start = cuts[Math.max(0, Math.floor(2 * (z - limit)))];
            const end = cuts[Math.min(cuts.length - 1, Math.floor(2 * (z + limit)) + 1)];
            object.geometry.setDrawRange(start, end - start);
        }
        // 只随场景时钟推移。暂停、首次显示和静态预览直接采用所选光照，连续切换可中途反向。
        if (!active || lastClock === undefined || clock < lastClock) phase = Number(night);
        else phase = MathUtils.clamp(phase + ((night ? 1 : -1) * (clock - lastClock)) / 1.54, 0, 1);
        uniforms.night.value = MathUtils.smoothstep(phase, 0, 1);
        lastClock = clock;
        uniforms.time.value = clock;
        const schedule = timetable(clock);
        uniforms.service.value.set(schedule.center, schedule.open, Number(schedule.warning), schedule.speed);
        const rail = trains(clock, s, schedule, uniforms.trainLead.value);
        const {landing, flyby, pan, rotorHz} = flights(clock, camera);
        uniforms.taxi.value.set(landing.x, landing.y, landing.z, landing.spin);
        elevators(clock);
        service(clock);
        assemble(clock);
        robots(clock, s, uniforms.night.value, schedule);
        silhouettes(x, s);
        // 在叶片投影约 7 像素的前后逐步换网格。放大时按新视角计算，暂停始终保留全部细节。
        const reach = active ? 0.009 * uniforms.viewport.value.y * camera.projectionMatrix.elements[5] : Infinity;
        for (const tree of trees) treeDetail(tree, tree.boundingBox.distanceToPoint(camera.position), reach);
        reflections(blocks, s);
        for (const {mesh, bounds, mirror, shop, occluder, reflective} of blocks) {
            const direct = frustum.intersectsBox(bounds) && !hiddenByDeck(bounds, camera.position) &&
                !behindWall(shop, mesh.geometry.boundingBox, camera.position, frustum);
            const reflected = mirrorVisible && reflective && frustum.intersectsBox(mirror);
            mesh.visible = direct || reflected;
            if (direct) mesh.layers.enable(0);
            else mesh.layers.disable(0);
            // 先遮掉建筑背面的室内和幕墙，远树与细小景物在着色时直接写深度。
            if (direct && occluder && mesh.geometry.drawRange.start === 0 &&
                bounds.distanceToPoint(camera.position) < occluder) mesh.layers.enable(4);
            else mesh.layers.disable(4);
            if (reflected) mesh.layers.enable(3);
            else mesh.layers.disable(3);
        }
        lens.draw(scene, wetBounds, active);
        // 门响在固定的站台门处，滚动声来自列车上离视点最近的一段。
        const eye = camera.position;
        const rightX = Math.cos(camera.rotation.y), rightZ = -Math.sin(camera.rotation.y);
        const direction = (x, at) => {
            const dx = x - eye.x, dz = -at - eye.z;
            return (rightX * dx + rightZ * dz) / Math.max(0.1, Math.hypot(dx, dz));
        };
        const gateDistance = Math.hypot(platformGate.x - eye.x, platformGate.s + eye.z);
        const nearest = MathUtils.clamp(-eye.z, schedule.center, schedule.center + 39);
        return {
            s, active, rail,
            railPan: direction(railX(nearest), nearest),
            gate: 1 - MathUtils.smoothstep(gateDistance, 8.5, 15),
            gatePan: direction(platformGate.x, platformGate.s),
            cafePan: direction(3.1, 22.5),
            cue: schedule.cue,
            cueAge: schedule.cueAge,
            flyby: active ? flyby : 0,
            pan,
            rotorHz,
            speed: active ? schedule.speed : 0,
            stream: Math.max(0, 1 - Math.abs(s - 72) / 13),
        };
    }
    return {
        stops, render, resize: lens.resize,
        get directed() {
            return gaze.directed;
        },
        get moving() {
            return gaze.moving;
        },
        get refining() {
            return lens.refining;
        },
    };
}
