/* Image helpers: downscaling, thumbnails, object URLs,
   and shared annotation rendering (markup preview + marked render). */

const Img = {
  MAX_FULL: 2048,
  MAX_THUMB: 320,

  async loadImage(blob) {
    if (typeof createImageBitmap === "function") {
      try { return await createImageBitmap(blob); } catch (e) { /* fall through */ }
    }
    return await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = reject;
      img.src = url;
    });
  },

  drawScaled(img, maxDim) {
    const w = img.width, h = img.height;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const cw = Math.max(1, Math.round(w * scale));
    const ch = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement("canvas");
    canvas.width = cw; canvas.height = ch;
    canvas.getContext("2d").drawImage(img, 0, 0, cw, ch);
    return canvas;
  },

  canvasToBlob(canvas, quality = 0.85) {
    return new Promise(resolve =>
      canvas.toBlob(b => resolve(b), "image/jpeg", quality));
  },

  /* Downscale an incoming File into { full, thumb } JPEG blobs. */
  async prepare(file) {
    const img = await Img.loadImage(file);
    const full = await Img.canvasToBlob(Img.drawScaled(img, Img.MAX_FULL));
    const thumb = await Img.canvasToBlob(Img.drawScaled(img, Img.MAX_THUMB), 0.8);
    return { full, thumb };
  },

  /* Object URL cache for blobs shown in <img>. */
  _urlCache: new Map(),
  url(blob) {
    if (!blob) return null;
    if (!Img._urlCache.has(blob)) {
      Img._urlCache.set(blob, URL.createObjectURL(blob));
    }
    return Img._urlCache.get(blob);
  },

  /* Best display blob: marked variant when present, else original. */
  displayBlob(photo) { return photo.markedBlob || photo.blob; },

  // ---------- Annotation rendering (shared) ----------

  /* Draw one annotation into ctx. Points are normalized 0..1. */
  drawAnnotation(ctx, a, W, H) {
    const p0 = { x: a.x0 * W, y: a.y0 * H };
    const p1 = { x: a.x1 * W, y: a.y1 * H };
    ctx.save();
    ctx.strokeStyle = a.color;
    ctx.fillStyle = a.color;
    ctx.lineWidth = Math.max(4, W * 0.006);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    switch (a.type) {
      case "line":
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        break;
      case "arrow": {
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
        const head = Math.max(16, W * 0.03);
        const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
        const spread = Math.PI / 7;
        ctx.beginPath();
        ctx.moveTo(p1.x - head * Math.cos(ang - spread), p1.y - head * Math.sin(ang - spread));
        ctx.lineTo(p1.x, p1.y);
        ctx.lineTo(p1.x - head * Math.cos(ang + spread), p1.y - head * Math.sin(ang + spread));
        ctx.closePath(); ctx.fill();
        break;
      }
      case "circle": {
        const r = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        ctx.beginPath(); ctx.arc(p0.x, p0.y, r, 0, Math.PI * 2); ctx.stroke();
        break;
      }
      case "text": {
        const size = Math.max(20, W * 0.045);
        ctx.font = `bold ${size}px -apple-system, "Segoe UI", "Noto Sans Arabic", sans-serif`;
        // white halo for readability
        ctx.lineWidth = Math.max(3, size * 0.14);
        ctx.strokeStyle = "rgba(255,255,255,.9)";
        ctx.strokeText(a.text || "", p0.x, p0.y);
        ctx.fillStyle = a.color;
        ctx.fillText(a.text || "", p0.x, p0.y);
        break;
      }
    }
    ctx.restore();
  },

  /* Render the marked-up variant of a photo at full resolution. */
  async renderMarked(photo) {
    const img = await Img.loadImage(photo.blob);
    const canvas = document.createElement("canvas");
    canvas.width = img.width; canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    (photo.annotations || []).forEach(a =>
      Img.drawAnnotation(ctx, a, canvas.width, canvas.height));
    return Img.canvasToBlob(canvas);
  },

  /* Render marked thumbnail too (for grids). */
  async renderMarkedThumb(photo) {
    const img = await Img.loadImage(photo.markedBlob || photo.blob);
    const canvas = Img.drawScaled(img, Img.MAX_THUMB);
    const ctx = canvas.getContext("2d");
    (photo.annotations || []).forEach(a =>
      Img.drawAnnotation(ctx, a, canvas.width, canvas.height));
    return Img.canvasToBlob(canvas, 0.8);
  }
};
