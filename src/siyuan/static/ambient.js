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

        // 同一只动物只解码并定位一次，每声使用独立的播放节点。
        const recordings = new WeakMap();
        function playVoice(voice, destination, time, level, speed = 1) {
            if (!recordings.has(voice)) {
                const samples = voice.samples;
                const buffer = ctx.createBuffer(1, samples.length, 12000);
                buffer.getChannelData(0).set(samples);
                const position = ctx.createStereoPanner();
                position.pan.value = voice.pan;
                position.connect(destination);
                recordings.set(voice, {buffer, position});
            }
            const {buffer, position} = recordings.get(voice);
            const source = ctx.createBufferSource();
            source.buffer = buffer;
            source.playbackRate.value = speed;
            source.connect(gain(position, level));
            source.start(time);
            return buffer.duration / speed;
        }

        // 湖岸近处先叫，另一片叶子上的小蛙偶尔接声。每次只安排一声，离开湖边时淡出。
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
            const speed = frog.pitch * random(0.96, 1.05);
            const level = reply ? random(0.036, 0.05) : random(0.056, 0.071);
            frog.call(playVoice(frog, pond, t + 0.04, level, speed));
            // 让这声蛙鸣先落下，再起一组近处的虫鸣。
            nextCall = Math.max(nextCall, t + 0.65);
            caller = (caller + 1 + Math.floor(random(0, frogs.length - 1))) % frogs.length;
            reply = !reply && Math.random() < 0.72;
            nextFrog = t + (reply ? random(0.55, 0.93) : random(2.6, 5.4));
        }

        let nextCall = 0, nextOwl = 0, nextAnimal = 0;
        let night, nearby, responded;
        const nextVisit = {kitten: 0, monkey: 0, hillMonkey: 0};
        function update({woods = 0, stream = 0, lake = 0, animal, voice, frogs} = {}) {
            const t = ctx.currentTime;
            if (night !== dark.matches) {
                night = dark.matches;
                nextCall = t + 0.65;
                nextOwl = t + 2;
            }
            const gust = 0.55 + 0.23 * sin(0.58 * t) + 0.14 * sin(1.34 * t) + random(-0.08, 0.08);
            // 湖面平静，岸边只留轻风和远处的鸣叫。流水声仅在木桥附近出现。
            const air = 0.4 * (night ? 0.68 : 1) * (1 - 0.44 * stream - 0.58 * lake);
            breeze.setTargetAtTime(air * (0.05 + 0.07 * gust), t, 0.4);
            leaves.setTargetAtTime(air * (0.005 + 0.024 * gust ** 2) * (1 + 0.5 * woods), t, 0.25);
            current.setTargetAtTime(stream * (0.016 + 0.009 * gust), t, 0.22);
            trickle.setTargetAtTime(stream * (0.16 + 0.048 * sin(2.12 * t)), t, 0.18);
            chorus(t, night && lake > 0.5 ? frogs : undefined, lake);

            // 连续两次采样都在附近才回应。快速跳转、原地停留和小幅回滚不重复触发。
            if (nearby !== animal) {
                nearby = animal;
                responded = false;
            } else if (!night && animal && voice && !responded) {
                responded = true;
                if (t >= nextAnimal && t >= nextVisit[animal]) {
                    playVoice(voice, calls, t + 0.04, voice.level);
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
