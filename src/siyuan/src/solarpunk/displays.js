// 所有屏幕共用场景时钟，材质同时供街道和照明缩略图使用。画面原点在左上角。
export const displayShader = `
    varying vec2 st;
    varying vec4 paint;
    varying vec3 point;
    uniform float time,night;
    uniform sampler2D posters,dayAds,nightAds,campaigns,schedule;
    const float tau=6.2831853;

    float hash(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
    }
    float noise2(vec2 p){
        vec2 i=floor(p),uv=fract(p);uv=uv*uv*(3.-2.*uv);
        return mix(mix(hash(i),hash(i+vec2(1,0)),uv.x),mix(hash(i+vec2(0,1)),hash(i+1.),uv.x),uv.y);
    }
    float glow(float x){return 1./(1.+x*x);}
    float soft(float a, float b, float x){return 1.-smoothstep(a,b,x);}
    mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    float sparkle(vec2 v){
        return glow(length(v)*75.)+.58*glow(v.x*280.)*glow(v.y*19.)+.58*glow(v.y*280.)*glow(v.x*19.);
    }
    float dust(vec2 p,float t,float rate){
        vec2 q=p*rate+vec2(.42*cos(p.y*8.+t*.63),t);
        vec2 id=floor(q);
        vec2 v=fract(q)-.26-.48*vec2(hash(id),hash(id+3.));
        float l=hash(id+41.);
        return glow(length(v)*(19.+l*25.))*(.2+.79*l);
    }
    vec3 photo(int i,vec2 uv) {
        vec2 p=clamp(vec2(uv.x,1.-uv.y),.011,.989);
        if(i<3)return texture2D(posters,vec2((float(i)+p.x)/3.,p.y)).rgb;
        if(i<9)return texture2D(dayAds,(vec2(mod(float(i),3.),i<6?1.:0.)+p)/vec2(3.,2.)).rgb;
        return texture2D(nightAds,(vec2(mod(float(i),3.),2.-floor(float(i-9)/3.))+p)/3.).rgb;
    }
    vec3 printOver(vec3 base,int id,int layer,vec2 uv,float alpha){
        vec2 cell=vec2(mod(float(id),3.)+(id>=9?3.:0.),floor(float(id%9)/3.)*2.+float(layer));
        float inset=24./float(textureSize(campaigns,0).x);
        vec2 q=cell+mix(vec2(inset),vec2(1.-inset),clamp(uv,0.,1.));
        vec4 tile=texture2D(campaigns,vec2(q.x,6.-q.y)/6.,-.47);
        vec2 edge=min(uv,1.-uv);
        float opacity=alpha*smoothstep(-.001,.004,min(edge.x,edge.y));
        return base*(1.-tile.a*opacity)+tile.rgb*opacity;
    }
    // 街面小屏：对译的气泡和回声消除用的是不同时间尺度。
    vec3 audioLab(vec2 uv,float t,bool dark){
        vec2 p=uv*vec2(1.,2.);
        if(!dark) {
            float s=mod(t,8.6);
            float listen=smoothstep(.2,.76,s)*soft(7.59,8.17,s);
            float reply=smoothstep(2.11,2.58,s)*soft(7.13,7.66,s);
            vec3 c=photo(0,uv);
            vec2 q=p-vec2(.19,.661);
            float d=length(q);
            float luminous=glow(98.*(d-.117))+.45*glow(168.*(d-.183));
            c+=vec3(.093,.618,.999)*luminous*(.687+.313*cos(atan(q.y,q.x)*4.+t*4.));
            c+=vec3(.03,.668,.701)*glow((p.y-.67-.393*sin(2.21*s))*97.)*soft(.213,.6,d);
            vec3 type=printOver(c,0,0,uv-vec2(0.,uv.y<.4?.019*(1.-listen):0.),uv.y>.5?1.:listen);
            if(s>.74 && s<2.25) {
                float wave=step(.19,fract(uv.x*23.))*soft(.033,.042,abs(p.y-1.1)-.049*sin(37.*uv.x+t*12.));
                type=mix(type,vec3(1.,.392,.092),wave*smoothstep(.56,.6,p.x)*soft(.84,.895,p.x));
            }
            return printOver(type,0,1,uv+vec2(.046*(1.-reply),0.),reply);
        }
        float phase=.5+.5*cos(t*.776);
        vec3 c=photo(9,uv);
        float id=floor(uv.x*29.);
        float loud=smoothstep(.278,.91,phase);
        float envelope=.25+.63*sin(id*.66+2.6*t)*sin(7.41*id-t*.72);
        float y=abs(p.y-1.255-.013*loud*sin(37.*p.x-4.4*t));
        float bar=soft(.005,.017,y-envelope*.253*loud)*mix(1.,smoothstep(.12,.34,fract(uv.x*29.)),loud);
        c=mix(c,mix(vec3(.536,1.,1.),vec3(.974,.247,1.),p.x),bar*.81);
        c+=vec3(.21,.32,.643)*glow(59.*y);
        c=printOver(c,9,0,uv,1.);
        return printOver(c,9,1,uv-vec2(0.,.018*loud),1.-loud*.71);
    }

    // 舞台的两扇帷幕沿轨道拉开，露出点亮的舞台和演员；花店的花瓣则从玻璃上方飘下。
    vec3 foyer(vec2 uv,float t,bool dark){
        vec2 p=uv*vec2(1.,2.);
        if(!dark) {
            vec3 c=photo(2,uv);
            for(int j=0;j<6;j++){
                float a=float(j)*2.397;
                float life=fract(.127*t+float(j)*.1667);
                vec2 q=p-vec2(.54+.392*sin(3.36*life+a)+.048*sin(3.69*t+a),2.24*life-.12);
                q=turn(1.76*t+a)*q;
                q.x/=1.8+.81*sin(a);
                q.y*=1.3+.722*cos(a+3.15*t);
                float petal=soft(.016,.023,length(q)+.005*cos(atan(q.y,q.x)*3.));
                c=mix(c,mix(vec3(1.,.584,.643),vec3(.59,.076,.159),smoothstep(-.024,.017,q.y)),petal*.81);
            }
            c=printOver(c,2,0,uv,1.);
            float press=smoothstep(.025,.083,fract(t/9.51))*soft(.92,.985,fract(t/9.51));
            vec2 center=vec2(.695,.511);
            return printOver(c,2,1,(uv-center)/(.72+.28*press)+center,press);
        }
        float phase=fract(t/14.7);
        float open=smoothstep(.015,.188,phase)*soft(.863,.99,phase);
        float curtain=abs(uv.x-.5)-open*(.372+.14*sin(.78+3.26*uv.y))+.004;
        float fold=uv.x*75.+sign(uv.x-.5)*(uv.y*5.-16.*open);
        vec3 velvet=vec3(.48,.018,.06)*(.645+.365*sin(fold)+.198*sin(fold*2.2));
        velvet+=vec3(.992,.489,.104)*glow(276.*curtain);
        vec3 stage=photo(13,vec2(uv.x,.846*uv.y));
        float beam=abs(p.x-.111-p.y*(.285+.197*sin(t*.986)));
        stage+=vec3(1.,.749,.533)*.153*glow(5.8*beam);
        vec3 c=mix(stage,velvet,smoothstep(-.004,.004,curtain));
        c=printOver(c,11,0,uv,1.);
        return printOver(c,11,1,uv,1.);
    }

    vec3 orbital(vec2 uv,float t,bool dark){
        vec2 p=(uv-vec2(.51,.511))*vec2(1.,.883);
        vec2 starGrid=p*56.;
        vec2 tile=floor(starGrid);
        float life=hash(tile);
        vec2 center=.15+.7*vec2(hash(tile+13.),hash(tile+7.));
        float star=glow(43.*length(fract(starGrid)-center))*smoothstep(.749,.995,life);
        float cloud=noise2(vec2(1.97*p.x,9.*p.y)+vec2(.018*t,0.));
        vec3 base=dark?vec3(.052,.014,.036):vec3(.014,.034,.108);
        vec3 c=base+vec3(.417,.563,.891)*star*(.63+.314*cos(.843*t+life*144.));
        float nebula=glow(4.68*(p.y-.44*p.x+.132*cloud))*(.44+.56*cloud);
        float radius=length(p), theta=atan(p.y,p.x);
        if(!dark){
            c+=vec3(.237,.143,.32)*nebula+vec3(.064,.244,.456)*glow(6.*radius);
            for(int k=0;k<2;k++){
                float f=float(k);
                float sweep=mod(t*(.239+.07*f)+f*.844,2.18)-.413;
                vec2 q=turn(-.284)*p-vec2(sweep-.574,.223-f*.426);
                float trail=glow(380.*q.y)*smoothstep(-.214,0.,q.x)*soft(-.002,.005,q.x);
                c+=vec3(.69,.896,1.)*(sparkle(q)+.56*trail);
            }
            c=printOver(c,3,0,uv,1.);
            // 与星空分离的检票灯箱，金箔亮面缓缓扫过字版。
            c=printOver(c,3,1,uv,1.);
            c+=vec3(.29,.204,.093)*glow(9.*(p.x+p.y*.36-.96*sin(.586*t)))*step(.852,uv.y);
        }else{
            float solar=.197+.014*sin(21.*theta+1.17*t)+.029*cos(12.*theta-t*.937);
            c+=vec3(.9,.159,.036)*glow(13.*(radius-.124))*nebula;
            c+=vec3(.534,.11,.026)*glow(32.*(radius-solar));
            c+=vec3(.967,.326,.106)*dust(p,t*.25,17.)*.427;
            c=printOver(c,12,0,uv,1.);
            c=printOver(c,12,1,uv,1.);
        }
        return c;
    }

    vec3 tidepool(vec2 uv,float t){
        vec2 p=uv*vec2(1.,.729);
        float shaft=p.x*7.4+1.08*p.y+.554*sin(t*.543+p.y*6.);
        float ray=sin(2.16*shaft)+.46*cos(shaft*6.53+.831*t);
        float sunlit=exp(-4.9*uv.y)*(.38+glow(ray)+.13*noise2(p*31.+t*.14));
        vec3 c=vec3(.006,.049,.153)+vec3(.044,.75,.924)*sunlit;
        c+=vec3(.014,.311,.375)*glow(5.*length(p-vec2(.36,.37)));
        c+=vec3(.461,.83,.98)*(dust(p,.52*t,14.)+dust(p,.226*t,21.)*.7);
        // 一小群追逐水流的鱼，队形会散开、收紧；它们在鲸的后方。
        vec2 school=p-vec2(1.65*fract(t/14.54)-.24,.349+.121*sin(.66*t));
        for(int j=0;j<11;j++){
            float f=float(j);
            vec2 q=school+vec2(.044*f,.066*sin(2.49*f)+.025*cos(f+t*2.2));
            q*=1.+.339*sin(f*1.48);
            q.y-=.00193*sin(q.x*146.+4.24*t+f);
            float fish=soft(.74,1.,length(q*vec2(63.,225.)));
            float tail=soft(.71,1.,length((q+vec2(.019,.0019*sin(12.*t+f)))*vec2(217.,163.)));
            c+=vec3(.362,.854,.871)*(fish+.88*tail);
        }
        c=printOver(c,1,0,uv,1.);
        return printOver(c,1,1,uv,1.);
    }

    vec3 aurora(vec2 uv,float t){
        // 雪山、水中的倒影和上方的极光是三个深度层，列车沿两者之间的堤岸经过。
        vec2 p=uv*vec2(1.,.729);
        vec2 sky=vec2(.5+.476*(uv.x-.5)+.211*sin(.172*t),.21+.54*uv.y);
        vec3 c=photo(12,sky);
        float y=p.y-.486;
        float height=.334+.079*sin(p.x*6.1+.673*t)+.042*cos(13.*p.x-.433*t);
        float h=glow((y+height)*10.1)*(.737+.178*sin(104.*p.x+t*1.8)+.127*cos(171.*p.x-1.21*t));
        c+=mix(vec3(.361,.128,.83),vec3(.092,.82,.469),.5+.5*sin(t*.828+p.x*4.))*h;
        c*=.488+.486*smoothstep(.022,.717,uv.x);
        float bank=.507-.014*uv.x;
        c=mix(c,vec3(.027,.048,.096),smoothstep(bank-.004,bank,p.y));
        c+=vec3(.176,.549,.906)*glow(481.*(p.y-bank));
        float tip=2.37*fract(t*.093)-.105;
        vec2 q=vec2(tip-p.x,p.y-bank);
        float nose=.035*pow(clamp(-q.y/.039,0.,1.),2.);
        float windowLine=-q.y-.029;
        if(q.x>nose&&q.x<.913&&q.y<-.004&&q.y>-.053){
            float divide=fract((q.x-.04)*5.4);
            float glass=smoothstep(.053,.079,divide)*soft(.911,.952,divide);
            c=mix(vec3(.267,.493,.632),vec3(.715,.872,.978),smoothstep(.014,.023,-q.y));
            c=mix(c,vec3(.038,.062,.091),soft(.007,.012,abs(windowLine)));
            float windows=step(.24,fract(q.x*47.))*step(.053,q.x)*glass;
            c+=vec3(1.,.723,.271)*windows*soft(.004,.008,abs(windowLine));
            c*=smoothstep(.006,.031,min(divide,1.-divide));
        }
        c+=vec3(1.,.844,.601)*sparkle(q+vec2(0.,.012));
        c=printOver(c,10,0,uv,1.);
        return printOver(c,10,1,uv,.88+.12*sin(t*3.14));
    }

    vec3 conservatory(vec2 p,float t,bool dark){
        vec2 q=(p-vec2(.5,.389))*vec2(1.,1.857);
        float ray=.5+.5*cos(12.*p.x+3.1*p.y+sin(1.37*t+p.y*4.));
        float depth=glow(3.7*length(q));
        float stars=dust(q,t*.38,8.)+.612*dust(q,t*.91,18.);
        vec3 c;
        if(!dark){
            c=vec3(.012,.09,.119)+vec3(.052,.468,.529)*(ray*.37+depth);
            c+=vec3(.41,.866,.931)*stars;
            float caustic=sin(q.x*19.+.56*t)+cos(q.y*7.46-q.x*.9+.69*t);
            c+=vec3(.101,.443,.528)*glow(4.86*caustic)*soft(.12,.61,q.y)*.337;
        }else{
            c=vec3(.014,.02,.113)+vec3(.283,.126,.54)*depth;
            c+=vec3(.383,.813,1.)*stars;
            c+=vec3(.651,.169,.684)*glow(19.*(length(q)-.23-.44*fract(.287*t)))*(1.-fract(.287*t));
        }
        int id=dark?13:4;
        c=printOver(c,id,0,p,1.);
        return printOver(c,id,1,p,1.);
    }

    vec3 runway(vec2 uv,float t,bool dark){
        // 同步跨越斜切屏的涡流。第二条是规格，第三条是试驾 / 试穿地点。
        float y=uv.y-.133*(1.-uv.x);
        float sheen=glow(14.*(fract(t*.32)-.105-.581*uv.x-.364*uv.y));
        vec3 c;
        if(y>.578){
            if(dark)c=y>.745?vec3(.046,.868,1.):vec3(.017,.052,.147);
            else c=y>.745?vec3(.788,.091,.003):vec3(.991,.819,.417);
            c+=sheen*.21;
        }else if(dark){
            vec2 v=vec2(uv.x,.179+1.067*y);
            vec2 p=(v-.5)/(1.+.076*sin(t*1.68))+.5;
            c=photo(14,p);
            float highBeam=.313+.536*pow(.5+.5*sin(2.58*t),5.);
            c+=vec3(.731,.911,1.)*highBeam*(sparkle(p-vec2(.396,.522))+sparkle(p-vec2(.908,.568)));
            c*=.48+.52*smoothstep(.118,.237,y);
            c+=vec3(.156,.62,1.)*pow(sheen,4.)*soft(.28,.6,c.g);
        }else{
            vec2 q=vec2(uv.x,-.125+1.55*y);
            q=(q-.5)/(1.+.064*sin(t*1.6))+.5;
            c=photo(5,q);
            c+=vec3(.816,.218,.083)*glow(58.*(fract((q.y+.393*q.x)*6.+t*1.7)-.5))*smoothstep(.43,.64,c.r-c.b);
            c+=vec3(.95,.64,.32)*sheen*.41;
        }
        int id=dark?14:5;
        c=printOver(c,id,0,uv,1.);
        return printOver(c,id,1,uv,1.);
    }

    vec3 rooftop(vec2 uv,float t,bool dark){
        // 灯箱只有上部的圆盘和下方的价目台。夜间橱窗旋转琥珀色的折射光斑。
        vec2 p=uv*vec2(1.,1.307);
        vec2 d=p-vec2(.5,.505);
        vec3 c;
        if(!dark){
            c=mix(vec3(.026,.147,.513),vec3(.107,.447,.884),.5+.5*sin(atan(d.y,d.x)*17.+t*.626));
            c*=.719+.317*smoothstep(.1,.5,length(d));
            if(uv.y>.789)c=vec3(.032,.111,.259);
            float foam=glow(91.*(length(d)-.467));
            c+=vec3(.83,.678,.338)*foam;
            for(int k=0;k<3;k++) {
                float j=float(k)-1.;
                float y=fract(t*.424+.317*j);
                float ax=.392+.101*j+.033*sin(t*1.84+j*2.689-y*7.3);
                float steam=glow(59.*(p.x-ax))*glow(17.*(p.y-(.385-y*.249)));
                c+=vec3(.928,.904,.732)*steam*sin(y*3.14);
            }
            c=printOver(c,6,0,uv,1.);
            return printOver(c,6,1,uv+vec2(.026*sin(t*1.535),.023*cos(t*1.465)),1.);
        }
        float theta=atan(d.y,d.x);
        float os=glow(5.*d.x)*glow(6.*d.y);
        c=vec3(.091,.021,.014)+os*vec3(.884,.376,.066);
        c+=vec3(.636,.448,.146)*glow(52.*(length(d)-.473));
        c+=vec3(.639,.184,.021)*pow(.5+.5*sin(theta*9.+t),6.)*glow(4.*d.y);
        c+=vec3(1.,.638,.182)*dust(p,t*.921,11.);
        if(uv.y>.791)c=vec3(.117,.049,.036);
        c=printOver(c,15,0,uv,1.);
        return printOver(c,15,1,uv,1.);
    }

    vec3 airport(vec2 uv,float t,bool dark) {
        if(!dark){
            vec3 c=photo(7,vec2(uv.x,.108+(uv.y-.125)*1.191));
            float u=fract(t/8.83);
            vec2 q=vec2(uv.x,1.618*uv.y);
            float dest=1.394*u-.132;
            vec2 pin=q-vec2(dest,.944-.55*dest-.067*sin(dest*3.14));
            float route=q.y-(.944-.55*q.x-.067*sin(3.14*q.x));
            float trail=glow(118.*route)*smoothstep(-.433,0.,pin.x)*step(pin.x,0.);
            c+=vec3(1.,.801,.27)*(sparkle(pin)*2.+trail);
            c=printOver(c,7,0,uv,1.);
            // 机械翻页仅翻动下半片，机票上的登机口和航程不跟着跳位。
            float phase=fract(t/7.673);
            float fold=smoothstep(.82,.898,phase)*soft(.898,.976,phase);
            float k=1.-.963*fold;
            vec2 label=uv;
            if(uv.y>.842)label.y=.842+(uv.y-.842)/k;
            return printOver(c,7,1,label,1.-.32*fold);
        }
        vec3 c=photo(16,vec2(uv.x,.111+.836*uv.y));
        float y=fract(t*.179);
        float front=.717-.568*y;
        float lights=glow(211.*(uv.y-front))+.473*glow(41.*(uv.y-front));
        c+=vec3(.919,.122,.514)*lights*smoothstep(.111,.452,c.b);
        c+=vec3(.523,.846,1.)*sparkle(vec2(uv.x-.492,uv.y-front));
        c*=.57+.43*smoothstep(.043,.287,uv.y);
        if(uv.y>.707)c=vec3(.054,.041,.183)+vec3(.136,.048,.201)*glow(6.*(uv.x-.516));
        c=printOver(c,16,0,uv,1.);
        return printOver(c,16,1,uv,1.);
    }

    vec3 workshop(vec2 uv,float t,bool dark) {
        vec2 p=uv*vec2(1.,2.047);
        if(!dark) {
            float yarn=smoothstep(.12,.247,uv.y)*soft(.706,.844,uv.y);
            vec3 woven=photo(8,uv);
            vec2 v=p-vec2(.47,.97);
            float fold=glow(27.*(sin(v.y*4.4+t*.733)*.28-v.x));
            float twill=.5+.5*cos(233.*(p.x+.62*p.y)+1.946*t);
            float wave=smoothstep(-.17,.17,sin(v.x*2.97+2.82*v.y-1.293*t));
            vec3 tint=mix(vec3(1.049,.737,.697),vec3(.633,1.06,1.07),wave);
            float dye=smoothstep(.053,.471,woven.b-woven.g);
            vec3 c=woven*mix(vec3(1.),tint*(.974+.073*twill),yarn*dye);
            c+=vec3(.195,.313,.526)*fold*yarn;
            c=printOver(c,8,0,uv,1.);
            return printOver(c,8,1,uv+vec2(0.,.024*sin(2.36*t)),1.);
        }
        // 唱片跟着主时钟按 33⅓ 转旋转。唱臂的支点固定，唱针缓慢向内移，每轮先抬臂再复位。
        vec2 q=p-vec2(.372,1.014);
        float r=length(q);
        vec3 c=vec3(.021,.077,.088)+vec3(.019,.07,.096)*uv.y;
        c+=vec3(.109,.187,.21)*glow(51.*(r-.51));
        if(r<.485) {
            vec2 spin=turn(-t*tau/1.8)*q;
            float angle=atan(q.y,q.x);
            float shine=pow(abs(cos(angle*1.99+.172+.046*cos(3.5*t))),12.);
            float rings=cos(r*1041.)*(1.-smoothstep(.001,.007,fwidth(r)));
            c=vec3(.013,.019,.026)+vec3(.318,.398,.416)*(shine+.091*rings);
            c+=vec3(.046,.061,.073)*glow(sin(41.*r)*12.);
            if(r<.216){
                c=photo(17,vec2(.509,.47)+spin*vec2(2.1,1.31));
                c+=vec3(.202,.273,.318)*glow(246.*(r-.209));
            }
            c=mix(c,vec3(.77,.827,.891),soft(.011,.022,r));
        }
        float cycle=fract(t/21.);
        float sweep=.15+.23*smoothstep(.01,.934,cycle)*soft(.943,.998,cycle);
        vec2 arm=turn(-sweep)*(p-vec2(.881,.633));
        float lift=smoothstep(.91,.94,cycle)*soft(.986,1.,cycle);
        c=mix(c,vec3(.603,.679,.736),soft(.041,.048,length(arm)));
        c=mix(c,vec3(.722,.836,.847),soft(.005,.014,abs(arm.x))*step(0.,arm.y)*step(arm.y,.519));
        c=mix(c,vec3(.834,.988,.583),soft(.024,.037,length((arm-vec2(.009,.517))*vec2(1.1,.644)))*(1.-.34*lift));
        c=printOver(c,17,0,uv,1.);
        return printOver(c,17,1,uv,1.);
    }

    vec3 campaign(int i,vec2 uv,bool dark){
        vec3 result=vec3(0.);
        if(i==0)result=audioLab(uv,time,dark);
        else if(i==1)result=dark?aurora(uv,time):tidepool(uv,time);
        else if(i==2)result=foyer(uv,time,dark);
        else if(i==3)result=orbital(uv,time,dark);
        else if(i==4)result=conservatory(uv,time,dark);
        else if(i==5)result=runway(uv,time,dark);
        else if(i==6)result=rooftop(uv,time,dark);
        else if(i==7)result=airport(uv,time,dark);
        else result=workshop(uv,time,dark);
        return result;
    }

    void main(){
        if(paint.a==31.){
            gl_FragColor=vec4(texture2D(schedule,st,-.35).rgb*(.975+.12*night),1.);
            return;
        }
        int i=int(st.x);
        vec2 uv=vec2(fract(st.x),1.-st.y);
        float dusk=smoothstep(.17,.83,night);
        vec3 c=vec3(0.);
        if(dusk<1.)c=campaign(i,uv,false);
        if(dusk>0.)c=mix(c,campaign(i,uv,true),dusk);
        c*=.966+.029*cos(uv.y*1744.)*(1.-smoothstep(.0009,.003,fwidth(uv.y)));
        float haze=1.-exp(-max(0.,length(cameraPosition-point)-5.)*.0026);
        gl_FragColor=vec4(mix(c+.101*c*c,mix(vec3(.66,.762,.84),vec3(.12,.14,.241),night),haze),1.);
    }
`;
