import {decodeBytes} from "./bytes.js";
import croaks from "./maps/croaks.bin";
import kitten from "./maps/meow.bin";
import monkey from "./maps/monkey.bin";
import hillMonkey from "./maps/hill-monkey.bin";

// 12 kHz 单声道，第一次播放时才展开压缩的振幅。
function decode(data) {
    const bytes = new Int8Array(decodeBytes(data).buffer);
    return Float32Array.from(bytes, x => x * Math.abs(x) / (127 * 127));
}

let pond;
export function frogRecording(i) {
    pond ??= decode(croaks);
    return pond.subarray(i * 4320, (i + 1) * 4320);
}

function voice(data, pan, level) {
    let samples;
    return {pan, level, get samples() { return samples ??= decode(data); }};
}

export const animalVoices = {
    kitten: voice(kitten, 0.44, 0.09),
    monkey: voice(monkey, -0.41, 0.084),
    hillMonkey: voice(hillMonkey, -0.39, 0.056),
};
