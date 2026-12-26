import {
    DepthTexture,
    HalfFloatType,
    UnsignedByteType,
    Matrix4,
    MathUtils,
    Mesh,
    OrthographicCamera,
    PlaneGeometry,
    Scene,
    ShaderMaterial,
    Vector2,
    WebGLRenderTarget,
} from "three";
import {motionVectors} from "./motion.js";
import {detailZoom} from "./observer.js";

const vertex = `
    varying vec2 st;
    void main(){ st=uv; gl_Position=vec4(position.xy,0.,1.); }
`;

const common = `
    varying vec2 st;
    uniform sampler2D film;
    uniform highp sampler2D depths;
    uniform vec2 pixels,clipRange,extent,shift;
    uniform float night;
    float linearDepth(float z){return clipRange.x*clipRange.y/mix(clipRange.y,clipRange.x,z);}
    float depthAt(vec2 q){return linearDepth(textureLod(depths,q,0.).r);}
    float luma(vec3 c){return dot(c,vec3(.26,.63,.11));}
    float dither(vec2 p){
        return fract(52.9821*fract(dot(p,vec2(.06711056,.00583715))));
    }
`;

// 从归一化设备坐标重投影得到的 w 只有前后两帧的深度比。
// 乘回本帧的观察深度，才能与历史帧及移动物体记录的米制深度比较。
const reprojection = `
    uniform mat4 toPrevious;
    vec4 previousClip(float z,float depth){
        return (toPrevious*vec4(st*2.-1.,z*2.-1.,1.))*depth;
    }
`;

// 空气中的光束比栏杆和枝叶宽得多。先在小图上沿视线累积四段空气的日照比例，
// 不采场景深度，避免前景轮廓把光束截断后又被双线性插值带到远处。
const intervals = "const vec4 lengths=vec4(2.,4.,7.,11.);";
const sunlight =
    common +
    `
    ${intervals}
    uniform mat4 cameraWorld, lightSpace, shadowPlane;
    uniform float phase;
    uniform highp sampler2DShadow shadow, moving;
    void main(){
        vec3 sight=mat3(cameraWorld)*vec3((st*2.-1.+shift)*extent,-1.);
        vec3 origin=(lightSpace*cameraWorld[3]).xyz*.5+.5;
        vec3 start=(shadowPlane*cameraWorld[3]).xyz*.5+.5;
        vec3 ray=mat3(lightSpace)*sight*.5;
        vec3 track=mat3(shadowPlane)*sight*.5;
        float jitter=fract(dither(gl_FragCoord.xy)+phase);
        vec4 samples=vec4(0.);
        float nearEdge=0.;
        const int steps=5;
        for(int layer=0;layer<4;layer++){
            float stride=lengths[layer]/float(steps);
            float sum=0.;
            for(int i=0;i<steps;i++){
                float d=nearEdge+stride*(float(i)+jitter);
                vec3 p=origin+ray*d;
                vec2 edge=abs(p.xy-.5);
                float inside=1.-smoothstep(.416,.498,max(edge.x,edge.y));
                vec3 q=start+track*d;
                vec3 border=abs(q-.5);
                float visibility=1.;
                if(all(lessThan(border,vec3(.494)))) {
                    visibility=mix(textureLod(moving,q,0.),1.,smoothstep(.418,.494,max(border.x,border.y)));
                }
                sum+=textureLod(shadow,p,0.)*inside*visibility;
            }
            samples[layer]=sum/float(steps);
            nearEdge+=lengths[layer];
            jitter=fract(jitter+.382);
        }
        gl_FragColor=samples;
    }
`;

// 接触阴影保留较高分辨率。用本像素的真实深度截取光程，近处两段更短，保留站台顶棚的明暗交界。
const scattering =
    common +
    `
    ${intervals}
    ${reprojection}
    uniform mat4 cameraWorld;
    uniform sampler2D previousField, beams;
    uniform float keep, phase;
    uniform vec3 sun;
    // 由深度恢复相机空间位置。选用相邻深度较接近的一侧求切向，避免跨过栏杆取到远处楼体。
    vec3 eyeAt(vec2 uv) {
        return vec3((uv*2.-1.+shift)*extent,-1.)*depthAt(uv);
    }
    vec3 tangentAt(vec3 p,vec2 uv,vec2 delta) {
        vec3 a=eyeAt(uv+delta)-p,b=p-eyeAt(uv-delta);
        return abs(a.z)<abs(b.z)?a:b;
    }
    float horizon(vec3 p,vec3 n,vec2 center,vec2 ray,float grain) {
        float top=0.;
        // 取各方向对天空遮挡最大的夹角。分离的表面不跨越空隙互相投黑影。
        for(int i=0;i<4;i++) {
            float radius=(i==0?.036:i==1?.11:i==2?.257:.519)*grain;
            vec2 offset=round(ray*radius)/pixels;
            vec3 v=eyeAt(center+offset)-p;
            float d2=dot(v,v);
            float angle=(dot(v,n)-.0025)*inversesqrt(d2+.000028);
            float range=1.-smoothstep(.002,.479,d2);
            top=max(top,(angle-.056)*range);
        }
        return top;
    }
    float contact(float depth,float rnd) {
        if(depth>38.)return 0.;
        vec2 uv=(floor(st*pixels)+.5)/pixels;
        vec3 p=eyeAt(uv);
        vec3 u=tangentAt(p,uv,vec2(1./pixels.x,0.)),v=tangentAt(p,uv,vec2(0.,1./pixels.y));
        vec3 normal=normalize(cross(u,v));
        vec2 ray=vec2(cos(rnd*1.5708),sin(rnd*1.5708));
        vec2 scale=pixels/(2.*max(1.04,depth)*extent);
        float sum=0.;
        for(int i=0;i<2;i++) {
            float grain=.737+.534*fract(rnd*17.13+float(i)*.382);
            sum+=horizon(p,normal,uv,ray*scale,grain)+horizon(p,normal,uv,-ray*scale,grain);
            ray=vec2(-ray.y,ray.x);
        }
        return min(.622,.236*sum)*(1.-smoothstep(13.,38.,depth));
    }
    void main(){
        float z=textureLod(depths,st,0.).r;
        float dist=linearDepth(z);
        // 相邻四个像素使用互补的地平线方向，双边重建时合并。
        vec2 cell=floor(gl_FragCoord.xy);
        float tier=.25*mod(cell.x,2.)+.5*mod(cell.x+cell.y,2.);
        float rnd=fract(tier+.25*fract(dither(floor(cell*.5))+phase));
        float ao=contact(dist,rnd);
        float scatter=0.;
        float toward=0.;
        if(night<1.) {
            vec3 sight=mat3(cameraWorld)*vec3((st*2.-1.+shift)*extent,-1.);
            vec4 path=clamp(dist-vec4(0.,2.,6.,13.),vec4(0.),lengths);
            scatter=dot(textureLod(beams,st,0.),path)*(1.-night)/24.;
            toward=pow(max(0.,dot(normalize(sight),sun)),3.);
        }
        vec3 field=vec3(1.-ao,scatter,toward);
        // 重投影只在深度连续处补足上一个分层样本，遮挡变化和快速转身采用当前光照。
        if(keep>0.){
            vec4 prev=previousClip(z,dist);
            vec2 uv=prev.xy/max(prev.w,.01)*.5+.5;
            vec4 old=textureLod(previousField,uv,0.);
            float delta=abs(old.a-prev.w/(max(prev.w,.01)+5.));
            float change=length((st-uv)*pixels);
            float trust=keep*(1.-smoothstep(.001,.012,delta))*(1.-smoothstep(1.,17.,change));
            if(prev.w>0. && all(lessThan(abs(uv-.5),vec2(.5))))field=mix(field,old.rgb,trust);
        }
        gl_FragColor=vec4(field,dist/(dist+5.));
    }
`;

// 在发亮的窗格、航灯、轨道指示带周围保留灯光颜色。两次分离卷积在小图上进行。
const highlights =
    common +
    `
    vec3 bright(vec2 offset){
        vec3 p=texture2D(film,st+offset/pixels).rgb;
        float peak=max(max(p.r,p.g),p.b);
        return p*p*smoothstep(.72-.109*night,.984,peak);
    }
    void main(){
        vec2 a=vec2(.651,.651),b=vec2(.651,-.651);
        vec3 lit=bright(vec2(0.))*.25;
        lit+=.1875*(bright(a)+bright(-a)+bright(b)+bright(-b));
        gl_FragColor=vec4(lit,1.);
    }
`;
const gaussian = `
    varying vec2 st;
    uniform sampler2D source;
    uniform vec2 stride;
    void main(){
        vec3 sum=texture2D(source,st).rgb*.193;
        for(int i=1;i<=4;i++){
            vec2 uv=stride*(float(i)*2.-.607);
            float w=i==1?.238:i==2?.115:i==3?.043:.0075;
            sum+=w*(texture2D(source,st+uv).rgb+texture2D(source,st-uv).rgb);
        }
        gl_FragColor=vec4(sum,1.);
    }
`;

// 窗框、吊线和灯带经常小于一个像素。历史帧按静态世界坐标重投影；
// 车门、机器人和广告等变化处以当前帧邻域为界，深度不连续时减少旧帧权重。
const accumulate =
    common +
    `
    uniform sampler2D history, vectors;
    uniform float shutter;
    ${reprojection}
    uniform float retention;
    uniform bool still;
    void main() {
        float z=texture2D(depths,st).r;
        float d=linearDepth(z);
        vec4 present=texture2D(film,st);
        vec3 c=present.rgb;
        if(still || retention==0.){
            // 暂停时场景和相机完全固定，所有子像素都参与积分，包括运动物体、栅栏和玻璃。
            if(retention>0.)c=mix(c,texture2D(history,st).rgb,retention);
            gl_FragColor=vec4(c,d/(d+5.));
            return;
        }
        vec4 prev=previousClip(z,d);
        vec2 uv=prev.xy/max(prev.w,.01)*.5+.5;
        vec4 flow=texture2D(vectors,st);
        // 相机滚动和物体本身的位移分开计算。只在移动部件之内沿行驶方向做短曝光，
        // 栅栏、月台和车门刚露出的区域不从相邻物体取色。
        if(flow.z>0.){
            vec2 travel=flow.xy-(uv-st);
            uv=st+flow.xy;
            prev.w=flow.z;
            float speed=length(travel*pixels);
            if(speed>1.5 && shutter>0.){
                vec2 stepUV=travel*min(shutter*.25,1.36/speed);
                vec3 sum=c;
                float taps=1.;
                for(int i=-2;i<=2;i++) {
                    if(i==0)continue;
                    vec2 spot=st+float(i)*stepUV;
                    vec4 next=textureLod(vectors,spot,0.);
                    float same=1.-smoothstep(.05,.31,abs(next.z-flow.z));
                    same*=1.-smoothstep(.46,2.6,length((next.xy-flow.xy)*pixels));
                    float weight=same*(i==1 || i==-1?.76:.473);
                    sum+=textureLod(film,spot,0.).rgb*weight;
                    taps+=weight;
                }
                c=sum/taps;
            }
        }
        vec4 old=texture2D(history,uv);
        vec2 x=vec2(1./pixels.x,0.),y=vec2(0.,1./pixels.y);
        vec3 a=texture2D(film,st+x).rgb,b=texture2D(film,st-x).rgb;
        vec3 e=texture2D(film,st+y).rgb,f=texture2D(film,st-y).rgb;
        vec3 p=texture2D(film,st+x+y).rgb,q=texture2D(film,st-x-y).rgb;
        vec3 r=texture2D(film,st+x-y).rgb,s=texture2D(film,st-x+y).rgb;
        vec3 hi=max(c,max(max(a,b),max(e,f)));
        vec3 lo=min(c,min(min(a,b),min(e,f)));
        // 斜向细线不应在十字邻域中消失。沿颜色差向量裁进邻域，避免各通道分别截断产生色边。
        hi=mix(hi,max(hi,max(max(p,q),max(r,s))),.46);
        lo=mix(lo,min(lo,min(min(p,q),min(r,s))),.46);
        vec3 avg=((a+b+e+f)*2.+4.*c+p+q+r+s)*.0625;
        vec3 mid=.5*(hi+lo), span=.5*(hi-lo)+.008;
        vec3 diff=old.rgb-mid;
        vec3 clip=abs(diff)/span;
        vec3 bounded=mid+diff/max(1.,max(clip.x,max(clip.y,clip.z)));
        float contrast=luma(hi-lo);
        float moved=luma(abs(old.rgb-avg))-.38*contrast;
        float delta=abs(old.a-prev.w/(max(.01,prev.w)+5.));
        float speed=length((uv-st)*pixels);
        float motion=smoothstep(.0,5.,speed);
        float mismatch=(.11+.89*motion)*smoothstep(.006,.064,delta);
        float stability=flow.z>0.?.951:present.a;
        float trust=retention*stability*(1.-smoothstep(.04,.25,moved))*(1.-mismatch);
        // 运动中反复做双线性重采样会抹掉店招和栏杆。跨过一个像素后以本帧细节为主。
        trust*=1.-.46*smoothstep(.05,1.6,speed)-.12*smoothstep(3.,18.,speed);
        if(prev.w<=0. || any(greaterThan(abs(uv-.5),vec2(.5))))trust=0.;
        // 浮点缓冲区里的异常值即使乘以零也不会消失，禁止它们随重投影继续扩散。
        vec3 resolved=mix(c,bounded,trust);
        if(any(isnan(resolved))||any(isinf(resolved)))resolved=present.rgb;
        gl_FragColor=vec4(resolved,d/(d+5.));
    }
`;

// 只在按住观察时测焦。由深度缓冲给出指尖处的屈光度，去掉邻域中的两个极值，
// 再用一像素历史缓冲抑制叶尖、细线和列车窗框经过时的来回跳焦。
const metering =
    common +
    `
    uniform vec2 subject;
    uniform float keepFocus;
    uniform sampler2D prior;
    void main() {
        float sum=0.,lo=1.,hi=0.;
        for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
            vec2 uv=subject+vec2(x,y)*1.67/pixels;
            float d=1./max(1.,depthAt(uv));
            sum+=d;
            lo=min(lo,d);
            hi=max(hi,d);
        }
        float d=(sum-lo-hi)/7.;
        float previous=textureLod(prior,vec2(.5),0.).r;
        gl_FragColor=vec4(mix(d,previous,keepFocus),0.,0.,1.);
    }
`;

const finish =
    common +
    `
    uniform sampler2D mist, glow, core;
    uniform float focus;
    uniform sampler2D metered;
    uniform float magnification;
    vec3 aperture(vec3 sharp,float depth,float focal){
        float defocus=abs(1./max(depth,.73)-focal);
        float radius=min(7.2,pixels.y*min(.0046,.0091*defocus))*magnification;
        if(radius<=.72)return sharp;
        vec4 total=vec4(sharp,1.);
        vec2 ray=vec2(1.,0.);
        for(int i=0;i<12;i++){
            // 同心取样保留散景圆边。邻近像素位于合焦面时不让它的颜色溢到远处。
            vec2 uv=st+ray*(radius*sqrt((float(i)+.5)/12.))/pixels;
            float spread=abs(1./max(depthAt(uv),.73)-focal);
            float w=smoothstep(.057,.707,spread/max(defocus,.001));
            total+=vec4(textureLod(film,uv,0.).rgb,1.)*w;
            ray=mat2(-.73737,.67549,-.67549,-.73737)*ray;
        }
        return mix(sharp,total.rgb/total.w,.887*smoothstep(.72,1.87,radius));
    }

    // 先估计亮度边缘方向，再沿着边缘取样。近处扶手和远景按实际焦距散焦。
    vec3 edgeFilter(float depth,float focal) {
        float blur=clamp(abs(1./max(.75,depth)-focal)*min(1.77,pixels.y*.00117),.592,1.412);
        vec2 stepSize=vec2(1./pixels)*blur;
        vec2 a=stepSize*vec2(1.,1.),b=stepSize*vec2(-1.,1.);
        vec3 c=texture2D(film,st).rgb;
        vec3 nw=texture2D(film,st+b).rgb,ne=texture2D(film,st+a).rgb;
        vec3 sw=texture2D(film,st-a).rgb,se=texture2D(film,st-b).rgb;
        vec4 l=vec4(luma(nw),luma(ne),luma(sw),luma(se));
        vec2 dir=vec2(l.z+l.w-l.x-l.y,l.x+l.z-l.y-l.w);
        float edge=smoothstep(.056,.491,length(dir));
        dir=clamp(dir/(.102+min(abs(dir.x),abs(dir.y))),vec2(-2.2),vec2(2.2))/pixels;
        vec3 left=texture2D(film,st+dir*.47).rgb,right=texture2D(film,st-dir*.47).rgb;
        vec3 line=(left+right)*.5;
        vec3 soft=(nw+ne+sw+se)*.25;
        // 高频纹理只恢复邻域内的微反差。大跨度明暗边界沿轮廓平滑，不做锐化。
        float delta=max(abs(luma(soft-c)),max(max(l.x,l.y),max(l.z,l.w))-min(min(l.x,l.y),min(l.z,l.w)));
        float detail=(1.-smoothstep(.108,.426,delta))*(1.-smoothstep(.59,1.24,blur));
        vec3 micro=clamp(c-soft,vec3(-.039),vec3(.039));
        c+=micro*(.298*detail);
        c=mix(c,soft,.042+.426*smoothstep(.55,1.47,blur));
        return mix(c,line,.369*edge);
    }
    void main(){
        float depth=depthAt(st);
        float focal=1./focus;
        if(magnification>0.)focal=mix(focal,textureLod(metered,vec2(.5),0.).r,magnification);
        vec3 c=edgeFilter(depth,focal);
        if(magnification>0.)c=aperture(c,depth,focal);
        float here=depth/(depth+5.);
        vec3 field=vec3(0.);
        float total=0.;
        vec2 px=1./vec2(textureSize(mist,0));
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
            vec2 uv=vec2(i,j);
            vec4 sampleValue=texture2D(mist,st+uv*px);
            float weight=1./((1.+dot(uv,uv)*.66)*(1.+243.*abs(sampleValue.w-here)));
            total+=weight;
            field+=sampleValue.xyz*weight;
        }
        field/=total;
        c*=mix(field.x,1.,.71*smoothstep(.578,.956,luma(c)));
        float sun=1.-exp(-field.y*(.061+.192*field.z));
        c+=vec3(1.,.812,.531)*sun*(1.-c*.805);
        vec2 stretch=vec2(1.9/pixels.x,.94/pixels.y);
        vec3 bloom=.5*texture2D(glow,st).rgb;
        bloom+=.125*(texture2D(glow,st+stretch*5.).rgb+texture2D(glow,st-stretch*5.).rgb+
                      texture2D(glow,st+stretch*vec2(-10.,10.)).rgb+texture2D(glow,st-stretch*vec2(-10.,10.)).rgb);
        vec3 diffusion=bloom*mix(.076,.265,night)+texture2D(core,st).rgb*mix(.057,.156,night);
        c+=diffusion*(1.-clamp(c,0.,1.)*.884);
        float l=luma(c),hi=smoothstep(.24,.87,l);
        c=mix(vec3(l),c,.965-.058*night);
        c=(c-.31)*mix(1.081,1.044,night)+.327;
        c+=vec3(.016,.013,.01)*(1.-night)*smoothstep(.046,.221,l)*(1.-smoothstep(.448,.816,l));
        c+=mix(vec3(-.011,.008,.022),vec3(.043,.017,-.012),hi)*(1.-night);
        c+=mix(vec3(.022,.011,.034),vec3(.051,.031,.066),hi)*night;
        c*=1.014-.143*smoothstep(.04,.561,dot(st-.5,st-.5));
        vec3 headroom=max(c-.866,vec3(0.));
        c-=headroom*headroom/(.242+headroom);
        c+=(dither(gl_FragCoord.xy)-.5)*(.008+.003*night);
        gl_FragColor=vec4(c,1.);
    }
`;

export function optics(renderer, camera, uniforms, depth) {
    const mirror = new WebGLRenderTarget(1, 1),
        below = camera.clone();
    // 半精度历史缓冲避免夜间渐变在多次重投影后断层。部分移动设备只能渲染到八位纹理。
    const type = renderer.extensions.has("EXT_color_buffer_float") ||
        renderer.extensions.has("EXT_color_buffer_half_float") ? HalfFloatType : UnsignedByteType;
    const frame = new WebGLRenderTarget(1, 1, {type});
    frame.depthTexture = new DepthTexture(1, 1);
    const target = (type = UnsignedByteType) => new WebGLRenderTarget(1, 1, {depthBuffer: false, type});
    const rays = target();
    let mist = target(type), lastField = target(type);
    let meter = target(type), prior = target(type);
    const core = target(),
        soften = target(),
        glow = target(),
        temp = target();
    const size = uniforms.viewport.value;
    const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geometry = new PlaneGeometry(2, 2);
    const previous = new Matrix4(),
        reproject = new Matrix4();
    const settings = {
        toPrevious: {value: reproject},
        previousField: {value: null},
        beams: {value: rays.texture},
        phase: {value: 0},
        keep: {value: 0},
        film: {value: frame.texture},
        depths: {value: frame.depthTexture},
        pixels: uniforms.viewport,
        clipRange: {value: new Vector2(camera.near, camera.far)},
        extent: {value: new Vector2()},
        shift: {value: new Vector2()},
        cameraWorld: {value: camera.matrixWorld},
        lightSpace: uniforms.lightSpace,
        shadow: uniforms.depthMap,
        moving: uniforms.moving,
        shadowPlane: uniforms.shadowPlane,
        sun: uniforms.sun,
        night: uniforms.night,
        focus: {value: 8},
        magnification: {value: 0},
        metered: {value: null},
        mist: {value: mist.texture},
        glow: {value: glow.texture},
        core: {value: core.texture},
    };
    function pass(fragmentShader, uniforms = settings) {
        const quad = new Scene(),
            mat = new ShaderMaterial({
                uniforms,
                vertexShader: vertex,
                fragmentShader,
                depthWrite: false,
                depthTest: false,
            });
        quad.add(new Mesh(geometry, mat));
        renderer.compile(quad, flat);
        return (output) => {
            renderer.setRenderTarget(output);
            renderer.render(quad, flat);
        };
    }
    const subject = new Vector2(), keepFocus = {value: 0};
    const focusAt = pass(metering, {
        subject: {value: subject}, keepFocus, prior: settings.metered,
        depths: settings.depths, pixels: settings.pixels, clipRange: settings.clipRange,
    });
    const illuminate = pass(sunlight),
        diffusion = pass(scattering),
        bright = pass(highlights),
        develop = pass(finish);
    const dx = new Vector2(),
        dy = new Vector2(),
        sx = new Vector2(),
        sy = new Vector2();
    const tightX = pass(gaussian, {source: {value: core.texture}, stride: {value: sx}});
    const tightY = pass(gaussian, {source: {value: soften.texture}, stride: {value: sy}});
    const horizontal = pass(gaussian, {source: {value: core.texture}, stride: {value: dx}});
    const vertical = pass(gaussian, {source: {value: temp.texture}, stride: {value: dy}});
    let front = target(type),
        back = target(type),
        past,
        sample = 0;
    const historySettings = {
        ...settings,
        film: {value: frame.texture},
        history: {value: null},
        vectors: {value: null},
        shutter: {value: 0},
        retention: {value: 0},
        still: {value: false},
    };
    const temporal = pass(accumulate, historySettings);
    const vectors = type === HalfFloatType && motionVectors(renderer, camera, uniforms, settings.depths);
    // 八个成对的亚像素位置覆盖横、纵和斜向细线。投影历史使用未偏移的像素中心。
    const offsets = [
        [1, -3], [-1, 3], [5, 1], [-5, -1],
        [3, 7], [-3, -7], [7, -5], [-7, 5],
    ];
    let stillSamples = 0, illumination;
    const current = new Matrix4();
    function capture(scene, active) {
        const clock = uniforms.time.value;
        const proj = camera.projectionMatrix,
            e = proj.elements,
            a = e[8],
            b = e[9];
        current.multiplyMatrices(proj, camera.matrixWorldInverse);
        const sameSize = front.width === size.x && front.height === size.y;
        // 投影矩阵最后一行的前三项是相机朝向。大幅转头时抛弃上一帧，不把背面的灯拖到眼前。
        const p = previous.elements, q = current.elements;
        const aligned = p[3] * q[3] + p[7] * q[7] + p[11] * q[11] > 0.978;
        const ready = sameSize && aligned && clock >= past && clock - past <= 0.251 &&
            Math.abs(uniforms.night.value - illumination) < 0.16;
        const frozen = ready && !active && stillSamples && clock === past &&
            illumination === uniforms.night.value && previous.equals(current);
        stillSamples = active ? 0 : frozen ? stillSamples + 1 : 1;
        front.setSize(size.x, size.y);
        back.setSize(size.x, size.y);
        reproject.copy(previous).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
        if (active ? ready : frozen) {
            const [x, y] = offsets[active ? sample++ % offsets.length : (stillSamples - 2) % offsets.length];
            // 估算焦平面中心与两侧的像素位移。镜头平移、转向或变焦时，缩小额外的采样偏移。
            const m = reproject.elements;
            const z = e[14] / settings.focus.value - e[10];
            const w = m[11] * z + m[15];
            const dx = Math.abs(m[8] * z + m[12]) + Math.abs(m[0] - w);
            const dy = Math.abs(m[9] * z + m[13]) + Math.abs(m[5] - w);
            const motion = Math.max(dx * size.x, dy * size.y) / Math.max(0.02, 2 * w);
            const spread = active ? 0.108 - 0.073 * MathUtils.smoothstep(motion, 0.1, 1.5) : 0.125;
            e[8] += x * spread / size.x;
            e[9] += y * spread / size.y;
        }
        renderer.setRenderTarget(frame);
        // 先写入不透明建筑和种植架的深度，跳过被它们遮住的光照和材质计算。
        const layers = camera.layers.mask,
            autoClear = renderer.autoClear;
        camera.layers.set(4);
        scene.overrideMaterial = depth;
        renderer.render(scene, camera);
        scene.overrideMaterial = null;
        camera.layers.mask = layers;
        renderer.autoClear = false;
        renderer.render(scene, camera);
        renderer.autoClear = autoClear;
        if (vectors) {
            historySettings.vectors.value = vectors(scene, previous, active && ready, e[8] - a, e[9] - b);
            historySettings.shutter.value = clock > past ? Math.min(0.47, 0.009 / (clock - past)) : 0;
        }
        previous.copy(current);
        e[8] = a;
        e[9] = b;
        historySettings.history.value = front.texture;
        historySettings.still.value = !active;
        historySettings.retention.value = active ? (ready ? 0.837 : 0) : 1 - 1 / stillSamples;
        settings.keep.value = active ? (ready ? 0.623 : 0) : historySettings.retention.value;
        settings.phase.value = ((active ? sample : stillSamples - 1) * 0.618034) % 1;
        temporal(back);
        [front, back] = [back, front];
        settings.film.value = front.texture;
        past = clock;
        illumination = uniforms.night.value;
    }
    function focusOnSubject(active, dt) {
        const view = camera.view;
        if (!view?.enabled) {
            settings.magnification.value = 0;
            return;
        }
        subject.set(view.offsetX / (view.fullWidth - view.width), 1 - view.offsetY / (view.fullHeight - view.height));
        const opened = settings.magnification.value > 0;
        keepFocus.value = !opened ? 0 : active ? Math.exp(-10 * dt) : 1 - 1 / stillSamples;
        settings.magnification.value = MathUtils.smoothstep(view.fullWidth / view.width, 1, detailZoom);
        settings.metered.value = prior.texture;
        focusAt(meter);
        settings.metered.value = meter.texture;
        [meter, prior] = [prior, meter];
    }
    function reflection(scene, wetBounds) {
        // 镜像机位只画近处实体与远景天空，防止对地面自身重复采样。
        const down = 2.5;
        mirror.setSize(Math.ceil(size.x / down), Math.ceil(size.y / down));
        // 镜像的竖坐标相反，裁剪外扩一圈供石面粗糙度和模糊采样使用。
        const {width, height} = mirror;
        const at = (x, n) => Math.max(0, Math.min(n, (x + 1) * 0.5 * n));
        const left = Math.floor(at(wetBounds.min.x - 0.08, width));
        const bottom = Math.floor(at(-wetBounds.max.y - 0.09, height));
        mirror.scissor.set(
            left,
            bottom,
            Math.ceil(at(wetBounds.max.x + 0.08, width)) - left,
            Math.ceil(at(-wetBounds.min.y + 0.09, height)) - bottom
        );
        mirror.scissorTest = true;
        below.position.copy(camera.position);
        below.position.y *= -1;
        below.rotation.set(-camera.rotation.x, camera.rotation.y, -camera.rotation.z, "YXZ");
        below.projectionMatrix.copy(camera.projectionMatrix);
        below.projectionMatrix.elements[9] *= -1;
        below.projectionMatrixInverse.copy(below.projectionMatrix).invert();
        below.layers.set(3);
        uniforms.mirrored.value = true;
        uniforms.puddles.value = null;
        renderer.setRenderTarget(mirror);
        renderer.render(scene, below);
        uniforms.mirrored.value = false;
        uniforms.puddles.value = mirror.texture;
    }
    return {
        get refining() {
            return stillSamples > 0 && stillSamples <= offsets.length;
        },
        resize() {
            renderer.getDrawingBufferSize(size);
        },
        draw(scene, wetBounds, active) {
            frame.setSize(size.x, size.y);
            const density = 0.58;
            mist.setSize(Math.ceil(size.x * density), Math.ceil(size.y * density));
            lastField.setSize(mist.width, mist.height);
            const coreWidth = Math.ceil(size.x / 2), coreHeight = Math.ceil(size.y / 2);
            core.setSize(coreWidth, coreHeight);
            soften.setSize(coreWidth, coreHeight);
            const w = Math.ceil(size.x / 5),
                h = Math.ceil(size.y / 5);
            glow.setSize(w, h);
            temp.setSize(w, h);
            // 两个尺度分别表现灯罩边缘的柔光和远处雾气的散射，大小与视口等比例。
            const radius = MathUtils.clamp(size.y / 1000, 0.82, 2.1);
            sx.set(0.659 * radius / coreWidth, 0);
            sy.set(0, 0.659 * radius / coreHeight);
            dx.set(1.437 * radius / w, 0);
            dy.set(0, 1.118 * radius / h);
            const projection = camera.projectionMatrix.elements;
            settings.extent.value.set(1 / projection[0], 1 / projection[5]);
            settings.shift.value.set(projection[8], projection[9]);
            const s = -camera.position.z;
            const span = MathUtils.smoothstep(s, 26, 38) * (1 - MathUtils.smoothstep(s, 53, 64));
            const lookDown = MathUtils.smoothstep(-camera.rotation.x, 0.23, 0.78);
            const distance = 6.6 + 10.4 * span + 15.4 * MathUtils.smoothstep(s, 83, 92);
            settings.focus.value = MathUtils.lerp(distance, 2.9, lookDown);
            // 只有回水槽和花池边缘需要镜像，其余路段省去整次反射绘制。
            if (!wetBounds.isEmpty()) reflection(scene, wetBounds);
            else uniforms.puddles.value = null;
            const dt = Math.max(0, uniforms.time.value - (past ?? 0));
            capture(scene, active);
            focusOnSubject(active, dt);
            if (uniforms.night.value < 1) {
                rays.setSize(w, h);
                illuminate(rays);
            }
            settings.previousField.value = lastField.texture;
            diffusion(mist);
            settings.mist.value = mist.texture;
            [mist, lastField] = [lastField, mist];
            bright(core);
            tightX(soften);
            tightY(core);
            horizontal(temp);
            vertical(glow);
            develop(null);
        },
    };
}
