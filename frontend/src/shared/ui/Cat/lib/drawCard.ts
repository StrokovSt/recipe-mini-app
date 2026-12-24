import waves from "@/shared/assets/images/textures/waves.svg";

const waveImage = new Image();
waveImage.src = waves;

const getColors = (style: CSSStyleDeclaration) => style.backgroundImage.match(/(?:rgba?|color)\([^)]*\)/g) ?? [];
const getNumbers = (value: string) => (value.match(/-?[\d.]+(?=px)/g) ?? []).map(Number);

interface Size {
    width: number;
    height: number;
}

// Рисует бумагу открытки на холсте точь-в-точь как [data-card-paper] в Cat.module.scss: размеры и цвета берёт из её стилей.
// Вокруг остаётся margin под тень, scale — точек холста в пикселе. Место бумаги на холсте — x, y от его угла
export function drawCard(paper: HTMLElement, { width, height }: Size, { x, y }: { x: number; y: number }, canvas: HTMLCanvasElement, scale: number) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("No 2D canvas");

    const style = getComputedStyle(paper);
    const sky = getComputedStyle(paper, "::before");
    const sea = getComputedStyle(paper, "::after");
    const border = parseFloat(style.borderTopWidth);

    const trace = (left: number, top: number, w: number, h: number, corners: number[]) => {
        context.beginPath();
        context.roundRect(left, top, w, h, corners);
    };
    const getBox = (part: CSSStyleDeclaration) => {
        const [left, top, w, h] = [part.left, part.top, part.width, part.height].map(parseFloat);
        const corners = [part.borderTopLeftRadius, part.borderTopRightRadius, part.borderBottomRightRadius, part.borderBottomLeftRadius];
        return { left: left + border, top: top + border, width: w, height: h, corners: corners.map(parseFloat) };
    };
    const getGradient = (top: number, h: number, colors: string[]) => {
        const gradient = context.createLinearGradient(0, top, 0, top + h);
        colors.forEach((color, index) => gradient.addColorStop(index, color));
        return gradient;
    };

    context.setTransform(scale, 0, 0, scale, x * scale, y * scale);

    const corner = parseFloat(style.borderTopLeftRadius);
    context.fillStyle = style.backgroundColor;
    trace(0, 0, width, height, [corner]);
    // Тени задаются в точках холста, поворот и масштаб на них не действуют
    for (const [, color, ...sizes] of style.boxShadow.matchAll(/([a-z]+\([^)]*\)) (-?[\d.]+)px (-?[\d.]+)px ([\d.]+)px/g)) {
        const [shiftX, shiftY, blur] = sizes.map((size) => Number(size) * scale);
        Object.assign(context, { shadowColor: color, shadowOffsetX: shiftX, shadowOffsetY: shiftY, shadowBlur: blur });
        context.fill();
    }
    context.shadowColor = "transparent";
    context.fill();
    context.strokeStyle = style.borderTopColor;
    context.lineWidth = border;
    trace(border / 2, border / 2, width - border, height - border, [corner - border / 2]);
    context.stroke();

    const picture = getBox(sky);
    const water = getBox(sea);
    const [sun = "transparent", , ...skyColors] = getColors(sky);
    const [sunRadius] = getNumbers(sky.backgroundImage);

    context.save();
    trace(picture.left, picture.top, picture.width, picture.height, picture.corners);
    context.clip();
    context.fillStyle = getGradient(picture.top, picture.height, skyColors);
    context.fillRect(picture.left, picture.top, picture.width, picture.height);
    context.fillStyle = sun;
    context.beginPath();
    context.arc(picture.left + picture.width / 2, water.top, sunRadius * 0.995, 0, Math.PI * 2);
    context.fill();
    context.restore();

    context.save();
    trace(water.left, water.top, water.width, water.height, water.corners);
    context.clip();
    context.fillStyle = getGradient(water.top, water.height, getColors(sea).slice(-2));
    context.fillRect(water.left, water.top, water.width, water.height);
    const { naturalWidth: tile, naturalHeight: tall } = waveImage;
    if (tile) {
        const middle = water.left + (water.width - tile) / 2;
        for (let top = water.top + water.height - tall; top > water.top - tall; top -= tall) {
            for (let left = middle - Math.ceil((middle - water.left) / tile) * tile; left < water.left + water.width; left += tile) {
                context.drawImage(waveImage, left, top, tile, tall);
            }
        }
    }
    context.restore();
}
