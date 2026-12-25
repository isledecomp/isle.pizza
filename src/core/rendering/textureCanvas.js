/**
 * Draw a palette-indexed texture to a new canvas.
 * @param {{ width: number, height: number, palette: Array<{r,g,b}>, pixels: Uint8Array }} texture
 * @returns {HTMLCanvasElement|OffscreenCanvas}
 */
export function textureToCanvas({ width, height, palette, pixels }) {
    const canvas = typeof document !== 'undefined'
        ? document.createElement('canvas')
        : new OffscreenCanvas(width, height);
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');

    const imageData = ctx.createImageData(width, height);
    for (let i = 0; i < pixels.length; i++) {
        const color = palette[pixels[i]] || { r: 0, g: 0, b: 0 };
        imageData.data[i * 4 + 0] = color.r;
        imageData.data[i * 4 + 1] = color.g;
        imageData.data[i * 4 + 2] = color.b;
        imageData.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);
    return canvas;
}
