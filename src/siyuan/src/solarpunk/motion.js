import {DoubleSide, HalfFloatType, Matrix4, NearestFilter, ShaderMaterial, Vector2, WebGLRenderTarget} from "three";
import {vertexShader} from "./surfaces.js";

// 仅重画发生刚体运动的不透明部件，沿用主画面的顶点变形与深度。
// 写入上帧相对当前像素的位移以及上帧的观察深度。半精度存相对值可以保留亚像素精度。
export function motionVectors(renderer, camera, uniforms, depths) {
    const field = new WebGLRenderTarget(1, 1, {
        type: HalfFloatType,
        depthBuffer: false,
        minFilter: NearestFilter,
        magFilter: NearestFilter,
    });
    const size = uniforms.viewport.value;
    const clip = new Matrix4(), jitter = new Vector2();
    const motion = new ShaderMaterial({
        side: DoubleSide,
        depthTest: false,
        depthWrite: false,
        defines: {OBJECT_MOTION: 1},
        uniforms: {...uniforms, depths, origin: {value: clip}, jitter: {value: jitter}},
        vertexShader,
        fragmentShader: `
            uniform highp sampler2D depths;
            uniform vec2 viewport,jitter;
            varying vec4 previousClip;
            void main(){
                vec2 uv=gl_FragCoord.xy/viewport;
                float z=textureLod(depths,uv,0.).r;
                if(abs(gl_FragCoord.z-z)>.00000021 || previousClip.w<=.0)discard;
                vec2 before=previousClip.xy/previousClip.w*.5+.5;
                gl_FragColor=vec4(before-uv-jitter,previousClip.w,1.);
            }
        `,
    });
    const identity = new Matrix4();
    const objects = new WeakMap();
    let stamp = 0;
    motion.onBeforeRender = (_renderer, _scene, _camera, _geometry, object) => {
        clip.copy(objects.get(object).clip);
        motion.uniformsNeedUpdate = true;
    };
    return (scene, previous, ready, dx, dy) => {
        let count = 0;
        stamp++;
        scene.traverseVisible((object) => {
            if (!object.isMesh || object.material.transparent) return;
            const model = object.matrixWorld;
            let state = objects.get(object);
            if (!state) {
                if (model.equals(identity)) return;
                state = {clip: new Matrix4(), model: new Matrix4(), stamp: -1};
                objects.set(object, state);
            }
            // 车门、轮毂和机械臂各自保留父子变换。离开视野后重新出现时丢掉过期位置。
            if (ready && state.stamp === stamp - 1 && !state.model.equals(model)) {
                state.clip.multiplyMatrices(previous, state.model);
                object.layers.enable(6);
                count++;
            } else object.layers.disable(6);
            state.model.copy(model);
            state.stamp = stamp;
        });
        if (!count) return null;
        jitter.set(dx * 0.5, dy * 0.5);
        field.setSize(size.x, size.y);
        renderer.setRenderTarget(field);
        const mask = camera.layers.mask;
        camera.layers.set(6);
        scene.overrideMaterial = motion;
        renderer.render(scene, camera);
        scene.overrideMaterial = null;
        camera.layers.mask = mask;
        return field.texture;
    };
}
