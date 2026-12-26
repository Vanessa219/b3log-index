import {sunGLSL, lightGLSL} from "./sun.js";
import {bridge, streamSlope} from "./route.js";
import {BackSide, Mesh, ShaderMaterial, SphereGeometry} from "three";

// 镜像相机在水下。水面投影从地平线往上延伸，离岸越远，能出现在倒影里的范围越窄。
// 保留完整的采样矩阵，只收紧绘制视锥和视口，让岸前的树丛与水面以下的地块也能被剔除。
export function frameReflection(camera, target, mirrorSpace) {
    const {width, height} = target;
    const {y, z} = camera.position;
    const pitch = camera.rotation.x;
    const e = camera.projectionMatrix.elements;
    const distance = z < -36 ? Math.max(0, z + 65) : 0;
    // 沿视锥四条边中最朝向湖心的一条求深度下界。溪水可能就在脚下。
    camera.updateMatrixWorld();
    const m = camera.matrixWorld.elements;
    const forward = m[10] + (Math.abs(m[2]) + Math.abs(m[6]) / camera.aspect) / e[0];
    camera.near = Math.max(0.07, distance / Math.max(0.01, forward) - 0.5);
    camera.updateProjectionMatrix();
    mirrorSpace.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const horizon = 0.5 - 0.5 * Math.tan(pitch) * e[5];
    const rise = -0.5 * y * e[5] / Math.cos(pitch);
    // 涟漪的偏移随距离减小。上下各留出一圈供鱼尾、双线性过滤和前后两帧的视差使用。
    const margin = distance < 8 ? 0.17 : 0.014 + 0.136 * Math.max(0.235, 8 / distance);
    let first = camera.near, last = Infinity;
    if (z >= -36) {
        // 此时湖面完全透明。溪流两岸都在 z - slope * x = bridge 两侧的窄带内。
        // 两次弯曲、最大半宽和岸下延伸合计 4.53 米，视锥四角给出前后边缘的保守深度。
        const reach = 4.54;
        const center = z - streamSlope * camera.position.x - bridge;
        const axis = m[10] - streamSlope * m[8];
        const spread = (Math.abs(m[2] - streamSlope * m[0]) +
            Math.abs(m[6] - streamSlope * m[4]) / camera.aspect) / e[0];
        if (axis + spread > 0) first = Math.max(first, (center - reach) / (axis + spread));
        last = axis > spread ? Math.min(23, (center + reach) / (axis - spread)) : 23;
        if (last < first) return false;
    }
    const bottom = Math.max(0, Math.floor(height * (horizon + rise / last - margin)));
    const top = Math.min(height, Math.ceil(height * (horizon + rise / first + margin)));
    const rows = top - bottom;
    if (rows <= 0) return false;
    target.viewport.set(0, bottom, width, rows);
    e[5] *= height / rows;
    e[9] = (bottom + top - height) / rows;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    return true;
}

const vertexShader = `
    attribute float waterDepth, channel;
    varying float acrossStream;
    varying float depth;
    varying vec3 point;
    void main(){
        point=(modelMatrix*vec4(position,1.)).xyz;
        depth=waterDepth;
        acrossStream=channel;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
    }
`;
// 林内远景只出现在树隙中。山、湖与天空使用同一层林雾，沿步道往返都能平滑越过林缘。
export const forestGLSL = `
    uniform sampler2D woodland;
    float opening(){
        return 1.-smoothstep(-56.,-36.,cameraPosition.z);
    }
    vec3 treeline(vec3 dir){
        vec2 st=vec2(.197+.341*atan(dir.x,-dir.z)+cameraPosition.x*.007-.00071*cameraPosition.z,
                     .497+.71*asin(clamp(dir.y,-1.,1.))+.009*(cameraPosition.y-2.));
        vec3 distant=texture2D(woodland,vec2(fract(st.x),st.y)).rgb;
        return mix(vec3(.522,.537,.451),distant*vec3(.918,.89,.79),.51);
    }
`;
// 山体尚未显露时，林隙中的颜色仍应包含同一方向的天光、日晕或月光。
export const skyAtmosphereGLSL = `
    ${lightGLSL}
    uniform float clock, night;
    uniform sampler2D grain;
    ${forestGLSL}
    float cloudCover(vec3 dir, float h) {
        vec2 uv=dir.xz/(h+.16)*.108+clock*vec2(.00033,.00015);
        vec3 air=texture2D(grain,uv*.42).rgb;
        vec3 clouds=texture2D(grain,uv*1.39+air.rg*.094).rgb;
        float vapor=.56*air.r+.18*air.g+.17*clouds.r+.09*clouds.g;
        return smoothstep(.466,.683,vapor+.046*(clouds.b-.5))*smoothstep(.02,.31,h);
    }
    float treeCover(float h) {
        return (1.-smoothstep(.17,.48,h))*(1.-opening());
    }
`;

export const skyGLSL = `
    ${skyAtmosphereGLSL}
    vec3 skyColor(vec3 dir) {
        float h=max(0.,dir.y);
        float cosine=max(0.,dot(dir,light));
        // 日间在山脊上方逐渐加深天蓝色，近地平线仍留有薄雾。夜间沿用月光下的渐变。
        float elevation=sqrt(h);
        float blue=elevation*(1.+.3*smoothstep(.08,.5,h)*(1.-h));
        vec3 day=mix(vec3(.854,.932,.992),vec3(.075,.417,.826),blue);
        vec3 dusk=mix(vec3(.922,.95,.977),vec3(.341,.587,.798),elevation);
        vec3 sky=mix(day,dusk,night);
        float wisps=cloudCover(dir,h);
        sky=mix(sky,vec3(.987,.985,.963),wisps*.71);

        float cover=treeCover(h);
        if(cover>0.)sky=mix(sky,treeline(dir),cover);
        float d=length(dir-light);
        vec3 moon=sky*vec3(.235,.343,.495)*(.85+.15*h);
        moon*=1.-.24*smoothstep(.11,.72,h)*(1.-wisps*.74);
        vec3 c=mix(sky,moon,night);
        // 镜像相机低于水面，岸线附近的双线性过滤可能越过山脚。掠水的背面射线保留岸边的散射色。
        if(cameraPosition.y<0.)c=mix(mix(vec3(.184,.261,.284),vec3(.056,.092,.132),night),c,smoothstep(.028,.083,dir.y));
        float halo=mix(.105,.145,night)*pow(cosine,mix(28.,16.,night));
        c+=mix(vec3(1.,.84,.63),vec3(.457,.65,1.),night)*(halo+.56*exp(-d*23.));
        c+=1.-smoothstep(.005,.009,d*mix(1.,1.33,night));
        return min(c,vec3(1.));
    }
`;

const skyShader = `
    ${skyGLSL}
    varying vec3 point;
    void main() {
        gl_FragColor=vec4(skyColor(normalize(point-cameraPosition)),1.);
    }
`;

// 水面从倒影视口采样。近处看到深浅水色，远处掠射角的倒影更强，微小涟漪只扰动局部。
const waterShader =
    sunGLSL +
    `
    uniform float clock, night;
    uniform vec3 haze;
    uniform sampler2D grain, reflections;
    ${forestGLSL}
    uniform vec4 rings[4];
    uniform mat4 mirrorSpace;
    uniform vec2 mirrorRows;
    varying vec3 point;
    varying float depth,acrossStream;
    void main(){
        vec3 direction=point-cameraPosition;
        float distanceToEye=length(direction);
        vec3 ray=direction/distanceToEye;
        float clear=point.z<-60.?opening():1.-smoothstep(14.,23.,distanceToEye);
        if(clear<=0.)discard;
        float t=clock*.021;
        vec2 xz=point.xz;
        // 主波顺着林间来风传播，短波在不同方向交错。用长波扰动短波的波峰，打散整排平行的反光。
        // 溪流按离河心的距离展开，主流挟着细浪顺弯道经过桥下，靠岸处保留细碎的回波。
        bool creek=point.z> -60.;
        vec2 current=creek?vec2(xz.x-clock*.234,acrossStream):xz;
        vec2 along=mat2(.932,-.362,.362,.932)*current;
        vec2 across=mat2(.792,.61,-.61,.792)*current;
        vec3 swell=texture2D(grain,along*vec2(.116,.072)-vec2(t*1.29,t*.26)).rgb;
        vec3 ripple=texture2D(grain,across*vec2(.25,.41)-vec2(t*.52,t*1.43)+swell.rb*.127).rgb;
        vec3 chop=texture2D(grain,along*vec2(.81,.55)-vec2(t*2.16,t*.89)+ripple.br*.057).rgb;
        vec2 slope=.27*(swell.br-.5)+.38*(ripple.bg-.5)+.41*(chop.gb-.5);
        // 风掠过水面形成明暗相间的细浪。远处按像素覆盖的相位滤掉短波，留下山影。
        float phase=dot(current,vec2(3.7,18.4))-clock*2.19+6.3*swell.r+2.3*ripple.g;
        float crest=sin(phase)*(1.-smoothstep(1.2,4.8,fwidth(phase)));
        float breeze=smoothstep(.34,.67,.7*swell.b+.3*ripple.r);
        slope*=.76+.47*breeze;
        slope+=vec2(.012,.057)*crest*(.42+.58*breeze);
        // 鱼尾刚离开水面时有两道短波，沿着留在原处的波心向外传播。
        if(night<.5 && distanceToEye<11.){
            for(int i=0;i<4;i++){
                vec2 offset=xz-rings[i].xy;
                float r=length(offset);
                if(r<.63){
                    float d=r-rings[i].z;
                    float wave=sin(61.*d)*(1.-smoothstep(.025,.129,abs(d+.037)));
                    float fade=smoothstep(0.,.052,rings[i].z)*rings[i].w;
                    slope+=.135*(1.-smoothstep(8.,11.,distanceToEye))*fade*wave*offset/max(.045,r);
                }
            }
        }

        // 重用倒影时，桥柱和溪岸离水面近，山与天则主要随观察方向变化。
        // 在同一齐次坐标中插值，避免前进时山影黏住水面，补拍的一帧又突然挪动。
        float distant=creek?.36:clamp(1.-distanceToEye/257.,.22,.98);
        vec3 reflected=direction*vec3(1.,-1.,1.);
        vec4 projected=mirrorSpace*vec4(mix(point,reflected,distant),1.-distant);
        vec2 p=projected.xy/projected.w*.5+.5;
        vec2 delta=slope*vec2(.083,.19)*clamp(8./distanceToEye,.235,1.);
        float farBank=smoothstep(23.,79.,distanceToEye);
        delta.y+=farBank*.0028;
        // 快速转头时也只读取上次实际绘制过的像素，避免波峰碰到裁剪区外的黑色。
        vec2 sampleAt=clamp(p+delta,vec2(.001,mirrorRows.x),vec2(.999,mirrorRows.y));
        vec3 reflection=texture2D(reflections,sampleAt).rgb;
        vec3 normal=normalize(vec3(slope.x*.28,1.,slope.y*.31));
        float gaze=clamp(-dot(ray,normal),0.,1.);
        float fresnel=.025+.975*pow(1.-gaze,5.);
        float shoal=1.-smoothstep(5.5,13.,distanceToEye+swell.r*2.3);
        vec3 c=mix(vec3(.045,.226,.261),vec3(.131,.332,.271),shoal);
        c*=.86+.24*swell.r;
        if(creek)c=mix(c,vec3(.219,.278,.215),.36*shoal);
        float lit=sunLit(point);
        c*=mix(vec3(.61,.69,.72),vec3(1.),lit);
        c*=mix(1.,.33,night);
        float reflectedLight=.35+.63*fresnel;
        reflectedLight+=.078*(swell.b-.5)+.067*slope.y;
        // 岸边向下看时，短波下的砾石能透过水面，掠射角仍看得见完整的山影。
        reflectedLight*=.96-.08*chop.r-.26*shoal*gaze;
        float stone=texture2D(grain,point.xz*.54+delta*3.).r;
        c+=shoal*(stone-.5)*.171;
        c=mix(c,reflection,reflectedLight);
        // 掠水时能看见天空的漫反射。近岸水色仍由水深决定，不把浅滩染成镜面的颜色。
        vec3 skylight=mix(vec3(.41,.594,.716),vec3(.083,.134,.223),night);
        float veil=farBank*(.118+.092*(swell.g-.5))+.037*breeze;
        c=mix(c,skylight,veil);
        vec3 mirror=reflect(ray,normal);
        float sharp=max(0.,dot(mirror,light));
        vec3 tint=mix(vec3(.99,.91,.68),vec3(.29,.5,.78),night);
        // 低频倒影保留山体轮廓，向光的细波面上保留少量短促的亮斑。
        vec3 capillary=texture2D(grain,across*vec2(1.4,2.1)-vec2(t*1.6,t*3.9)+chop.rb*.046).rgb;
        vec3 facet=normalize(normal+vec3(capillary.g-.5,0.,capillary.b-.5)*.16);
        float glint=max(0.,dot(reflect(ray,facet),light));
        c+=tint*lit*(.23*pow(sharp,173.)+.39*pow(sharp,824.)+1.16*pow(glint,4380.));
        // 小波面的亮点沿着日月的方位拉开，亮斑停留在迎光波峰上。
        float alignment=ray.x*light.z-ray.z*light.x;
        float tilt=ray.y+light.y;
        float streak=exp2(-168.*alignment*alignment-13.*tilt*tilt);
        float flash=smoothstep(.098,.246,.067*crest+slope.y+.48*(capillary.g-.5));
        c+=tint*lit*streak*(.039+.72*flash);
        c+=.092*slope.y+.046*(chop.g-.5)+(.064-.031*night)*(capillary.r-.5);
        // 透过几厘米深的水看见湿沙和砾石。斜视时增加水中光程，逐渐恢复完整山影。
        float bed=(1.-smoothstep(.029,creek?.967:.748,depth+.154*slope.y))*smoothstep(.051,.367,gaze);
        float focus=1.-smoothstep(.0,.071,abs(chop.b-ripple.g+.19*(capillary.g-.5)));
        float edge=1.-smoothstep(.0,.032,abs(depth-.014+.018*crest+.09*(chop.g-.5)));
        c+=vec3(.191,.215,.146)*focus*bed*lit*(1.-night);
        c+=tint*edge*bed*(.083+.166*flash)*(.41+.59*lit);
        gl_FragColor=vec4(c,clear*(1.-.817*bed));
    }
`;

export function lake(scene, uniforms, surface) {
    const sky = new Mesh(
        new SphereGeometry(1000, 40, 23),
        new ShaderMaterial({
            side: BackSide,
            depthWrite: false,
            uniforms,
            vertexShader,
            fragmentShader: skyShader,
        })
    );
    // 让深度缓冲先排除被岸边和树木遮挡的水面与天空。
    sky.renderOrder = 1;
    const water = new Mesh(
        surface,
        new ShaderMaterial({uniforms, vertexShader, fragmentShader: waterShader, transparent: true})
    );
    // 混入已画好的河床后写入水面深度，避免景深与遮蔽把水下地块边缘投到水面。
    water.renderOrder = -1;
    scene.add(sky, water);
    return {sky, water};
}
