import {Box3, Frustum, MathUtils, Matrix4, Texture} from "three";
import {yieldToPage} from "../forest/math.js";
import {ambientVolume} from "./ambient.js";
import {railX, viewpoint} from "./route.js";
import {lighting} from "./light.js";
import {observer} from "./observer.js";
import {optics} from "./lens.js";
import {skyline} from "./skyline.js";
import {lifts} from "./lifts.js";
import {workshop} from "./fixtures.js";
import {market} from "./market.js";
import {behindWall} from "./retail.js";
import {roastery} from "./roastery.js";
import {storefronts} from "./storefronts.js";
import {station, avenue, crossing, farm, terrace} from "./walkway.js";
import {irrigation} from "./nursery.js";
import {vertiport} from "./port.js";
import {platformGate, timetable, transit} from "./transit.js";
import {aviation} from "./aircraft.js";
import {streetRobots} from "./service.js";
import {Block, v} from "./geometry.js";
import {avenueTree} from "./trees.js";

async function photograph(asset, alpha = false) {
    const image = new Image();
    image.src = (await asset).default;
    await image.decode();
    const map = new Texture(image);
    map.premultiplyAlpha = alpha;
    map.needsUpdate = true;
    return map;
}

export async function createCity(scene, renderer, camera, signal, redraw) {
    if (signal.aborted) return;
    // 个别驱动即使能创建 WebGL 2 上下文，也可能无法链接复杂材质。把错误交给页面的静态回退。
    renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
        throw new Error(gl.getShaderInfoLog(fragment) || gl.getShaderInfoLog(vertex) || gl.getProgramInfoLog(program));
    };
    const images = {
        leaves: photograph(import(/* webpackChunkName: "forest-plants" */ "../forest/maps/plants.webp"), true),
        walls: photograph(import(/* webpackChunkName: "city-cladding" */ "./maps/cladding.webp")),
        retail: photograph(import(/* webpackChunkName: "city-shops" */ "./maps/shops.webp")),
        panels: photograph(import(/* webpackChunkName: "city-works" */ "./maps/works.webp")),
        daySky: photograph(import(/* webpackChunkName: "city-meridian" */ "./maps/meridian.webp")),
        nightSky: photograph(import(/* webpackChunkName: "city-afterglow" */ "./maps/afterglow.webp")),
        posters: photograph(import(/* webpackChunkName: "city-posters" */ "./maps/posters.webp")),
        crops: photograph(import(/* webpackChunkName: "city-planting" */ "./maps/plants.webp"), true),
        dayAds: photograph(import(/* webpackChunkName: "city-day-screens" */ "./maps/dayAds.webp")),
        nightAds: photograph(import(/* webpackChunkName: "city-night-screens" */ "./maps/nightAds.webp")),
        wood: photograph(import(/* webpackChunkName: "forest-wood" */ "../forest/maps/wood.webp")),
        branches: photograph(import(/* webpackChunkName: "city-canopies" */ "./maps/branches.webp"), true),
    };
    const {place, placeFixed, bake, uniforms, silhouettes, reflections, updateBoard} = lighting(
        scene,
        renderer,
        Object.keys(images)
    );
    const loading = Object.entries(images).map(async ([name, request]) => {
        const map = await request;
        map.anisotropy = Math.min(12, renderer.capabilities.getMaxAnisotropy() || 1);
        uniforms[name].value = map;
    });
    // 站台和种植舱长度远大于宽度。用包围盒分别检查视锥和镜像视锥，避免背后整段重绘。
    const plantings = [],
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
            args[0].groves.clear();
        }
        const mesh = placeFixed(...args);
        // 幕墙在站台与护栏玻璃之前合成，不写入室内的深度、日照和接触阴影。
        if (args[0].panes) fixed(args[0].panes, false, true, false).renderOrder = -2;
        if (!mesh.material.transparent) mesh.layers.enable(4);
        // 一条街区很长，价签、果实和连接件按各自的位置裁剪，不随整个街区常驻。
        for (const [part, range] of [
            [args[0].detail, 19],
            [args[0].close, 13],
        ]) {
            if (!part?.faces.length) continue;
            const object = placeFixed(part, false, false, false);
            object.geometry.computeBoundingBox();
            nearby.push({object, range, bounds: object.geometry.boundingBox.clone().expandByScalar(0.08)});
        }
        mesh.geometry.computeBoundingBox();
        const bounds = mesh.geometry.boundingBox.clone().expandByScalar(0.12);
        const mirror = bounds.clone();
        mirror.min.y = -bounds.max.y;
        mirror.max.y = -bounds.min.y;
        const shop = args[0].opening;
        blocks.push({mesh, lights: args[0].lights, bounds, mirror, shop, reflective: mesh.layers.isEnabled(3)});
        return mesh;
    }
    // 模型生成、贴图解码与着色器编译可以并行，第一次烘焙才需要所有贴图。
    async function buildDistrict() {
        for (const build of [station, avenue, storefronts, market, roastery, crossing, farm, terrace, skyline, vertiport]) {
            await yieldToPage();
            if (signal.aborted) return;
            await build(fixed, signal);
            // 树冠按株建立紧致网格，便于独立裁剪；分帧生成以便切换主题时立即中止。
            for (const args of plantings.splice(0)) {
                await yieldToPage();
                if (signal.aborted) return;
                const tree = new Block();
                avenueTree(tree, ...args);
                fixed(tree);
            }
            // 先把共用材质交给显卡编译，其余楼体和车辆继续在主线程分批构建。
            if (build === station) renderer.compile(scene, camera);
        }
        if (!signal.aborted) uniforms.irradiance.value = await ambientVolume(blocks, renderer, signal);
    }
    await Promise.all([buildDistrict(), ...loading]);
    if (signal.aborted) return;
    const flights = aviation(place),
        service = irrigation(place),
        elevators = lifts(place),
        assemble = workshop(place);
    await yieldToPage();
    if (signal.aborted) return;
    const trains = await transit(place, updateBoard, signal);
    if (signal.aborted) return;
    const robots = streetRobots(place, camera.position);
    await yieldToPage();
    if (signal.aborted) return;
    const depth = bake();
    const lens = optics(renderer, camera, uniforms, depth);
    renderer.compile(scene, camera);

    const gaze = observer(camera, signal, redraw);
    let phase, lastClock;
    function render({path, clock, px, py, night, active, exploring}) {
        const {x, s, yaw, pitch} = viewpoint(path, camera.aspect);
        const dt = MathUtils.clamp(clock - (lastClock ?? clock), 0, 0.12);
        const freedom = gaze.update(exploring, active, dt);
        // 脚步只由沿路行程驱动。停下、暂停时不再摆动，视线也不自动巡游。
        const stride = s * 2.1;
        const shift = Math.sin(stride) * 0.016 * freedom;
        const step = Math.sin(stride * 2) * 0.011;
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
        for (const {object, range, bounds} of nearby) {
            object.visible = bounds.distanceToPoint(camera.position) < range && frustum.intersectsBox(bounds);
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
        reflections(blocks, s);
        for (const {mesh, bounds, mirror, shop, reflective} of blocks) {
            const direct = frustum.intersectsBox(bounds) && !behindWall(shop, bounds, camera.position, frustum);
            const reflected = mirrorVisible && reflective && frustum.intersectsBox(mirror);
            mesh.visible = direct || reflected;
            if (direct) mesh.layers.enable(0);
            else mesh.layers.disable(0);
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
        render, resize: lens.resize,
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
