// 浏览器允许播放后才合成环境声。静态草甸也能播放，不依赖 WebGL。
(() => {
    const button = document.querySelector(".forest-sound");
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const random = (min, max) => min + Math.random() * (max - min);
    const {sin, PI} = Math;

    function createAmbience(ctx) {
        function gain(destination, value) {
            const node = ctx.createGain();
            node.gain.value = value;
            node.connect(destination);
            return node;
        }
        const master = gain(ctx.destination, 0);

        // 两声道独立的噪声，经不同频段和播放速度分出风、树叶和溪流。
        const rate = 24000;
        const noise = ctx.createBuffer(2, rate * 4, rate);
        for (let channel = 0; channel < 2; channel++) {
            const data = noise.getChannelData(channel);
            for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        }
        function layer(low, high, speed, buffer = noise) {
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.loop = true;
            source.playbackRate.value = speed;
            const floor = ctx.createBiquadFilter();
            floor.type = "highpass";
            floor.frequency.value = low;
            const ceiling = ctx.createBiquadFilter();
            ceiling.frequency.value = high;
            const volume = gain(master, 0);
            source.connect(floor).connect(ceiling).connect(volume);
            source.start();
            return volume.gain;
        }
        const breeze = layer(75, 370, 0.82);
        const leaves = layer(650, 2900, 1.07);
        const current = layer(220, 3700, 0.93);

        // 溪流中大小不同的气泡。破裂时频率微升，低音的余振稍长。
        const waterRate = 12000;
        const bubbles = ctx.createBuffer(2, waterRate * 5, waterRate);
        const shapes = Array.from({length: 72}, (_, i) => {
            const hz = 360 * 8 ** (i / 72);
            const shape = new Float32Array(waterRate * 0.033 * Math.sqrt(900 / hz));
            const step = 2 * PI * hz / waterRate;
            for (let j = 0; j < shape.length; j++) {
                const t = j / shape.length;
                shape[j] = Math.min(1, j / 9) * (1 - t) ** 4 * sin(step * j * (1 + 0.09 * t));
            }
            return shape;
        });
        for (let channel = 0; channel < 2; channel++) {
            const data = bubbles.getChannelData(channel);
            for (let i = 0; i < 510; i++) {
                const start = Math.floor(Math.random() * data.length);
                const shape = shapes[Math.floor(Math.random() * shapes.length)];
                const level = random(0.02, 0.32);
                for (let j = 0; j < shape.length; j++) {
                    data[(start + j) % data.length] += level * shape[j];
                }
            }
        }
        const trickle = layer(290, 3400, 1, bubbles);

        // 短促、分散的反射声让远处的鸣叫有纵深，只给动物声加混响。
        const calls = gain(master, 1);
        const pond = gain(calls, 0);
        const echo = ctx.createConvolver();
        const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 0.52), ctx.sampleRate);
        for (let channel = 0; channel < 2; channel++) {
            const data = impulse.getChannelData(channel);
            for (let i = Math.floor(ctx.sampleRate * 0.024); i < data.length; i++) {
                data[i] = random(-1, 1) * (1 - i / data.length) ** 5;
            }
        }
        echo.buffer = impulse;
        calls.connect(echo).connect(gain(master, 0.45));
        const voice = ctx.createPeriodicWave([0, 0, 0, 0], [0, 1, 0.095, 0.032]);
        function note(time, duration, pan, level, pitch) {
            const oscillator = ctx.createOscillator();
            oscillator.setPeriodicWave(voice);
            oscillator.frequency.setValueCurveAtTime(pitch, time, duration);
            const position = ctx.createStereoPanner();
            position.pan.value = pan;
            position.connect(calls);
            const volume = gain(position, 0);
            volume.gain.setValueCurveAtTime([0, 0.53, 1, 0.9, 0.77, 0.63, 0.34, 0.09, 0].map(v => v * level), time, duration);
            oscillator.connect(volume);
            oscillator.start(time);
            oscillator.stop(time + duration);
        }

        function birdsong(time, level) {
            const pan = random(-0.64, 0.64);
            const scale = random(0.85, 1.14);
            const phrases = [[
                [0, 0.16, [1830, 2080, 2130, 2090, 2160, 2530, 3020]],
                [0.21, 0.1, [2850, 3180, 2630, 1990, 1940]],
                [0.37, 0.14, [1980, 2030, 2420, 2280, 2060, 1930, 1710]],
            ], [
                [0, 0.09, [2410, 3330, 3520, 3270, 2610]],
                [0.12, 0.085, [2520, 3470, 3550, 3270, 2620]],
                [0.33, 0.2, [1740, 1890, 1920, 2010, 1960, 2120, 2060, 2450, 3090]],
            ], [
                [0, 0.19, [1470, 1810, 1960, 1990, 2020, 2090, 1980, 1740, 1680]],
                [0.29, 0.11, [2320, 2560, 2170, 1960, 2280]],
                [0.44, 0.075, [2680, 2330, 2180, 2210]],
                [0.54, 0.08, [2590, 2320, 2110, 2180]],
            ]];
            const phrase = phrases[Math.floor(Math.random() * phrases.length)];
            for (const [at, duration, pitch] of phrase) {
                note(time + at / scale, duration / scale, pan, level * random(0.6, 1), pitch.map(hz => hz * scale));
            }
        }

        function crickets(time, level) {
            const pan = random(-0.9, 0.9);
            const hz = random(3450, 4420);
            const beat = random(0.024, 0.033);
            for (let i = 0; i < 3; i++) {
                for (let j = 0; j < 4; j++) {
                    note(time + (i * 11 + j) * beat, beat * 0.77, pan, level * random(0.5, 1), [hz, hz * 1.02, hz * 0.97]);
                }
            }
        }

        // 每个控制点依次是基频、响度和两个共振峰。口形随发声变化，
        // 给每个声带振动周期加少许偏差，保留气声和喉音。
        function syllable(time, pan, level, duration, scale, frames, trill = 0) {
            const buffer = ctx.createBuffer(1, Math.round(duration * rate / scale), rate);
            const samples = buffer.getChannelData(0);
            const step = 2 * PI / rate;
            function resonance(r) {
                let last = 0, previous = 0;
                return (hz, pulse) => {
                    const next = (1 - r) * pulse + 2 * r * Math.cos(step * hz) * last - r * r * previous;
                    previous = last;
                    last = next;
                    return next;
                };
            }
            const throat = resonance(0.966);
            const mouth = resonance(0.949);
            let phase = 0, jitter = 1, prior = 0, older = 0, peak = 0;
            for (let i = 0; i < samples.length; i++) {
                const at = i * (frames.length - 1) / samples.length;
                const index = Math.floor(at);
                const a = frames[index], b = frames[index + 1];
                const value = k => a[k] + (b[k] - a[k]) * (at - index);
                const flutter = 1 + 0.014 * sin(48 * i / rate) + 0.006 * sin(117 * i / rate);
                phase += step * value(0) * scale * flutter * jitter;
                if (phase >= 2 * PI) {
                    phase -= 2 * PI;
                    jitter = random(0.975, 1.025);
                }
                const source = 0.36 * sin(phase) / (1 - 0.94 * Math.cos(phase)) + random(-0.065, 0.065);
                const pulse = source - older;
                older = prior;
                prior = source;
                const vowel = 0.28 * source + throat(value(2) * scale, pulse) + 0.94 * mouth(value(3) * scale, pulse);
                // 蛙鸣由一串短脉冲组成，一声将尽时脉冲略微放慢。
                let amplitude = value(1);
                if (trill) {
                    const u = i / samples.length;
                    const beat = 2 * PI * trill * duration * u * (1.28 - 0.28 * u);
                    amplitude *= 0.21 + 0.79 * (0.5 + 0.5 * sin(beat)) ** 2;
                }
                samples[i] = amplitude * vowel;
                peak = Math.max(peak, Math.abs(samples[i]));
            }
            const position = ctx.createStereoPanner();
            position.pan.value = pan;
            position.connect(trill ? pond : calls);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.connect(gain(position, level / peak));
            source.start(time);
        }

        function meow(time) {
            syllable(time, 0.44, 0.095, 0.64, random(0.94, 1.07), [
                [420, 0, 530, 2650], [523, 0.26, 605, 2860], [677, 0.56, 740, 3010],
                [765, 0.84, 1180, 2670], [782, 1, 1510, 2330], [743, 0.95, 1470, 2150],
                [700, 0.86, 1340, 1930], [658, 0.78, 1110, 1660], [592, 0.67, 840, 1380],
                [495, 0.55, 650, 1150], [421, 0.31, 520, 1050], [389, 0.12, 470, 980], [347, 0, 445, 930],
            ]);
        }
        function chatter(time) {
            const scale = random(0.9, 1.1);
            const hoot = [[235, 0, 460, 1180], [381, 0.93, 580, 1310], [458, 1, 560, 1170],
                [369, 0.63, 460, 990], [256, 0, 395, 930]];
            syllable(time, -0.34, 0.096, 0.14, scale, hoot);
            syllable(time + 0.19, -0.41, 0.11, 0.15, scale * 1.13, hoot);
            syllable(time + 0.41, -0.51, 0.085, 0.21, scale, [
                [315, 0, 530, 1310], [525, 0.77, 850, 1540], [733, 1, 1140, 1850],
                [641, 0.8, 1090, 1610], [410, 0.48, 750, 1320], [285, 0, 560, 1130],
            ]);
        }

        // 过桥后的猴子声音更高，先短促上扬，再拖着尾音回落。
        function hillChatter(time) {
            const scale = random(1.04, 1.08);
            syllable(time, -0.32, 0.082, 0.115, scale, [
                [410, 0, 640, 1460], [553, 0.84, 720, 1610], [652, 1, 795, 1540],
                [624, 0.69, 735, 1410], [498, 0, 590, 1280],
            ]);
            syllable(time + 0.155, -0.45, 0.088, 0.255, scale, [
                [445, 0, 710, 1450], [584, 0.76, 890, 1700], [729, 1, 1070, 1960],
                [813, 0.91, 1190, 2030], [762, 0.82, 1060, 1880], [653, 0.73, 860, 1600],
                [558, 0.54, 705, 1370], [504, 0.24, 640, 1200], [415, 0, 550, 1080],
            ]);
        }

        // 湖岸近处先叫，另一片叶子上的小蛙偶尔接声。每次只安排一声，离开湖边时淡出。
        const croak = [
            [154, 0, 470, 1020], [237, 0.84, 650, 1890], [274, 1, 824, 2100],
            [259, 0.91, 795, 1940], [241, 0.78, 736, 1840], [230, 0.82, 664, 1620],
            [219, 0.83, 617, 1420], [182, 0.47, 470, 1190], [143, 0, 390, 890],
        ];
        const answer = [
            [238, 0, 428, 1320], [343, 0.95, 722, 1620], [327, 1, 747, 2010],
            [287, 0.87, 611, 1830], [248, 0.61, 513, 1550], [188, 0, 432, 1210],
        ];
        let nextFrog, caller, reply;
        function chorus(t, frogs, lake) {
            if (!frogs?.length) {
                if (nextFrog !== undefined) pond.gain.setTargetAtTime(0, t, 0.045);
                nextFrog = undefined;
                return;
            }
            pond.gain.setTargetAtTime(lake, t, 0.15);
            if (nextFrog === undefined) {
                nextFrog = t + 0.42;
                caller = frogs.length - 1;
                reply = false;
            }
            if (t < nextFrog) return;
            const frog = frogs[caller];
            const scale = frog.pitch * random(0.95, 1.05);
            const duration = reply ? random(0.15, 0.24) : random(0.25, 0.38);
            frog.call(duration / scale);
            syllable(t + 0.04, frog.pan, reply ? 0.044 : 0.061, duration, scale,
                reply ? answer : croak, random(27, 39));
            caller = (caller + 1 + Math.floor(random(0, frogs.length - 1))) % frogs.length;
            reply = !reply && Math.random() < 0.72;
            nextFrog = t + (reply ? random(0.55, 0.93) : random(2.6, 5.4));
        }

        let nextCall = 0, nextOwl = 0, nextAnimal = 0;
        let night, nearby, responded;
        const nextVisit = {kitten: 0, monkey: 0, hillMonkey: 0};
        function update({woods = 0, stream = 0, lake = 0, animal, frogs} = {}) {
            const t = ctx.currentTime;
            if (night !== dark.matches) {
                night = dark.matches;
                nextCall = t + 0.65;
                nextOwl = t + 2;
            }
            const gust = 0.55 + 0.23 * sin(0.58 * t) + 0.14 * sin(1.34 * t) + random(-0.08, 0.08);
            // 湖面平静，岸边只留轻风和远处的鸣叫。流水声仅在木桥附近出现。
            const air = (night ? 0.68 : 1) * (1 - 0.44 * stream - 0.58 * lake);
            breeze.setTargetAtTime(air * (0.05 + 0.07 * gust), t, 0.4);
            leaves.setTargetAtTime(air * (0.005 + 0.024 * gust ** 2) * (1 + 0.5 * woods), t, 0.25);
            current.setTargetAtTime(stream * (0.016 + 0.009 * gust), t, 0.22);
            trickle.setTargetAtTime(stream * (0.16 + 0.048 * sin(2.12 * t)), t, 0.18);
            chorus(t, night && lake > 0.5 ? frogs : undefined, lake);

            // 连续两次采样都在附近才回应。快速跳转、原地停留和小幅回滚不重复触发。
            if (nearby !== animal) {
                nearby = animal;
                responded = false;
            } else if (!night && animal && !responded) {
                responded = true;
                if (t >= nextAnimal && t >= nextVisit[animal]) {
                    if (animal === "kitten") meow(t + 0.04);
                    else if (animal === "monkey") chatter(t + 0.04);
                    else if (animal === "hillMonkey") hillChatter(t + 0.04);
                    nextAnimal = t + 1.2;
                    nextVisit[animal] = t + (animal === "kitten" ? 12 : 3);
                    nextCall = Math.max(nextCall, t + 1.55);
                }
            }
            if (t >= nextCall) {
                if (night) crickets(t + 0.04, random(0.009, 0.018) * (1 - 0.6 * lake));
                else birdsong(t + 0.04, random(0.039, 0.061) * (1 - 0.78 * lake));
                nextCall = t + (night ? random(1.4, 3.5) : random(4, 10));
            }
            if (night && woods > 0.7 && lake < 0.1 && t >= nextOwl) {
                note(t + 0.1, 0.37, 0.48, 0.044, [397, 459, 467, 463, 448, 410]);
                note(t + 0.69, 0.62, 0.4, 0.037, [402, 429, 436, 432, 428, 430, 420, 399, 375]);
                nextOwl = t + random(26, 45);
            }
        }
        return {volume: master.gain, update};
    }

    // 每次打开页面都静音，只响应用户对声音按钮的操作。
    let enabled = false;
    let context, sound, timer;

    function isPlaying() {
        return !document.hidden && context?.state === "running" && timer !== undefined;
    }
    function showState() {
        const playing = isPlaying();
        button.setAttribute("aria-pressed", String(playing));
        button.title = playing ? button.dataset.mute : enabled ? button.dataset.wait : button.dataset.play;
    }
    function pauseUpdates() {
        clearInterval(timer);
        timer = undefined;
        showState();
    }
    function stop() {
        pauseUpdates();
        const previous = context;
        if (previous) {
            previous.onstatechange = null;
            sound?.volume.setTargetAtTime(0, previous.currentTime, 0.018);
            setTimeout(() => previous.close(), sound ? 120 : 0);
        }
        context = sound = null;
    }
    function unavailable() {
        enabled = false;
        stop();
        button.hidden = true;
    }
    function playbackChanged() {
        if (document.hidden || context?.state !== "running") return pauseUpdates();
        if (timer !== undefined) return;
        try {
            sound ??= createAmbience(context);
        } catch {
            return unavailable();
        }
        const update = () => sound.update(window.SiYuanForest?.surroundings?.());
        update();
        timer = setInterval(update, 200);
        sound.volume.setValueAtTime(0, context.currentTime);
        sound.volume.setTargetAtTime(1, context.currentTime, 0.32);
        showState();
    }
    function resume() {
        if (!context || document.hidden || context.state === "running") return;
        context.resume().catch(() => {});
    }
    function sync() {
        if (!enabled) return stop();
        if (document.hidden) {
            pauseUpdates();
            if (context?.state === "running") context.suspend().catch(() => {});
            return;
        }
        if (!context) {
            try {
                context = new AudioContext();
                context.onstatechange = playbackChanged;
            } catch {
                return unavailable();
            }
        }
        playbackChanged();
        resume();
    }
    button.addEventListener("click", () => {
        enabled = !isPlaying();
        sync();
    });
    document.addEventListener("visibilitychange", sync);
    showState();
    button.hidden = false;
    sync();
})();
