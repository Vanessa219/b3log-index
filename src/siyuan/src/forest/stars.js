import {AdditiveBlending, BufferGeometry, Float32BufferAttribute, Points, ShaderMaterial, Vector4} from "three";
import {skyAtmosphereGLSL} from "./lake.js";
import catalogue from "./maps/stars.bin";

// 星等决定星点的亮度、视直径和光晕。只让大气扰动强度，位置始终取自天球。
const vertexShader = `
    uniform float viewportHeight;
    attribute vec2 photometry;
    varying vec3 color;
    varying float halo;
    void main() {
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        vec3 dir=normalize(position);
        float h=dir.y;
        float magnitude=photometry.x;
        float energy=exp2(-.69*max(.0,magnitude-.6));
        halo=smoothstep(2.15,5.82,6.2-magnitude);
        float tint=smoothstep(-.22,1.61,photometry.y);
        vec3 spectrum=mix(vec3(.73,.844,1.),vec3(1.,.795,.57),tint);
        float phase=dir.x*663.5+dir.y*937.6;
        float shimmer=sin(clock*2.87+phase)*sin(clock*(4.34+dir.x)+phase*9.1);
        float clarity=(1.-treeCover(h))*(1.-.94*cloudCover(dir,h));
        clarity*=smoothstep(.043,.26,h)*smoothstep(.033,.233,length(dir-light));
        color=spectrum*energy*clarity*(1.04+.113*shimmer);
        float scale=clamp(viewportHeight/946.,.74,2.24);
        gl_PointSize=(5.2+4.21*sqrt(energy))*scale;
    }
`;

const fragmentShader = `
    varying vec3 color;
    varying float halo;
    void main() {
        vec2 p=gl_PointCoord-.5;
        float rr=dot(p,p);
        float spot=exp(-rr*46.)+.113*halo*(exp(-rr*14.)-.025);
        gl_FragColor=vec4(color*max(.0,spot),1.);
    }
`;

export function starField(sky, uniforms) {
    const bytes = Uint8Array.from(atob(catalogue.split(",")[1]), (c) => c.charCodeAt(0));
    const data = new DataView(bytes.buffer);
    const positions = [], photometry = [];
    for (let i = 0; i < data.byteLength; i += 6) {
        const azimuth = (data.getUint16(i, true) - 32768) / 16384;
        const elevation = data.getUint16(i + 2, true) / 32768;
        const radius = 970 * Math.cos(elevation);
        positions.push(radius * Math.sin(azimuth), 970 * Math.sin(elevation), -radius * Math.cos(azimuth));
        photometry.push(bytes[i + 4] / 32 - 1.6, bytes[i + 5] / 100 - 0.4);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("photometry", new Float32BufferAttribute(photometry, 2));
    const viewportHeight = {value: 1};
    const stars = new Points(
        geometry,
        new ShaderMaterial({
            uniforms: {...uniforms, viewportHeight},
            vertexShader: skyAtmosphereGLSL + vertexShader,
            fragmentShader,
            blending: AdditiveBlending,
            transparent: true,
            depthWrite: false,
        })
    );
    // 主画面和水中倒影的分辨率不同。星点先于水面绘制，山体和前景枝叶保留遮挡。
    const viewport = new Vector4();
    stars.renderOrder = -2;
    stars.onBeforeRender = (renderer) => {
        viewportHeight.value = renderer.getCurrentViewport(viewport).w;
    };
    sky.add(stars);
    return stars;
}
