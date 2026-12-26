// webpack 内联的模型和录音都能直接解到字节缓冲区，旧浏览器逐字节填充。
export function decodeBytes(url) {
    const base64 = url.slice(url.indexOf(",") + 1);
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(base64);
    const text = atob(base64);
    const bytes = new Uint8Array(text.length);
    for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
    return bytes;
}
