import {sunGLSL, lightGLSL} from "./sun.js";
import {BackSide, Mesh, ShaderMaterial, SphereGeometry} from "three";

const vertexShader = `
    attribute float waterDepth;
    varying float depth;
    varying vec3 point;
    void main(){
        point=(modelMatrix*vec4(position,1.)).xyz;
        depth=waterDepth;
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
    uniform vec2 rings[4];
    uniform mat4 mirrorSpace;
    varying vec3 point;
    varying float depth;
    void main(){
        vec3 direction=point-cameraPosition;
        float distanceToEye=length(direction);
        vec3 ray=direction/distanceToEye;
        float clear=point.z<-60.?opening():1.-smoothstep(14.,23.,distanceToEye);
        if(clear<=0.)discard;
        float t=clock*.021;
        vec2 xz=point.xz;
        // 主波顺着林间来风传播，短波在不同方向交错。用长波扰动短波的波峰，打散整排平行的反光。
        vec2 along=mat2(.932,-.362,.362,.932)*xz;
        vec2 across=mat2(.792,.61,-.61,.792)*xz;
        vec3 swell=texture2D(grain,along*vec2(.116,.072)-vec2(t*1.29,t*.26)).rgb;
        vec3 ripple=texture2D(grain,across*vec2(.25,.41)-vec2(t*.52,t*1.43)+swell.rb*.127).rgb;
        vec3 chop=texture2D(grain,along*vec2(.81,.55)-vec2(t*2.16,t*.89)+ripple.br*.057).rgb;
        vec2 slope=.27*(swell.br-.5)+.38*(ripple.bg-.5)+.41*(chop.gb-.5);
        // 鱼接近水面时，尾鳍附近的局部波纹只扰动水色与倒影。
        if(night<.5 && distanceToEye<8.){
            for(int i=0;i<4;i++){
                vec2 offset=xz-rings[i];
                float r=length(offset);
                if(r<.61){
                    float wave=sin(42.*r-clock*4.8+float(i));
                    float fade=smoothstep(.06,.19,r)*(1.-smoothstep(.21,.61,r));
                    slope+=.085*(1.-smoothstep(6.,8.,distanceToEye))*fade*wave*offset/max(.01,r);
                }
            }
        }

        vec4 projected=mirrorSpace*vec4(point,1.);
        vec2 p=projected.xy/projected.w*.5+.5;
        vec2 delta=slope*vec2(.083,.19)*clamp(8./distanceToEye,.235,1.);
        float farBank=smoothstep(23.,79.,distanceToEye);
        delta.y+=farBank*.0028;
        vec3 reflection=texture2D(reflections,clamp(p+delta,.001,.999)).rgb;
        vec3 normal=normalize(vec3(slope.x*.28,1.,slope.y*.31));
        float gaze=clamp(-dot(ray,normal),0.,1.);
        float fresnel=.025+.975*pow(1.-gaze,5.);
        float shoal=1.-smoothstep(5.5,13.,distanceToEye+swell.r*2.3);
        vec3 c=mix(vec3(.047,.243,.264),vec3(.105,.323,.28),shoal);
        c*=.86+.24*swell.r;
        float lit=sunLit(point);
        c*=mix(vec3(.61,.69,.72),vec3(1.),lit);
        c*=mix(1.,.33,night);
        float reflectedLight=.375+.61*fresnel;
        reflectedLight+=.034*(swell.b-.5);
        reflectedLight*=.96-.08*chop.r;
        float stone=texture2D(grain,point.xz*.54+delta*3.).r;
        c+=shoal*(stone-.5)*.116;
        c=mix(c,reflection,reflectedLight);
        vec3 mirror=reflect(ray,normal);
        float sharp=max(0.,dot(mirror,light));
        vec3 tint=mix(vec3(.99,.91,.68),vec3(.29,.5,.78),night);
        // 低频倒影保留山体轮廓，向光的细波面上保留少量短促的亮斑。
        vec3 capillary=texture2D(grain,across*vec2(1.4,2.1)-vec2(t*1.6,t*3.9)+chop.rb*.046).rgb;
        vec3 facet=normalize(normal+vec3(capillary.g-.5,0.,capillary.b-.5)*.16);
        float glint=max(0.,dot(reflect(ray,facet),light));
        c+=tint*lit*(.23*pow(sharp,173.)+.39*pow(sharp,824.)+1.16*pow(glint,4380.));
        c+=.049*slope.y+.042*(chop.g-.5)+(.058-.031*night)*(capillary.r-.5);
        // 浅滩透出脚下的沙砾，掠射角下水面的反射仍占主导。
        float bed=(1.-smoothstep(.015,.49,depth+.19*slope.y))*smoothstep(.052,.39,gaze);
        gl_FragColor=vec4(c,clear*(1.-.76*bed));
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
