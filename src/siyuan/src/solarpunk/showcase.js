import {DoubleSide, Group, Mesh, ShaderMaterial} from "three";
import {aquarium} from "./aquarium.js";
import {pavilion} from "./pavilion.js";
import {windowDisplay} from "./stillLife.js";
import {planetarium} from "./orrery.js";

// 展品与 LED 面共用一个安装点。模型单位是屏幕展开宽度，+Z 指向建筑外侧。
const vertex = (deform) => `
    attribute vec4 tint;
    varying vec3 local, normalV, sight;
    varying vec4 pigment;
    varying vec2 st;
    uniform float time, night;
    void main(){
        st=uv;
        pigment=vec4(tint.rgb/255.,tint.a);
        local=position;
        vec3 n=normal;
        ${deform}
        normalV=normalMatrix*n;
        vec4 pos=modelViewMatrix*vec4(local,1.);
        sight=-pos.xyz;
        gl_Position=projectionMatrix*pos;
    }
`;
const fragment = `
    varying vec3 local, normalV, sight;
    varying vec4 pigment;
    varying vec2 st;
    uniform float time,night;
    uniform sampler2D nightAds;
    const float tau=6.28318531;
    float halo(float x){return 1./(1.+x*x);}
    float grain(vec2 p){
        vec3 a=fract(p.xyx*.1031);
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
    }
    float cloud(vec2 p){
        vec2 q=fract(p),i=floor(p);
        q=q*q*(3.-2.*q);
        return mix(mix(grain(i),grain(i+vec2(1.,0.)),q.x),
                   mix(grain(i+vec2(0.,1.)),grain(i+1.),q.x),q.y);
    }
    vec4 light(vec3 c,float a){
        float fog=1.-exp(-max(0.,length(sight)-5.)*.0026);
        return vec4(mix(c,mix(vec3(.66,.762,.84),vec3(.12,.14,.241),night),fog),a);
    }
`;

export function showcase(host, screen, uniforms) {
    const program = {6: windowDisplay, 4: pavilion, 1: aquarium, 3: planetarium}[screen.index];
    if (!program) return;
    const stage = new Group();
    stage.position.set(screen.x, screen.y, screen.z);
    stage.scale.setScalar(screen.w);
    stage.rotation.y = screen.angle;
    host.add(stage);
    const {time, night, nightAds} = uniforms;
    function add(parent, geometry, shader, transparent = false, deform = "") {
        const material = new ShaderMaterial({
            vertexShader: vertex(deform),
            fragmentShader: fragment + shader,
            uniforms: {time, night, nightAds},
            side: DoubleSide,
            transparent,
            depthWrite: !transparent,
            forceSinglePass: true,
        });
        const mesh = new Mesh(geometry, material);
        mesh.layers.enable(5);
        parent.add(mesh);
        return mesh;
    }
    const animate = program(stage, add);
    return () => animate(time.value, night.value);
}
