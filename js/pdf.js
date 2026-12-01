/* PDF report generator — canvas-based, professional layout.
   Cover page + running header/footer + numbered remarks + actions + sign-off.
   Each A4 page is a canvas (browser shapes Arabic + RTL natively),
   embedded as JPEG into jsPDF. Report language chosen per report. */

const PDF = (() => {
  const PW = 1240, PH = 1754;            // A4 @ ~150 dpi
  const MARGIN = 96;
  const CONTENT_TOP = 150;               // below running header
  const FOOTER_Y = PH - MARGIN - 6;
  const GUTTER = 26;

  const ACCENT = "#C2410C";
  const INK = "#1F2937";
  const MUTED = "#6B7280";
  const LINE = "#E5E7EB";
  const SOFT = "#F8FAFC";
  const DANGER = "#DC2626";

  const font = (size, weight = "normal") =>
    `${weight} ${size}px -apple-system, "Segoe UI", "Noto Sans Arabic", "Noto Naskh Arabic", sans-serif`;

  function newCanvas() {
    const c = document.createElement("canvas");
    c.width = PW; c.height = PH;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, PW, PH);
    return { c, ctx };
  }

  /* ---------- text helpers ---------- */
  function wrap(ctx, str, maxW) {
    const words = String(str).split(/\s+/);
    const lines = [];
    let line = "";
    for (const w of words) {
      const cand = line ? line + " " + w : w;
      if (ctx.measureText(cand).width > maxW && line) { lines.push(line); line = w; }
      else line = cand;
    }
    if (line) lines.push(line);
    return lines;
  }

  function ellipsize(ctx, str, maxW) {
    str = String(str);
    if (ctx.measureText(str).width <= maxW) return str;
    let s = str;
    while (s.length > 1 && ctx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
    return s + "…";
  }

  /* ---------- cover page ---------- */
  function renderCover(project, visit, title, lang, bgImage) {
    const { c, ctx } = newCanvas();
    const rtl = Lang.isRTL(lang);
    const cx = PW / 2;

    // Background image (cover-fit) with light wash for readability
    if (bgImage) {
      const scale = Math.max(PW / bgImage.width, PH / bgImage.height);
      const bw = bgImage.width * scale, bh = bgImage.height * scale;
      ctx.drawImage(bgImage, (PW - bw) / 2, (PH - bh) / 2, bw, bh);
      ctx.fillStyle = "rgba(255,255,255,.72)";
      ctx.fillRect(0, 0, PW, PH);
    }

    // Dark gray top bar with "Procès-Verbal"
    ctx.fillStyle = "rgba(38,38,42,.94)";
    ctx.fillRect(0, 0, PW, 130);
    ctx.fillStyle = "#fff";
    ctx.font = font(30, "800");
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.direction = "ltr";
    ctx.fillText("PROCÈS-VERBAL", cx, 65);

    let y = 210;

    // Report title (custom or default), centered, wrapped
    ctx.fillStyle = INK;
    ctx.font = font(58, "800");
    const titleLines = wrap(ctx, title || Lang.rt(lang, "report.defaultTitle"), PW - MARGIN * 2);
    titleLines.forEach(l => {
      ctx.fillText(l, cx, y + 34);
      y += 76;
    });
    y += 26;

    // Accent rule
    ctx.fillStyle = ACCENT;
    ctx.fillRect(cx - 60, y, 120, 6);
    y += 70;

    // Details box
    const rows = [
      [Lang.rt(lang, "report.project"), project.name],
      [Lang.rt(lang, "report.client"), project.client],
      [Lang.rt(lang, "report.address"), project.address],
      [Lang.rt(lang, "report.visitDate"), Lang.fmtDateTime(new Date(visit.date), lang)],
      [Lang.rt(lang, "report.generated"), Lang.fmtDateTime(new Date(), lang)],
    ];
    if (visit.lat != null && visit.lon != null) {
      rows.push([Lang.rt(lang, "report.coordinates"),
        `${visit.lat.toFixed(5)}, ${visit.lon.toFixed(5)}`]);
    }
    const boxX = MARGIN, boxW = PW - MARGIN * 2;
    const rowH = 52, pad = 30;
    const boxH = pad * 2 + 44 + rows.length * rowH;
    const boxY = y;

    ctx.fillStyle = "rgba(255,255,255,.96)";
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(boxX, boxY, boxW, boxH, 18);
    else ctx.rect(boxX, boxY, boxW, boxH);
    ctx.fill(); ctx.stroke();

    // Box heading
    ctx.fillStyle = MUTED;
    ctx.font = font(17, "700");
    ctx.textAlign = rtl ? "right" : "left";
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.fillText(Lang.rt(lang, "report.details").toUpperCase(),
      rtl ? boxX + boxW - pad : boxX + pad, boxY + pad + 8);

    const labelW = 250;
    rows.forEach(([label, value], i) => {
      const ry = boxY + pad + 44 + i * rowH + rowH / 2;
      ctx.font = font(16, "600");
      ctx.fillStyle = MUTED;
      ctx.textAlign = rtl ? "right" : "left";
      ctx.fillText(ellipsize(ctx, String(label).toUpperCase(), labelW - 10),
        rtl ? boxX + boxW - pad : boxX + pad, ry);
      ctx.font = font(20);
      ctx.fillStyle = INK;
      const vx = rtl ? boxX + boxW - pad - labelW : boxX + pad + labelW;
      ctx.textAlign = rtl ? "right" : "left";
      ctx.fillText(ellipsize(ctx, value || "—", boxW - pad * 2 - labelW), vx, ry);
    });

    // Confidential note near bottom
    ctx.fillStyle = MUTED;
    ctx.font = font(15, "500");
    ctx.textAlign = "center";
    ctx.direction = "ltr";
    ctx.fillText(Lang.rt(lang, "report.confidential"), cx, PH - 170);

    return c;
  }

  /* ---------- running header / footer ---------- */
  function drawHeader(ctx, projectName, visitDateStr, lang) {
    const rtl = Lang.isRTL(lang);
    ctx.fillStyle = INK;
    ctx.font = font(16, "700");
    ctx.textBaseline = "middle";
    ctx.direction = rtl ? "rtl" : "ltr";
    ctx.textAlign = rtl ? "right" : "left";
    const x1 = rtl ? PW - MARGIN : MARGIN;
    ctx.fillText(ellipsize(ctx, projectName || "", 620), x1, 62);
    ctx.fillStyle = MUTED;
    ctx.font = font(14, "500");
    ctx.textAlign = rtl ? "left" : "right";
    const x2 = rtl ? MARGIN : PW - MARGIN;
    ctx.fillText(visitDateStr, x2, 62);
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(MARGIN, 92); ctx.lineTo(PW - MARGIN, 92);
    ctx.stroke();
  }

  function drawFooter(ctx, pageNum, total, lang) {
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(MARGIN, FOOTER_Y - 26); ctx.lineTo(PW - MARGIN, FOOTER_Y - 26);
    ctx.stroke();
    ctx.fillStyle = MUTED;
    ctx.font = font(14, "500");
    ctx.textBaseline = "middle";
    ctx.direction = "ltr";
    ctx.textAlign = "center";
    ctx.fillText(Lang.rt(lang, "report.pageFormat", pageNum, total), PW / 2, FOOTER_Y - 8);
  }

  /* ---------- layout engine ---------- */
  class Layout {
    constructor(lang, header) {
      this.lang = lang;
      this.rtl = Lang.isRTL(lang);
      this.header = header;
      this.pages = [];
      this.newPage();
    }

    newPage() {
      const { c, ctx } = newCanvas();
      this.ctx = ctx;
      this.pages.push(c);
      if (this.header) {
        drawHeader(ctx, this.header.project, this.header.date, this.lang);
        this.y = CONTENT_TOP;
      } else {
        this.y = 120;
      }
    }

    ensure(h) {
      if (this.y + h > PH - MARGIN - 50) this.newPage();
    }

    contentW() { return PW - MARGIN * 2; }

    /* Body text block, wrapped. Returns height used. */
    text(str, opts = {}) {
      const size = opts.size || 20;
      const weight = opts.weight || "normal";
      const color = opts.color || INK;
      const lineH = size * (opts.lineFactor || 1.45);
      const maxW = this.contentW() - (opts.indent || 0);
      const startX = this.rtl ? PW - MARGIN : MARGIN;

      this.ctx.font = font(size, weight);
      const lines = wrap(this.ctx, str, maxW);
      const h = lines.length * lineH;
      this.ensure(h);
      this.ctx.font = font(size, weight);
      this.ctx.fillStyle = color;
      this.ctx.textBaseline = "top";
      this.ctx.direction = this.rtl ? "rtl" : "ltr";
      this.ctx.textAlign = this.rtl ? "right" : "left";
      lines.forEach((l, i) => {
        this.ctx.fillText(l, startX + (this.rtl ? 0 : (opts.indent || 0)), this.y + i * lineH);
      });
      this.y += h;
      return h;
    }

    /* Small-caps section heading with accent bar */
    sectionTitle(str) {
      this.ensure(90);
      this.y += 20;
      const x = this.rtl ? PW - MARGIN : MARGIN;
      this.ctx.fillStyle = ACCENT;
      this.ctx.fillRect(this.rtl ? PW - MARGIN - 8 : MARGIN, this.y + 8, 8, 34);
      this.ctx.fillStyle = MUTED;
      this.ctx.font = font(19, "800");
      this.ctx.direction = this.rtl ? "rtl" : "ltr";
      this.ctx.textAlign = this.rtl ? "right" : "left";
      this.ctx.textBaseline = "top";
      this.ctx.fillText(String(str).toUpperCase(),
        this.rtl ? PW - MARGIN - 22 : MARGIN + 22, this.y);
      this.y += 52;
    }

    /* Remark heading: accent number badge (+ red defect tag if any) */
    remarkTitle(num, defectTag) {
      this.ensure(110);
      this.y += 16;
      const rtl = this.rtl;
      const numStr = `${num}.`;
      this.ctx.font = font(34, "800");
      const numW = this.ctx.measureText(numStr).width;

      this.ctx.fillStyle = ACCENT;
      this.ctx.textBaseline = "top";
      this.ctx.direction = rtl ? "rtl" : "ltr";
      this.ctx.textAlign = rtl ? "right" : "left";
      const nx = rtl ? PW - MARGIN : MARGIN;
      this.ctx.fillText(numStr, nx, this.y - 2);

      if (defectTag) {
        const tagStr = `· ${defectTag}`;
        this.ctx.font = font(22, "800");
        const tagW = this.ctx.measureText(tagStr).width;
        this.ctx.fillStyle = DANGER;
        const tx = rtl ? PW - MARGIN - numW - 18 : MARGIN + numW + 18;
        this.ctx.fillText(tagStr, tx, this.y + 8);
      }
      this.y += 56;
    }

    /* Thin horizontal rule */
    rule() {
      this.ensure(16);
      this.ctx.strokeStyle = LINE;
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.moveTo(MARGIN, this.y);
      this.ctx.lineTo(PW - MARGIN, this.y);
      this.ctx.stroke();
      this.y += 22;
    }

    fitImage(img, x, y, w, h) {
      const r = Math.min(w / img.width, h / img.height);
      const dw = img.width * r, dh = img.height * r;
      this.ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    }
  }

  /* ---------- photo grid (2 cols) ---------- */
  async function photoGrid(layout, photos, lang) {
    const cellW = (layout.contentW() - GUTTER) / 2;
    const imgH = cellW * 0.74;
    const capH = 52;

    for (let i = 0; i < photos.length; i += 2) {
      const row = photos.slice(i, i + 2);
      const cellH = imgH + capH + 14;
      layout.ensure(cellH);
      const top = layout.y;

      for (let k = 0; k < row.length; k++) {
        const p = row[k];
        const col = layout.rtl ? 1 - k : k;
        const x = MARGIN + col * (cellW + GUTTER);

        try {
          const img = await Img.loadImage(p.markedBlob || p.blob);
          layout.fitImage(img, x, top, cellW, imgH);
        } catch (e) {
          layout.ctx.fillStyle = SOFT;
          layout.ctx.fillRect(x, top, cellW, imgH);
          layout.ctx.strokeStyle = LINE;
          layout.ctx.strokeRect(x, top, cellW, imgH);
          layout.ctx.fillStyle = MUTED;
          layout.ctx.font = font(15, "500");
          layout.ctx.textAlign = "center";
          layout.ctx.textBaseline = "middle";
          layout.ctx.fillText(Lang.rt(lang, "report.photoMissing"), x + cellW / 2, top + imgH / 2);
        }

        const cap = p.caption || Lang.rt(lang, "report.photoNumber", i + k + 1);
        layout.ctx.font = font(15, "600");
        layout.ctx.fillStyle = MUTED;
        layout.ctx.textBaseline = "top";
        layout.ctx.direction = layout.rtl ? "rtl" : "ltr";
        layout.ctx.textAlign = layout.rtl ? "right" : "left";
        const capX = layout.rtl ? x + cellW : x;
        layout.ctx.fillText(ellipsize(layout.ctx, cap, cellW), capX, top + imgH + 8);
      }
      layout.y = top + cellH;
    }
    layout.y += 14;
  }

  /* ---------- defects ---------- */
  function defectRow(layout, d, lang) {
    const prioColor = { high: DANGER, medium: "#EA580C", low: "#16A34A" }[d.priority] || INK;
    const parts = [d.building, d.floor, d.room].filter(Boolean).join(" · ");
    const meta = `${Lang.rt(lang, "report.priority")}: ${tPrio(d.priority, lang)}  •  ${Lang.rt(lang, "report.status")}: ${tStatus(d.status, lang)}`;

    layout.text(d.title || "-", { size: 20, weight: "700" });
    if (parts) layout.text(parts, { size: 16, color: MUTED });
    if (d.description) layout.text(d.description, { size: 18 });
    layout.text(meta, { size: 15, weight: "700", color: prioColor });
    layout.y += 20;
  }

  /* Load cover background once (same-origin asset). */
  let _coverImg = null, _coverTried = false;
  function loadCoverImage() {
    if (_coverTried) return Promise.resolve(_coverImg);
    return new Promise(resolve => {
      const im = new Image();
      im.onload = () => { _coverImg = im; _coverTried = true; resolve(im); };
      im.onerror = () => { _coverTried = true; resolve(null); };
      im.src = "cover-bg.jpg";
    });
  }

  /* ---------- main ---------- */
  async function generate(visitId, lang, title) {
    const visit = await DB.get("visits", visitId);
    const project = await DB.get("projects", visit.projectId);
    const photos = await Store.photosOfVisit(visitId);
    const defects = await Store.defectsOfVisit(visitId);
    const remarks = await Store.remarksOfVisit(visitId);
    const tasks = (await DB.byIndex("tasks", "projectId", project.id))
      .filter(t => t.status !== "done");

    const cover = renderCover(project, visit, title, lang, await loadCoverImage());
    const headerDate = Lang.fmtDateTime(new Date(visit.date), lang);
    const L = new Layout(lang, { project: project.name, date: headerDate });

    if (visit.description && visit.description.trim()) {
      L.sectionTitle(Lang.rt(lang, "report.visitDescription"));
      L.text(visit.description, { size: 19 });
      L.y += 10;
    }

    for (let i = 0; i < remarks.length; i++) {
      const r = remarks[i];
      const rphotos = photos.filter(p => p.remarkId === r.id);
      const defectTag = r.kind === "defect" ? Lang.rt(lang, "report.defectTag") : null;
      L.remarkTitle(i + 1, defectTag);
      if (r.text && r.text.trim()) {
        L.text(r.text, { size: 19 });
        L.y += 8;
      }
      if (rphotos.length) await photoGrid(L, rphotos, lang);
    }

    const unassigned = photos.filter(p => !p.remarkId);
    if (unassigned.length) {
      L.sectionTitle(Lang.rt(lang, "report.photos"));
      await photoGrid(L, unassigned, lang);
    }

    if (defects.length) {
      L.sectionTitle(Lang.rt(lang, "report.defects"));
      defects.forEach(d => defectRow(L, d, lang));
    }

    if (tasks.length) {
      L.sectionTitle(Lang.rt(lang, "report.actions"));
      for (const t of tasks) {
        const meta = [
          t.dueDate ? Lang.fmtDate(new Date(t.dueDate), lang) : null,
          tStatus(t.status, lang)
        ].filter(Boolean).join("  •  ");
        L.text(`• ${t.description}`, { size: 18 });
        L.text(meta, { size: 15, color: MUTED });
        L.y += 14;
      }
    }

    // Sign-off
    L.y += 30;
    L.ensure(140);
    L.ctx.strokeStyle = LINE;
    L.ctx.lineWidth = 2;
    L.ctx.beginPath();
    L.ctx.moveTo(MARGIN, L.y); L.ctx.lineTo(PW - MARGIN, L.y);
    L.ctx.stroke();
    L.y += 26;
    L.text(Lang.rt(lang, "report.signoff"), { size: 18, color: MUTED });

    // Footers on all pages incl. cover
    const allPages = [cover, ...L.pages];
    const total = allPages.length;
    allPages.forEach((c, i) => {
      drawFooter(c.getContext("2d"), i + 1, total, lang);
    });

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    allPages.forEach((c, i) => {
      if (i > 0) doc.addPage();
      doc.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
    });

    const stamp = new Date(visit.date).toISOString().slice(0, 10);
    const safe = (project.name || "Project").replace(/[/\\?%*|"<>":]/g, "-");
    return {
      blob: doc.output("blob"),
      filename: `RapportVisite_${safe}_${stamp}_${lang}.pdf`
    };
  }

  return { generate };
})();
