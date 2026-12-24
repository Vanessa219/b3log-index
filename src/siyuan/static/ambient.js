// 声音独立于 WebGL，点击扬声器后才读取当前场景需要的录音。
(() => {
    const button = document.querySelector(".forest-sound");
    const dark = matchMedia("(prefers-color-scheme: dark)");
    const random = (min, max) => min + Math.random() * (max - min);
    const city = () => document.body.classList.contains("in-city");

    // 和场景分包一样用脚本加载，让直接打开本地 HTML 时也能用 Web Audio 定位、混音。
    // 只缓存压缩数据，解码后的长录音在离开相应区域后释放。
    const clips = new Map();
    function recording(name) {
        if (clips.has(name)) return clips.get(name);
        const pending = new Promise((resolve, reject) => {
            const script = document.createElement("script");
            script.src = assetRoot + "sounds/" + name + ".js?v=" + (name === "shore" ? 2 : 1);
            script.onload = () => {
                script.remove();
                try {
                    const data = atob(script.mp3);
                    const bytes = new Uint8Array(data.length);
                    for (let i = 0; i < data.length; i++) bytes[i] = data.charCodeAt(i);
                    resolve(bytes);
                } catch (error) {
                    reject(error);
                }
            };
            script.onerror = () => {
                script.remove();
                reject(new Error("Missing ambience: " + name));
            };
            document.head.appendChild(script);
        });
        clips.set(name, pending);
        pending.catch(() => clips.delete(name));
        return pending;
    }

    // 在解码后的采样上交叠首尾，跳过不同浏览器可能保留的 MP3 编码填充。
    // 由音频时钟无缝循环，不依赖画面的帧率或主线程定时器。
    function joinLoop(buffer) {
        const edge = Math.round(buffer.sampleRate * 0.08);
        const end = buffer.length - edge;
        const overlap = Math.round(buffer.sampleRate * Math.min(2.2, buffer.duration / 11));
        for (let c = 0; c < buffer.numberOfChannels; c++) {
            const data = buffer.getChannelData(c);
            for (let i = 0; i < overlap; i++) {
                const u = i / (overlap - 1);
                const j = end - overlap + i;
                data[j] = data[j] * Math.sqrt(1 - u) + data[edge + i] * Math.sqrt(u);
            }
        }
        return {loopStart: (edge + overlap) / buffer.sampleRate, loopEnd: end / buffer.sampleRate};
    }

    function createAmbience(ctx) {
        function gain(destination, value) {
            const node = ctx.createGain();
            node.gain.value = value;
            node.connect(destination);
            return node;
        }
        const master = gain(ctx.destination, 0);
        const wildlife = gain(master, 0);
        const pond = gain(wildlife, 0);
        const station = gain(master, 0);
        const tracks = new Map();
        let closed = false, bed;

        function track(name, t) {
            let part = tracks.get(name);
            if (!part) {
                part = {requested: t};
                tracks.set(name, part);
                recording(name).then(bytes => {
                    if (closed || tracks.get(name) !== part) return;
                    // decodeAudioData 会接管传入的 ArrayBuffer。
                    return ctx.decodeAudioData(bytes.slice().buffer);
                }).then(buffer => {
                    if (!buffer || closed || tracks.get(name) !== part) return;
                    part.buffer = buffer;
                    if (name !== "platform") part.loop = joinLoop(buffer);
                }).catch(() => { part.failed = true; });
            }
            part.last = t;
            return part;
        }

        // 弱网下先延续上一段环境底声。新录音起得快一些，旧录音退得慢一些，避免切换时音量骤降。
        function background(name, t, level) {
            const next = track(name, t);
            if (next.buffer) {
                bed = next;
                layer(name, t, level);
            } else if (bed && !next.failed && t - next.requested < 2.5) {
                bed.last = t;
            } else {
                bed = undefined;
            }
        }

        function layer(name, t, level, pan, rate = 1) {
            if (level < 0.002) return;
            const part = track(name, t);
            if (!part.buffer) return;
            if (!part.source) {
                const source = ctx.createBufferSource();
                source.buffer = part.buffer;
                source.loop = true;
                Object.assign(source, part.loop);
                part.source = source;
                const volume = gain(master, 0);
                part.volume = volume.gain;
                if (pan !== undefined) {
                    const position = ctx.createStereoPanner();
                    position.pan.value = pan;
                    part.pan = position.pan;
                    source.connect(position).connect(volume);
                } else source.connect(volume);
                source.playbackRate.value = rate;
                // 离开又回到同一区域时，水声和鸟鸣继续随收听时间推进。
                const period = source.loopEnd - source.loopStart;
                source.start(t, 0.08 + t % period);
            }
            part.fading = false;
            part.volume.setTargetAtTime(level, t, part.pan ? 0.12 : 0.26);
            if (part.pan) {
                part.pan.setTargetAtTime(pan, t, 0.09);
                part.source.playbackRate.setTargetAtTime(rate, t, 0.14);
            }
        }

        function release(t) {
            for (const [name, part] of tracks) {
                if (part.last === t) continue;
                if (part.source && !part.fading) {
                    part.volume.setTargetAtTime(0, t, part.pan ? 0.12 : 0.64);
                    part.fading = true;
                }
                if (t - part.last > 4) {
                    part.source?.stop();
                    tracks.delete(name);
                }
            }
        }

        // 四段独立录音各占两秒，触发时刻来自列车的真实进站、滑门和关门警示状态。
        const signals = {arrival: 0, open: 2, warning: 4, close: 6};
        let lastSignal, speaker;
        function urban(t, night, {s = 0, rail = 0, railPan = 0, speed = 0, flyby = 0, pan = 0, rotorHz = 136,
            stream = 0, gate = 0, gatePan = 0, cafePan = 0, cue, cueAge = 0, active}) {
            const cafe = Math.max(0, 1 - Math.abs(s - 22.5) / 8);
            const garden = Math.max(0, Math.min(1, (s - 75) / 14));
            const near = active ? gate * rail : 0;
            background(night ? "midnight" : "avenue", t, (night ? 0.43 : 0.58) * (1 - 0.65 * stream - 0.18 * garden));
            layer("roastery", t, cafe * (night ? 0.24 : 0.36), 0.7 * cafePan);
            layer("atrium", t, stream * (night ? 0.39 : 0.55));
            layer(night ? "grass" : "grove", t, garden * (night ? 0.105 : 0.18));
            layer("rail", t, rail * Math.sqrt(speed) * 0.68, 0.64 * railPan, 0.68 + 0.42 * speed);
            layer("shuttle", t, flyby * 0.73, pan, rotorHz / 136);

            station.gain.setTargetAtTime(near, t, 0.08);
            const bank = active && gate > 0.1 ? track("platform", t).buffer : null;
            if (speaker) speaker.pan.setTargetAtTime(0.68 * gatePan, t, 0.08);
            if (!cue || near < 0.16) {
                lastSignal = cue;
                return;
            }
            if (cue === lastSignal || !bank) return;
            lastSignal = cue;
            const door = cue === "open" || cue === "close";
            // 迟到的提示音整声略过，避免只响半声。滑门声可以从当前行程继续。
            if (cueAge > (door ? 1.52 : cue === "arrival" ? 1.25 : 0.46)) return;
            const offset = door ? Math.max(0, cueAge - 0.1) : 0;
            if (!speaker) {
                speaker = ctx.createStereoPanner();
                speaker.pan.value = 0.68 * gatePan;
                speaker.connect(station);
            }
            const source = ctx.createBufferSource();
            source.buffer = bank;
            const volume = gain(speaker, 0);
            volume.gain.setTargetAtTime(door ? 0.54 : 0.32, t, 0.006);
            source.connect(volume);
            const start = cue === "arrival" ? Math.max(t, 0.18) : t;
            source.start(start, signals[cue] + offset, 1.94 - offset);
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
            pond.gain.setTargetAtTime(lake, t, 0.19);
            if (nextFrog === undefined) {
                nextFrog = t + 0.42;
                caller = frogs.length - 1;
                reply = false;
            }
            if (t < nextFrog) return;
            const frog = frogs[caller];
            const speed = frog.pitch * random(0.96, 1.05);
            const level = reply ? random(0.05, 0.07) : random(0.083, 0.116);
            frog.call(playVoice(frog, pond, t + 0.04, level, speed));
            caller = (caller + 1 + Math.floor(random(0, frogs.length - 1))) % frogs.length;
            reply = !reply && Math.random() < 0.72;
            nextFrog = t + (reply ? random(0.55, 0.93) : random(3.7, 7.4));
        }

        const nextVisit = {kitten: 0, monkey: 0, hillMonkey: 0};
        let nextAnimal = 0, nearby, responded;
        function forest(t, night, {woods = 0, stream = 0, lake = 0, animal, voice, frogs}) {
            // 林下比草甸近，水边的树声退到后方。各层片长不同，长时间停留也不会整段重播。
            const openAir = 1 - 0.28 * stream - 0.42 * lake;
            const undergrowth = 1 - 0.65 * stream - 0.88 * lake;
            if (night) {
                background("dusk", t, 0.35 * openAir);
                layer("grass", t, (0.28 + 0.09 * woods) * (1 - 0.38 * stream - 0.47 * lake));
            } else {
                background("meadow", t, (0.7 - 0.19 * woods) * openAir);
                layer("grove", t, (0.23 + 0.28 * woods) * undergrowth);
            }
            layer("brook", t, (night ? 0.43 : 0.56) * stream);
            // 湖面只留远处的细小水纹，夜间给蛙鸣留出空间。
            layer("shore", t, (night ? 0.14 : 0.19) * lake);
            chorus(t, night && lake > 0.5 ? frogs : undefined, lake);

            // 连续两次都在附近才回应，避免快速跨章节或小幅回滚时反复触发。
            if (nearby !== animal) {
                nearby = animal;
                responded = false;
            } else if (!night && animal && voice && !responded) {
                responded = true;
                if (t >= nextAnimal && t >= nextVisit[animal]) {
                    playVoice(voice, wildlife, t + 0.025, voice.level * 1.25);
                    nextAnimal = t + 1.2;
                    nextVisit[animal] = t + (animal === "kitten" ? 12 : 4);
                }
            }
        }

        function update(surroundings = {}) {
            const t = ctx.currentTime;
            const urbanScene = city();
            wildlife.gain.setTargetAtTime(urbanScene ? 0 : 1, t, 0.08);
            if (urbanScene) {
                chorus(t);
                nearby = undefined;
                urban(t, dark.matches, surroundings);
            } else {
                station.gain.setTargetAtTime(0, t, 0.08);
                lastSignal = undefined;
                forest(t, dark.matches, surroundings);
            }
            release(t);
            // 若当前区域所有录音均未能加载，恢复为可重试的静音按钮。
            for (const part of tracks.values()) {
                if (part.last === t && !part.failed) return true;
            }
            return false;
        }
        function fadeOut() {
            closed = true;
            master.gain.setTargetAtTime(0, ctx.currentTime, 0.018);
            tracks.clear();
        }
        return {volume: master.gain, update, fadeOut};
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
            sound?.fadeOut();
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
        function update() {
            if (!sound.update(window.SiYuanForest?.surroundings?.())) {
                enabled = false;
                stop();
            }
        }
        timer = setInterval(update, 100);
        sound.volume.setValueAtTime(0, context.currentTime);
        sound.volume.setTargetAtTime(1, context.currentTime, 0.16);
        update();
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
    if (document.body) {
        const original = {...button.dataset, label: button.getAttribute("aria-label")};
        const urban = document.documentElement.lang === "en"
            ? {label: "City sounds", play: "Play city sounds", mute: "Mute city sounds", wait: "Click to play city sounds"}
            : {label: "城市环境声", play: "开启城市环境声", mute: "关闭城市环境声", wait: "点击播放城市环境声"};
        function labels() {
            const {label, ...actions} = city() ? urban : original;
            Object.assign(button.dataset, actions);
            button.setAttribute("aria-label", label);
            showState();
        }
        labels();
        window.addEventListener("scenerychange", labels);
    }
    showState();
    button.hidden = false;
    sync();
})();
