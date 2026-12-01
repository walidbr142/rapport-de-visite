/* PDF report generator — canvas-based.
   Each A4 page is rendered into a canvas (browser handles Arabic
   shaping + RTL natively), then embedded as JPEG into a jsPDF doc.
   Report language is chosen per report, independent of UI language. */

const PDF = (() => {
  const PW = 1240, PH = 1754;          // A4 @ ~150 dpi
  const MARGIN = 90, FOOTER = 60;
  const GUTTER = 24;

  class Layout {
    constructor(lang) {
      this.lang = lang;
      this.rtl = Lang.isRTL(lang);
      this.pages = [];
      this.newPage();
    }

    newPage() {
      const c = document.createElement("canvas");
      c.width = PW; c.height = PH;
      this.ctx = c.getContext("2d");
      this.ctx.fillStyle = "#fff";
      this.ctx.fillRect(0, 0, PW, PH);
      this.pages.push(c);
      this.y = MARGIN;
    }

    ensure(h) {
      if (this.y + h > PH - MARGIN - FOOTER) this.newPage();
    }

    contentW() { return PW - MARGIN * 2; }

    font(size, weight = "normal") {
      return `${weight} ${size}px -apple-system, "Segoe UI", "Noto Sans Arabic", "Noto Naskh Arabic", sans-serif`;
    }

    /* Wrapped text. Returns height used. align: 'start'|'center' */
    text(str, opts = {}) {
      const size = opts.size || 20;
      const weight = opts.weight || "normal";
      const color = opts.color || "#1b1b1b";
      const x = opts.center ? PW / 2
        : (this.rtl ? PW - MARGIN : MARGIN);
      const lineH = size * (opts.lineFactor || 1.35);
      const maxW = this.contentW() - (opts.indent || 0);

      this.ctx.font = this.font(size, weight);
      const words = String(str).split(/\s+/);
      const lines = [];
      let line = "";
      for (const w of words) {
        const cand = line ? line + " " + w : w;
        if (this.ctx.measureText(cand).width > maxW && line) {
          lines.push(line); line = w;
        } else line = cand;
      }
      if (line) lines.push(line);

      const h = lines.length * lineH;
      this.ensure(h);
      this.ctx.font = this.font(size, weight);
      this.ctx.fillStyle = color;
      this.ctx.textBaseline = "top";
      this.ctx.direction = this.rtl ? "rtl" : "ltr";
      this.ctx.textAlign = opts.center ? "center" : (this.rtl ? "right" : "left");
      lines.forEach((l, i) => {
        this.ctx.fillText(l, opts.center ? PW / 2 : x + (this.rtl ? 0 : (opts.indent || 0)), this.y + i * lineH);
      });
      this.y += h;
      return h;
    }

    metaRow(label, value) {
      if (!value) return;
      this.ctx.font = this.font(15, "600");
      const lh = 22;
      this.ensure(lh * 2 + 6);
      this.ctx.fillStyle = "#6b7280";
      this.ctx.textBaseline = "top";
      this.ctx.textAlign = this.rtl ? "right" : "left";
      this.ctx.fillText(String(label).toUpperCase(), this.rtl ? PW - MARGIN : MARGIN, this.y);
      this.y += lh;
      this.ctx.font = this.font(19);
      this.ctx.fillStyle = "#1b1b1b";
      this.ctx.fillText(String(value), this.rtl ? PW - MARGIN : MARGIN, this.y);
      this.y += lh + 6;
    }

    rule() {
      this.ensure(10);
      this.ctx.strokeStyle = "#e5e7eb";
      this.ctx.lineWidth = 2;
      this.ctx.beginPath();
      this.ctx.moveTo(MARGIN, this.y);
      this.ctx.lineTo(PW - MARGIN, this.y);
      this.ctx.stroke();
      this.y += 16;
    }

    sectionTitle(str) {
      this.y += 14;
      this.text(str, { size: 26, weight: "bold" });
      this.y += 12;
    }

    fitImage(img, x, y, w, h) {
      const r = Math.min(w / img.width, h / img.height);
      const dw = img.width * r, dh = img.height * r;
      const dx = x + (w - dw) / 2, dy = y + (h - dh) / 2;
      this.ctx.drawImage(img, dx, dy, dw, dh);
    }
  }

  async function photoGrid(layout, photos, lang) {
    const cellW = (layout.contentW() - GUTTER) / 2;
    const imgH = cellW * 0.72;

    for (let i = 0; i < photos.length; i += 2) {
      const row = photos.slice(i, i + 2);
      // Pre-measure captions for row height
      const caps = row.map((p, k) =>
        (p.caption || Lang.rt(lang, "report.photoNumber", i + k + 1)));
      layout.ctx.font = layout.font(15);
      const capH = 44;
      const cellH = imgH + capH + 16;
      layout.ensure(cellH);

      const top = layout.y;
      for (let k = 0; k < row.length; k++) {
        const p = row[k];
        const col = layout.rtl ? 1 - k : k;
        const x = MARGIN + col * (cellW + GUTTER);

        try {
          const blob = p.markedBlob || p.blob;
          const img = await Img.loadImage(blob);
          layout.fitImage(img, x, top, cellW, imgH);
        } catch (e) {
          layout.ctx.fillStyle = "#e5e7eb";
          layout.ctx.fillRect(x, top, cellW, imgH);
          layout.ctx.fillStyle = "#6b7280";
          layout.ctx.font = layout.font(15);
          layout.ctx.textAlign = "center";
          layout.ctx.textBaseline = "middle";
          layout.ctx.fillText(Lang.rt(lang, "report.photoMissing"), x + cellW / 2, top + imgH / 2);
        }

        layout.ctx.font = layout.font(15);
        layout.ctx.fillStyle = "#6b7280";
        layout.ctx.textBaseline = "top";
        layout.ctx.direction = layout.rtl ? "rtl" : "ltr";
        layout.ctx.textAlign = layout.rtl ? "right" : "left";
        const capX = layout.rtl ? x + cellW : x;
        layout.ctx.fillText(caps[k], capX, top + imgH + 8);
      }
      layout.y = top + cellH;
    }
    layout.y += 10;
  }

  function defectRow(layout, d, lang) {
    const prioColor = { high: "#dc2626", medium: "#ea580c", low: "#16a34a" }[d.priority] || "#1b1b1b";
    const parts = [d.building, d.floor, d.room].filter(Boolean).join(" · ");
    const meta = `${Lang.rt(lang, "report.priority")}: ${tPrio(d.priority, lang)}  •  ${Lang.rt(lang, "report.status")}: ${tStatus(d.status, lang)}`;

    layout.text(d.title || "-", { size: 20, weight: "600" });
    if (parts) { layout.text(parts, { size: 16, color: "#6b7280" }); }
    if (d.description) { layout.text(d.description, { size: 17 }); }
    layout.text(meta, { size: 15, weight: "600", color: prioColor });
    layout.y += 16;
  }

  /* Main entry: generate report for visitId in lang → { blob, filename }
     title: custom report title shown at the top of page 1. */
  async function generate(visitId, lang, title) {
    const visit = await DB.get("visits", visitId);
    const project = await DB.get("projects", visit.projectId);
    const photos = await Store.photosOfVisit(visitId);
    const defects = await Store.defectsOfVisit(visitId);
    const remarks = await Store.remarksOfVisit(visitId);

    const L = new Layout(lang);

    // Header
    L.text(title || Lang.rt(lang, "report.defaultTitle"), { size: 48, weight: "bold" });
    L.y += 10;
    L.metaRow(Lang.rt(lang, "report.project"), project.name);
    L.metaRow(Lang.rt(lang, "report.client"), project.client);
    L.metaRow(Lang.rt(lang, "report.address"), project.address);
    L.metaRow(Lang.rt(lang, "report.visitDate"), Lang.fmtDateTime(new Date(visit.date), lang));
    L.metaRow(Lang.rt(lang, "report.generated"), Lang.fmtDateTime(new Date(), lang));
    if (visit.lat != null && visit.lon != null) {
      L.metaRow(Lang.rt(lang, "report.coordinates"),
        `${visit.lat.toFixed(5)}, ${visit.lon.toFixed(5)}`);
    }
    L.y += 10;
    L.rule();

    if (visit.description && visit.description.trim()) {
      L.sectionTitle(Lang.rt(lang, "report.visitDescription"));
      L.text(visit.description, { size: 18 });
      L.y += 8;
    }

    // Numbered remarks — each with its photos and description text.
    for (let i = 0; i < remarks.length; i++) {
      const r = remarks[i];
      const rphotos = photos.filter(p => p.remarkId === r.id);
      const kindTag = r.kind === "defect" ? ` · ${Lang.rt(lang, "report.defectTag")}` : "";
      L.ensure(140);
      L.sectionTitle(`${Lang.rt(lang, "report.remark")} ${i + 1}${kindTag}`);
      if (r.text && r.text.trim()) {
        L.text(r.text, { size: 19 });
        L.y += 6;
      }
      if (rphotos.length) await photoGrid(L, rphotos, lang);
    }

    // Photos not attached to any remark keep a generic section.
    const unassigned = photos.filter(p => !p.remarkId);
    if (unassigned.length) {
      L.sectionTitle(Lang.rt(lang, "report.photos"));
      await photoGrid(L, unassigned, lang);
    }

    if (defects.length) {
      L.sectionTitle(Lang.rt(lang, "report.defects"));
      defects.forEach(d => defectRow(L, d, lang));
    }

    // Footers with total page count
    const total = L.pages.length;
    L.pages.forEach((c, i) => {
      const ctx = c.getContext("2d");
      ctx.font = L.font(14);
      ctx.fillStyle = "#9ca3af";
      ctx.textBaseline = "top";
      ctx.direction = "ltr";
      ctx.textAlign = "center";
      ctx.fillText(Lang.rt(lang, "report.pageFormat", i + 1, total),
        PW / 2, PH - MARGIN - 10);
    });

    // Assemble PDF
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });
    L.pages.forEach((c, i) => {
      if (i > 0) doc.addPage();
      doc.addImage(c.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, 210, 297);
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
