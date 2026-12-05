(() => {
  "use strict";

  function makePng(url) {
    // Version 40 at error correction M holds at most 2331 bytes in byte mode.
    if (url.length > 2331) throw new Error("链接过长，无法生成二维码。可点击活动标题打开链接。");
    const code = window.qrcode(0, "M");
    code.addData(url, "Byte");
    code.make();

    const size = 1200;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("当前浏览器无法绘制二维码。");

    const count = code.getModuleCount();
    const cell = Math.floor(size / (count + 8));
    const offset = Math.floor((size - count * cell) / 2);
    context.fillStyle = "#fff";
    context.fillRect(0, 0, size, size);
    context.fillStyle = "#000";
    for (let row = 0; row < count; row++) {
      for (let column = 0; column < count; column++) {
        if (code.isDark(row, column)) {
          context.fillRect(offset + column * cell, offset + row * cell, cell, cell);
        }
      }
    }
    return canvas.toDataURL("image/png");
  }

  window.activityCodeImages = (activity, title) => {
    const images = document.createElement("div");
    images.className = "activity-codes";
    const filename = (title || "活动").replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_");
    for (const { url, label } of activity.codes) {
      const png = makePng(url);
      const link = document.createElement("a");
      link.href = png;
      link.download = label + "-" + filename + "-" + activity.legacyId.slice(0, 8) + ".png";
      link.setAttribute("aria-label", "保存" + title + "的" + label + "二维码");
      const image = document.createElement("img");
      image.src = png;
      image.alt = label + "二维码";
      image.width = image.height = 160;
      link.append(image, label);
      images.append(link);
    }
    return images;
  };
})();
