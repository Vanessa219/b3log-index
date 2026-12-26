import {extent, start} from "./ambient.js";
import {crossings, cycleHalfWidth, cycleOffset, roadCenter} from "./street.js";

// 统一用世界坐标做环境反射、投影、雾。覆层、标识和随车移动的构件使用局部坐标。
export const vertexShader = `
    attribute vec4 tint;
    #ifdef OBJECT_MOTION
    uniform mat4 origin;
    varying vec4 previousClip;
    #endif
    varying float stability;
    varying vec4 paint;
    varying vec3 point, norm, local;
    varying vec2 st;
    uniform float time;
    uniform vec4 taxi;
    uniform float odometer;
    uniform vec4 service;
    void main(){
        local = position;
        paint = vec4(tint.rgb / 255., tint.a);
        st = uv;
        vec3 direction = normal;
        if(tint.a==93.){
            float speed=1.21+.58*fract(.312*st.x+.751*st.y);
            float angle=time*speed+st.x;
            mat2 spin=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
            local.yz=st+spin*(local.yz-st);
            direction.yz=spin*direction.yz;
        }
        #ifdef STATIC_CITY
        // 固定楼体、树木和站台的坐标已在世界空间，跳过车轮、吊环与旋翼变换。
        point = local;
        norm = direction;
        stability = 1.;
        #else
        // 吊环由扶手处悬挂。加速时后摆，制动时沿相反方向摆动。
        if(tint.a==35.){
            float force=modelMatrix[3].y< -3.?0.:4.*service.w*(1.-service.w)*sign(service.x-5.4);
            float sway=(.148+.019*sin(7.*time+local.z))*force+.014*sin(time*4.18+local.z*2.4);
            local.z+=(2.205-local.y)*sway;
            local.y+=(2.205-local.y)*sway*sway*.5;
        }
        if(tint.a==55.){
            float a=odometer/st.x;
            mat2 wheel=mat2(cos(a),sin(a),-sin(a),cos(a));
            local.yz=st+wheel*(local.yz-st);
            direction.yz=wheel*direction.yz;
        }
        if(tint.a == 22. || tint.a == 40.) {
            float a=sign(st.x*st.y)*(tint.a==40.?taxi.w:time*71.5);
            mat2 spin=mat2(cos(a),sin(a),-sin(a),cos(a));
            local.xz=st+spin*(local.xz-st);
            direction.xz=spin*direction.xz;
        }
        if(tint.a==38.) {
            float t=fract(time*3.127+st.x)*.314;
            local+=vec3(t*(1.85+.53*cos(st.y))*sign(local.x),-.251*t-4.905*t*t,t*sin(st.y)*.87);
        }
        // 顶点在各自动画物体的局部坐标中。车厢停稳后才允许累积它的历史颜色。
        vec3 offset=modelMatrix[3].xyz;
        stability=1.;
        if(dot(offset,offset)>.0001){
            bool train=abs(offset.y+.105)<.002 && offset.x< -3.7;
            bool sliding=offset.x> -4.04 && service.y>0. && service.y<1.;
            stability=train && !sliding && service.w<.0001?1.:.064;
        }
        point = (modelMatrix*vec4(local,1.)).xyz;
        if (tint.a==44. || tint.a==56.)point.y=modelMatrix[3].y+local.y;
        norm = mat3(modelMatrix)*direction;
        #endif
        // 车载苗舱是封闭的，室外风只作用于街区植被。
        #ifdef STATIC_CITY
        if (tint.a==6. || tint.a==13. || tint.a==36. || tint.a==53.) {
            float tip=tint.a==53.?fract(st.y*2.):tint.a==6.?st.y:fract(st.y*4.);
            float wind=time*.91+point.z*.52-point.x*.235;
            float gust=.56+.44*sin(wind*.41+point.y*.82);
            float bend=tip*gust*(tint.a==53.?1.14:tint.a==6.?.318:.69);
            float flutter=sin(time*3.6+point.y*3.77+point.x*2.14);
            point.x+=bend*(.034*sin(wind)+.011*flutter);
            point.z+=bend*(.018*cos(wind*1.82)+.006*flutter);
            norm.y+=bend*flutter*.089;
        }
        if(tint.a==52. || tint.a==81. || tint.a==82.) {
            // 细枝与叶柄根部共用连续的风场，只有叶尖额外偏转。
            float gust=time*1.462+point.z*.867+point.x*.652;
            float height=smoothstep(1.58,5.26,point.y);
            point.xz+=height*vec2(.029*cos(gust)+.012*sin(1.724*gust),.018*sin(.923*gust));
            if(tint.a==81.) {
                float flutter=sin(4.19*time+9.17*point.x+4.78*point.z);
                float lift=st.y*st.y*flutter;
                point.y+=.0081*lift;
                norm.xz+=vec2(.098,.084)*lift;
            }
        }
        #endif
        #ifdef OBJECT_MOTION
        previousClip=origin*vec4(local,1.);
        #endif
        gl_Position = projectionMatrix*viewMatrix*vec4(point,1.);
    }
`;

export const fragmentShader = `
    varying float stability;
    varying vec4 paint;
    varying vec3 point, norm, local;
    varying vec2 st;
    uniform highp sampler2DShadow depthMap,districtMap;
    uniform highp sampler3D irradiance;
    uniform highp sampler2DShadow moving;
    uniform sampler2D wood,branches;
    uniform mat4 shadowPlane, lightSpace,districtSpace;
    uniform sampler2D boards,leaves,walls,panels,daySky,nightSky,puddles,emission,crops;
    uniform vec3 sun;
    uniform vec4 service, taxi;
    uniform vec2 viewport;
    uniform float night, time;
    uniform float odometer;
    uniform bool mirrored;
    float random2(vec2 p){
        vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
    }
    // 同时计算一个纹理单元的四个角。负坐标先转为有符号整数，跨原点保持连续。
    float noise(vec2 p){
        uvec2 cell=uvec2(ivec2(floor(p)));
        const uint dx=1597334677u, dy=2246822519u;
        uvec4 h=cell.x*dx + cell.y*dy + uvec4(0u,dx,dy,dx+dy);
        h^=h>>16;
        h*=2146121005u;
        h^=h>>15;
        vec4 values=vec4(h)*(1./4294967296.);
        vec2 t=smoothstep(vec2(0.),vec2(1.),fract(p));
        vec2 strip=mix(values.xz,values.yw,t.x);
        return mix(strip.x,strip.y,t.y);
    }
    float luma(vec3 c){ return dot(c,vec3(.24,.67,.09)); }
    float sq(float f){return f*f;}
    float beam(float x){return 1./(1.+x*x);}
    vec3 horizonColor(vec2 uv,float lod){
        vec3 sky=textureLod(daySky,uv,lod).rgb;
        if(night>0.)sky=mix(sky,textureLod(nightSky,uv,lod).rgb,night);
        return sky;
    }
    // 双塔只在露台前方出现。背面取不含双塔的一段街区，按方向向量采样，跨过正后方时连续。
    // 在两侧楼群遮蔽的角度衔接两段远景，车窗、幕墙和肉眼看到的是同一个方位。
    vec3 panorama(vec3 ray,float h,float lod,out float longitude){
        vec2 d=ray.xz/max(.0001,length(ray.xz));
        float a=atan(d.x,-d.y);
        // 沿横街也要保持单位转角的纹理密度。左右侧直接用方位角，仅在背向扇区跨越 ±π。
        float east=.003+.994*(1.-abs(fract((a*.477465+.583)*.5)*2.-1.));
        float avenue=.515-.375*(a-1.19);
        bool rear=abs(a)>2.15;
        float first=rear&&a>0.?avenue:east;
        float next=rear?.281-.336*d.x:avenue;
        float fade=rear?smoothstep(2.257,2.434,abs(a)):smoothstep(1.018,1.236,a);
        longitude=mix(first,next,fade);
        float t=clamp(h,.002,.998);
        vec3 sky=horizonColor(vec2(fade>=1.?next:first,t),lod);
        if(fade>0.&&fade<1.)sky=mix(sky,horizonColor(vec2(next,t),lod),fade);
        return sky;
    }
    vec3 environment(vec3 ray){
        float h=asin(clamp(ray.y,-1.,1.))*1.187+.426;
        float u;
        vec3 raw=panorama(ray,h,0.,u);
        vec3 zenith=mix(vec3(.23,.48,.68),vec3(.018,.033,.119),night);
        vec3 lower=mix(vec3(.38,.47,.52),vec3(.088,.072,.134),night);
        // 全景上沿接到天顶的连续色温，保留双塔尖端。云层按世界方向落在高空平面上，
        // 不把贴图顶端的细节沿整条经线拉长，回头时也不会跟着镜头转动。
        if(h>.883){
            float east=pow(1.-u,2.31);
            vec3 daylight=mix(vec3(.473,.648,.779),vec3(.967,.913,.854),east);
            vec3 dusk=mix(vec3(.002,.113,.346),vec3(.122,.147,.371),east*east);
            vec3 horizon=mix(daylight,dusk,night);
            float tower=1.-smoothstep(.009,.022,abs(u-.684));
            raw=mix(raw,horizon,smoothstep(.887+.103*tower,.998,h));
            raw=mix(raw,zenith,smoothstep(.962,1.893,h));
            vec2 plane=ray.xz/(ray.y+.144);
            vec2 drift=vec2(.0043,-.00079)*time;
            vec2 air=mat2(1.87,.982,-.491,4.24)*(plane+drift);
            float fold=noise(air*.613+drift*2.);
            air.y+=fold*.582;
            float mist=.521*noise(air)+.282*noise(air*2.36)+.14*noise(air*5.32)+.057*noise(air*11.14);
            float thin=smoothstep(.429,.794,mist)*smoothstep(.887,1.13,h);
            raw+=thin*mix(vec3(.112,.094,.069),vec3(.022,.018,.043),night);
        }
        raw+=vec3(.24,.062,.013)*4.*night*(1.-night)*beam(3.8*(h-.53));
        return mix(lower,raw,smoothstep(-.11,.055,h));
    }
    // 在倾斜的承影面上沿屏幕采样容易留下斑点。每个采样点都沿接收面的斜率修正深度。
    vec3 disk(vec2 uv,vec2 slope){
        return vec3(uv,dot(uv,slope));
    }
    float districtShadow(vec3 n) {
        vec3 q=(districtSpace*vec4(point+.081*n,1.)).xyz*.5+.5;
        if(any(greaterThan(abs(q-.5),vec3(.498))))return 1.;
        q.z-=.000245;
        vec2 r=.93/vec2(textureSize(districtMap,0));
        vec3 a=vec3(r*vec2(.884,.28),0.),b=vec3(r*vec2(-.31,.852),0.);
        float shade=.2*(texture(districtMap,q)+texture(districtMap,q+a)+texture(districtMap,q-a)+
                        texture(districtMap,q+b)+texture(districtMap,q-b));
        return mix(.073+.927*shade,1.,smoothstep(.419,.497,max(abs(q.x-.5),abs(q.y-.5))));
    }
    float closeShadow(vec3 receiver,vec3 n,float slope,vec3 p,float dist,vec2 texel) {
        vec2 tangent=(mat3(lightSpace)*n).xy*vec2(20.,59.)*sign(slope)/max(abs(slope),.28);
        p.z-=texel.x*.184;
        vec2 dz=tangent*vec2(40.,118.)/139.9;
        float fade=smoothstep(21.,33.,dist);
        // 用三层遮挡深度估计半影。离地越远，树叶和雨棚的影子越柔；脚边仍保留接缝。
        float width=.046;
        if(dist<33.){
            vec3 x=vec3(texel.x*1.42,0.,0.),y=vec3(0.,texel.y*1.42,0.);
            float low=1.-texture(depthMap,p-vec3(0.,0.,.0086));
            vec3 mid=p-vec3(0.,0.,.024);
            float high=1.-.25*(texture(depthMap,mid+x)+texture(depthMap,mid-x)+
                               texture(depthMap,mid+y)+texture(depthMap,mid-y));
            vec3 top=p-vec3(0.,0.,.052);
            float farShadow=1.-.5*(texture(depthMap,top+x+y)+texture(depthMap,top-x-y));
            width=mix(.014+.008*low+.033*high+.055*farShadow,width,fade);
        }
        vec2 span=vec2(width)/vec2(40.,118.);
        vec3 a=disk(span*vec2(.264,.105),dz),b=disk(span*vec2(-.173,.481),dz);
        float core=texture(depthMap,p+a)+texture(depthMap,p-a)+texture(depthMap,p+b)+texture(depthMap,p-b);
        float amount=.25*core;
        if(dist<33.){
            vec3 c=disk(span*vec2(.455,-.53),dz),d=disk(span*vec2(.546,.597),dz);
            vec3 e=disk(span*vec2(.948,-.166),dz),f=disk(span*vec2(-.124,.912),dz);
            float inner=texture(depthMap,p+c)+texture(depthMap,p-c)+texture(depthMap,p+d)+texture(depthMap,p-d);
            float outer=texture(depthMap,p+e)+texture(depthMap,p-e)+texture(depthMap,p+f)+texture(depthMap,p-f);
            amount=mix(.11*core+.083*inner+.057*outer,amount,fade);
        }
        vec3 q=(shadowPlane*vec4(receiver,1.)).xyz*.5+.5;
        vec3 edge=abs(q-.5);
        if(all(lessThan(edge,vec3(.495)))) {
            q.z-=.000276;
            vec2 tilt=tangent*vec2(14.,22.4)/41.95;
            vec3 u=disk(vec2(.00094,.000214),tilt),w=disk(vec2(-.00042,.000586),tilt);
            float lit=.2*(texture(moving,q)+texture(moving,q+u)+texture(moving,q-u)+texture(moving,q+w)+texture(moving,q-w));
            amount*=mix(lit,1.,smoothstep(.405,.493,max(edge.x,edge.y)));
        }
        return amount;
    }
    float sunshine(vec3 n,float dist) {
        // 近处的精细日照和覆盖整个楼群的日照在边缘重合，长连廊不出现一道截断的阴影。
        float fringe=max(max(abs(point.x)/15.,abs(point.z+41.)/62.),abs(point.y-4.25)/8.75);
        float slope=dot(n,sun);
        vec2 texel=1./vec2(textureSize(depthMap,0));
        float footprint=texel.x*40.;
        vec3 receiver=point+n*footprint*(.494+.448*(1.-abs(slope)));
        vec3 p=(lightSpace*vec4(receiver,1.)).xyz*.5+.5;
        float border=max(abs(p.x-.5),abs(p.y-.5));
        float blend=max(smoothstep(.841,1.,fringe),smoothstep(.449,.495,border));
        float amount=1.;
        if(blend<1.)amount=closeShadow(receiver,n,slope,p,dist,texel);
        if(blend>0.)amount=mix(amount,districtShadow(n),blend);
        return amount;
    }
    vec2 grid(vec2 uv,vec2 size){
        vec2 d=abs(fract(uv+.5)-.5);
        vec2 aa=max(fwidth(uv)*.65,vec2(.001));
        return (1.-smoothstep(size-aa,size+aa,d))*(1.-smoothstep(.15,.55,aa));
    }
    // 用未取小数的导数确定缩小倍率，跨图集接缝时不跳级。
    vec3 tile(sampler2D source, vec2 at, vec2 cell){
        vec2 uv=.494*fract(at)+cell*.5+.003;
        return textureGrad(source,uv,dFdx(at)*.494,dFdy(at)*.494).rgb;
    }
    // 灯束和车头共用转弯后的坐标轴。站台暖光从实际开度的门缝洒到伸缩踏板。
    uniform vec4 trainLead;
    vec3 railLights(vec3 p,vec3 n) {
        vec2 diff=p.xz-trainLead.xy;
        float z=dot(diff,trainLead.zw);
        float x=dot(diff,vec2(trainLead.w,-trainLead.z));
        vec3 light=vec3(0.);
        float range=z-4.12;
        if(range>0. && range<22.){
            float width=.29+range*.186;
            vec2 spot=vec2((abs(x)-.843)/width,(p.y-.854+range*.154)/(.21+.132*range));
            float cone=beam(dot(spot,spot))*(1.-smoothstep(9.,22.,range));
            float gain=beam(.138*range)*smoothstep(.0,.52,range);
            float incidence=max(.0,dot(n,vec3(-trainLead.z,.247,-trainLead.w)));
            light+=vec3(.644,.883,1.)*cone*gain*(.19+1.42*incidence);
        }
        if(p.z> -16. && x>1.51 && x<5.9){
            float reach=x-1.51;
            float along=z+2.34;
            float edge=abs(along)-(.703*service.y+.294*reach);
            float door=1.-smoothstep(-.09,.14+.281*reach,edge);
            float pool=beam(reach*.85)*beam(p.y*1.48)*service.y*door;
            light+=vec3(1.,.681,.315)*pool*(.61+.376*n.y);
            float car=abs(mod(z+4.895,9.79)-4.895);
            float pane=smoothstep(.18,.48,abs(car-2.31))*(1.-smoothstep(3.91,4.5,car));
            float fleet=smoothstep(-34.,-32.,z)*(1.-smoothstep(.76,1.9,z));
            light+=vec3(.141,.096,.053)*pane*fleet*beam(.9*reach)*beam(p.y-.47);
        }
        return light;
    }
    uniform int screenCount;
    uniform vec4 screens[9];
    uniform vec2 dimensions[9];
    vec3 displayLight(vec3 p,vec3 n,int id){
        vec4 origin=screens[id];
        vec3 front=vec3(origin.w,0.,sqrt(max(0.,1.-origin.w*origin.w)));
        vec3 right=vec3(front.z,0.,-front.x);
        vec3 rel=p-origin.xyz;
        vec2 size=dimensions[id];
        float distance2=dot(rel,rel);
        float height=dot(rel,front);
        if(height<.001 || distance2>size.y*size.y*9.1)return vec3(0.);
        // 近处按发光面上的最近区域积分，远处趋近面光源。背面不向墙内透光。
        vec2 local=vec2(dot(right,rel),rel.y);
        vec2 sampleCell=clamp(local/size,vec2(-.247,-.37),vec2(.247,.37));
        vec2 tileId=vec2(mod(float(id),3.),floor(float(id)/3.));
        vec3 tint=textureLod(emission,(tileId+sampleCell+.5)/3.,4.).rgb;
        vec2 offset=sampleCell*size;
        vec3 toLamp=right*offset.x+vec3(0.,offset.y,0.)-rel;
        float d2=dot(toLamp,toLamp);
        float reach=sqrt(distance2)/size.y;
        float level=(1.-smoothstep(1.53,3.,reach))*size.x*size.y;
        vec3 incoming=toLamp*inversesqrt(.00001+d2);
        float falloff=level/(.539*size.x*size.y+d2);
        float diffuse=(.137+.863*max(0.,dot(n,incoming)))*max(.0,-dot(front,incoming));
        return tint*(.32+.68*tint)*falloff*diffuse;
    }
    vec3 screenLight(vec3 p,vec3 n){
        vec3 glow=vec3(0.);
        // 通道数由图集决定，避免驱动为每块屏幕重复编译整段面光源采样。
        for(int i=0;i<screenCount;i++)glow+=displayLight(p,n,i);
        return glow;
    }
    vec3 courtLights(vec3 p) {
        // 两侧路灯相隔十八米，交错布置，雨棚的出入口另有暖色照明。
        float side=sign(p.x-.685);
        float z=mod(p.z+38.+4.*side+9.,18.)-9.;
        vec2 d=vec2(abs(p.x-.685)-4.69,z)*vec2(.262,.217);
        float under=1.-smoothstep(-27.,-21.,p.y);
        vec3 halo=mix(vec3(1.,.61,.19),vec3(.115,.72,1.),.5+.5*side)*(.996*beam(dot(d,d)));
        vec2 q=vec2(abs(p.x)-15.2,side>0.?min(abs(p.z+106.72),abs(p.z+135.4)):min(abs(p.z+63.46),abs(p.z+114.12)));
        q*=vec2(.27,.142);
        vec2 hall=(p.xz-vec2(33.415,-111.362))/vec2(6.37,4.82);
        float portal=beam((length(hall)-.914)*4.662);
        vec2 arcade=(p.xz-vec2(-32.49,-114.26))/vec2(6.82,4.27);
        float market=beam((length(arcade)-.847)*3.618);
        vec2 gate=(p.xz-vec2(35.,-127.962))/vec2(8.32,2.92);
        vec2 lobby=(p.xz-vec2(-25.4,-106.082))/vec2(7.21,3.26);
        vec3 down=vec3(.095,.568,.697)*(portal+.722*beam(dot(gate,gate)));
        down+=vec3(.935,.476,.156)*(.863*market+.784*beam(dot(lobby,lobby)));
        return (halo+vec3(1.15,.554,.205)*beam(dot(q,q))+down)*under;
    }
    vec3 outlookLights(vec3 p) {
        // 露台花池的地脚灯和嵌在扶手下方的线性灯。
        float x=abs(p.x-5.);
        vec2 trees=vec2(x-4.25,(p.z+87.)*.61);
        vec2 flowers=vec2((x-5.136)*.84,p.z+93.815);
        float wash=beam(.623*dot(trees,trees))+beam(.81*dot(flowers,flowers));
        float led=beam(1.84*(p.z+94.92))+.53*beam(1.73*(x-7.27));
        return vec3(.13,.47,.61)*led*beam(.65*p.y)
             +vec3(1.,.742,.418)*wash*beam(.513*(p.y-.475))*(.971+.187*cos(3.61*(p.x+p.z)));
    }
    vec3 pathLights(vec3 p,vec3 n) {
        float approach=1.-smoothstep(4.,14.,abs(p.x-1.5));
        float station=1.-smoothstep(8.,12.,abs(p.z+4.));
        float shop=1.-smoothstep(7.,10.,abs(p.z+22.5));
        float lab=1.-smoothstep(10.,14.,abs(p.z+72.));
        float r=smoothstep(-3.,3.,p.x);
        float bays=.68+.32*cos(p.z*1.74+.64);
        float deck=beam(.55*p.y);
        vec3 cyan=vec3(.024,.52,.85);
        vec3 gold=vec3(.98,.56,.23);
        vec3 coral=vec3(.82,.116,.226);
        vec3 area=(.65+.35*n.y)*bays*mix(vec3(.275,.4,.65),gold,r)*station;
        area+=.94*shop*mix(vec3(.15,.222,.42),mix(gold,coral,smoothstep(2.,5.,abs(p.z+22.5))),r);
        area+=lab*mix(vec3(.159,.308,.263),vec3(.273,.179,.197),.51+.293*cos(1.55*p.z));
        area+=deck*(.764*cyan*beam(p.x+3.1)+.186*coral*beam(p.x-3.2)*station);
        return area*approach*(1.-smoothstep(5.,10.,abs(p.y)))*.657;
    }

    #ifdef STATIC_CITY
    uniform vec4 terraces[2];
    vec3 planterLights(vec3 p,vec3 n) {
        vec4 row=p.z< -60.?terraces[1]:terraces[0];
        vec3 q=p-row.xyz;
        if(abs(q.x)>3. || abs(q.z)>row.w*2.33 || q.y>4.65 || q.y< -1.18)return vec3(0.);
        q.z-=row.w*clamp(floor(q.z/row.w)+.5,-1.5,1.5);
        float h=max(.0,q.y);
        float spot=beam(length(q.xz)/(.548+.49*h));
        float reach=spot*beam(h*.452)*(1.-smoothstep(3.25,4.65,h))*smoothstep(-.31,.06,q.y);
        float lambert=max(0.,dot(n,-q)*inversesqrt(.007+dot(q,q)));
        float base=.46*beam(q.y*2.1)*beam(q.x*1.4);
        return vec3(1.,.712,.379)*(reach*(.816+1.127*lambert)+base);
    }
    #endif
    vec3 nightLights(vec3 p,vec3 n) {
        vec3 value=vec3(0.);
        if(p.y< -20.)value=courtLights(p);
        else if(p.z< -84. && p.z> -98. && abs(p.y)<4.5)value=outlookLights(p);
        else value=pathLights(p,n);
        #ifdef STATIC_CITY
        if(p.x>6. && p.x<18. && p.y>2.3)value+=planterLights(p,n);
        #endif
        return value;
    }

    // 玻璃后方按两至三块窗组成一间办公室。将视线投到侧墙、楼板或后墙，
    // 近玻璃的桌面和隔板另在浅一层相交，转过街角时移动量与后墙不同。
    vec3 office(vec2 bays,vec2 slope,float silver,float seed,float pixel,out float litRoom) {
        float count=mix(3.,2.,silver);
        vec2 floorId=vec2(bays.x/count,bays.y);
        float r=random2(floor(floorId)+seed);
        float design=fract(87.11*r);
        vec2 start=fract(floorId);
        vec2 ray=-slope*vec2(mix(.751,.562,silver),1.146)*(.86+.29*design);
        vec2 side=abs(step(vec2(0.),ray)-start)/max(abs(ray),vec2(.00001));
        float reach=min(1.,min(side.x,side.y));
        vec2 hit=start+reach*ray;
        float ceiling=step(.997,hit.y),floorTile=1.-step(.003,hit.y);
        float wall=1.-step(.003,min(hit.x,1.-hit.x));
        float aa=clamp(pixel*.65,.006,.137);
        float divider=1.-smoothstep(.012,.012+aa,abs(fract(hit.x*3.+design)-.5));
        float recess=(1.-ceiling-floorTile)*(1.-wall)*divider;
        float wash=.26+.34*hit.y+.14*(1.-reach)-.091*wall-.18*floorTile-.101*recess;
        vec3 wood=mix(vec3(.674,.445,.284),vec3(.296,.478,.631),step(.36,design));
        vec3 interior=mix(vec3(.825,.813,.756),wood,.56*wall+.48*floorTile)*wash;
        // 灯槽、储物柜和透光帘由独立的窗口编号确定，远处按像素覆盖率收束细节。
        float glow=1.-smoothstep(.019,.019+aa,abs(reach-.53));
        float strip=ceiling*glow*(1.-smoothstep(.317,.387,abs(hit.x-.5)));
        float edge=.244+.191*design;
        vec2 middle=start+ray*edge;
        float visible=smoothstep(edge,edge+.028,reach);
        float unit=fract(middle.x*2.+r);
        float shelf=1.-smoothstep(.23,.23+aa,abs(unit-.5));
        float cabinet=shelf*(1.-smoothstep(.35,.35+aa,middle.y));
        float board=(1.-smoothstep(.119,.119+aa,abs(unit-.434)))*
                    (1.-smoothstep(.068,.068+aa,abs(middle.y-.427)));
        interior*=1.-visible*(.54*cabinet+.77*board);
        litRoom=smoothstep(.395,.462,r);
        vec3 source=mix(vec3(.449,.77,.975),vec3(1.,.731,.437),step(.34,fract(21.68*r)));
        vec3 light=source*(.56+.41*fract(11.4*r));
        vec3 day=interior*vec3(.767,.875,.984)+.29*strip;
        vec3 late=interior*(vec3(.137,.167,.232)+1.41*light*litRoom);
        late+=light*litRoom*(.885*strip+.174*board*visible+.13*smoothstep(.635,1.,hit.y));
        return mix(day,late,night);
    }

    // 玻璃幕墙后方的室内光与表面反射分离。窗口编码跟随立面展开长度。
    vec3 reflectedSky(vec3 r,float level);
    // 深色与银色幕墙的玻璃有不同的窗距。按图集里实际的亮框位置定位窗格，
    // 玻璃表面的框线固定，只有框内的窗帘、侧壁、后墙随视线产生视差。
    vec3 facade(int kind,vec3 N,vec3 V,vec3 R,float fres,float lit,float dist) {
        bool garden=kind==25, utility=kind==26, silver=kind==27;
        bool glazed=!garden&&!utility;
        vec2 cell=vec2(garden||silver?1.:0.,garden||kind==3?1.:0.);
        vec2 uv=st / (garden?vec2(18.,15.):utility?vec2(16.,14.):silver?vec2(19.,18.):vec2(17.8,16.2));
        vec2 pitch=silver?vec2(5.63,6.014):vec2(11.25,5.095);
        vec2 bays=fract(uv)*pitch-(silver?vec2(.361,.046):vec2(.523,.029));
        if(!glazed)bays=fract(uv)*(garden?vec2(7.,6.):vec2(5.,4.5));
        vec2 id=floor(bays)+floor(uv)*vec2(19.,7.)+floor(paint.rg*100.);
        float r=random2(id);
        vec2 pane=fract(bays);
        vec3 albedo=tile(walls,uv,cell);
        vec3 roomColor=vec3(0.);
        float layer=0.,litRoom=0.,trimMask=1.,blind=0.,coverage=0.;
        if(glazed){
            vec2 edge=min(pane,1.-pane);
            trimMask=smoothstep(.038,.097,edge.x)*smoothstep(.026,.092,edge.y);
            float pixel=max(fwidth(uv.x)*pitch.x,fwidth(uv.y)*pitch.y);
            float facing=max(.157,dot(N,V));
            vec3 tangent=normalize(vec3(-N.z,0.,N.x));
            vec2 slope=vec2(dot(tangent,V),V.y)/facing;
            float detail=(1.-smoothstep(42.,103.,dist))*(1.-smoothstep(.071,.214,pixel));
            if(detail>.004){
                float seed=dot(floor(uv),vec2(59.,17.))+floor(paint.g*187.);
                roomColor=office(bays,slope,silver?1.:0.,seed,pixel,litRoom);
                coverage=detail;
                layer=trimMask*detail*smoothstep(.139,.86,facing);
                float draw=.227+.616*fract(r*45.48);
                blind=detail*trimMask*smoothstep(draw-.012,draw+.017,pane.y-.018*slope.y)*step(.717,r);
                float pleats=grid(bays*vec2(1.,17.),vec2(.027,.104)).y;
                albedo=mix(albedo,vec3(.683,.695,.677)-.071*pleats,blind*(.337+.126*r));
                layer*=1.-.828*blind;
                albedo*=1.-.118*detail*trimMask*(1.-smoothstep(.058,.219,min(edge.x,edge.y)));
            }
        }
        vec3 city=reflectedSky(normalize(R+vec3((r-.5)*.012,.003*sin(st.y*.3),.009)),silver?3.9:4.38);
        float bright=luma(albedo);
        float warmth=smoothstep(.027,.256,albedo.r-albedo.b)*smoothstep(-.014,.069,albedo.r-albedo.g);
        float reflected=(garden||utility?.037:silver?.121:.079)+fres*(garden||utility?.046:.134);
        vec3 day=albedo*(.81+.25*paint.rgb)*mix(vec3(.661,.724,.815),vec3(1.106,1.042,.913),lit);
        day=mix(day,city*(.681+.155*r),reflected);
        // 同一条光线照到受遮挡的窗面时不再产生高光条。
        float glint=pow(clamp(dot(R,sun),0.,1.),38.);
        day+=vec3(1.,.859,.661)*glint*lit*(.045+.078*r)*(utility?.124:1.);
        vec3 nightColor=albedo*vec3(.262,.319,.481)+city*reflected*.631;
        float occupancy=mix(smoothstep(.462,.529,r),litRoom,.81*coverage);
        vec3 room=mix(vec3(.31,.694,.984),vec3(1.,.645,.307),step(.36,fract(19.3*r)));
        float intensity=smoothstep(.148,.502,bright)*(.261+.57*bright);
        if(glazed)nightColor+=occupancy*room*intensity*(silver?.532:.896)*(.176+.824*trimMask)*(1.-.48*blind);
        nightColor+=warmth*vec3(.99,.619,.24)*(.337+.65*r);
        nightColor+=mix(vec3(.045,.13,.32),vec3(.28,.034,.112),paint.g)*bright*bright;
        vec3 skin=mix(day,nightColor,night);
        float transmission=layer*mix(.271-.083*lit,.336+.171*litRoom,night);
        return mix(skin,roomColor+city*reflected*.545,transmission);
    }

    vec3 paving(vec3 color,vec3 light,float fres,float lit,float dist){
        vec2 p=point.xz;
        // 错缝铺设的烧面石，板块间的风化、收口斜面和凹进去的填缝各有自己的宽度。
        vec2 slab=p*vec2(.963,.618);
        slab.y+=.5*mod(floor(slab.x),2.);
        float tint=random2(floor(slab));
        // 相邻板材沿不同位置切出，纹理不会穿过板缝。倒角和缝内的积灰都随石粒起伏。
        vec2 stony=p*.387+vec2(.51,.18)*tint;
        vec3 stone=tile(panels,stony,vec2(0.,1.));
        float aggregate=luma(tile(panels,p.yx*vec2(1.24,1.17)-.34*stone.xy,vec2(0.,1.)));
        float grit=luma(stone)*.72+.28*aggregate;
        float pits=1.-smoothstep(.31,.46,aggregate);
        vec2 pixel=fwidth(p);
        float fine=1.-smoothstep(.014,.059,length(pixel));
        float marks=noise(p*vec2(26.,114.));
        vec2 at=fract(slab+.5)-.5;
        vec2 width=vec2(.0033,.0024)*(.92+.42*pits+.38*marks);
        vec2 aa=max(pixel*vec2(.626,.402),vec2(.001));
        vec2 d=abs(at+(aggregate-.49)*.003);
        vec2 seam=1.-smoothstep(width-aa,width+aa,d);
        vec2 bevel=1.-smoothstep(width-aa,width+aa,abs(at+width*1.56));
        float joint=max(seam.x,seam.y);
        float margin=min(d.x,d.y*1.38);
        float wear=1.-smoothstep(0.,.024+.048*pits+.019*marks,margin);
        float patina=noise(p*.841);
        color*=.404+.745*grit+.137*tint+.079*patina;
        color*=vec3(1.)+vec3(.074,.018,-.063)*(tint-.5);
        color*=1.-wear*(.064+.146*(1.-aggregate)+.124*pits);
        color+=max(bevel.x,bevel.y)*light*(.129+.101*lit)*(1.-.77*pits);
        color+=light*.113*(aggregate-.492+.44*(marks-.5))*fine;
        // 导向砖下的压缝与两旁磨亮的通行区沿弯道延伸。
        float lane=abs(p.x+.7875-5.*smoothstep(31.,60.,-p.y));
        float walk=1.-smoothstep(.18,1.22,abs(lane-.7)+.36*(patina-.5));
        float border=1.-smoothstep(.084,.119+.032*pits,lane);
        color*=1.-.21*border*step(-93.99,p.y);
        color+=light*(.017+(.046+.086*walk)*fres)*(.24+grit);
        // 只有种植舱的回水槽及露台两侧花池外沿局部潮湿，夜间也不扩大范围。
        float bed=min(length((p-vec2(2.86,-63.8))*vec2(1.5,.74)),length((p-vec2(7.49,-71.9))*vec2(1.4,.61)));
        float edge=length(vec2(abs(p.x-5.)-4.22,(p.y+89.13)*1.84));
        float zone=(1.-smoothstep(.19,.83,min(bed,edge)))*(1.-smoothstep(8.,14.,dist));
        if(zone>0.){
            float damp=noise(p*1.82)+noise(p*5.3)*.41+.13*tint;
            float wet=zone*(1.-smoothstep(.62,1.13,damp));
            vec2 uv=gl_FragCoord.xy/viewport;
            uv.y=1.-uv.y;
            uv+=vec2(tint-.5,grit-.45)*.008;
            vec2 blur=vec2(.003,.012)*(1.-.7*wet);
            vec3 ref=.46*texture2D(puddles,uv).rgb+.27*(texture2D(puddles,uv-blur).rgb+texture2D(puddles,uv+blur).rgb);
            color=mix(color*(1.-wet*.16),ref,wet*(.23+.195*fres));
        }
        color*=1.-.52*joint;
        return color;
    }

    // 反射按材料粗糙度选择全景图的模糊层级。视线以下的方向由街面和檐下的漫射光代替。
    vec3 reflectedSky(vec3 r,float level){
        float u;
        vec3 sky=panorama(r,.426+1.187*asin(clamp(r.y,-1.,1.)),level,u);
        vec3 lower=mix(vec3(.13,.157,.17),vec3(.047,.052,.086),night);
        return mix(lower,sky,smoothstep(-.48,.23,r.y));
    }
    #ifndef STATIC_CITY
    // 按反射方向与站厅包围盒的交点重定向采样。窗格移过灯带时，像会沿曲面掠过。
    uniform samplerCube platformDay, platformNight;
    #ifdef TRANSLUCENT
    uniform samplerCube avenueDay, avenueNight;
    uniform vec3 avenueCenter;
    vec3 districtReflection(vec3 ray) {
        // 以街道两侧的建筑为大致反射平面；人沿街走时，远楼的倒影缓于近处的窗梃移动。
        vec3 delta=point-avenueCenter;
        vec3 size=vec3(39.,43.,86.);
        vec3 target=mix(-size,size,step(vec3(0.),ray));
        vec3 hit=abs(target-delta)/max(abs(ray),vec3(.0001));
        vec3 at=delta+ray*clamp(min(hit.x,min(hit.y,hit.z)),15.,99.);
        vec3 value=vec3(0.);
        if(night<1.)value+=textureLod(avenueDay,at,1.52).rgb*(1.-night);
        if(night>0.)value+=textureLod(avenueNight,at,1.62).rgb*night;
        return value;
    }
    #endif
    uniform vec3 platformCenter;
    vec3 stationReflection(vec3 r,float lod,vec3 farColor){
        float near=1.-smoothstep(8.7,12.3,abs(point.z+4.8));
        near*=1.-smoothstep(3.5,5.6,abs(point.y-1.54));
        near*=1.-smoothstep(2.34,3.31,abs(point.x+5.27));
        if(near<.002)return farColor;
        vec3 wall=mix(vec3(-8.25,.0,-17.4),vec3(4.41,5.48,8.),step(vec3(0.),r));
        vec3 reach=abs(wall-point)/max(abs(r),vec3(.0001));
        vec3 where=point+r*min(reach.x,min(reach.y,reach.z))-platformCenter;
        vec3 value=vec3(0.);
        if(night<1.)value=textureLod(platformDay,where,lod).rgb*(1.-night);
        if(night>0.)value+=textureLod(platformNight,where,lod).rgb*night;
        return mix(farColor,value,near);
    }
    #endif
    // 同向的车窗、金属和漆面只用一个全景采样入口。按材质粗糙度选择层级，漫反射表面跳过采样。
    float reflectionLevel(int kind){
        #ifdef TRANSLUCENT
        if(kind==2)return 4.3;
        if(kind==32||kind==45||kind==46||kind==47||kind==77)return 4.9;
        #else
        if(kind==18||kind==93)return 5.4;
        if(kind==96)return 4.25;
        if(kind==16||kind==17||kind==22||kind==40)return 6.1;
        if(kind==4)return 5.1;
        if(kind==8||kind==14||kind==29)return 3.8;
        #ifndef STATIC_CITY
        if(kind==69)return 5.8;
        if(kind==57)return 3.99;
        if(kind==54||kind==55)return 5.19;
        if(kind==61||kind==64)return 4.9;
        #endif
        #endif
        return 0.;
    }
    vec3 cityReflection(vec3 r,vec3 sky) {
        vec3 ref=tile(walls,point.zy*.018+r.xy*.57+r.z*.4,vec2(0.,1.));
        return mix(sky,ref*mix(vec3(.824),vec3(.37,.47,.76),night),.36);
    }
    void main() {
        int kind=int(paint.a+.5);
        vec3 toEye=cameraPosition-point;
        float dist=length(toEye);
        vec3 V=toEye/dist;
        #if !defined(TRANSLUCENT) && !defined(STATIC_CITY)
        if(kind==12){gl_FragColor=vec4(environment(-V),1.);return;}
        #endif
        #ifdef TRANSLUCENT
        if(kind==83 && dot(norm,V)<=0.)discard;
        #endif
        if(mirrored && (point.y<.018 || kind==1 || kind==10)) discard;
        vec3 N=norm*inversesqrt(max(dot(norm,norm),1.e-12));
        if(dot(N,V)<0.) N=-N;
        vec3 R=reflect(-V,N);
        float facing=clamp(dot(V,N),0.,1.), fres=pow(1.-facing,3.);
        float alpha=stability;
        #ifndef TRANSLUCENT
        vec4 sprig=vec4(1.);
        if(kind==13 || kind==36 || kind==53) {
            sprig=kind==53?texture2D(branches,st):kind==13?texture2D(leaves,st):texture2D(crops,st);
            float threshold=kind==53?.72:kind==36?.59:.44;
            if(sprig.a<mix(threshold,kind==53?.163:.23,smoothstep(3.,24.,dist)))discard;
            sprig.rgb/=max(sprig.a,.42);
        }
        #endif
        vec3 albedo=paint.rgb;
        vec3 key=vec3(1.,.804,.575);
        float blur=reflectionLevel(kind);
        vec3 skyColor=vec3(0.);
        if(blur>0.)skyColor=reflectedSky(R,blur);
        float spec=pow(clamp(dot(R,sun),0.,1.),37.)*smoothstep(.0,.26,dot(N,sun));
        #ifdef TRANSLUCENT
        // 玻璃只取高光与反射，跳过不参与透射的漫反射、体积照明和路灯。
        if(night<1. && spec>.0001)spec*=sunshine(N,dist)*(1.-night);
        else spec=0.;
        vec3 color;
        #else
        bool foliage=kind==6||kind==13||kind==36||kind==53||kind==81;
        float visibility=0.;
        if(night<1. && (foliage||dot(N,sun)>0.))visibility=sunshine(N,dist)*(1.-night);
        float lit=max(dot(N,sun),0.)*visibility;
        float hemi=.5+.5*N.y;
        // 合并直射与漫射的照度后再转换为贴图所在的亮度范围，保留斜面的体积变化。
        vec3 ambient=mix(vec3(.402,.369,.338),vec3(.575,.652,.739),hemi);
        vec3 day=sqrt(ambient*ambient + vec3(.988,.808,.511)*lit);
        vec3 electric=mix(vec3(.167,.175,.251),vec3(.294,.37,.559),hemi);
        vec3 lamps=vec3(0.);
        if(night>0.)lamps=nightLights(point,N);
        electric+=lamps*.76;
        vec3 light=mix(day,electric,night);
        if(point.y> -3. && point.y<3.6 && point.x<2. && point.x> -17.)
            light+=railLights(point,N)*mix(.104,.884,night);
        // 天光遮挡在世界空间连续采样，镜头移动或转向时，桌下、凳脚和花池边不跳变。
        float shelter=0.;
        vec3 bounce=vec3(0.);
        vec3 probe=point+N*.159;
        vec3 uvw=(vec3(probe.x,-probe.z,probe.y)-vec3(${start}))/vec3(${extent});
        if(all(lessThan(abs(uvw-.5),vec3(.5)))){
            vec4 volume=texture(irradiance,uvw);
            float shade=volume.r;
            shelter=shade*(1.-smoothstep(.82,.99,uvw.z))*smoothstep(.01,.1,uvw.z);
            light-=shelter*(mix(vec3(.284,.379,.46),electric*.54,night)*(.693+.307*hemi));
            // 局部辐照度来自实际灯具。暗面保留由路面、树冠反弹的暖色和绿色。
            // 站台的灯带在上方。入射掠过竖直的车漆时只留间接光，不把门楣照成灯箱。
            vec2 source=point.x<-.92?vec2(-4.05,5.28):vec2(2.21,4.96);
            vec2 aim=source-point.xy;
            float incidence=max(0.,dot(N.xy,aim)*inversesqrt(.36+dot(aim,aim)));
            float concourse=1.-smoothstep(7.7,10.6,abs(point.z+5.));
            float receive=mix(.728+.272*hemi,.391+.637*incidence,concourse);
            bounce=volume.gba*mix(.196,.841,night)*receive;
            float pavement=beam(.738*point.y)*(1.-hemi);
            vec3 reflected=vec3(.124,.107,.075)*pavement+vec3(.033,.069,.038)*shelter;
            light=max(light,vec3(.064))+bounce*(1.-.171*night*min(light,vec3(1.)))+reflected*(1.-night);
        }
        vec3 neon=screenLight(point,N)*mix(.359,1.434,night);
        light+=neon;
        vec2 plane=abs(N.y)>.65?local.xz:vec2(abs(N.x)>abs(N.z)?local.z:local.x,local.y);
        vec3 color=albedo*light;
        spec*=visibility;
        #endif
        #ifdef TRANSLUCENT
        // 透明通道只绘制玻璃、喷雾和接触阴影，避免重新编译其余不透明材质。
        if(kind==83){
            vec3 neon=screenLight(point,N)*mix(.359,1.434,night);
            // 建筑窗面只保留边封、镀层与掠角反射，后面的楼板、百叶和灯具独立遮挡。
            vec2 pane=st.yx;
            vec2 edge=min(pane,1.-pane)*vec2(1.35,2.79);
            float gasket=1.-smoothstep(.016,.038,min(edge.x,edge.y));
            float cavity=1.-smoothstep(.021,.183,min(edge.x,edge.y));
            vec2 pressure=(pane-.5)*(.014+.016*cavity);
            vec3 hinge=vec3(-N.z,0.,N.x);
            vec3 ray=normalize(R+pressure.x*hinge+vec3(0.,pressure.y,0.));
            vec3 nearby=districtReflection(ray);
            vec3 coating=albedo*mix(vec3(.073,.129,.181),vec3(.032,.061,.114),night);
            color=coating+nearby*mix(vec3(.679,.737,.748),vec3(.614,.721,.804),night);
            color+=key*spec*.08+.177*neon;
            color=mix(color*(1.-.41*cavity),vec3(.062,.084,.091),gasket);
            alpha=mix(.362+.383*fres+.091*cavity-.132*night,.927,gasket);
        }else if(kind==32){
            float seal=1.-smoothstep(.009,.036,min(local.y-1.14,2.28-local.y));
            vec3 env=stationReflection(R,1.12,skyColor*.68);
            color=env*vec3(.66,.71,.73)+vec3(.024,.047,.061)+key*spec*.069;
            color+=vec3(.21,.168,.116)*smoothstep(2.145,2.251,local.y);
            color*=1.-.82*seal;
            alpha=mix(.143-.028*night+.247*fres,.943,seal);
        }else if(kind==45){
            // 夹层风挡有透光率，反射只留一层宽而弱的天光。
            vec3 sky=stationReflection(R,1.74,skyColor*.71);
            color=vec3(.037,.059,.082)+sky*vec3(.314,.356,.38)+key*spec*.046;
            color+=vec3(.027,.039,.045)*smoothstep(.12,.82,N.y);
            alpha=.583+.217*fres;
        }else if(kind==46){
            float edge=smoothstep(.417,.499,abs(local.y-1.675));
            vec3 env=stationReflection(R,1.42,skyColor*.64);
            color=env*vec3(.55,.61,.67)+vec3(.03,.054,.068)+key*spec*.061;
            color*=1.-.59*edge;
            alpha=mix(.193+.234*fres-.056*night,.75,edge);
        }else if(kind==47){
            // 护栏使用低铁玻璃。隔着站台看列车时，两道玻璃不叠加锐利的建筑倒影。
            vec2 edge=min(st,1.-st);
            float rim=1.-smoothstep(.002,.01,min(edge.x,edge.y));
            color=skyColor*.41+vec3(.053,.107,.119)+key*spec*.098;
            color+=rim*vec3(.057,.212,.167);
            alpha=.079+.175*fres+.44*rim;
        }else if(kind==77){
            // 低反射冷柜门。门框附近有凝露，中间仍能看见后排瓶子。
            vec2 edge=min(st,1.-st)*vec2(.61,2.23);
            float cold=1.-smoothstep(.006,.064,min(edge.x,edge.y));
            float fogging=cold*(.365+.635*noise(point.zy*59.));
            float stripe=beam(22.*(R.z-.47*R.y+.335));
            color=skyColor*.529+vec3(.09,.194,.225)+vec3(.346,.447,.436)*(fogging+stripe);
            alpha=.058+.171*fres+.214*fogging+.083*stripe;
        }else if(kind==38){
            alpha=.48;
            color=vec3(.73,.978,1.);
        }else if(kind==97){
            // 树冠下露出的土和树皮碎屑在草里逐渐散开，树干紧贴地面的地方最暗。
            float cover=noise(point.xz*4.72);
            float chips=noise(point.xz*12.2);
            float r=length(st*2.-1.)+.27*(cover-.5)+.12*(chips-.5);
            color=vec3(.152,.103,.058)*(.56+.72*chips)*mix(1.,.33,night);
            alpha=.75*(1.-smoothstep(.13,.83,r))+.21*(1.-smoothstep(.08,.33,r));
        }else if(kind==70){
            vec2 r=abs(2.*st-1.);
            vec2 d=r*r;
            float corner=pow(dot(d*d,d),1./6.);
            color=vec3(.047,.051,.066);
            alpha=.514*(1.-smoothstep(.569,.994,corner));
        }else if(kind==10){
            color=vec3(.022,.025,.033);
            float radius=length(st-.5);
            float contact=1.-smoothstep(.087,.279,radius);
            float penumbra=1.-smoothstep(.067,.5,radius);
            alpha=albedo.r>.5?.509*contact+.397*penumbra:.684*penumbra;
        }else{
            color=mix(albedo*.59,skyColor,.461)+vec3(.042,.063,.079)+key*spec*.139;
            alpha=.076+.223*fres+.074*sq(luma(skyColor));
        }
        #else
        if(kind>=84 && kind<=86){
            // 局部进深决定漫射衰减，功率与色温按房间分组，关灯的房间仍接收天空散射。
            float incoming=st.x;
            float power=abs(st.y);
            vec3 fixture=st.y>0.?vec3(1.,.724,.452):vec3(.574,.811,1.);
            float angle=.69+.29*hemi+.092*facing;
            float soft=.43+.419*lit+.056*noise(plane*59.);
            vec3 fill=vec3(.763,.871,.945)*incoming*soft+.072*vec3(1.,.843,.68);
            fill+=fixture*(.071+.165*power)*(.31+incoming);
            vec3 nightFill=vec3(.069,.096,.139)+fixture*(.306+.423*incoming)*power;
            color=albedo*mix(fill,nightFill,night)*angle+neon*.21;
            if(kind==85){
                color=albedo*mix(vec3(.726)+fixture*(.57*power),vec3(.144,.18,.227)+fixture*(1.86*power),night);
            }else if(kind==84 && N.y<-.86) {
                vec2 seams=grid(plane*vec2(1.46,.761),vec2(.006,.009));
                float linear=grid(plane*vec2(6.4,.52),vec2(.046,.018)).x;
                color*=.967-.329*max(seams.x,seams.y)-.112*linear;
            }else if(kind==86){
                float slat=grid(vec2(point.y*17.6,0.),vec2(.097,.01)).x;
                color*=.893-.336*slat+.103*sin(point.y*32.);
            }
        }else if(kind==87){
            float rib=grid(vec2(st.x*7.,st.y),vec2(.077,.06)).x;
            float level=.802+.228*st.y-.124*rib+.094*noise(plane*34.);
            color=albedo*light*level+vec3(.039,.052,.063)+key*.042*spec;
        }else if(kind==17 || kind==16 || kind==18 || kind==22 || kind==40 || kind==93 || kind==96){
            // 圆扶手上的拉丝沿轴线延伸，绕管截面一周连续。套筒与管身共用同一层环境反射。
            vec2 brushed=kind==96?vec2((local.x+local.z)*.69,st.x*3.):plane*.54;
            vec3 map=kind==17?tile(panels,st,vec2(0,0)):kind==16?
                tile(panels,st*vec2(1.81,1.39),vec2(1,1)):tile(panels,brushed,vec2(1,0));
            vec3 env=skyColor;
            #ifndef STATIC_CITY
            env=stationReflection(R,kind==18?3.7:4.6,env);
            #endif
            float m=luma(map);
            color*=kind==17?map*1.39:kind==16?(.373+.84*map):(.72+.5*map);
            float gloss=(kind==96?.278:kind==17?.031:kind==18?.128:.067)*(.566+.681*m);
            color=mix(color,env*(.718+.234*hemi),gloss+.148*fres)+key*spec*(.054+.119*m);
            color+=env*env*(.021+night*.061);
        }else if(kind==5 || kind==21 || kind==24){
            float flash=smoothstep(.71,.97,cos(time*5.74+local.z*1.72));
            float strength=kind==5?1.21:kind==24?.64+.5*night:.36+1.54*flash;
            color=albedo*strength+albedo*albedo*.14;
        }else if(kind==7){
            color=texture2D(boards,st,-.47).rgb*(.96+.14*night);
        }else if(kind==4){
            vec2 lines=grid(st*vec2(5.,8.),vec2(.016));
            color=color*.62+skyColor*(.088+.127*fres)+vec3(.22,.23,.21)*max(lines.x,lines.y)*(.91-night*.64);
        }else if(kind==39){
            bool atStation=point.y> -2.;
            vec3 clear=mix(albedo,vec3(.22,1.,.53),atStation?service.y:0.);
            vec3 caution=vec3(1.,.251,.052)*(.92+.37*cos(time*9.425));
            vec2 cell=grid(plane*117.,vec2(.104));
            float diffuser=1.-.187*max(cell.x,cell.y);
            color=mix(clear*1.026,caution,atStation?service.z:0.)*diffuser*(.839+.17*facing)+light*.063;
        }else if(kind==8 || kind==14){
            vec3 reflection=cityReflection(R,skyColor);
            vec3 interior=vec3(.027,.065,.083)+electric*.084;
            color=mix(interior,reflection,.294+.241*fres);
            color+=vec3(.038,.062,.079)*smoothstep(.07,.7,R.y)+key*spec*.119;
            color+=vec3(.11,.072,.083)*lamps*night;
            if(kind==8){
                vec2 frame=grid(plane*vec2(.543,.333),vec2(.014,.038));
                color*=1.-.57*max(frame.x,frame.y);
                color+=vec3(.45,.242,.092)*step(.86,fract(st.y))*(.48+.51*night);
            }
        }else if(kind==81){
            // 叶背和向光面分开着色，主脉到边缘的侧脉随弧面转折。背光时叶肉透出暖光。
            float span=abs(st.x-.5);
            float macro=1.-smoothstep(.082,.453,length(fwidth(st)));
            float midrib=1.-smoothstep(.008,.034-.016*st.y,span);
            float axis=st.y-.406*span+.16*span*span;
            float vein=grid(vec2(axis*8.+.19*noise(st*5.),0.),vec2(.074)).x;
            float tissue=noise(st*vec2(9.,15.))-.5;
            float veins=macro*(.156*midrib+.077*vein+.112*tissue);
            vec3 blade=albedo*(.836+.114*st.y+.192*span+veins);
            float back=max(0.,-dot(N,sun));
            float forward=pow(max(dot(-V,sun),0.),4.);
            float scatter=noise(point.xz*2.2+point.y*1.614);
            float crown=smoothstep(2.15,5.12,point.y);
            vec3 sunny=vec3(.463,.562,.531)*(.762+.287*hemi+.245*crown);
            sunny+=vec3(.323,.271,.083)*scatter*(.37+.679*crown+.254*back);
            sunny+=vec3(.846,.716,.332)*visibility*(.381+.843*max(0.,dot(N,sun)));
            sunny+=vec3(1.07,.98,.45)*visibility*(.563*back+.273*forward);
            vec3 leafLight=mix(sunny,electric*.855,night)+bounce+.611*neon;
            color=blade*leafLight*(1.-.298*shelter);
            color+=vec3(.164,.182,.076)*veins+.126*spec+.041*fres*vec3(.539,.621,.34);
        }else if(kind==82){
            color=albedo*light*(.86+.149*hemi)+.031*spec;
        }else if(kind==6 || kind==13 || kind==36){
            vec3 trans=vec3(1.,.857,.265)*pow(max(dot(-V,sun),0.),3.)*visibility;
            vec3 base=albedo;
            if(kind==13) {
                float value=luma(sprig.rgb);
                base=st.x>.75?sprig.rgb:mix(albedo*(.185+value*1.28),sprig.rgb,.29);
            }
            if(kind==36) base=sprig.rgb*albedo;
            if(kind==6){
                float width=abs(st.x-.5);
                float detail=1.-smoothstep(.055,.417,length(fwidth(st)));
                float rib=1.-smoothstep(.009,.049-.021*st.y,width);
                float axis=st.y-.28*width+.101*width*width;
                float ray=grid(vec2(axis*9.+.22*noise(st*6.),0.),vec2(.061)).x;
                base*=.607+.289*st.y+.196*width+.081*noise(st*22.)*detail;
                base+=vec3(.125,.157,.071)*detail*(rib+.447*ray);
                base*=1.+.278*max(0.,-dot(sun,N))*visibility;
            }
            float root=kind==36?.46+.59*smoothstep(.0,.87,fract(st.y*4.)):kind==13?(.58+.52*fract(st.y*4.)):.63+.41*st.y;
            vec3 leavesDay=vec3(.329,.473,.49)+visibility*mix(vec3(.47,.426,.18),vec3(1.12,.856,.39),hemi);
            color=base*(mix(leavesDay,electric*.86,night)+trans*.42+bounce)*root;
            float farm=smoothstep(59.,63.,-point.z)*(1.-smoothstep(80.,84.,-point.z))*(1.-smoothstep(5.,7.,abs(point.x-5.)));
            color+=base*vec3(.41,.391,.302)*farm*(.63+.085*night)*root;
            color*=1.-.53*shelter;
            color+=.046*spec;
        }else if(kind==9 || kind==44 || kind==56){
            vec3 asphalt=point.y < -20.?vec3(.22,.263,.294):vec3(.224,.271,.302);
            color=asphalt*light*(.844+.28*noise(point.xz*1.39));
            if (point.y < -20.) {
                float x=abs(point.x-${roadCenter});
                float lane=grid((point.xz-vec2(${roadCenter},0.))/vec2(2.836,6.),vec2(.018)).x;
                float h=min(abs(point.z+${crossings[0]}),abs(point.z+${crossings[1]}));
                if(x<5.79) {
                    float solid=smoothstep(5.43,5.61,x)+1.-smoothstep(.09,.16,x);
                    color+=mix(vec3(.276,.284,.279)*lane*step(.52,fract(point.z/6.)),vec3(.39,.313,.161)*lane,solid);
                    // 轮迹和换乘口的过街标线。
                    float wheel=abs(fract(x/2.836)-.5);
                    color*=1.-.148*(1.-smoothstep(.019,.142,abs(wheel-.287)));
                    if(h<1.96)color+=vec3(.577,.596,.536)*light*(1.-smoothstep(.174,.291,abs(fract(x/.84)-.5)));
                } else {
                    vec2 slab=point.xz/vec2(1.211,2.124);
                    slab.x+=mod(floor(slab.y),2.)*.5;
                    vec2 joint=grid(slab,vec2(.013));
                    float grain=random2(floor(slab))*.109+.885;
                    color=vec3(.595,.615,.583)*light*(1.-.205*max(joint.x,joint.y))*grain;
                    float stripe=abs(x-${cycleOffset});
                    float grit=luma(tile(panels,point.xz*.317,vec2(0.,1.)));
                    color*=.73+.56*grit;
                    if(stripe<${cycleHalfWidth}){
                        // 横穿人行道时铺装连续，骑行道在斑马线两侧退后，露出减速线。
                        float chevron=abs(mod(point.z*sign(point.x)+stripe*.821,7.)-3.5);
                        float stop=1.-smoothstep(.062,.125,abs(h-2.48));
                        float marking=max(stop,1.-smoothstep(.067,.138,chevron))*step(stripe,.427);
                        float rim=smoothstep(.739,.791,stripe)*(1.-smoothstep(.847,.91,stripe));
                        float tire=1.-smoothstep(.036,.29,abs(stripe-.341));
                        vec3 track=vec3(.143,.386,.332)*(.693+.62*grit-.112*tire);
                        track=mix(track,vec3(.866,.837,.656),max(rim,marking)*(.51+.5*grit));
                        color=mix(color,track*light,smoothstep(1.93,2.26,h));
                    }else if(x>11.42){
                        vec2 inlay=grid(point.xz/vec2(5.82,9.18),vec2(.017,.021));
                        color*=1.-.247*max(inlay.x,inlay.y);
                    }
                }
            }else{
                // 顺弯道连续的磨痕、分道线和伸缩缝。底盘投影与路面共用世界坐标。
                float x=abs(point.x-3.344-2.066*sin((-point.z-109.)*.064));
                float tire=abs(abs(x-1.47)-.786);
                float fine=noise(point.xz*32.73);
                float curb=1.-smoothstep(.017,.084,abs(x-2.894));
                float lane=(1.-smoothstep(.032,.082,x))*step(.361,fract(-point.z/6.));
                float expansion=grid(point.xz/vec2(1.,12.),vec2(.02,.004)).y;
                color*=.922+.155*fine-.164*(1.-smoothstep(.041,.359,tire))-.343*expansion;
                color+=light*(lane*.592+curb*.461)*(.693+.341*fine);
                color*=1.-smoothstep(2.561,3.1,x)*.343;
            }
            if(kind==56){
                vec2 p=abs(st-.5);
                float d=pow(pow(p.x,4.)+pow(p.y,4.),.25);
                color*=.28+.72*smoothstep(.256,.496,d);
            }
            if (kind==44){
                float halo=1.-smoothstep(.26,.52,abs(st.x-.5));
                color+=albedo*sq(1.-st.y)*halo*(.084+.476*night);
            }
        }else if(kind==28 || kind==49){
            // 台面和座条沿长度取纹，立面沿高度取纹。年轮随木纤维缓慢偏转，细纹在远处淡出。
            vec2 p=kind==49?vec2(local.x+local.y,local.z):vec2(local.z+.33*local.x,local.y+.73*local.x);
            float warp=noise(p*vec2(5.2,1.73))*.031+noise(p*vec2(12.4,3.24))*.008;
            p.x+=warp;
            float fine=1.-smoothstep(.002,.014,fwidth(p.x));
            float fibers=(noise(p*vec2(217.,11.3))-.5)*fine;
            float ring=noise(p*vec2(47.,3.39));
            vec3 boards=tile(wood,p*vec2(.947,.467),vec2(1.,0.));
            color*=.594+.148*ring+.108*fibers+boards*.745;
            color+=key*(.114*spec+.073*fres)*(.69+.61*ring);
        }else if(kind==98){
            // 檐底从窗边压暗到外缘，窄木条接缝朝外放射。灯槽随外沿转弯。
            float span=st.y;
            vec2 seam=grid(st.xx*vec2(6.,1.),vec2(.028,.009));
            float grain=luma(tile(wood,vec2(st.x*1.21,span*.92),vec2(1.,0.)));
            float strip=random2(vec2(floor(st.x*6.),floor(point.y+.5)));
            float rim=abs(span-.883);
            float slot=1.-smoothstep(.018,.018+max(.011,fwidth(span)),rim);
            color*=(.71+.51*grain+.138*strip)*(.47+.53*smoothstep(.012,.71,span));
            color*=1.-.36*seam.x-.26*seam.y-.33*slot;
            float bulb=1.-smoothstep(.102,.135,abs(fract(st.x*.5)-.48));
            color+=vec3(1.,.778,.49)*(.024+.169*night)*exp(-rim*10.);
            color+=vec3(1.,.873,.653)*slot*bulb*(.353+.81*night);
        }else if(kind==60){
            vec2 p=vec2(st.x,st.y);
            float tileTone=random2(vec2(floor(st.x*.25),.3));
            float cement=luma(tile(panels,p*vec2(.368,.426),vec2(0.,1.)));
            float runoff=noise(p*vec2(11.,.642))*.56+noise(p*vec2(42.,1.227))*.44;
            float marks=smoothstep(.1,.81,st.y)*smoothstep(.27,.82,runoff);
            float dark=1.-smoothstep(.0,.16,st.y);
            float weep=abs(mod(st.x+.327,2.)-1.);
            float drain=1.-smoothstep(.012,.047,length(vec2(weep,st.y-.738)));
            color*=(.67+.652*cement+.051*tileTone)*(1.-.238*dark-.196*marks-.503*drain);
            color*=1.-.213*grid(p*vec2(.5,1.),vec2(.0045)).x;
        }else if(kind==94){
            // 预制石材的伸缩缝、模板孔和从压顶渗下的细水痕。
            vec2 p=vec2(st.x,point.y);
            float course=floor((point.y-st.y)*3.);
            float u=st.x*.539+fract(course*.731);
            float joint=grid(vec2(u,st.y),vec2(.0042,.006)).x;
            float mineral=luma(tile(panels,p*.376,vec2(0.,1.)));
            float runoff=.621*noise(p*vec2(27.6,1.19))+.379*noise(p*vec2(8.41,1.27));
            float deposit=smoothstep(.181,.548,st.y)*smoothstep(.493,.896,runoff);
            vec2 stud=vec2((fract(u)-.093)*1.856,st.y-.164);
            float recess=1.-smoothstep(.009,.024,length(stud));
            float slab=random2(vec2(floor(u),course));
            color*=(.674+.623*mineral+.051*slab+.058*noise(p*128.))*(1.-.287*joint-.4*recess-.133*deposit);
            color+=key*(.031*fres+.051*spec);
        }else if(kind==50){
            vec2 stoneUV=abs(N.y)>.68?local.xz:vec2(st.x,local.y);
            float limestone=luma(tile(panels,stoneUV*.726,vec2(0.,1.)));
            float grit=luma(tile(panels,stoneUV.yx*2.78,vec2(0.,1.)));
            float drip=noise(stoneUV*vec2(47.,3.71));
            float stain=1.-smoothstep(.066,.279+.065*drip,local.y);
            float pores=noise(stoneUV*154.);
            color*=(.633+.542*limestone+.163*grit+.111*pores)*(1.-stain*.32);
            color*=1.-.127*smoothstep(.428,.52,local.y)*(1.-smoothstep(.52,.576,local.y));
            color+=key*(.039*spec+.026*fres);
        }else if(kind==59){
            float leather=noise(plane*192.)-.5;
            color*=.972+.236*leather;
            color+=key*(.093*spec+.072*fres);
        #ifdef STATIC_CITY
        }else if(kind==1) {
            color=paving(color,light,fres,lit,dist);
        }else if(kind==3 || (kind>=25 && kind<=27)){
            color=facade(kind,N,V,R,fres,lit,dist)+neon*(.214+.176*fres);
        }else if(kind==52) {
            vec2 grain=st*vec2(1.,.635);
            vec2 uv=vec2(.008,.005)+fract(grain)*vec2(.483,.99);
            vec3 bark=textureGrad(wood,uv,dFdx(grain)*vec2(.483,.99),dFdy(grain)*vec2(.483,.99)).rgb;
            float ridge=noise(grain*vec2(83.,7.)+.63*noise(grain*14.));
            // 从树皮高度场在屏幕上的差分恢复局部法线。斜光下裂纹一侧受光，另一侧保留遮蔽。
            vec3 u=dFdx(point),v=dFdy(point);
            vec3 across=cross(v,N),along=cross(N,u);
            float area=dot(u,across);
            float detail=1.-smoothstep(.013,.072,length(fwidth(grain)));
            float h=.0047*(luma(bark)+.411*ridge);
            vec3 gradient=(across*dFdx(h)+along*dFdy(h))*sign(area)/max(.000006,abs(area));
            vec3 rough=normalize(N-gradient*detail);
            float relief=dot(rough-N,sun)*(.271+.43*visibility)+.214*(rough.y-N.y);
            float cavity=1.-smoothstep(.097,.431,luma(bark)*.768+.232*ridge);
            vec3 fiber=mix(bark,vec3(luma(bark)),.21);
            color=albedo*fiber*(light+.118)*(.946+.434*ridge)*(1.-.257*cavity);
            color*=1.+clamp(relief,-.439,.46);
            float moss=noise(grain*vec2(13.,21.))+.413*noise(grain*42.);
            color=mix(color,light*vec3(.343,.399,.18),.448*smoothstep(1.,1.247,moss)*(1.-smoothstep(.69,2.144,point.y)));
        }else if(kind==53){
            float back=clamp(-dot(N,sun),0.,1.);
            float scatter=pow(max(0.,dot(sun,-V)),3.);
            float shoot=.656+.373*fract(st.y*2.);
            float coverage=smoothstep(.68,.985,sprig.a);
            vec3 pigment=sprig.rgb*albedo*mix(vec3(.576,.773,.418),vec3(1.),coverage);
            // 细枝暗于新叶，浅色的叶背透过暖光。用叶脉明暗而非同一张面片的法线控制散射。
            float green=smoothstep(.019,.166,pigment.g-pigment.b);
            float canopy=1.-.41*smoothstep(11.,36.,dist);
            float thin=.597+.298*green+.154*back;
            float vein=1.-smoothstep(.0,.22,length(fwidth(st)));
            float surface=.937+.17*noise(st*362.)*vein;
            vec3 transmitted=vec3(1.071,1.016,.544)*(.717+.284*abs(dot(N,sun))+.47*scatter)*visibility*canopy;
            vec3 leafAmbient=mix(vec3(.414,.477,.493),vec3(.588,.639,.573),hemi);
            color=pigment*shoot*surface*(mix(leafAmbient+transmitted*thin,electric+.134,night)+bounce+neon);
            color*=1.-.381*shelter;
            color+=vec3(.051,.063,.034)*spec;
        }else if(kind==43){
            vec2 p=vec2(st.x,st.y*float(textureSize(boards,0).y)/832.)-vec2(.148,.445);
            float r=length(p);
            float phase=fract(.624*time);
            float pulse=beam((r-.027-.069*phase)*245.)*(1.-phase);
            float led=1.-smoothstep(.009,.016,r);
            color=texture2D(boards,st,-.47).rgb*(.968+.126*night);
            color+=vec3(.18,1.,.746)*(pulse+led);
        }else if(kind==37){
            vec2 water=vec2(plane.x*4.1,plane.y*3.8);
            float wave=noise(water+vec2(.03,time*.62))-.5;
            wave+=.38*(noise(water*4.21-vec2(0.,time*.47))-.5);
            vec3 ripple=normalize(R+vec3(.12*wave,.15*wave,.066*wave));
            color=albedo*light*.68+reflectedSky(ripple,4.2)*(.136+.169*fres)+(.051+wave*.174)*vec3(.32,.84,.84);
        }else if(kind==41){
            float arc=atan(point.z-taxi.z,point.x-taxi.x);
            float pulse=smoothstep(.24,1.,cos(arc*4.-time*5.38));
            color=albedo*(.62+.79*pulse*(1.-smoothstep(3.,12.,taxi.y)));
        }else if(kind==42){
            vec2 q=point.xz-taxi.xz;
            float height=taxi.y-point.y;
            vec2 projected=q+sun.xz*(height-.35);
            float shade=1.-smoothstep(.2,1.32+height*.14,length(projected/vec2(2.767,1.087)));
            float contact=beam(dot(q,q)*.27);
            color*=.684+.524*luma(tile(panels,point.xz*.44,vec2(0,1)));
            color*=1.-(.51*shade*(1.-night)+.42*contact)*(1.-smoothstep(1.,5.,height));
            color+=vec3(.073,.341,.597)*contact*beam(height-1.)*night;
        }else if(kind==95){
            // 树池里的草皮受水分、树荫和边缘磨损影响，同一片草地内也有深浅变化。
            float moisture=noise(point.xz*.836);
            float blades=noise(point.xz*6.31);
            vec2 edge=abs(st-.5);
            float border=smoothstep(.39,.506,max(edge.x,edge.y));
            color*=.52+.59*moisture+.454*blades-.231*border;
            color+=light*vec3(.103,.052,.014)*smoothstep(.55,.81,moisture);
        }else if(kind==51){
            vec3 mulch=tile(wood,local.xz*1.24,vec2(1.,1.));
            float humus=noise(local.xz*12.14);
            color*=mulch*(1.42+humus*.92)+.397*noise(plane*117.);
        }else if(kind==66){
            color=texture2D(boards,st,-.47).rgb*(.319+.704*light);
        }else if(kind==67||kind==68){
            // 果皮细小的色斑与面包烘烤的褐色落在表面，背光边缘保留透光感。
            float spots=noise(plane*139.);
            float flecks=noise(plane*477.);
            float upward=max(0.,N.y);
            float grain=.79+.236*spots+.212*flecks;
            float rim=pow(facing,.38);
            if(kind==67){
                vec3 crust=mix(vec3(1.16,1.09,.89),vec3(.847,.674,.573),smoothstep(.03,.946,upward));
                color*=grain*crust*(.763+.228*rim);
                color+=light*.069*upward*spots;
            }else{
                float bloom=.88+.12*rim+.104*upward;
                color=color*grain*bloom+vec3(.066,.039,.014)*light*(1.-rim);
                color+=light*(.023+.1*spec)*smoothstep(.26,.96,upward)*flecks;
            }
        }else if(kind==65){
            vec2 groove=grid(vec2(st.x*2.,st.y*23.)+.5,vec2(.337,.217));
            vec2 bevel=grid(vec2(st.x*2.,st.y*23.)+vec2(.46,.743),vec2(.346,.049));
            float side=abs(st.x-.5);
            float border=smoothstep(.434,.494,side);
            float seam=grid(st,vec2(.015,.005)).y;
            float worn=luma(tile(panels,point.xz*1.18,vec2(1.,0.)));
            color*=.695+.55*worn-.707*groove.x*groove.y-.446*seam;
            color+=light*(.26*bevel.x*bevel.y+.167*border);
        }else if(kind==58){
            // 站台边缘用圆点提示停步，通道用长条指向前方。凸起的圆肩一侧受光，背面压出短影。
            bool warning=point.x< -2.;
            vec2 pitch=warning?vec2(st.x*4.,point.z*18.):vec2(st.x*3.,point.z*2.);
            vec2 cell=fract(pitch)-.5;
            vec2 d=cell;
            if(!warning)d.y=sign(d.y)*max(0.,abs(d.y)-.391)*9.;
            float radius=length(d);
            float aa=clamp(.59*length(fwidth(pitch)),.013,.39);
            float fade=1.-smoothstep(.15,.37,aa);
            float raised=1.-smoothstep(.245-aa,.245+aa,radius);
            float rim=raised*smoothstep(.123-aa,.21+aa,radius);
            float shadow=1.-smoothstep(.26-aa,.31+aa,length(d+vec2(.069,-.062)));
            float worn=luma(tile(panels,local.xz*.97,vec2(1.,0.)));
            float joint=grid(vec2(st.x,point.z*2.),vec2(.022,.009)).y;
            float flank=dot(d,vec2(-.91,.414));
            color*=.62+.59*worn-.33*joint+fade*(.135*raised-.272*shadow*(1.-raised));
            color+=light*(fade*rim*(1.72*flank+.114)+(.023+.058*raised*fade)*fres);
            color*=1.-.43*smoothstep(.421,.487,abs(st.x-.5));
        #else
        }else if(kind==11){
            color=albedo*(.71+.18*sin(17.*st.y))+.09;
        }else if(kind==15){
            vec2 stitching=grid(plane*vec2(11.,26.),vec2(.053));
            color*=.77+.18*noise(plane*67.)+.146*max(stitching.x,stitching.y);
        }else if(kind==69){
            // 顺着壳体展开漆面，明暗来自大面积的弧面反射；下缘保留淡淡的轨尘和排水痕。
            vec2 body=vec2(local.z,min(st.x,1.-st.x)*38.);
            vec3 finish=tile(panels,body*vec2(.283,.073),vec2(1.,1.));
            if(point.y< -2. && albedo.g<.8){
                vec3 band=point.z> -80.?vec3(.16,.795,.771):point.z< -140.?vec3(.617,.529,.888):albedo;
                color=band*light;
            }
            float dust=1.-smoothstep(3.,5.05,body.y);
            float wash=noise(body*vec2(23.1,1.62));
            float bevel=1.-smoothstep(.0,.105,abs(body.y-5.93));
            float brushed=1.+.086*(luma(finish)-.5)+.013*(wash-.5);
            vec3 env=stationReflection(R,3.63+.88*dust,skyColor);
            color*=brushed*(1.-dust*(.257+.116*wash))*(1.-.166*bevel);
            color=mix(color,env*vec3(.864,.907,.932),.079+.155*fres);
            color+=key*.094*spec+vec3(.036,.042,.044)*fres;
        }else if(kind==23){
            vec3 detail=tile(panels,plane*vec2(.25,.318),vec2(1.,1.));
            float grime=noise(plane*vec2(18.1,2.82));
            float edge=1.-smoothstep(.216,.931,local.y);
            float pearl=.898+.116*luma(detail)+.027*grime;
            float satin=pow(max(dot(R,sun),0.),18.)*visibility;
            color*=pearl*(1.-.197*edge*(.66+grime*.46));
            color+=key*(.074*satin+.051*spec)+vec3(.037,.049,.053)*fres;
        }else if(kind==29){
            // 传感器玻璃下的同心镜片和分段对焦环。外圈保留环境高光。
            vec2 p=2.*st-1.;
            float r=length(p);
            float aa=max(.022,fwidth(r)*.69);
            vec2 lensUV=p-.112*V.xy;
            float a=atan(lensUV.y,lensUV.x);
            float iris=length(lensUV)*(1.-.039*cos(8.*a));
            float stop=.273+.032*sin(.92*time+point.z);
            float blades=smoothstep(stop,stop+aa,iris)*(1.-smoothstep(.497,.549,iris));
            float coil=.135*exp(-57.*sq(iris-.422))+.083*exp(-471.*sq(iris-.594));
            float ring=1.-smoothstep(.018,.018+aa,abs(r-.726));
            color=vec3(.014,.034,.061)+.092*cityReflection(R,skyColor)+albedo*(coil+.77*ring);
            color+=vec3(.04,.078,.103)*blades*(.64+.37*cos(8.*a+9.*iris));
            vec2 top=p-vec2(-.199,.31)+.288*V.xy;
            color+=vec3(.74,.91,.99)*(.912*exp(-234.*dot(top,top))+.347*exp(-356.*dot(top+.138,top+.138)));
            color+=vec3(.195,.174,.391)*exp(-155.*sq(r-.557))*smoothstep(.12,.52,p.x-p.y);
            color=mix(color,vec3(.075,.096,.123)+spec*.45,smoothstep(.87-aa,.87+aa,r));
        }else if(kind==30){
            float slot=floor(st.x*8.);
            float pulse=smoothstep(-.3,.96,cos(3.1*time-slot*.67+point.z*.81));
            float stripe=1.-smoothstep(.35,.46,abs(fract(8.*st.x)-.5));
            color=vec3(.019,.038,.046)+albedo*stripe*(.26+1.09*pulse);
        }else if(kind==34 || kind==35){
            float pool=max(0.,dot(N,vec3(.723,.562,.398)));
            vec3 cabinLight=vec3(.959,.895,.803)*(.271+.32*hemi+.517*pool);
            float wall=1.-.15*beam(9.*(local.x+1.21));
            float fabric=1.+.157*(noise(plane*89.)-.5)+.054*(noise(plane*vec2(18.,374.))-.5);
            color=albedo*mix(light,cabinLight,.931)*fabric*wall+vec3(.132,.115,.081)*fres;
            color*=.71+.29*smoothstep(.577,1.458,local.y);
        }else if(kind==48){
            float threshold=abs(local.z+2.34);
            float side=min(.92-threshold,1.43-abs(local.x));
            float contact=1.-.42*(1.-smoothstep(.0,.239,side));
            float seam=1.-smoothstep(.0,.006,abs(fract(local.x*2.69)-.5));
            vec3 detail=tile(panels,plane*.716,vec2(1.,0.));
            vec3 cabin=vec3(.967,.877,.746)*(.532+.41*hemi);
            color=albedo*mix(light,cabin,.841)*(.724+.483*detail);
            if(N.y>.6 && local.y<.3) color*=contact*(1.-seam*.24);
            else color*=.62+.38*smoothstep(.236,.676,local.y);
        }else if(kind==57){
            // 天窗反射天光，近乎竖直的侧窗主要反射街道和建筑。
            vec3 city=tile(walls,point.xz*.012+R.xy*.245,vec2(0.,1.));
            vec3 ref=mix(city*mix(vec3(.83),vec3(.25,.339,.56),night),skyColor,smoothstep(.04,.72,R.y));
            color=vec3(.034,.058,.084)+ref*(.218+.082*hemi+.182*fres)+key*spec*.133;
        }else if(kind==54 || kind==55){
            vec3 env=skyColor;
            vec3 buildings=tile(walls,R.xy*.43+point.xz*.008,vec2(1.,0.));
            vec3 reflected=mix(env,buildings*mix(vec3(.86),vec3(.24,.37,.67),night),.371);
            color=mix(color*(1.023+.143*hemi),reflected,kind==55?.271:.079+.164*fres);
            color+=key*spec*.171+.024*env*env;
        }else if(kind==61 || kind==64){
            // 哑光陶瓷涂层保留较宽的高光。护裙近地磨损，传感器底座下方接收较少天光。
            vec2 surface=vec2(local.x+local.z,.72*local.y)+local.xz*.446;
            float dust=luma(tile(panels, surface*2.31,vec2(1.,0.)));
            float grain=noise(surface*169.);
            float sheen=pow(clamp(dot(R,sun),0.,1.),14.)*visibility;
            float cove=kind==61 ? 1.-.32*smoothstep(.828,.995,local.y)*(1.-smoothstep(.075,.252,length(local.xz))) :
                .65+.35*smoothstep(-.149,.047,local.y);
            float wear=kind==61?(1.-smoothstep(.144,.371,local.y))*.236:0.;
            color=albedo*(.904+.191*dust+.042*(grain-.5))*light*cove;
            color+=skyColor*(.037+.096*fres)+key*(.149*sheen+.085*spec);
            color=mix(color,light*vec3(.31,.289,.25),wear*(.37+dust));
        }else if(kind==62){
            float grain=noise(plane*176.);
            float grooves=grid(vec2((st.x-.15915494*odometer/st.y)*29.+.13*sin(171.*local.x),0.),vec2(.103)).x;
            color=albedo*light*(.87+.41*grain-.372*grooves);
            color+=vec3(.075,.075,.071)*fres+key*(.053*spec);
            color*=.391+.609*smoothstep(.0,.067,local.y);
        }else if(kind==63){
            float yarn=noise(plane*169.);
            float fold=noise(plane*vec2(18.6,9.2));
            vec2 edge=grid(st*vec2(48.,36.),vec2(.077));
            color*=.693+.512*fold+.224*(yarn-.389);
            color+=light*(.031*fres+.047*max(edge.x,edge.y));
        #endif
        }else{
            vec3 metal=tile(panels,plane*.61,vec2(1.,0.));
            color*=.838+.32*metal;
            color+=key*(.082*spec)+mix(vec3(.062,.087,.099),vec3(.046,.058,.092),night)*fres;
        }
        #endif
        float fog=1.-exp(-max(0.,dist-5.)*mix(.00348,.00305,night));
        vec3 haze=mix(vec3(.661,.762,.836),vec3(.138,.14,.271),night);
        float glare=pow(max(dot(-V,normalize(vec3(-.637,.251,-.812))),0.),7.);
        haze+=mix(vec3(.227,.126,.037),vec3(.21,.048,.082),night)*glare;
        color=mix(color,haze,fog);
        color+=key*glare*smoothstep(11.,52.,dist)*.029*(1.-night);
        // 在写入八位颜色缓冲前柔和收束高光，压缩时维持原来的色相。
        float peak=max(color.r,max(color.g,color.b));
        float excess=max(0.,peak-.756);
        color*=1.-excess*excess/(max(.01,peak)*(.373+excess));
        gl_FragColor=vec4(color,alpha);
    }
`;
