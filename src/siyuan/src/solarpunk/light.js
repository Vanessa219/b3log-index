import {
    CubeCamera,
    DepthTexture,
    LinearMipmapLinearFilter,
    WebGLCubeRenderTarget,
    DoubleSide,
    LessEqualCompare,
    LinearFilter,
    Matrix4,
    Mesh,
    OrthographicCamera,
    RedFormat,
    Scene,
    ShaderMaterial,
    Vector2,
    Vector4,
    WebGLRenderTarget,
} from "three";
import {Block, finish, v} from "./geometry.js";
import {signs, departures} from "./signs.js";

import {vertexShader, fragmentShader} from "./surfaces.js";
import {campaignCopy} from "./campaigns.js";
import {displayShader} from "./displays.js";
import {showcase} from "./showcase.js";
import {Fascia, fasciaMaterial} from "./storefronts.js";
import {Store, storeMaterial} from "./retail.js";

// 只采样深度，颜色附件只分配一个通道。
function sunlightMap(width, height) {
    const depth = new DepthTexture(width, height);
    depth.compareFunction = LessEqualCompare;
    depth.minFilter = depth.magFilter = LinearFilter;
    return new WebGLRenderTarget(width, height, {format: RedFormat, depthTexture: depth});
}

// 将同一套实时广告渲染到小图集。缩小层级相当于对整片屏幕测光，避免按单个明亮像素闪烁。
function displayLighting(renderer, material, uniforms) {
    const target = new WebGLRenderTarget(192, 384, {
        minFilter: LinearMipmapLinearFilter,
        generateMipmaps: true,
        depthBuffer: false,
    });
    const grid = new Block(), scene = new Scene();
    const view = new OrthographicCamera(0, 3, 3, 0, 0, 3);
    view.position.z = 1;
    for (let i = 0; i < uniforms.screens.value.length; i++) {
        const x = i % 3, y = Math.floor(i / 3);
        grid.quad(v(x, y, 0), v(x + 1, y, 0), v(x + 1, y + 1, 0), v(x, y + 1, 0),
            0xffffff, finish.poster, i + 0.005, 0.004, i + 0.995, 0.996);
    }
    scene.add(new Mesh(grid.geometry(), material));
    uniforms.emission.value = target.texture;
    let clock, night;
    return () => {
        if (clock === uniforms.time.value && night === uniforms.night.value) return;
        clock = uniforms.time.value;
        night = uniforms.night.value;
        renderer.setRenderTarget(target);
        renderer.render(scene, view);
        renderer.setRenderTarget(null);
    };
}

// 太阳和沿途建筑相对静止，整个步程只烘焙一次日照深度。列车和机器人不写入静态阴影。
export function lighting(scene, renderer, mapNames) {
    const large = renderer.capabilities.maxTextureSize >= 8192 && !matchMedia("(pointer: coarse)").matches;
    const target = large ? sunlightMap(2304, 6656) : sunlightMap(1536, 4096);
    const sun = v(-0.81, 1, -0.642).normalize();
    const focus = v(1, 1, -47),
        light = new OrthographicCamera(-20, 20, 59, -59, 0.1, 140);
    light.up.set(0, 0, -1);
    light.position.copy(focus).addScaledVector(sun, 70);
    light.lookAt(focus);
    light.updateMatrixWorld();
    light.layers.set(1);
    // 远处楼体、人行道和桥下的阴影共用一张低分辨率深度图，保留站台近景的精度。
    const district = large ? sunlightMap(1728, 2304) : sunlightMap(1152, 1536);
    const cityLight = new OrthographicCamera(-96, 96, 125, -125, 0.1, 400);
    const center = v(0, 0, -94);
    cityLight.up.copy(light.up);
    cityLight.position.copy(center).addScaledVector(sun, 210);
    cityLight.lookAt(center);
    cityLight.updateMatrixWorld();
    cityLight.layers.set(4);
    // 动态深度与日照使用同一投射方向，因而车厢、门扇和机器人都能接收彼此的影子。
    const moving = large ? sunlightMap(896, 1440) : sunlightMap(640, 1024);
    const time = {value: 0},
        taxi = {value: new Vector4()},
        service = {value: new Vector4()},
        odometer = {value: 0};
    const mask = new ShaderMaterial({
        side: DoubleSide,
        colorWrite: false,
        vertexShader,
        uniforms: {time, taxi, service, odometer},
        fragmentShader: "void main(){ gl_FragColor=vec4(1.); }",
    });
    const tracker = new OrthographicCamera(-7, 7, 11.2, -11.2, 0.05, 42);
    tracker.up.copy(light.up);
    tracker.position.copy(sun).multiplyScalar(20);
    tracker.lookAt(0, 0, 0);
    tracker.updateMatrixWorld();
    tracker.layers.set(2);
    const shadowPlane = new Matrix4();
    const right = v().setFromMatrixColumn(tracker.matrixWorld, 0);
    const up = v().setFromMatrixColumn(tracker.matrixWorld, 1);
    const exhibits = [];
    function silhouettes(x, s) {
        for (const animate of exhibits) animate();
        illuminate();
        if (uniforms.night.value === 1) return;
        // 投影中心对齐深度图的像素，走路时不让静止的接触边缘来回爬动。
        const eye = tracker.position.set(x, 0, -s - 4.28).addScaledVector(sun, 20);
        const snap = (axis, step) => eye.addScaledVector(axis, Math.round(eye.dot(axis) / step) * step - eye.dot(axis));
        snap(right, 14 / moving.width);
        snap(up, 22.4 / moving.height);
        tracker.updateMatrixWorld();
        shadowPlane.multiplyMatrices(tracker.projectionMatrix, tracker.matrixWorldInverse);
        scene.overrideMaterial = mask;
        renderer.setRenderTarget(moving);
        renderer.render(scene, tracker);
        renderer.setRenderTarget(null);
        scene.overrideMaterial = null;
    }
    const board = departures();
    const screenCount = 9;
    const uniforms = {
        irradiance: {value: null},
        schedule: {value: board.map},
        emission: {value: null},
        screenCount: {value: screenCount},
        screens: {value: Array.from({length: screenCount}, () => new Vector4())},
        dimensions: {value: Array.from({length: screenCount}, () => new Vector2())},
        service,
        trainLead: {value: new Vector4()},
        taxi,
        moving: {value: moving.depthTexture},
        shadowPlane: {value: shadowPlane},
        ...Object.fromEntries(mapNames.map((key) => [key, {value: null}])),
        mirrored: {value: false},
        puddles: {value: null},
        terraces: {value: [new Vector4(), new Vector4()]},
        avenueDay: {value: null},
        avenueNight: {value: null},
        avenueCenter: {value: v(2.81, 10.68, -50.62)},
        platformDay: {value: null},
        platformNight: {value: null},
        platformCenter: {value: v(-3.84, 1.88, -4.75)},
        viewport: {value: new Vector2()},
        boards: {value: signs(renderer.capabilities.maxTextureSize)},
        time,
        night: {value: 0},
        odometer,
        sun: {value: sun},
        depthMap: {value: target.depthTexture},
        districtMap: {value: district.depthTexture},
        districtSpace: {
            value: new Matrix4().multiplyMatrices(cityLight.projectionMatrix, cityLight.matrixWorldInverse),
        },
        lightSpace: {value: new Matrix4().multiplyMatrices(light.projectionMatrix, light.matrixWorldInverse)},
    };
    const opts = {vertexShader, fragmentShader, uniforms, side: DoubleSide};
    // 静态街区和交通工具各编译一次。共用光照和贴图，避免在同一程序内保留所有材质分支。
    const surface = new ShaderMaterial(opts);
    const staticSurface = new ShaderMaterial({...opts, defines: {STATIC_CITY: 1}});
    const displays = new ShaderMaterial({
        ...opts,
        uniforms: {...uniforms, campaigns: {value: campaignCopy(renderer.capabilities.maxTextureSize)}},
        fragmentShader: displayShader,
    });
    const illuminate = displayLighting(renderer, displays, uniforms);
    const glass = new ShaderMaterial({
        ...opts,
        defines: {TRANSLUCENT: 1},
        transparent: true,
        depthWrite: false,
        forceSinglePass: true,
    });
    function insert(base, block, shade = true, translucent = false, reflect = true) {
        const geometry = block.isBufferGeometry ? block : block.geometry();
        if (block.deck) uniforms.terraces.value[block.deck[2] < -60 ? 1 : 0].set(...block.deck);
        let material = base;
        if (block instanceof Store) material = storeMaterial(renderer, opts, block, geometry);
        if (block instanceof Fascia) material = fasciaMaterial(opts, block);
        const mesh = new Mesh(geometry, translucent ? glass : material);
        if (block.displays) {
            mesh.add(new Mesh(block.displays.geometry(), displays));
            for (const screen of block.screens) {
                const {index, x, y, z, angle, w, h} = screen;
                const animate = showcase(mesh, screen, uniforms);
                if (animate) exhibits.push(animate);
                uniforms.screens.value[index].set(x, y, z, Math.sin(angle));
                uniforms.dimensions.value[index].set(w, h);
            }
        }
        if (shade && !translucent) mesh.layers.enable(1);
        if (reflect && !translucent) mesh.layers.enable(3);
        scene.add(mesh);
        return mesh;
    }
    const place = insert.bind(null, surface),
        placeFixed = insert.bind(null, staticSurface);
    const sky = new Block();
    sky.box(0, 0, -60, 840, 840, 840, 0, 12);
    const backdrop = place(sky, false);
    backdrop.renderOrder = 2;
    // 在站台的车窗高度采集六个方向。静态环境只在首次进入相应光照时绘制一次。
    // 反射层排除列车、站台玻璃和行驶中的物体，避免重影和镜面自采样。
    const pair = (size) => [false, true].map(() => new WebGLCubeRenderTarget(size, {
        minFilter: LinearMipmapLinearFilter,
        generateMipmaps: true,
    }));
    const platform = pair(512);
    const avenue = pair(large ? 512 : 256);
    const probe = new CubeCamera(0.06, 1040, platform[0]);
    probe.position.copy(uniforms.platformCenter.value);
    probe.layers.set(5);
    backdrop.layers.enable(5);
    // 高处再采集一组街景。只收录建筑和天空，避免列车或空中交通在窗里留下静止的影子。
    const upper = new CubeCamera(0.12, 1040, avenue[0]);
    upper.position.copy(uniforms.avenueCenter.value);
    upper.layers.set(7);
    backdrop.layers.enable(7);
    function capture(blocks, camera, targets, maps, layer) {
        const dusk = uniforms.night.value;
        for (const [i, map] of maps.entries()) {
            if (map.value || dusk === 1 - i) continue;
            for (const {mesh, bounds} of blocks) {
                if (mesh.material.transparent) continue;
                if (layer === 7 ? bounds.max.y < 8 : bounds.distanceToPoint(camera.position) > 65) continue;
                mesh.visible = true;
                mesh.layers.enable(layer);
                for (const display of mesh.children) display.layers.enable(layer);
            }
            uniforms.night.value = i;
            camera.renderTarget = targets[i];
            camera.update(renderer, scene);
            map.value = targets[i].texture;
        }
        uniforms.night.value = dusk;
    }
    function reflections(blocks, s) {
        capture(blocks, upper, avenue, [uniforms.avenueDay, uniforms.avenueNight], 7);
        if (s <= 28) capture(blocks, probe, platform, [uniforms.platformDay, uniforms.platformNight], 5);
    }
    function bake() {
        // 夜景首帧跳过动态日影，但着色器仍要求这个采样器绑定可比较的深度纹理。
        renderer.initRenderTarget(moving);
        const solid = new ShaderMaterial({
            side: DoubleSide,
            colorWrite: false,
            vertexShader,
            uniforms: {...uniforms, cutoff: {value: v(0.37, 0.37, 0.71)}},
            fragmentShader: `
                uniform vec3 cutoff;
                varying vec2 st;
                varying vec4 paint;
                uniform sampler2D leaves,crops,branches;
                void main(){
                    if(paint.a==13. && texture2D(leaves,st).a<cutoff.x) discard;
                    if(paint.a==36. && texture2D(crops,st).a<cutoff.y) discard;
                    if(paint.a==53. && texture2D(branches,st).a<cutoff.z) discard;
                    gl_FragColor=vec4(1.);
                }
            `,
        });
        scene.overrideMaterial = solid;
        renderer.setRenderTarget(target);
        renderer.render(scene, light);
        renderer.setRenderTarget(district);
        renderer.render(scene, cityLight);
        renderer.setRenderTarget(null);
        scene.overrideMaterial = null;
        // 预写视图深度时只覆盖确定不透明的叶片内部，透明边缘留给正式着色判断。
        solid.uniforms.cutoff.value.set(0.51, 0.66, 0.79);
        return solid;
    }
    return {place, placeFixed, bake, uniforms, silhouettes, reflections, updateBoard: board.update};
}
