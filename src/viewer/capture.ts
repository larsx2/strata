// Both renderers draw transparent geometry over a CSS background. Flatten it before JPEG export.
export function captureCanvas(canvas: HTMLCanvasElement) {
  const copy = document.createElement("canvas");
  copy.width = canvas.width;
  copy.height = canvas.height;
  const context = copy.getContext("2d")!;
  context.fillStyle = getComputedStyle(canvas.closest(".viewport")!).backgroundColor;
  context.fillRect(0, 0, copy.width, copy.height);
  context.drawImage(canvas, 0, 0);
  return new Promise<Blob>((resolve, reject) =>
    copy.toBlob((blob) =>
      blob ? resolve(blob) : reject(new Error("Could not capture this view.")),
    ),
  );
}
