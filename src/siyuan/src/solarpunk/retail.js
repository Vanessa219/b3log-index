import {Box3, Data3DTexture, LinearFilter, LinearMipmapLinearFilter, RedFormat, ShaderMaterial, Vector3, Vector4} from "three";
import {Block, finish, v} from "./geometry.js";
import {raster} from "./ambient.js";
import {stockLabels} from "./packaging.js";

export const shopCenters = [-16.85, -22.5, -28.15];
export const coolerOffset = 1.962;

// 货架藏在店面两端的实体隔墙后。取最近一侧的最远角做保守判断，伸出门面的花叶始终按视锥裁剪。
export function behindWall(opening, bounds, eye, frustum) {
    if (!opening || bounds.min.x <= opening.max.x || eye.x >= opening.min.x) return false;
    if (!frustum.intersectsBox(opening)) return true;
    const t = (opening.min.x - eye.x) / (bounds.min.x - eye.x);
    if (eye.z > opening.max.z) return eye.z + (bounds.min.z - eye.z) * t > opening.max.z;
    if (eye.z < opening.min.z) return eye.z + (bounds.max.z - eye.z) * t < opening.min.z;
    return false;
}

// 用实际灯带的两端、色温和照明距离给商品打光。前沿的散射光同时落到步道上。
export class Store extends Block {
    constructor(center, lighting = {strips: [], colors: []}) {
        super();
        this.center = center;
        this.lighting = lighting;
        this.opening = new Box3(v(3.44, -0.032, center - 2.776), v(3.46, 3.491, center + 2.776));
    }

    section() {
        return new Store(this.center, this.lighting);
    }

    strip(x, y, from, to, tint, reach) {
        const mid = (from + to) / 2;
        const length = to - from;
        this.box(x, y + 0.012, mid, 0.048, 0.016, length + 0.016, 0x28312e, finish.metal);
        this.box(x, y, mid, 0.029, 0.009, length, tint, finish.lamp);
        this.lighting.strips.push(new Vector4(x, y, from, to));
        this.lighting.colors.push(new Vector4(tint >> 16, (tint >> 8) & 255, tint & 255, 255 * reach).divideScalar(255));
        const count = Math.ceil(length / 0.82);
        for (let i = 0; i < count; i++) {
            const z = from + ((i + 0.5) * length) / count;
            this.light(v(x, y - 0.038, z), tint, reach * 1.36, 0.84, v(-0.44, -1, 0));
        }
    }
}

// 商店只占几米，另建厘米级遮挡场。粗层级采样的是邻近货物所占体积，细层级保留瓶底和花叶间隙。
export function storeMaterial(renderer, options, block, geometry) {
    const gl = renderer.getContext();
    const lighting = block.lighting;
    const scale = (lighting.scale ??= Math.min(56, Math.floor(gl.getParameter(gl.MAX_3D_TEXTURE_SIZE) / 5.75)));
    const origin = [3, -block.center - 2.875, -0.125];
    const size = [3.5, 5.75, 3.75].map((n) => Math.ceil(n * scale));
    const [width, depth, height] = size;
    // 各层单独裁剪，共用一份遮挡场，镜头外的货物仍能为相邻货架遮光。
    const solid = (lighting.solid ??= new Uint8Array(width * depth * height));
    raster(geometry, solid, width, depth, height, scale, origin);
    if (lighting.material) return lighting.material;
    const cells = new Data3DTexture(solid, width, depth, height);
    cells.format = RedFormat;
    cells.magFilter = LinearFilter;
    cells.minFilter = LinearMipmapLinearFilter;
    cells.generateMipmaps = true;
    cells.needsUpdate = true;

    // 两种店面共用程序，未装灯的槽位不参与求和。
    const slots = (lights) => Array.from({length: 12}, (_, i) => lights[i] ?? new Vector4());
    const {uniforms} = options;
    uniforms.stock ??= {value: stockLabels()};
    lighting.material = new ShaderMaterial({
        ...options,
        fragmentShader: merchandise,
        uniforms: {
            ...uniforms,
            cells: {value: cells},
            shelfMapRow: {value: block.center === shopCenters[2] ? 0.25 : 0.75},
            coolerZ: {value: block.center + coolerOffset},
            cellOrigin: {value: new Vector3(...origin)},
            cellScale: {value: new Vector3(...size.map((n) => scale / n))},
            strips: {value: slots(lighting.strips)},
            lightColors: {value: slots(lighting.colors)},
            count: {value: lighting.strips.length},
        },
    });
    return lighting.material;
}

const merchandise = `
    varying vec3 point,norm;
    varying vec2 st;
    varying vec4 paint;
    uniform highp sampler3D cells;
    uniform highp sampler2DShadow depthMap;
    uniform sampler2D stock,boards,retail,wood;
    uniform vec3 cellOrigin,cellScale,sun;
    uniform mat4 lightSpace;
    uniform float night,shelfMapRow,coolerZ;
    uniform vec4 strips[12],lightColors[12];
    uniform int count;

    float hash(vec3 p){
        p=fract(p*.1031);
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z);
    }
    float nc(vec2 p){
        vec2 i=floor(p),t=smoothstep(vec2(0.),vec2(1.),fract(p));
        float l=hash(vec3(i,3.81)),m=hash(vec3(i+vec2(1.,0.),3.81));
        float r=hash(vec3(i+vec2(0.,1.),3.81)),s=hash(vec3(i+1.,3.81));
        return mix(mix(l,m,t.x),mix(r,s,t.x),t.y);
    }
    vec3 cell(vec3 dir){return vec3(dir.x,-dir.z,dir.y)*cellScale;}
    float cover(vec3 pos,vec3 offset,float lod){
        return textureLod(cells,pos+cell(offset),lod).r;
    }
    // 检查近处相邻商品和上方搁板，轮廓边沿留少量散射，避免小水果像黑色珠子。
    float occlusion(vec3 pos,vec3 N){
        float edge=cover(pos,N*.026,0.);
        float near=cover(pos,N*.049,1.38);
        float wide=cover(pos,N*.09+vec3(0.,.023,0.),2.47);
        return clamp(1.-.39*edge-.63*near-.82*wide,.28,1.);
    }
    float sunshine(vec3 N){
        if(night>=1.||dot(N,sun)<.001)return 0.;
        vec3 p=(lightSpace*vec4(point+.007*N,1.)).xyz*.5+.5;
        p.z-=.000063;
        vec3 d=vec3(.00034,.00012,0.);
        return .25*(texture(depthMap,p+d)+texture(depthMap,p-d)+texture(depthMap,p+vec3(d.x,-d.y,0.))
                    +texture(depthMap,p+vec3(-d.x,d.y,0.)))*(1.-night);
    }
    void main(){
        int kind=int(paint.a+.5);
        vec3 V=normalize(cameraPosition-point),N=norm*inversesqrt(max(dot(norm,norm),1.e-10));
        if(dot(N,V)<0.)N=-N;
        vec3 R=reflect(-V,N);
        float rim=pow(clamp(1.-dot(V,N),0.,1.),3.);
        vec3 pos=(vec3(point.x,-point.z,point.y)-cellOrigin)*cellScale;
        float ao=occlusion(pos,N);
        vec3 sky=mix(vec3(.559,.603,.679),vec3(.252,.306,.41),night);
        vec3 indirect=mix(vec3(.228,.167,.117),vec3(.116,.086,.092),night);
        float viewSky=clamp(.38+.39*N.y-.35*N.x,0.,1.);
        float day=sunshine(N);
        vec3 light=mix(indirect,sky,viewSky);
        vec3 transmitted=vec3(0.);
        vec3 glint=vec3(0.);
        bool thin=kind==72||kind==73||kind==6;
        float polish=kind==74?141.:kind==75?196.:kind==68?54.:kind==76?108.:kind==79?86.:34.;
        // 有限长灯带。在反射方向与灯带最接近的位置求高光，瓶身不再只有正中一个亮点。
        for(int i=0;i<count;i++){
            vec4 lamp=strips[i],tone=lightColors[i];
            vec2 edge=lamp.xy-point.xy;
            float across=clamp(point.z,lamp.z,lamp.w)-point.z;
            float d2=dot(edge,edge)+across*across;
            if(d2>=tone.w*tone.w||edge.y<-.008)continue;
            float amount=1.-sqrt(d2)/tone.w;
            vec3 L=vec3(edge,across)*inversesqrt(.00003+d2);
            float cosine=dot(N,L);
            float wrap=thin?.35:.109;
            float fill=max(0.,(cosine+wrap)/(1.+wrap));
            float occluder=cover(pos,.019*N+.052*L,.82)*.78+cover(pos,.015*N+.126*L,1.94)*.88;
            float visible=clamp(1.-occluder,.15,1.)*smoothstep(-.008,.065,edge.y);
            vec3 power=tone.rgb*amount*(.9+.49*L.y);
            vec3 beam=power*visible;
            light+=beam*(.148+1.14*fill)+power*.101;
            if(thin)transmitted+=beam*.56*max(0.,-cosine);
            float axis=dot(R.xy,edge)/max(dot(R.xy,R.xy),.003);
            float specZ=clamp(point.z+R.z*max(axis,0.),lamp.z,lamp.w);
            vec3 toward=normalize(vec3(edge,specZ-point.z)+vec3(.0001));
            glint+=beam*pow(clamp(dot(R,toward),0.,1.),polish)*smoothstep(-.1,.25,cosine);
        }
        light+=vec3(.969,.871,.674)*day*max(dot(sun,N),0.);
        glint+=vec3(1.,.876,.704)*day*pow(max(0.,dot(R,sun)),polish);
        light*=ao;
        // 橱窗开向步道的一侧是宽面光源，档口上方的灯罩在弧面留下较窄的亮边。
        float softbox=smoothstep(.12,.86,-R.x)*smoothstep(.08,.53,R.y);
        float strip=pow(max(0.,dot(R,vec3(-.531,.813,-.236))),38.);
        float fill=pow(max(0.,dot(R,vec3(-.645,.57,.508))),8.);
        vec3 tint=paint.rgb;
        vec2 plane=abs(N.y)>.7?point.xz:vec2(abs(N.x)>abs(N.z)?point.z:point.x,point.y);
        float grain=hash(floor(point*854.))-.5;
        vec3 color=tint*light;

        if(kind==5||kind==24){
            color=tint*(kind==5?1.32:.764+.191*night);
        }else if(kind==71||kind==66){
            vec3 pigment=kind==71?texture2D(stock,st,-.47).rgb:texture2D(boards,st,-.47).rgb;
            color=pigment*tint*(.428+.631*light);
        }else if(kind==72){
            // 花瓣横向弯曲，沿花心向外展开的脉络随每一片花瓣的局部坐标延伸。
            float veins=nc(vec2(st.x*42.,st.y*2.7))-.5;
            float softness=.72+.44*smoothstep(.07,.95,st.y);
            float filigree=.29*veins+.058*grain;
            vec3 inside=mix(light,vec3(.76,.536,.394),.175);
            vec3 velvet=inside+.68*transmitted+.084*ao;
            color=tint*velvet*(softness+filigree);
            color+=vec3(.117,.062,.034)*tint*(1.-st.y)+.086*glint+.063*rim*tint;
        }else if(kind==73||kind==6){
            float span=abs(st.x-.5);
            float rib=1.-smoothstep(.009,.037,span);
            float vein=1.-smoothstep(.01,.135,abs(fract((st.y-.304*span)*13.)-.5));
            float mottling=nc(plane*62.);
            color=tint*(light+.49*transmitted+.068)*(.725+.316*mottling+.173*rib+.077*vein+.061*grain);
            color+=glint*.054+vec3(.039,.049,.021)*(rim+fill)*ao+.043*softbox*ao;
        }else if(kind==68||kind==79||kind==80){
            float blush=nc(point.zy*17.+point.x*7.5);
            float pore=nc(plane*312.);
            float wax=kind==68?.492:1.;
            if(kind==80){
                // 经线首尾相接。用空间噪声扰动两侧锯齿，条纹沿瓜皮收拢到蒂部。
                vec2 uv=point.zy+point.x*vec2(.918,-.621);
                float cloud=nc(uv*61.);
                float curve=nc(uv*17.)+.37*cloud+.26*pore;
                float line=cos(st.x*43.9823+2.64*curve+st.y*.734);
                float stripe=smoothstep(-.38,.21,line+.81*cloud-.53);
                tint=mix(tint,vec3(.093,.239,.122),.9*stripe)*(.826+.363*cloud);
            }
            vec3 flesh=tint*vec3(1.081-.179*blush,.704+.399*blush,.716+.367*blush);
            float freckles=smoothstep(.851,.933,pore);
            // 筐底的暖色反弹光和果肉内的散射，保留接触阴影而不把暗面压成黑色。
            vec3 bounce=vec3(.191,.127,.084)*(.5-.5*N.y)*(1.-.586*night);
            vec3 scatter=(.06+.123*ao)*vec3(1.,.889,.761);
            color=flesh*(.893*light+scatter+bounce*ao)*(.888+.161*pore+.092*grain-.134*freckles);
            vec3 specular=glint*.284+vec3(.291,.256,.209)*strip+sky*(.155*softbox+.141*fill);
            color+=wax*specular*(.731+.413*pore)*ao+(.086*tint+.041)*rim*ao;
            color+=vec3(.131,.084,.017)*freckles*ao;
        }else if(kind==28||kind==49){
            vec2 q=kind==49?point.yz*vec2(.37,1.32):plane*vec2(.306,2.13);
            vec3 sampleWood=texture2D(wood,.012+.476*fract(q)).rgb;
            color*=.576+.793*sampleWood+.042*grain;
            color+=.064*glint;
        }else if(kind==74||kind==75||kind==76||kind==18){
            // 曲面只取模糊的周边色与灯带高光，橱窗的主体和轮廓都由实体构件形成。
            vec2 uv=vec2(.5+.456*R.z,shelfMapRow);
            uv.y+=R.y*.206;
            vec3 environment=textureLod(retail,uv,kind==75?4.1:5.6).rgb;
            float window=pow(max(0.,-R.x),6.);
            vec3 reflection=mix(environment,sky,smoothstep(.08,.52,-R.x));
            float brush=.96+.092*nc(plane*vec2(13.3,486.));
            if(kind==74){
                float side=abs(N.z);
                color=tint*(light+.221*ao)*(.789+.192*side+.118*N.y);
                vec2 axis=normalize(vec2(-.111,point.z<coolerZ?-.93:.93));
                float streak=pow(abs(dot(R.xz,axis)),91.);
                float line=pow(abs(dot(R.xz,vec2(-.474,.88))),148.);
                color+=glint*.312+(.038+.197*rim)*reflection;
                color+=vec3(.789,.926,1.)*(.388*streak+.239*line)*ao;
                color+=sky*(.186*window+.188*pow(side,19.))*ao;
            }else if(kind==76){
                color+=glint*.28+reflection*(.038+.172*rim);
            }else{
                float strength=kind==75?.71:.236;
                color=mix(color,tint*reflection*(1.21+.445*rim)*ao,strength);
                color=color*brush+glint*strength+sky*(.152*window+.096*rim);
            }
        }else if(kind==78){
            float tooth=.5+.5*cos(st.x*301.593);
            color*=.789+.292*tooth;
            color+=.28*glint*tooth;
        }else{
            color*=1.+grain*.087;
            color+=glint*.087;
        }
        float fog=1.-exp(-max(0.,length(cameraPosition-point)-5.)*mix(.00348,.00305,night));
        color=mix(color,mix(vec3(.661,.762,.836),vec3(.138,.14,.271),night),fog);
        float peak=max(color.r,max(color.g,color.b));
        float excess=max(0.,peak-.79);
        color*=1.-excess*excess/(max(.01,peak)*(.316+excess));
        gl_FragColor=vec4(color,1.);
    }
`;
