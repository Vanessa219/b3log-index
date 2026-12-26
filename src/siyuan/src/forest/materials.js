import {airGLSL, windGLSL, sunGLSL, coverageGLSL, ditherGLSL} from "./sun.js";
import {ShaderMaterial, DoubleSide} from "three";
import {forestGLSL} from "./lake.js";

const vertexShader = `
    attribute vec3 pigment;
    attribute vec4 effect;
    ${coverageGLSL}
    varying float visiblePart;
    ${windGLSL}
    varying vec3 worldPos, tint, normalWS;
    varying vec2 coords;
    varying vec3 surface;
    void main() {
        mat4 model=placement();
        vec4 world=model*vec4(position,1.);
        world.xyz+=wind(world.xyz,effect.y);
        worldPos=world.xyz;
        visiblePart=coverage(world.xyz,effect.w);
        #ifdef USE_INSTANCING
            // 树高、冠幅和斜枝各自缩放。用变换后的切平面求法线，避免高树的叶面全部朝上。
            vec3 a=model[0].xyz, b=model[1].xyz, c=model[2].xyz;
            normalWS=normalize(mat3(cross(b,c),cross(c,a),cross(a,b))*normal);
        #else
            normalWS=normalize(mat3(model)*normal);
        #endif
        coords=uv;
        surface=effect.xzw;
        tint=pigment;
        #ifdef USE_INSTANCING_COLOR
            tint*=instanceColor;
        #endif
        gl_Position=projectionMatrix*viewMatrix*world;
    }
`;

// 纹理图集每个单元有一圈循环外沿。用连续坐标的微分选择缩小级别，避免跨过接缝时出现横线。
const surfaces = `
    uniform sampler2D wood, woodRelief, soil, soilRelief, coat, hare, fungi;
    // 在静止姿态上沿脊背排布不等大的斑点。两侧分别取样，体侧到腹部逐渐稀疏。
    float sikaSpots(vec3 p, float hair) {
        float spine = .164 + .033 * smoothstep(.38,.74,-p.z);
        float down = spine - p.y + .32 * abs(p.x) + .014 * sin(9. * p.z);
        vec2 grid = vec2(11.6 * p.z + .47 * sin(down * 9.), 13.4 * down);
        grid.x += .48 * floor(grid.y);
        vec2 cell = floor(grid) + vec2(sign(p.x) * 13.,0.);
        vec3 rnd = fract(vec3(cell.xyx) * vec3(.1031,.103,.0973));
        rnd += dot(rnd, rnd.yzx + 33.33);
        rnd = fract((rnd.xxy + rnd.yzz) * rnd.zyx);
        vec2 d = fract(grid) - .5 + .38 * (rnd.xy - .5);
        d.x += .43 * (rnd.z - .5) * d.y;
        d.y *= .83 + .41 * rnd.x;
        float radius = .119 + .116 * rnd.z + .19 * (hair - .5);
        float blur = .063 + min(.18, length(fwidth(p.yz)) * 4.);
        float spot = 1. - smoothstep(radius - blur, radius + blur, length(d));
        float edge = smoothstep(.035,.084,abs(p.x)) * (1. - smoothstep(.33,.47,down));
        return spot * edge * smoothstep(-.88,-.77,p.z) * (1. - smoothstep(.23,.34,p.z))
            * smoothstep(.04,.22,rnd.x + .25 - down);
    }
    struct Scan {vec3 base; vec2 relief; float cavity;};
    Scan readScan(sampler2D pigments,sampler2D normals,vec2 st,vec2 cell,vec2 scale) {
        vec2 size=.5*scale-.03125;
        vec2 uv=.5*cell+.015625+fract(st)*size;
        vec2 dx=dFdx(st)*size,dy=dFdy(st)*size;
        vec3 rgb=textureGrad(pigments,uv,dx,dy).rgb;
        vec3 bumps=textureGrad(normals,uv,dx,dy).rgb;
        return Scan(rgb,bumps.rg*2.-1.,bumps.b);
    }
    Scan groundMap(vec2 uv,vec2 cell) {
        return readScan(soil,soilRelief,uv,cell,vec2(1.));
    }
    // 生长轮并不完全同心。细窄的晚材、径向开裂与树皮分开处理，远处按投影宽度滤掉细纹。
    float splitWood(vec2 p,float angle,float start,float width){
        vec2 dir=vec2(cos(angle),sin(angle));
        float d=dot(p,dir),a=dot(p,vec2(dir.y,-dir.x));
        float fissure=abs(a+.013*sin(8.*d+angle)+.005*cos(41.*d));
        float w=width*smoothstep(start,.91,d);
        float smoothing=min(.06,fwidth(a)*.63);
        return smoothstep(start,start+.09,d)*(1.-smoothstep(w,w+smoothing,fissure));
    }
    vec3 endgrain(vec2 uv,float seed){
        vec2 p=uv+vec2(.11*seed,.071*cos(seed*8.5));
        vec3 knots=texture2D(grain,p*.39+seed).rgb;
        vec3 saw=texture2D(grain,p*vec2(.6,2.7)).rgb;
        p+=vec2(.037,.025)*(knots.rb-.5);
        float radius=length(p*vec2(.981,1.037));
        float cycles=radius*(12.4+seed*1.3)+.21*sin(11.*radius)+.17*knots.g;
        float width=fwidth(cycles);
        float late=1.-smoothstep(.015,.163+width*.48,abs(fract(cycles)-.5));
        float line=(.46*late+.12*cos(6.283*cycles))*(1.-smoothstep(.34,1.,width));
        float cracks=splitWood(p,.6+seed, .1,.018)+splitWood(p,3.21-seed,.49,.022)
                    +splitWood(p,4.3+seed,.23,.011)+splitWood(p,2.+seed,.67,.011);
        vec3 heart=mix(vec3(.77,.59,.51),vec3(1.02,.985,.91),smoothstep(.39,.81,radius));
        float grainShade=1.18-line+.26*(knots.g-.5)+.19*(saw.g-.5);
        return heart*grainShade*(1.-.87*min(1.,cracks))*(.59+.41*smoothstep(.0,.078,radius));
    }
    // 从材质坐标和世界坐标求局部切线，贴合倾斜的地表、弯曲的树干以及横卧的树根。
    vec3 reliefNormal(vec3 n, vec3 p, vec2 uv, vec2 detail) {
        vec3 across=cross(dFdy(p),n);
        vec3 along=cross(n,dFdx(p));
        vec2 a=dFdx(uv), b=dFdy(uv);
        vec3 tangent=across*a.x+along*b.x;
        vec3 bitangent=across*a.y+along*b.y;
        float s=dot(n,cross(dFdx(p),dFdy(p)))<0.?-1.:1.;
        return normalize(n+s*(tangent*inversesqrt(max(1.e-14,dot(tangent,tangent)))*detail.x+
                    bitangent*inversesqrt(max(1.e-14,dot(bitangent,bitangent)))*detail.y));
    }
`;

// 主绘制与深度预绘制使用同一张叶片图集和同一组透明度阈值。
const leavesGLSL = `
    uniform sampler2D leaves,flora;
    float cutoff(float d, float kind, vec2 st){
        if(kind==8.)return mix(.41,.238,smoothstep(2.,17.,d));
        // 针叶图块平均覆盖率约为 17%。按实际像素足迹补偿缩小后的透明度，倒影也使用自己的采样尺度。
        float threshold=mix(.42,.29,smoothstep(2.,20.,d));
        if(kind==3.){
            vec2 delta=fwidth(st)*4.;
            float footprint=max(delta.x,delta.y);
            threshold=mix(threshold,.143,smoothstep(.065,.42,footprint));
        }
        return threshold;
    }
`;

const foliageGLSL = `
    ${leavesGLSL}
    void foliage(inout vec3 albedo,inout vec3 n,inout float scatter,inout float cavity,
                 float kind,vec3 noise,float distanceToEye) {
        if(kind==8.){
            vec4 plant=texture2D(flora,coords);
            if(plant.a<cutoff(distanceToEye,kind,coords))discard;
            vec3 c=plant.rgb/max(.36,plant.a);
            float green=smoothstep(.04,.22,c.g-c.r);
            n=normalize(n+vec3(.04,.43,.15));
            if(dot(n,cameraPosition-worldPos)<0.)n=-n;
            albedo*=c*vec3(1.06,1.08,1.09)*(.84+.33*noise.r);
            scatter=.27+.32*green;
            cavity=.72+.27*plant.a;
            return;
        }
        vec4 pigment=texture2D(leaves,coords);
        if(pigment.a<cutoff(distanceToEye,kind,coords))discard;
        vec3 c=clamp(pigment.rgb/max(pigment.a,.47),0.,1.);
        float vein=clamp(dot(c,vec3(.29,.62,.09)),0.,1.);
        float tip=fract(coords.y*4.);
        float textureLight=.72+.55*vein;
        albedo*=textureLight;
        // 阴生叶片偏冷，草尖有少量干枯的浅色，保留同一簇枝叶内部的深浅变化。
        albedo*=mix(vec3(.89,.91,.953),vec3(1.02,1.,.89),smoothstep(.23,.74,noise.g));
        scatter=.32+.37*vein;
        if(kind==0.) {
            albedo*=.44+.69*vein;
            albedo=mix(albedo,vec3(.206,.263,.087)*(.42+.91*vein),.21);
            n=normalize(n+vec3(.12,.02,.25)*(vein-.5));
        } else if(kind==3.) {
            albedo=mix(albedo,c,.28)*(.64+.85*vein);
            scatter*=.62;
            cavity*=.65+.35*tip;
        } else if(kind==5.||kind==7.) {
            albedo=mix(albedo,c,.43)*(.69+.28*vein);
            albedo*=vec3(.99,.96,1.07);
            cavity*=.26+.74*smoothstep(0.,.73,tip);
            scatter*=.67;
            if (kind==7.) {
                float flower=smoothstep(.12,.28,c.r-c.g);
                float white=smoothstep(.5,.71,c.g)*step(.5,coords.y);
                albedo=mix(albedo,mix(c,vec3(.98,.955,.85),white),flower);
            }
        } else if(kind==6.) {
            albedo=mix(albedo,c,.31)*(.57+.46*vein);
            cavity*=.65+.35*tip;
        }
    }
`;

const fragmentShader = (canopy) => `
    ${sunGLSL}
    ${ditherGLSL}
    varying float visiblePart;
    uniform float clock, night;
    uniform vec3 haze;
    uniform sampler2D grain;
    varying vec3 worldPos, tint, normalWS;
    varying vec2 coords;
    varying vec3 surface;
    ${airGLSL}
    ${forestGLSL}
    ${canopy ? foliageGLSL : surfaces}
    void main() {
        vec3 p=worldPos;
        if(visiblePart<=0. || (cameraPosition.y<0. && p.y<0.))discard;
        vec3 v=normalize(cameraPosition-p);
        // 林内的远坡和树干向同方向的远景渐隐，细枝与草叶保留镂空轮廓。
        float opacity=1.;
        if(visiblePart<1.) {
            float trees=surface.z>31.?(1.-opening())*(1.-smoothstep(.17,.46,-v.y)):0.;
            opacity=mix(visiblePart,1.,trees);
            if(opacity<=threshold(gl_FragCoord.xy))discard;
        }
        vec3 n=normalize(normalWS);
        vec3 color=tint;
        float variant=surface.x;
        float kind=floor(surface.y+.5);
        float distanceToEye=length(cameraPosition-p);
        float wet=0.,scatter=0.,cavity=1.,roughness=.85;
        vec2 plane=p.xz-p.y*light.xz/light.y;
        vec3 clouds=texture2D(grain,plane*.048+vec2(.00071,.00049)*clock).rgb;
        float skyWindow=smoothstep(.24,.72,.66*clouds.r+.34*clouds.g);
        vec4 pattern=texture2D(grain,p.xz*.44+p.y*vec2(.31,.29));
        #ifdef CANOPY
            foliage(color,n,scatter,cavity,kind-16.,pattern.rgb,distanceToEye);
        #elif !defined(GULL)
            if(kind==1.||kind==8.) {
                bool bark=kind==1.;
                bool oak=bark && variant<.68;
                vec2 cell=oak?vec2(0.):vec2(1.,bark?1.:0.);
                vec2 uv=bark?vec2(coords.x,coords.y*(oak?.326:.61)):coords;
                // 让纵裂随树节和树瘤偏折，打破沿整圈截面重复的竖纹。
                if(bark)uv+=vec2(.041,.024)*(pattern.bg-.5);
                Scan trunk=readScan(wood,woodRelief,uv,cell,vec2(1.,oak?2.:1.));
                color=trunk.base*(bark?vec3(1.07,1.07,1.09):tint*vec3(2.36,2.41,2.49));
                cavity=trunk.cavity;
                roughness=clamp(cavity,.48,.98);
                if (bark) {
                    float base=1.-smoothstep(.52,2.51,p.y-.72*pattern.r);
                    // 背阴、积水一侧的树根偏暗，浅色地衣则沿树皮高处断续生长。
                    float sheltered=.18*base+.084*n.y-.054*n.x+.063*n.z;
                    float tuft=.44*pattern.g+.36*pattern.r+.2*pattern.b+sheltered;
                    float moss=smoothstep(.62,.82,tuft+.08*(1.-cavity));
                    float fleck=smoothstep(.57,.708,.61*pattern.b+.22*pattern.g+.17*cavity+.036*n.x);
                    color=mix(color,vec3(.395,.433,.32)*(.52+.59*cavity),fleck*.58);
                    color=mix(color,vec3(.233,.301,.111)*(.32+1.19*pattern.g),moss*.84);
                    if(variant<0.){
                        float lichen=smoothstep(.49,.72,pattern.g*.62+trunk.cavity*.31+n.y*.17);
                        color=mix(color*.84,vec3(.22,.267,.1)*(.4+trunk.cavity),lichen*.88);
                        wet=.23*(1.-lichen);
                    }else if(variant>1.5){
                        // 桦树皮上的皮孔沿树围短促断开，根部露出褐色的旧皮。
                        vec2 mark=vec2(coords.x*.83,coords.y*5.6)+.19*(pattern.gr-.5);
                        vec3 stripe=texture2D(grain,mark).rgb;
                        float dark=smoothstep(.59,.75,.54*stripe.b+.46*stripe.g+.14*(pattern.g-.43));
                        float peel=smoothstep(.52,.76,.41*pattern.r+.3*stripe.g+.29*stripe.b+.17*base);
                        vec3 white=vec3(.82,.804,.744)*(.73+.32*trunk.cavity+.15*stripe.r);
                        color=mix(white*tint,trunk.base*.71,max(dark,.47*base+.32*peel));
                    }else color*=.68+.25*pattern.b+.26*variant+.07*cavity;
                    cavity*=1.-base*.15;
                } else {
                    // 踩踏处露出磨浅的木纤维，两边和板缝吸水更久，潮斑沿纹理断续蔓延。
                    vec3 wear=texture2D(grain,p.xz*vec2(.87,2.8)).rgb;
                    float edge=smoothstep(.43,1.1,abs(p.x)+.28*(pattern.b-.5));
                    float damp=smoothstep(.33,.76,.35*pattern.g+.33*wear.r+.32*wear.b+.21*edge);
                    float moss=edge*smoothstep(.49,.69,.36*wear.r+.45*pattern.r+.19*wear.g+.14*(1.-cavity));
                    color=mix(color,vec3(dot(color,vec3(.32,.51,.17))),.21);
                    color*=1.07-.26*damp-.23*edge+.23*(wear.g-.5);
                    color=mix(color,vec3(.24,.30,.111)*(.39+wear.g),.83*moss);
                    // 桥板两侧固定在纵梁上，钉帽略低于木面，水渍沿纤维晕开。
                    vec2 nail=vec2(abs(p.x)-1.018+.033*(pattern.g-.5),.268*(abs(variant-.5)-.24));
                    float r=length(nail), aa=clamp(fwidth(r),.001,.019);
                    float metal=(1.-smoothstep(.01-aa,.01+aa,r))*(1.-smoothstep(7.,14.,distanceToEye));
                    color*=1.-.49*(1.-smoothstep(.01,.026+.008*wear.b,r));
                    color=mix(color,vec3(.316,.291,.238)*(.93+.53*wear.r),metal);
                    wet=.09+.39*damp+.21*metal;
                    roughness=.86-.22*damp-.19*metal;
                }
                n=reliefNormal(n,p,uv,trunk.relief*(bark?1.31:1.03));
            } else if(kind==11.) {
                // 短纤维沿每股的弧面延伸，水渍则跨过多股绳，在背光面和绳缝积聚。
                vec2 yarn=vec2(coords.x-.83*coords.y,coords.y)+variant;
                vec3 lint=texture2D(grain,yarn*vec2(.47,1.31),-.75).rgb;
                vec3 wear=texture2D(grain,p.xz*1.87+p.y*vec2(.71,1.3)).rgb;
                float groove=smoothstep(.57,.99,abs(2.*coords.x-1.));
                float stain=smoothstep(.32,.76,.42*pattern.r+.58*wear.g-.13*n.y+.09*groove);
                color=mix(color,vec3(.275,.254,.179),stain*.69);
                color*=.86+.81*(lint.g-.5)+.47*(lint.r-.5)+.36*(wear.b-.5)-.18*groove;
                cavity=.92-.32*groove-.11*stain;
                roughness=.97;
                wet=.06*stain;
            } else if(kind==12.) {
                if(variant < -1.){
                    // 残余年轮只在尚未腐坏的边材上隐约可见，裂隙受潮发暗。
                    vec3 rot=texture2D(grain,coords*1.45+variant).rgb;
                    float fiber=smoothstep(.19,.8,length(coords)+.35*(rot.r-.5));
                    vec3 rings=endgrain(coords,variant+2.);
                    // 雨水沿裂隙浸入，苔痕沿树皮蔓延。复用木纹和林地的噪声采样。
                    float damp=1.-smoothstep(.23,.68,.61*rot.g+.39*pattern.r+.24*n.y);
                    float moss=smoothstep(.66,.94,length(coords)+.58*(rot.b-.5)+.14*n.y);
                    color*=mix(vec3(.93),rings,.42*fiber)*(.77+.39*rot.g-.21*damp);
                    color=mix(color,vec3(.214,.253,.115)*(.48+.82*rot.r),.73*moss);
                    cavity=.58+.39*fiber-.13*damp;
                    wet=.025+.12*damp;
                }else{
                    vec3 stain=texture2D(grain,coords*.63+variant).rgb;
                    float rim=smoothstep(.58,1.,length(coords)+.3*(stain.g-.5));
                    color*=endgrain(coords,variant)*(.61+.38*stain.r-.19*rim);
                    color=mix(color,vec3(.257,.299,.152),rim*smoothstep(.52,.77,stain.b));
                }
                roughness=.96;
            } else if(kind==13.) {
                // 圆桩沿周向展开一整圈松木，避开桥板图集中的板缝。纵向木纤维在接缝处也要连续。
                vec2 uv=coords*vec2(1.,1.12)+variant*vec2(.27,1.3);
                Scan post=readScan(wood,woodRelief,uv,vec2(1.,1.),vec2(1.));
                vec3 fleck=texture2D(grain,uv*vec2(1.,3.1)).rgb;
                vec3 fiber=texture2D(grain,uv*vec2(3.,.42)+.035*fleck.rb).rgb;
                float foot=1.-smoothstep(.01,.42,coords.y-.24*(pattern.r-.4));
                float moss=smoothstep(.52,.72,.46*pattern.r+.31*fleck.b+.23*fleck.g+.23*foot-.093*n.x);
                float speck=smoothstep(.63,.74,.45*pattern.b+.55*fleck.r+.11*(1.-post.cavity));
                vec3 timber=mix(post.base*vec3(1.14,1.13,1.09),tint*vec3(1.18,1.26,1.37),.32);
                color=timber*(1.03+.58*(fiber.g-.5)+.4*(fiber.r-.5)+.28*(fleck.r-.5)-.28*foot);
                color=mix(color,vec3(.226,.276,.103)*(.53+fleck.g),.82*moss);
                color=mix(color,vec3(.46,.49,.356),.63*speck);
                n=reliefNormal(n,p,uv,post.relief*.84);
                cavity=post.cavity*(1.-.24*foot);
                wet=.12+.35*foot;
            } else if(kind==3.) {
                // 湿沙在水线附近较暗，干沙和林下腐殖土之间留一圈不规则的草带。
                vec2 uv=vec2(p.x,-p.z);
                Scan sand=groundMap(uv*.39,vec2(0.,1.));
                Scan bed=groundMap(uv*.26,vec2(1.,0.));
                float margin=coords.x+.82*(pattern.g-.5)+.79*(pattern.b-.5);
                float scrub=smoothstep(-.39,.62,margin);
                float strand=p.y+.079*(pattern.g-.5)+.014*sin(4.*p.x+p.z)+.006*cos(clock*1.46+p.z*2.7);
                wet=1.-smoothstep(.015,.084,strand);
                vec3 beach=mix(tint,sand.base*vec3(1.19,1.16,1.09),.36);
                beach*=.69+.49*pattern.r+.17*pattern.b-.36*wet;
                beach+=.059*(1.-smoothstep(.0,.025,abs(strand-.125)));
                vec3 cover=bed.base*mix(vec3(.8,.93,.54),vec3(.39,.62,.31),smoothstep(.0,1.43,margin));
                color=mix(beach,cover,scrub);
                cavity=mix(.92+.08*sand.cavity,.68*bed.cavity,scrub);
                n=reliefNormal(n,p,uv,mix(.21*sand.relief,bed.relief,scrub));
            } else if(kind==2. && variant<0.) {
                // 小砾石只露出朝上的一小块，沿地表取一次细砂纹理，埋进土里的下缘较暗。
                Scan grit=groundMap(p.xz*1.94+p.y*vec2(.47,.76),vec2(1.));
                color=mix(tint,grit.base,.43)*(.69+.27*grit.cavity);
                cavity=grit.cavity*(.38+.62*smoothstep(.48,.86,coords.y));
                wet=1.-smoothstep(.0,.2,p.y+.036*(pattern.g-.5));
                color*=1.-.22*wet;
                n=normalize(n+vec3(grit.relief.x,0.,grit.relief.y)*.88);
            } else if(kind==2.) {
                // 按岩面朝向混合三个投影。正对镜头的陡壁与圆石侧面也保留完整的砂砾，不把纹理拉成条纹。
                vec3 weights=n*n;
                weights*=weights;
                weights/=dot(weights,vec3(1.));
                vec3 r=p*1.08;
                Scan x=groundMap(r.zy,vec2(1.));
                Scan y=groundMap(r.xz,vec2(1.));
                Scan z=groundMap(r.xy,vec2(1.));
                color=weights.x*x.base+weights.y*y.base+weights.z*z.base;
                color=mix(color,tint*.68,.12);
                cavity=dot(vec3(x.cavity,y.cavity,z.cavity),weights)*(.77+.23*max(0.,n.y));
                wet=1.-smoothstep(.0,.24,p.y+.033*(pattern.g-.5));
                color*=1.-.33*wet;
                color*=1.-max(0.,variant-1.)*(1.-night);
                vec3 fine=vec3(0.,x.relief.yx)*weights.x+vec3(y.relief.x,0.,y.relief.y)*weights.y+
                          vec3(z.relief,0.)*weights.z;
                n=normalize(n+(fine-n*dot(fine,n))*1.24);
            } else if(kind==7.) {
                // 被踩实的泥土露出细沙和砾石，越靠近路肩，地上散落的枯枝和腐叶越厚。
                vec2 uv=vec2(p.x,-p.z)+.021*(pattern.rb-.5);
                vec2 scatterUV=uv*.366;
                Scan sand=groundMap(uv*.72,vec2(0.,1.));
                Scan stones=groundMap(uv*.32,vec2(0.));
                Scan bed=groundMap(scatterUV,vec2(1.,0.));
                // 小径比主路窄，林下的落叶和苔藓从两侧侵入路肩。
                float mainEdge=abs(coords.x)-coords.y;
                float spur=(1.-smoothstep(.0,.64,variant))*smoothstep(-.27,.59,mainEdge);
                float edge=min(mainEdge,variant)-.12*max(0.,1.-abs(variant-mainEdge)*2.);
                edge+=.72*(pattern.g-.51)+.64*(pattern.r-.48)+.37*(stones.cavity-.72);
                float border=smoothstep(-.61,.22,edge);
                float rock=smoothstep(.29,.66,pattern.b*.58+pattern.r*.42)*.95;
                float litter=border*(.38+.36*pattern.g)+spur*(.118+.075*pattern.b);
                float margin=smoothstep(-.14,.7,edge);
                color=mix(mix(sand.base,stones.base,rock),bed.base*vec3(.74,.79,.76),litter);
                // 雨水沿脚步踩实的凹处和路肩聚集，干土由石缝之间显露。
                float worn=1.-smoothstep(.17,.93,abs(coords.x)+.27*(pattern.g-.5));
                float dampSoil=smoothstep(.46,.76,.58*pattern.b+.3*pattern.r+.12*(1.-stones.cavity)+.1*border);
                color*=vec3(.984,.965,.94)*(.687+.51*pattern.r+.136*pattern.g+.081*worn-.147*dampSoil);
                color=mix(color,color*vec3(.66,.87,.57),margin);
                color*=1.+.094*spur*(1.-margin);
                float shore=1.-smoothstep(.075,.33,p.y);
                float silt=shore*smoothstep(.41,.87,pattern.g+.27*pattern.r);
                if(p.z<-62.)silt=max(silt,1.-smoothstep(.17,.49,p.y));
                color=mix(mix(color,stones.base,shore),sand.base*vec3(1.14,1.12,1.05),silt);
                cavity=mix(mix(sand.cavity,stones.cavity,rock),bed.cavity,litter)*(1.-.33*margin);
                vec2 rel=mix(mix(sand.relief,stones.relief,rock),bed.relief,litter);
                n=reliefNormal(n,p,vec2(p.x,-p.z),rel*(1.04-.32*smoothstep(.01,.055,length(fwidth(uv)))));
                // 最近一层湿沙比晒干的沙子更深。水退后留下断续的细砾带。
                float strand=p.y+.087*(pattern.r-.5)+.052*(pattern.g-.5)+.013*sin(5.*p.x+p.z);
                float damp=1.-smoothstep(.064,.149,strand);
                wet=max(.16*pattern.r+.23*dampSoil,.45*shore+.55*damp);
                color*=1.-.38*wet;
                color+=.049*(1.-smoothstep(.004,.038,abs(strand-.16)))*sand.cavity;
            } else if(kind==9.) {
                // 叶片顺着中脉折叠，花瓣较薄，背光处透出更多暖光。
                float leaf=step(.5,variant);
                float rib=abs(coords.x);
                float sideVeins=cos(47.*coords.y-7.*rib);
                float ridge=1.-smoothstep(.022,.068+fwidth(rib),rib);
                float strands=coords.x*(16.+6.4*coords.y)+.8*sin(coords.y*3.);
                float detail=1.-smoothstep(.8,3.1,fwidth(strands));
                float veins=mix(.049*cos(strands)*detail,.123*ridge+.04*sideVeins,leaf);
                color*=.916+veins+.157*coords.y+.081*(pattern.g-.5);
                if(variant<0.) {
                    // 钟形花的五条褶线沿筒壁延伸，薄薄的花缘透光，花喉较深。
                    float phase=31.416*coords.x;
                    float fold=cos(phase)*(1.-smoothstep(1.,3.14,fwidth(phase)));
                    color*=.96-.083*fold;
                    color+=vec3(.29,.24,.23)*smoothstep(.71,1.,coords.y)*(.73-.27*fold);
                    cavity=.65+.35*coords.y;
                }
                scatter=mix(.713,.387,leaf);
            } else if(kind==10.) {
                float pollen=texture2D(grain,coords*vec2(.31,.19)).a;
                color*=.53+.32*pattern.a+.54*pollen;
                roughness=.76;
            } else if(kind==14.) {
                float hair=texture2D(grain,coords*vec2(2.1,.37)).g;
                float rimLight=pow(max(0.,1.-abs(dot(v,n))),3.);
                color*=.728+.394*hair+.128*pattern.a;
                color+=rimLight*vec3(.12,.109,.095);
                cavity=.86+.14*n.y;
                roughness=.978;
                scatter=.073;
            } else if(kind==-1.) {
                // 皮肤斑纹随身体移动。小于一个像素的斑点交给纹理层级过滤。
                vec4 skin=texture2D(grain,coords*.057);
                vec3 pores=texture2D(grain,coords*.19).gba;
                float spots=smoothstep(.605,.755,skin.b*.72+skin.g*.28);
                color*=.86+.28*skin.g+.19*(pores.r-.5);
                color*=mix(vec3(1.),vec3(.48,.42,.34),spots*variant);
                n=normalize(n+vec3(pores.rg-.5,pores.b-.5)*.29);
                wet=.24+.49*skin.g;
                roughness=.47;
                float sky=pow(max(0.,reflect(-v,n).y),9.);
                color+=vec3(.23,.26,.28)*sky*pores.g;
                cavity=.74+.26*smoothstep(.023,.051,p.y);
            } else if(kind==15.) {
                wet=.42;
                roughness=.16;
                color*=1.18;
            } else if(kind==5.) {
                vec3 cap=texture2D(fungi,coords).rgb;
                color=cap*tint*(.94+.14*pattern.a);
                float top=smoothstep(.2,.73,n.y);
                wet=.34*top;
                cavity=.66+.34*variant;
                scatter=.091;
                roughness=.84-.4*top;
            } else if(kind==6.) {
                vec3 coatColor=texture2D(hare,coords).rgb;
                float value=dot(coatColor,vec3(.26,.64,.1));
                float wool=smoothstep(.147,.313,value);
                vec3 local=vec3(abs(tint.x),tint.yz);
                // 背部的针毛比腹部偏褐，贴地的软毛受草丛和身体遮蔽。
                float mantle=smoothstep(-.52,-.13,local.y)*(1.-smoothstep(-.31,.52,local.z));
                vec3 white=mix(vec3(.99,.952,.884),vec3(.872,.795,.704),mantle)*(.382+1.13*value);
                cavity=.45+.55*smoothstep(-1.,-.59,local.y);
                float ear=smoothstep(.59,.687,local.y)*wool*smoothstep(.476,.663,local.z);
                white=mix(white,vec3(.924,.667,.643),ear*.64);
                color=mix(.57*coatColor,white,wool);
                color*=.853+.247*texture2D(grain,coords*vec2(4.,2.)).g;
                scatter=.037;
                color+=wool*.08*pow(max(0.,1.-abs(dot(v,n))),3.);
                float nose=length((local-vec3(0.,.327,.996))*vec3(1.,1.45,1.));
                color=mix(vec3(.619,.339,.323),color,smoothstep(.039,.062,nose));
                vec3 iris=local-vec3(.218,.448,.756);
                float eye=length(iris);
                color=mix(vec3(.105,.073,.063),color,smoothstep(.041,.057,eye));
                color+=vec3(1.)*(1.-smoothstep(.002,.018,length(iris.yz-vec2(.018,.009))))*step(.16,local.x);
            } else if(kind==4.) {
                vec3 coatColor=texture2D(coat,coords).rgb;
                vec3 local=vec3(abs(tint.x),tint.yz);
                float hair=texture2D(grain,coords*vec2(4.7,1.3)).g;
                float summer=1.-smoothstep(.32,.55,local.z);
                float value=dot(coatColor,vec3(.54,.35,.11));
                vec3 russet=vec3(.84,.537,.319)*(.5+1.05*value);
                vec3 cream=vec3(.985,.917,.772)*(.81+.39*value);
                float under=(1.-smoothstep(-.29,-.115,local.y))*(1.-smoothstep(.1,.235,local.x))
                    *smoothstep(-.67,-.39,local.z)*(1.-smoothstep(.04,.19,local.z));
                cavity=(1.-.31*under)*(.55+.45*smoothstep(-1.,-.8,local.y));
                float back=(1.-smoothstep(.011,.046,local.x))*smoothstep(.071,.136,local.y)
                    *(1.-smoothstep(.13,.33,local.z));
                float fade=1.-smoothstep(-.43,-.16,local.y);
                vec3 body=mix(russet,cream,max(.91*under,.41*fade))*(1.-.5*back);
                body=mix(body,cream,sikaSpots(tint,hair)*.77);
                // 臀斑上缘的深色毛带包住白色短尾。
                float rump=length(vec3(local.x*4.7,(local.y+.028)*4.8,(local.z+.93)*6.9));
                body*=1.-.64*(1.-smoothstep(.93,1.15,rump))*smoothstep(-.17,.04,local.y);
                body=mix(body,cream,1.-smoothstep(.75,.87,rump+.055*(hair-.5)));
                float bib=smoothstep(.337,.42,local.z-.23*local.y)*(1.-smoothstep(.54,.62,local.z))
                    *(1.-smoothstep(.038,.124,local.x))*smoothstep(-.25,.17,local.y);
                color=mix(coatColor*1.22,body,summer*smoothstep(-.975,-.8,local.y));
                color=mix(color,cream,.84*bib);
                // 让口鼻周围的短毛从暖褐过渡到灰褐，遮住原贴图上偏白的下颌和过宽的黑鼻。
                float jaw=smoothstep(.71,.824,local.z)*(1.-smoothstep(.398,.447,local.y));
                float pale=smoothstep(.125,.34,coatColor.b);
                vec3 muzzle=mix(vec3(.595,.435,.319),vec3(.505,.392,.315),smoothstep(.78,.918,local.z));
                color=mix(color,muzzle*(.95+.1*value),max(jaw*pale,smoothstep(.831,.906,local.z)));
                // 耳根到耳尖的局部坐标与 bake-sika.mjs 一致。内耳深褶由浅色绒毛包围。
                vec2 ear=local.xy-vec2(.064,.61);
                float along=dot(ear,vec2(.88,.475));
                float across=dot(ear,vec2(.475,-.88));
                float pinna=smoothstep(.008,.058,along)*smoothstep(.586,.633,local.y);
                float width=.049*(1.-.89*smoothstep(.116,.25,along));
                float edge=abs(across+.004)/max(width,.004);
                float fold=smoothstep(.002,.011,abs(across-.21*along+.016));
                float inner=smoothstep(.3,.85,edge+.58*(hair-.5))*smoothstep(.534,.555,local.z+.128*along);
                vec3 velvet=mix(vec3(.39,.28,.209),vec3(.94,.823,.673),inner);
                velvet+=(.19*(1.-fold)+.38*(hair-.5))*(1.-inner);
                color=mix(color,velvet,pinna);
                color*=.83+.34*hair;
                scatter=.082;
                roughness=.97;
                vec3 iris=local-vec3(.086,.549,.69);
                float brow=length((iris-vec3(-.006,.018,-.004))*vec3(.95,1.65,.77));
                color=mix(color,cream,.54*(1.-smoothstep(.011,.038,brow)));
                float nose=smoothstep(.9,.924,local.z)*(1.-smoothstep(.011,.029,abs(local.y-.403)));
                color=mix(color,vec3(.259,.211,.188)*(.81+.39*hair),nose);
                float nostril=length((local-vec3(.023,.398,.918))*vec3(1.1,1.5,.75));
                float lip=abs(local.y-.37-.085*(.9-local.z));
                color*=1.-.49*(1.-smoothstep(.003,.01,nostril))-.47*(1.-smoothstep(.001,.004,lip))*smoothstep(.818,.895,local.z);
                float eye=length(iris*vec3(.83,1.4,.97));
                float lid=1.-smoothstep(.014,.024,eye);
                color=mix(color,vec3(.113,.075,.063),lid);
                float reflection=length(iris-vec3(-.002,.005,.003));
                color+=lid*.82*(1.-smoothstep(.0012,.0054,reflection));
                wet=.42*lid+.27*nose;
                color+=.12*vec3(1.,.84,.64)*pow(max(0.,1.-abs(dot(v,n))),3.);
            }
        #endif
        vec3 normal=normalize(normalWS);
        float lit=sunLit(p+normal*.013,kind==7.?normal:vec3(0.));
        float open=smoothstep(17.,29.,p.z)+1.-smoothstep(-68.,-57.,p.z);
        float key=(.37+.63*skyWindow)*lit;
        float up=clamp(.54+.46*n.y,0.,1.);
        float facing=max(0.,dot(n,light));
        vec3 ambient=mix(vec3(.157,.16,.134),vec3(.47,.536,.611),up);
        ambient*=mix(.78+.37*skyWindow,1.13,open)*(.19+.81*cavity);
        vec3 incident=vec3(1.,.872,.667)*key*(5.7-2.07*open);
        float forward=pow(max(0.,dot(-v,light)),3.);
        float through=scatter*(.13+.52*forward)*(.47+.53*max(0.,-dot(n,light)));
        vec3 irradiance=ambient+incident*(facing+through*vec3(.977,1.021,.66));
        vec3 halfAngle=normalize(v+light);
        float gloss=mix(1.-roughness,.79,wet);
        float shine=pow(max(0.,dot(halfAngle,n)),5.+gloss*71.);
        vec3 specular=incident*shine*facing*(.014+.073*wet+.025*scatter);
        float rim=pow(max(0.,1.-abs(dot(n,v))),3.);
        specular+=ambient*(.003+.025*wet)*rim;
        vec3 flux=color*color*irradiance+specular;
        vec3 moon=flux*vec3(.094,.16,.253)+vec3(.002,.004,.012)*(.36+up);
        // 月光下让向上的表面接到冷色天光。林隙里的直射高光不再叠加补光。
        moon+=color*color*ambient*vec3(.143,.158,.203)*(1.-key*.82);
        // 月光从林隙掠过，叶缘与迎光的树干比背阴一侧稍亮。
        moon+=vec3(.008,.016,.029)*rim*lit*(.17+scatter+.27*up)*cavity;
        flux=mix(flux,moon,night);
        flux=atmosphere(flux,-v,distanceToEye,p,pattern.g);
        vec3 image=expose(flux);
        if(visiblePart<opacity){
            vec3 distant=treeline(-v)*mix(vec3(1.),vec3(.2,.29,.42),night);
            image=mix(distant,image,visiblePart/opacity);
        }
        float alpha=1.;
        #ifdef GULL
            // 镜像相机在水下。越高的鸟影越容易被波纹打散，先淡去细窄的翼尖。
            if(cameraPosition.y<0.){
                alpha=mix(.32,.045,smoothstep(3.,11.,p.y))*(1.-smoothstep(.28,.91,variant));
            }
        #endif
        gl_FragColor=vec4(image,alpha);
    }
`;

export function materials(uniforms) {
    const props = {side: DoubleSide, uniforms, vertexShader};
    return {
        depth: new ShaderMaterial({
            ...props,
            colorWrite: false,
            fragmentShader: `
            ${leavesGLSL}
            varying float visiblePart;
            varying vec2 coords;
            varying vec3 surface,worldPos;
            void main(){
                // 渐隐部分的覆盖率由主绘制计算，避免远处的树提前挡住林雾。
                if(visiblePart<1.) discard;
                if(surface.y>15.5){
                    bool plant=surface.y>23.5;
                    float alpha=plant?texture2D(flora,coords).a:texture2D(leaves,coords).a;
                    if(alpha<cutoff(length(cameraPosition-worldPos),floor(surface.y+.5)-16.,coords)) discard;
                }
                gl_FragColor=vec4(1.);
            }
        `,
        }),
        solid: new ShaderMaterial({...props, fragmentShader: fragmentShader(false)}),
        gulls: new ShaderMaterial({
            ...props,
            fragmentShader: fragmentShader(false),
            defines: {GULL: 1},
            transparent: true,
            forceSinglePass: true,
        }),
        foliage: new ShaderMaterial({...props, fragmentShader: fragmentShader(true), defines: {CANOPY: 1}}),
        // 薄翅沿用身体的风场，只有掠射角下的天光反射比较明显。
        wings: new ShaderMaterial({
            ...props,
            transparent: true,
            forceSinglePass: true,
            depthWrite: false,
            fragmentShader: `
                varying vec3 worldPos, tint, normalWS;
                void main() {
                    vec3 view=normalize(cameraPosition-worldPos);
                    float rim=1.-abs(dot(view,normalize(normalWS)));
                    gl_FragColor=vec4(tint*vec3(.87,.96,1.),.18+.45*rim*rim);
                }
            `,
        }),
    };
}
