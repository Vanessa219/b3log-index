import {
    DepthTexture,
    Mesh,
    OrthographicCamera,
    PlaneGeometry,
    ShaderMaterial,
    Scene,
    Vector2,
    WebGLRenderTarget,
} from "three";
import {lightGLSL} from "./sun.js";

const vertexShader = `
    varying vec2 st;
    void main(){
        st=uv;
        gl_Position=vec4(position.xy,0.,1.);
    }
`;

// 从深度恢复相机空间中的米数。光线走到第一个实物即止，不会透过近处的树干。
const optics =
    lightGLSL +
    `
    varying vec2 st;
    uniform sampler2D film;
    uniform highp sampler2D distances;
    uniform mat4 cameraWorld;
    uniform vec2 frameSize,clipRange,extent,renderScale;
    vec2 raster(vec2 uv) {
        return clamp(uv*renderScale,vec2(0.),renderScale-.5/frameSize);
    }
    vec3 sampleFilm(vec2 uv){
        return texture2D(film,raster(uv)).rgb;
    }
    uniform float night;
    float depthAt(vec2 uv) {
        float t=texture2D(distances,raster(uv)).r;
        return clipRange.x*clipRange.y/mix(clipRange.y,clipRange.x,t);
    }
    vec3 sight() {
        return mat3(cameraWorld)*vec3((st*2.-1.)*extent,-1.);
    }
    float luma(vec3 rgb){return dot(rgb,vec3(.2126,.7152,.0722));}
`;

// 湖边和开阔草甸没有浓密的树冠，月光的散射也弱。两道后期处理按同一强度分配采样。
const scatterStrength = `
    float strength(){
        float z=cameraWorld[3].z;
        float nearLake=1.-smoothstep(-65.,-57.,z);
        float forest=smoothstep(-61.,-49.,z)*(1.-smoothstep(20.,30.,z));
        return mix(.265+.735*forest,.055,nearLake)*mix(1.,.21,night);
    }
`;

const diffusion =
    optics +
    scatterStrength +
    `
    uniform highp sampler2DShadow canopyDepth;
    uniform mat4 lightSpace;
    uniform sampler2D grain;
    // 遮蔽只计算表面附近的一小段距离。相对的两点共同参与，倾斜地面本身不会变成阴影。
    float occlusion(float depth,vec2 offset){
        float a=depth-depthAt(st+offset),b=depth-depthAt(st-offset);
        float r=length(offset*extent)*depth*2.;
        vec2 h=vec2(a,b)/max(.01,r);
        vec2 slope=h*inversesqrt(h*h+1.);
        vec2 gate=1.-smoothstep(vec2(.055),vec2(.64),abs(vec2(a,b)));
        return max(0.,dot(gate,slope)-.17);
    }
    void main(){
        float depth=depthAt(st);
        // 随相机移动穿过树冠在空气中的投影。每条视线在首个不透明表面结束，光束的方向与树影一致。
        float jitter=texelFetch(grain,ivec2(gl_FragCoord.xy)&255,0).a;
        float rnd=fract(dot(gl_FragCoord.xy,vec2(.75487767,.56984029))+.235*jitter);
        vec3 ray=sight();
        int steps=strength()<.29?12:28;
        float end=min(15.8,depth);
        vec3 eye=(lightSpace*cameraWorld[3]).xyz*.5+.5;
        vec3 stepRay=(lightSpace*vec4(ray,0.)).xyz*(.5*end/float(steps));
        vec3 pos=eye+stepRay*(.04+.92*rnd);
        // 向阳面有成束的光穿过斑驳的林窗。沿同一束光使用相同的透光率。
        vec2 sunPath=light.xz/light.y;
        vec2 gapStep=(ray.xz-ray.y*sunPath)*(.094*end/float(steps));
        vec2 gap=(cameraWorld[3].xz-cameraWorld[3].y*sunPath)*.094+gapStep*(.04+.92*rnd);
        float sun=0.;
        for(int i=0;i<steps;i++){
            float edge=max(abs(pos.x-.5),abs(pos.y-.5));
            vec3 cloud=textureLod(grain,gap,1.3).rgb;
            float windowLight=smoothstep(.395,.693,.33*cloud.r+.34*cloud.g+.33*cloud.b);
            sun+=texture(canopyDepth,pos)*(.092+.908*windowLight)*(1.-smoothstep(.33,.495,edge));
            pos+=stepRay;
            gap+=gapStep;
        }
        sun*=end/(float(steps)*12.);
        vec2 size=vec2(.047+.064*rnd)/extent/max(1.55,depth);
        float ao=0.,glow=0.;
        vec2 axis=vec2(cos(rnd*3.14),sin(rnd*3.14));
        for(int j=0;j<5;j++){
            float r=.31+.36*float(j);
            ao+=occlusion(depth,axis*size*r);
            float l=luma(sampleFilm(st+axis*r*.013/extent));
            glow+=smoothstep(.60,.95,l);
            axis=mat2(-.737,.675,-.675,-.737)*axis;
        }
        gl_FragColor=vec4(1.-clamp(ao*.093,0.,.67)*(1.-smoothstep(6.,14.,depth)),sun,glow*.2,depth/(depth+4.));
    }
`;

// 镜头的焦点随视线从路面移到湖心。散焦半径随物距倒数变化，界面文字始终由网页单独绘制。
const develop =
    optics +
    scatterStrength +
    `
    uniform sampler2D scatter;
    uniform vec2 scatterScale;
    uniform float focus;
    void main(){
        vec2 texel=1./frameSize;
        float depth=depthAt(st);
        float radius=clamp(abs(1./max(.82,depth)-1./focus)*frameSize.y*.0077,.61,4.7);
        vec2 dx=texel*radius;
        vec2 a=vec2(dx.x*.924,dx.y*.383);
        vec2 b=vec2(-dx.x*.383,dx.y*.924);
        vec2 c=vec2(dx.x*.31,dx.y*.64);
        vec2 d=vec2(dx.x*.64,-dx.y*.31);
        vec3 rgb=sampleFilm(st)*2.;
        rgb+=sampleFilm(st+a)+sampleFilm(st-a);
        rgb+=sampleFilm(st+b)+sampleFilm(st-b);
        rgb+=sampleFilm(st+c)+sampleFilm(st-c);
        rgb+=sampleFilm(st+d)+sampleFilm(st-d);
        rgb*=.1;
        // 只混合深度相近的散射采样，防止光从树干轮廓渗到背阴面，也滤去小采样图的方格。
        vec2 h=1./vec2(textureSize(scatter,0));
        vec2 center=st*scatterScale,edgeTexel=scatterScale-.5*h;
        float target=depth/(depth+4.);
        vec3 fog=vec3(0.);
        float weight=0.;
        for(int i=-1;i<=1;i++){
            for(int j=-1;j<=1;j++){
                vec2 offset=vec2(i,j);
                vec4 value=texture2D(scatter,min(center+offset*h*1.22,edgeTexel));
                float edge=abs(target-value.a);
                float k=1./((1.+.55*dot(offset,offset))*(1.+260.*edge*edge));
                fog+=value.rgb*k;
                weight+=k;
            }
        }
        fog/=weight;
        vec3 dir=normalize(sight());
        float toward=max(0.,dot(dir,light));
        float scatterGain=strength();
        float phase=.115+.65*pow(toward,4.);
        float volume=.55*(1.-exp(-6.45*fog.g*phase))*scatterGain;
        vec3 lightColor=mix(vec3(1.,.841,.586),vec3(.37,.56,.87),night);
        rgb*=fog.r;
        rgb+=lightColor*(volume+.084*fog.b)*(1.-min(rgb,vec3(1.))*.87);
        float lum=luma(rgb);
        vec2 v=st-.5;
        float lens=smoothstep(.04,.51,dot(v,v));
        float highlight=smoothstep(.15,.89,lum);
        rgb=mix(vec3(lum),rgb,1.003-.14*night);
        rgb=(rgb-.30)*mix(1.157,1.055,night)+.31;
        rgb*=mix(vec3(1.075,1.05,1.022),vec3(1.02,1.,.978),highlight);
        rgb+=mix(vec3(-.009,.008,.015),vec3(.016,.011,-.003),highlight)*(1.-night);
        rgb*=1.-.24*lens;
        gl_FragColor=vec4(rgb,1.);
    }
`;

export function lens(renderer, uniforms, camera, depth) {
    const film = new WebGLRenderTarget(1, 1);
    film.depthTexture = new DepthTexture(1, 1);
    const scatter = new WebGLRenderTarget(1, 1, {depthBuffer: false});
    const scatterSize = (length) => Math.ceil(length * 0.375);
    const settings = {
        film: {value: film.texture},
        distances: {value: film.depthTexture},
        scatter: {value: scatter.texture},
        renderScale: {value: new Vector2(1, 1)},
        scatterScale: {value: new Vector2(1, 1)},
        frameSize: uniforms.frameSize,
        lightSpace: uniforms.lightSpace,
        canopyDepth: uniforms.canopyDepth,
        grain: uniforms.grain,
        night: uniforms.night,
        cameraWorld: {value: camera.matrixWorld},
        extent: {value: new Vector2()},
        clipRange: {value: new Vector2(camera.near, camera.far)},
        focus: {value: 6.7},
    };
    const screen = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new PlaneGeometry(2, 2);
    function pass(fragmentShader) {
        const scene = new Scene();
        const material = new ShaderMaterial({
            uniforms: settings,
            vertexShader,
            fragmentShader,
            depthTest: false,
            depthWrite: false,
        });
        scene.add(new Mesh(quad, material));
        renderer.compile(scene, screen);
        return scene;
    }
    const diffuse = pass(diffusion),
        finish = pass(develop);
    return (scene, arrival, scale, focus = 0) => {
        const size = settings.frameSize.value;
        if (film.width !== size.x || film.height !== size.y) {
            film.setSize(size.x, size.y);
            scatter.setSize(scatterSize(size.x), scatterSize(size.y));
        }
        // 三维和散射视口一起降采样，不在滚动中反复申请缓冲。暂停后恢复完整分辨率。
        const w = Math.round(size.x * scale),
            h = Math.round(size.y * scale);
        film.viewport.set(0, 0, w, h);
        settings.renderScale.value.set(w / size.x, h / size.y);
        const sw = scatterSize(w), sh = scatterSize(h);
        scatter.viewport.set(0, 0, sw, sh);
        settings.scatterScale.value.set(sw / scatter.width, sh / scatter.height);
        // 俯身看路边时，焦平面随俯角靠近菌伞和小动物，平视湖面时重新落到远处。
        const lookDown = Math.min(1, Math.max(0, (-camera.rotation.x - 0.08) / 0.21));
        const near = Math.max(focus, lookDown * lookDown * (3 - 2 * lookDown));
        settings.focus.value = (5.67 + arrival * 9) * (1 - near) + (2.37 + arrival * 2.6) * near;
        settings.extent.value.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
        renderer.setRenderTarget(film);
        // 先记录可见表面的深度，让显卡在计算光照前排除被枝叶挡住的地表和树干。
        camera.layers.set(2);
        scene.overrideMaterial = depth;
        renderer.render(scene, camera);
        scene.overrideMaterial = null;
        camera.layers.set(0);
        renderer.autoClear = false;
        renderer.render(scene, camera);
        renderer.autoClear = true;
        renderer.setRenderTarget(scatter);
        renderer.render(diffuse, screen);
        renderer.setRenderTarget(null);
        renderer.render(finish, screen);
    };
}
