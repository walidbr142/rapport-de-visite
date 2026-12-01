/* Views + hash router for SiteReport Web. */

const App = {
  el: null,
  modal: null,

  init() {
    App.el = document.getElementById("app");
    App.modal = document.getElementById("modal-root");
    window.addEventListener("hashchange", App.route);
  },

  // ---------- helpers ----------
  esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  },

  set(html) { App.el.innerHTML = html; },

  topbar(title, back) {
    return `<div class="topbar">
      ${back ? `<button class="btn-back" onclick="history.back()">‹</button>` : ""}
      <h1>${App.esc(title)}</h1></div>`;
  },

  thumbUrl(p) { return Img.url(p.thumbBlob || p.blob); },
  photoUrl(p) { return Img.url(p.markedBlob || p.blob); },

  prioBadge(p) { return `<span class="badge prio-${p}">${App.esc(tPrio(p))}</span>`; },
  statusBadge(s) { return `<span class="badge st-${s}">${App.esc(tStatus(s))}</span>`; },

  async confirm(title, message) {
    return new Promise(resolve => {
      App.modal.innerHTML = `
        <div class="modal-overlay"><div class="modal">
          <h2>${App.esc(title)}</h2>
          <p style="color:var(--muted)">${App.esc(message)}</p>
          <button class="btn danger" id="m-ok">${Lang.t("common.delete")}</button>
          <button class="btn secondary" id="m-cancel">${Lang.t("common.cancel")}</button>
        </div></div>`;
      App.modal.querySelector("#m-ok").onclick = () => { App.closeModal(); resolve(true); };
      App.modal.querySelector("#m-cancel").onclick = () => { App.closeModal(); resolve(false); };
    });
  },

  async prompt(title, placeholder) {
    return new Promise(resolve => {
      App.modal.innerHTML = `
        <div class="modal-overlay"><div class="modal">
          <h2>${App.esc(title)}</h2>
          <div class="field"><input id="m-input" placeholder="${App.esc(placeholder)}"></div>
          <button class="btn" id="m-ok">${Lang.t("common.add")}</button>
          <button class="btn secondary" id="m-cancel">${Lang.t("common.cancel")}</button>
        </div></div>`;
      const input = App.modal.querySelector("#m-input");
      Voice.attach(input);
      input.focus();
      App.modal.querySelector("#m-ok").onclick = () => { App.closeModal(); resolve(input.value); };
      App.modal.querySelector("#m-cancel").onclick = () => { App.closeModal(); resolve(null); };
    });
  },

  actionSheet(title, actions) {
    App.modal.innerHTML = `
      <div class="modal-overlay"><div class="modal action-list">
        <h2>${App.esc(title)}</h2>
        ${actions.map((a, i) =>
          `<button data-i="${i}" class="${a.danger ? "danger" : ""}">${App.esc(a.label)}</button>`).join("")}
        <button class="cancel" data-i="-1">${Lang.t("common.cancel")}</button>
      </div></div>`;
    App.modal.querySelectorAll("button").forEach(b => {
      b.onclick = () => {
        const i = parseInt(b.dataset.i, 10);
        App.closeModal();
        if (i >= 0 && actions[i].fn) actions[i].fn();
      };
    });
  },

  closeModal() { App.modal.innerHTML = ""; },

  busy(msg) {
    App.modal.innerHTML = `<div class="modal-overlay"><div class="modal">
      <div class="spinner">${App.esc(msg)}</div></div></div>`;
  },

  async download(blob, filename) {
    // Prefer native share sheet when available (HTTPS), else save to Files.
    try {
      const file = new File([blob], filename, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: filename });
        return;
      }
    } catch (e) { /* user cancelled or unsupported → fallback */ }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },

  /* Pick photos: opens camera (capture) or library input. */
  pickPhoto(source, cb) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/*";
    if (source === "camera") input.capture = "environment";
    else input.multiple = true;
    input.onchange = () => { cb(Array.from(input.files || [])); };
    input.click();
  },

  async getLocation() {
    if (!navigator.geolocation) return null;
    return new Promise(resolve => {
      navigator.geolocation.getCurrentPosition(
        pos => resolve(pos.coords),
        () => resolve(null),
        { timeout: 5000, maximumAge: 60000 });
    });
  },

  // ---------- Router ----------
  route() {
    const h = location.hash || "#/";
    const parts = h.replace(/^#\//, "").split("/").filter(Boolean);
    App.closeModal();
    const [a, b, c] = parts;

    if (!a) return App.viewProjects();
    if (a === "tasks") return App.viewTasks();
    if (a === "settings") return App.viewSettings();
    if (a === "new-project") return App.viewProjectForm(null);
    if (a === "project" && b && c === "edit") return App.viewProjectForm(b);
    if (a === "project" && b) return App.viewProject(b);
    if (a === "visit" && b) return App.viewVisit(b);
    if (a === "photo" && b) return App.viewPhoto(b);
    if (a === "markup" && b) return App.viewMarkup(b);
    if (a === "remark" && b) return App.viewRemark(b);
    if (a === "defect-new" && b) return App.viewDefectForm(b, null);
    if (a === "defect" && b) return App.viewDefectForm(null, b);
    if (a === "task-new") return App.viewTaskForm(null, b || null);
    if (a === "task" && b) return App.viewTaskForm(b);
    App.viewProjects();
  },

  setTab(name) {
    document.querySelectorAll("#tabbar a").forEach(el =>
      el.classList.toggle("active", el.dataset.tab === name));
  },

  // ================= PROJECTS =================
  async viewProjects() {
    App.setTab("projects");
    const projects = (await Store.listProjects()).sort((a, b) => b.createdAt - a.createdAt);
    const active = projects.filter(p => !p.isArchived);
    const archived = projects.filter(p => p.isArchived);

    const card = async p => {
      const visits = await Store.visitsOfProject(p.id);
      return `<div class="card clickable" onclick="location.hash='#/project/${p.id}'">
        <div class="card-title">${App.esc(p.name)}</div>
        ${p.client ? `<div class="card-sub">${App.esc(p.client)}</div>` : ""}
        <div class="card-meta"><span>📅 ${visits.length}</span></div>
      </div>`;
    };

    let html = App.topbar(Lang.t("projects.title"));
    if (!projects.length) {
      html += `<div class="empty">${Lang.t("projects.empty")}</div>`;
    } else {
      for (const p of active) html += await card(p);
      if (archived.length) {
        html += `<div class="section-title">${Lang.t("projects.archived")}</div>`;
        for (const p of archived) html += await card(p);
      }
    }
    html += `<button class="btn" onclick="location.hash='#/new-project'">＋ ${Lang.t("projects.new")}</button>`;
    App.set(html);
  },

  async viewProjectForm(id) {
    const p = id ? await Store.getProject(id) : null;
    App.set(`${App.topbar(Lang.t(p ? "project.edit" : "projects.new"), true)}
      <div class="card">
        <div class="field"><label>${Lang.t("project.name")}</label>
          <input id="f-name" value="${App.esc(p?.name)}"></div>
        <div class="field"><label>${Lang.t("project.client")}</label>
          <input id="f-client" value="${App.esc(p?.client)}"></div>
        <div class="field"><label>${Lang.t("project.address")}</label>
          <input id="f-address" value="${App.esc(p?.address)}"></div>
        <div class="field"><label>${Lang.t("project.description")}</label>
          <textarea id="f-desc">${App.esc(p?.description)}</textarea></div>
        <button class="btn" id="f-save">${Lang.t("common.save")}</button>
      </div>`);
    Voice.attach(App.el.querySelector("#f-desc"));
    App.el.querySelector("#f-save").onclick = async () => {
      const name = App.el.querySelector("#f-name").value.trim();
      if (!name) { App.el.querySelector("#f-name").focus(); return; }
      const data = {
        name,
        client: App.el.querySelector("#f-client").value,
        address: App.el.querySelector("#f-address").value,
        description: App.el.querySelector("#f-desc").value
      };
      let saved;
      if (p) { Object.assign(p, data); await Store.updateProject(p); saved = p; }
      else saved = await Store.createProject(data);
      location.hash = `#/project/${saved.id}`;
    };
  },

  async viewProject(id) {
    const p = await Store.getProject(id);
    if (!p) return App.viewProjects();
    const visits = await Store.visitsOfProject(id);
    const projTasks = (await Store.listTasks())
      .filter(t => t.projectId === id)
      .sort((a, b) => ({ inProgress: 0, open: 1, done: 2 }[a.status] - { inProgress: 0, open: 1, done: 2 }[b.status])
        || ((a.dueDate || Infinity) - (b.dueDate || Infinity)));

    let html = App.topbar(p.name, true);
    html += `<div class="card">
      ${p.client ? `<div class="kv"><span class="k">${Lang.t("project.client")}</span><span>${App.esc(p.client)}</span></div>` : ""}
      ${p.address ? `<div class="kv"><span class="k">${Lang.t("project.address")}</span><span>${App.esc(p.address)}</span></div>` : ""}
      <div class="kv"><span class="k">${Lang.t("visit.date")}</span><span>${Lang.fmtDate(new Date(p.createdAt))}</span></div>
      ${p.description ? `<div style="margin-top:8px;color:var(--muted)">${App.esc(p.description)}</div>` : ""}
    </div>`;

    html += `<button class="btn" id="new-visit">＋ ${Lang.t("visit.new")}</button>`;
    html += `<div class="section-title">${Lang.t("visit.section")}</div>`;

    if (!visits.length) {
      html += `<div class="empty">${Lang.t("visit.empty")}</div>`;
    } else {
      for (const v of visits) {
        const photoCount = (await DB.byIndex("photos", "visitId", v.id)).length;
        const defectCount = (await DB.byIndex("defects", "visitId", v.id)).length;
        html += `<div class="card clickable" onclick="location.hash='#/visit/${v.id}'">
          <div class="card-title">${Lang.fmtDateTime(new Date(v.date))}</div>
          <div class="card-meta">
            <span>📷 ${photoCount}</span><span>⚠️ ${defectCount}</span>
            ${v.endDate == null ? `<span class="badge open">${Lang.t("visit.inProgress")}</span>` : ""}
          </div>
        </div>`;
      }
    }

    html += `<div class="section-title">${Lang.t("tasks.title")}</div>`;
    if (!projTasks.length) {
      html += `<div class="empty">${Lang.t("tasks.empty")}</div>`;
    } else {
      for (const t of projTasks) {
        html += `<div class="card clickable" onclick="location.hash='#/task/${t.id}'">
          <div class="card-title ${t.status === "done" ? "strike" : ""}">${App.esc(t.description)}</div>
          <div class="card-meta">
            ${t.dueDate ? `<span>📅 ${Lang.fmtDate(new Date(t.dueDate))}</span>` : ""}
            ${App.statusBadge(t.status)}
          </div>
        </div>`;
      }
    }

    html += `<button class="btn secondary" id="proj-task" style="margin-top:10px">＋ ${Lang.t("tasks.new")}</button>`;
    html += `<div class="btn-row">
      <button class="btn secondary" id="proj-menu">${Lang.t("common.edit")} ⋯</button>
    </div>`;
    App.set(html);

    App.el.querySelector("#new-visit").onclick = async () => {
      const coords = await App.getLocation();
      const v = await Store.createVisit(id, coords);
      location.hash = `#/visit/${v.id}`;
    };
    App.el.querySelector("#proj-task").onclick = () =>
      location.hash = `#/task-new/${id}`;

    App.el.querySelector("#proj-menu").onclick = () => {
      App.actionSheet(p.name, [
        { label: `✏️ ${Lang.t("project.edit")}`, fn: () => location.hash = `#/project/${id}/edit` },
        { label: `📦 ${p.isArchived ? Lang.t("project.unarchive") : Lang.t("project.archive")}`,
          fn: async () => { p.isArchived = !p.isArchived; await Store.updateProject(p); App.viewProject(id); } },
        { label: `📤 ${Lang.t("project.export")}`, fn: () => App.exportProject(p) },
        { label: `🗑 ${Lang.t("project.delete")}`, danger: true, fn: async () => {
            if (await App.confirm(Lang.t("project.delete"), Lang.t("projects.deleteConfirm", p.name))) {
              await Store.deleteProjectCascade(id);
              location.hash = "#/";
            }
          } },
      ]);
    };
  },

  // ================= VISIT =================
  async viewVisit(id) {
    const v = await Store.getVisit(id);
    if (!v) return App.viewProjects();
    const photos = await Store.photosOfVisit(id);
    const remarks = await Store.remarksOfVisit(id);

    let html = App.topbar(Lang.fmtDate(new Date(v.date)), true);
    html += `<div class="card">
      <div class="kv"><span class="k">${Lang.t("visit.date")}</span><span>${Lang.fmtDateTime(new Date(v.date))}</span></div>
      ${v.endDate ? `<div class="kv"><span class="k">${Lang.t("visit.finished")}</span><span>${Lang.fmtDateTime(new Date(v.endDate))}</span></div>` : ""}
      ${v.lat != null ? `<div class="kv"><span class="k">${Lang.t("visit.location")}</span><span>${v.lat.toFixed(5)}, ${v.lon.toFixed(5)}</span></div>` : ""}
      ${v.endDate == null ? `<button class="btn" id="finish" style="margin-top:8px">✓ ${Lang.t("visit.finish")}</button>` : ""}
    </div>`;

    html += `<div class="section-title">${Lang.t("visit.description")}</div>
      <div class="card"><div class="field" style="margin:0">
        <textarea id="v-desc" placeholder="${App.esc(Lang.t("visit.descriptionPlaceholder"))}">${App.esc(v.description)}</textarea>
      </div></div>`;

    html += `<div class="section-title">${Lang.t("remarks.title")}</div>`;
    if (!remarks.length) {
      html += `<div class="empty">${Lang.t("remarks.empty")}</div>`;
    } else {
      remarks.forEach((r, i) => {
        const rphotos = Store.remarkPhotos(r, photos);
        const snippet = (r.text || "").replace(/\s+/g, " ").trim().slice(0, 60);
        html += `<div class="card clickable" onclick="location.hash='#/remark/${r.id}'">
          <div class="card-title">${Lang.t("remarks.remark")} ${i + 1}</div>
          ${snippet ? `<div class="card-sub">${App.esc(snippet)}${(r.text || "").length > 60 ? "…" : ""}</div>` : ""}
          <div class="card-meta"><span>📷 ${rphotos.length}</span></div>
        </div>`;
      });
    }
    html += `<button class="btn secondary" id="add-remark">${Lang.t("remarks.new")}</button>`;

    html += `<div class="section-title">${Lang.t("photos.title")}</div>`;
    if (photos.length) {
      html += `<div class="photo-grid">${photos.map(p =>
        `<img class="thumb" src="${App.thumbUrl(p)}" onclick="location.hash='#/photo/${p.id}'" loading="lazy">`
      ).join("")}</div>`;
    } else {
      html += `<div class="empty">${Lang.t("photos.empty")}</div>`;
    }
    html += `<button class="btn secondary" id="add-photo">📷 ${Lang.t("photos.add")}</button>`;

    html += `<div class="btn-row" style="margin-top:18px">
      <button class="btn" id="report">📄 ${Lang.t("report.create")}</button>
    </div>`;
    App.set(html);

    Voice.attach(App.el.querySelector("#v-desc"));

    const finish = App.el.querySelector("#finish");
    if (finish) finish.onclick = async () => {
      v.endDate = Date.now(); await Store.updateVisit(v); App.viewVisit(id);
    };

    App.el.querySelector("#v-desc").onchange = async e => {
      v.description = e.target.value; await Store.updateVisit(v);
    };

    App.el.querySelector("#add-photo").onclick = () => {
      App.actionSheet(Lang.t("photos.add"), [
        { label: `📷 ${Lang.t("photos.camera")}`, fn: () => App.pickPhoto("camera", files => App.ingestPhotos(id, files)) },
        { label: `🖼 ${Lang.t("photos.library")}`, fn: () => App.pickPhoto("library", files => App.ingestPhotos(id, files)) },
      ]);
    };

    App.el.querySelector("#add-remark").onclick = async () => {
      const r = await Store.createRemark(id);
      location.hash = `#/remark/${r.id}`;
    };

    App.el.querySelector("#report").onclick = () => App.reportSheet(v);
  },

  async ingestPhotos(visitId, files) {
    if (!files.length) return;
    App.busy(Lang.t("export.creating"));
    try {
      for (const f of files) await Store.addPhoto(visitId, f);
    } finally {
      App.closeModal();
      App.viewVisit(visitId);
    }
  },

  // ================= REMARK =================
  async viewRemark(id) {
    const r = await Store.getRemark(id);
    if (!r) { history.back(); return; }
    const remarks = await Store.remarksOfVisit(r.visitId);
    const photos = await Store.photosOfVisit(r.visitId);
    const num = remarks.findIndex(x => x.id === id) + 1;
    const attached = photos.filter(p => p.remarkId === r.id);

    let html = App.topbar(`${Lang.t("remarks.remark")} ${num}`, true);
    html += `<div class="card">
      <div class="field"><label>${Lang.t("remark.kind")}</label>
        <div class="pill-seg" id="rm-kind">
          <button data-k="remark" class="${r.kind !== "defect" ? "active" : ""}">${Lang.t("remark.kindSimple")}</button>
          <button data-k="defect" class="${r.kind === "defect" ? "active" : ""}">${Lang.t("remark.kindDefect")}</button>
        </div></div>
      <div class="field" style="margin:0"><textarea id="rm-text"
        placeholder="${App.esc(Lang.t("remarks.textPlaceholder"))}">${App.esc(r.text)}</textarea></div>
    </div>`;

    html += `<div class="section-title">${Lang.t("photos.title")}</div>`;
    if (attached.length) {
      html += `<div class="photo-grid">${attached.map(p => `
        <div class="rm-thumb"><img class="thumb" src="${App.thumbUrl(p)}"
          onclick="location.hash='#/photo/${p.id}'" loading="lazy">
        <button class="rm-x" data-p="${p.id}" title="${App.esc(Lang.t("remarks.detach"))}">✕</button>
        </div>`).join("")}</div>`;
    } else {
      html += `<div class="empty">${Lang.t("photos.empty")}</div>`;
    }
    html += `<button class="btn secondary" id="rm-add">📷 ${Lang.t("remarks.attach")}</button>`;
    html += `<button class="btn danger" id="rm-del" style="margin-top:10px">${Lang.t("remark.delete")}</button>`;
    App.set(html);

    const ta = App.el.querySelector("#rm-text");
    Voice.attach(ta);
    ta.onchange = async e => { r.text = e.target.value; await Store.updateRemark(r); };

    App.el.querySelectorAll("#rm-kind button").forEach(b => b.onclick = async () => {
      r.kind = b.dataset.k;
      App.el.querySelectorAll("#rm-kind button").forEach(x => x.classList.toggle("active", x === b));
      await Store.updateRemark(r);
    });

    App.el.querySelector("#rm-add").onclick = () => {
      App.actionSheet(Lang.t("remarks.attach"), [
        { label: `📷 ${Lang.t("photos.camera")}`, fn: () => App.pickPhoto("camera",
            async files => { for (const f of files) await Store.addPhoto(r.visitId, f, r.id); App.viewRemark(id); }) },
        { label: `🖼 ${Lang.t("photos.library")}`, fn: () => App.pickPhoto("library",
            async files => { for (const f of files) await Store.addPhoto(r.visitId, f, r.id); App.viewRemark(id); }) },
        { label: `🖼 ${Lang.t("remarks.fromVisit")}`, fn: () => App.pickVisitPhotos(r, photos) },
      ]);
    };

    App.el.querySelectorAll(".rm-x").forEach(b => b.onclick = async () => {
      const p = await Store.getPhoto(b.dataset.p);
      await Store.attachPhotoToRemark(p, null);
      App.viewRemark(id);
    });

    App.el.querySelector("#rm-del").onclick = async () => {
      if (await App.confirm(Lang.t("remark.delete"), Lang.t("remark.deleteConfirm"))) {
        await Store.deleteRemark(id);
        history.back();
      }
    };
  },

  /* Modal picker: attach existing visit photos to a remark (multi-select). */
  pickVisitPhotos(remark, photos) {
    const candidates = photos.filter(p => !p.remarkId);
    if (!candidates.length) {
      App.modal.innerHTML = `<div class="modal-overlay"><div class="modal">
        <p>${Lang.t("photos.empty")}</p>
        <button class="btn" onclick="App.closeModal()">OK</button></div></div>`;
      return;
    }
    const sel = new Set();
    App.modal.innerHTML = `
      <div class="modal-overlay"><div class="modal" style="max-height:75vh;overflow:auto">
        <h2>${Lang.t("remarks.select")}</h2>
        <div class="photo-grid">${candidates.map(p =>
          `<img class="thumb" data-p="${p.id}" src="${App.thumbUrl(p)}" loading="lazy">`).join("")}
        </div>
        <button class="btn" id="pk-ok" disabled>${Lang.t("remarks.confirm")} (0)</button>
        <button class="btn secondary" onclick="App.closeModal()">${Lang.t("common.cancel")}</button>
      </div></div>`;
    const ok = App.modal.querySelector("#pk-ok");
    const update = () => {
      ok.textContent = `${Lang.t("remarks.confirm")} (${sel.size})`;
      ok.disabled = !sel.size;
    };
    App.modal.querySelectorAll(".thumb").forEach(im => im.onclick = () => {
      const pid = im.dataset.p;
      if (sel.has(pid)) { sel.delete(pid); im.classList.remove("sel"); }
      else { sel.add(pid); im.classList.add("sel"); }
      update();
    });
    ok.onclick = async () => {
      for (const pid of sel) {
        const p = await Store.getPhoto(pid);
        await Store.attachPhotoToRemark(p, remark.id);
      }
      App.closeModal();
      App.viewRemark(remark.id);
    };
  },

  // ================= PHOTO =================
  async viewPhoto(id) {
    const p = await Store.getPhoto(id);
    if (!p) return App.viewProjects();
    const visit = await Store.getVisit(p.visitId);
    const siblings = visit ? await Store.visitsOfProject(visit.projectId) : [];

    let html = App.topbar(Lang.t("photos.title"), true);
    html += `<img class="photo-full" src="${App.photoUrl(p)}">`;
    html += `<div class="card" style="margin-top:12px">
      <div class="field" style="margin:0"><label>${Lang.t("photos.caption")}</label>
      <textarea id="p-cap" placeholder="${App.esc(Lang.t("photos.captionPlaceholder"))}">${App.esc(p.caption)}</textarea></div>
    </div>`;
    html += `<div class="btn-row">
      <button class="btn secondary" id="p-markup">✏️ ${Lang.t("photos.markup")}</button>
    </div>
    <div class="btn-row">
      <button class="btn secondary" id="p-move">📁 ${Lang.t("photos.moveToVisit")}</button>
      <button class="btn danger" id="p-del">🗑 ${Lang.t("photos.delete")}</button>
    </div>`;
    App.set(html);

    Voice.attach(App.el.querySelector("#p-cap"));

    App.el.querySelector("#p-cap").onchange = async e => {
      p.caption = e.target.value; await Store.updatePhoto(p);
    };
    App.el.querySelector("#p-markup").onclick = () => location.hash = `#/markup/${id}`;
    App.el.querySelector("#p-move").onclick = () => {
      const others = siblings.filter(v => v.id !== p.visitId);
      if (!others.length) return;
      App.actionSheet(Lang.t("photos.moveToVisit"), others.map(v => ({
        label: Lang.fmtDateTime(new Date(v.date)),
        fn: async () => { await Store.movePhoto(p, v.id); history.back(); }
      })));
    };
    App.el.querySelector("#p-del").onclick = async () => {
      if (await App.confirm(Lang.t("photos.delete"), Lang.t("photos.deleteConfirm"))) {
        await Store.deletePhoto(id);
        history.back();
      }
    };
  },

  // ================= MARKUP EDITOR =================
  async viewMarkup(id) {
    const p = await Store.getPhoto(id);
    if (!p) return App.viewProjects();

    const annotations = (p.annotations || []).map(a => ({ ...a }));
    let tool = "arrow";
    let color = "#E03131";
    let draft = null;

    const palette = ["#E03131", "#F08C00", "#2F9E44", "#1971C2", "#862E9C", "#1B1B1B"];
    const tools = [["arrow", "↗"], ["circle", "◯"], ["line", "╱"], ["text", "T"]];

    let html = App.topbar(Lang.t("markup.title"), true);
    html += `<div class="markup-stage" id="stage">
        <img id="mk-img" src="${Img.url(p.blob)}">
        <canvas id="mk-canvas"></canvas>
      </div>
      <div class="markup-tools">
        ${tools.map(([t, icon]) => `<button data-tool="${t}" class="${t === tool ? "active" : ""}" title="${Lang.t("markup." + t)}">${icon}</button>`).join("")}
      </div>
      <div class="markup-colors">
        ${palette.map(c => `<button data-color="${c}" style="background:${c}" class="${c === color ? "active" : ""}"></button>`).join("")}
      </div>
      <div class="markup-hint">${Lang.t("markup.hint")}</div>
      <div class="btn-row">
        <button class="btn secondary" id="mk-undo">↩ ${Lang.t("markup.undo")}</button>
        <button class="btn danger" id="mk-clear">🗑 ${Lang.t("markup.clear")}</button>
      </div>
      <button class="btn" id="mk-save">${Lang.t("common.save")}</button>`;
    App.set(html);

    const stage = App.el.querySelector("#stage");
    const img = App.el.querySelector("#mk-img");
    const canvas = App.el.querySelector("#mk-canvas");
    const ctx = canvas.getContext("2d");

    function imageRect() {
      // The <img> is aspect-fit inside the stage; displayed W equals stage W.
      const r = stage.getBoundingClientRect();
      const scale = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
      const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
      return { x: (r.width - w) / 2, y: (r.height - h) / 2, w, h, left: r.left, top: r.top };
    }

    function redraw() {
      const r = imageRect();
      canvas.width = r.w; canvas.height = r.h;
      canvas.style.width = r.w + "px"; canvas.style.height = r.h + "px";
      canvas.style.left = r.x + "px"; canvas.style.top = r.y + "px";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      annotations.forEach(a => Img.drawAnnotation(ctx, a, canvas.width, canvas.height));
      if (draft) Img.drawAnnotation(ctx, draft, canvas.width, canvas.height);
    }

    function norm(e) {
      const r = imageRect();
      const x = (e.clientX - r.left - r.x) / r.w;
      const y = (e.clientY - r.top - r.y) / r.h;
      return { x: Math.min(Math.max(x, 0), 1), y: Math.min(Math.max(y, 0), 1) };
    }

    let drawing = false, startPt = null;
    canvas.addEventListener("pointerdown", e => {
      canvas.setPointerCapture(e.pointerId);
      drawing = true; startPt = norm(e);
      if (tool !== "text") { draft = { type: tool, x0: startPt.x, y0: startPt.y, x1: startPt.x, y1: startPt.y, color }; }
      redraw();
    });
    canvas.addEventListener("pointermove", e => {
      if (!drawing || !draft) return;
      const pt = norm(e);
      draft.x1 = pt.x; draft.y1 = pt.y;
      redraw();
    });
    canvas.addEventListener("pointerup", async e => {
      drawing = false;
      const pt = norm(e);
      if (tool === "text") {
        const text = await App.prompt(Lang.t("markup.textPromptTitle"), Lang.t("markup.textPlaceholder"));
        if (text && text.trim()) {
          annotations.push({ type: "text", x0: startPt.x, y0: startPt.y, x1: startPt.x, y1: startPt.y, color, text: text.trim() });
        }
      } else if (draft) {
        if (Math.hypot(pt.x - startPt.x, pt.y - startPt.y) > 0.02) {
          draft.x1 = pt.x; draft.y1 = pt.y;
          annotations.push(draft);
        }
      }
      draft = null;
      redraw();
    });

    const onImgLoad = () => redraw();
    if (img.complete) redraw(); else img.onload = onImgLoad;
    window.addEventListener("resize", redraw);

    App.el.querySelectorAll("[data-tool]").forEach(b => b.onclick = () => {
      tool = b.dataset.tool;
      App.el.querySelectorAll("[data-tool]").forEach(x => x.classList.toggle("active", x === b));
    });
    App.el.querySelectorAll("[data-color]").forEach(b => b.onclick = () => {
      color = b.dataset.color;
      App.el.querySelectorAll("[data-color]").forEach(x => x.classList.toggle("active", x === b));
    });
    App.el.querySelector("#mk-undo").onclick = () => { annotations.pop(); redraw(); };
    App.el.querySelector("#mk-clear").onclick = () => { annotations.length = 0; redraw(); };
    App.el.querySelector("#mk-save").onclick = async () => {
      p.annotations = annotations;
      if (annotations.length) {
        p.markedBlob = await Img.renderMarked(p);
        p.thumbBlob = await Img.renderMarkedThumb(p);
      } else {
        p.markedBlob = null;
      }
      await Store.updatePhoto(p);
      history.back();
    };
  },

  // ================= DEFECTS =================
  async viewDefectForm(visitId, defectId) {
    let d = defectId ? await Store.getDefect(defectId) : null;
    const vid = d ? d.visitId : visitId;
    const photos = await Store.photosOfVisit(vid);

    App.set(`${App.topbar(Lang.t(d ? "common.edit" : "defects.new"), true)}
      <div class="card">
        <div class="field"><label>${Lang.t("defect.title")}</label>
          <input id="d-title" placeholder="${App.esc(Lang.t("defect.titlePlaceholder"))}" value="${App.esc(d?.title)}"></div>
        <div class="field"><label>${Lang.t("defect.description")}</label>
          <textarea id="d-desc">${App.esc(d?.description)}</textarea></div>
      </div>
      <div class="section-title">${Lang.t("defect.location")}</div>
      <div class="card">
        <div class="field"><label>${Lang.t("defect.building")}</label><input id="d-bld" value="${App.esc(d?.building)}"></div>
        <div class="field"><label>${Lang.t("defect.floor")}</label><input id="d-floor" value="${App.esc(d?.floor)}"></div>
        <div class="field"><label>${Lang.t("defect.room")}</label><input id="d-room" value="${App.esc(d?.room)}"></div>
      </div>
      <div class="card">
        <div class="field"><label>${Lang.t("defect.priority")}</label>
          <select id="d-prio">${["low", "medium", "high"].map(x =>
            `<option value="${x}" ${d?.priority === x ? "selected" : ""}>${App.esc(tPrio(x))}</option>`).join("")}
          </select></div>
        <div class="field"><label>${Lang.t("defect.status")}</label>
          <select id="d-status">${["open", "inProgress", "done"].map(x =>
            `<option value="${x}" ${d?.status === x ? "selected" : ""}>${App.esc(tStatus(x))}</option>`).join("")}
          </select></div>
        <div class="field"><label>${Lang.t("defect.photo")}</label>
          <select id="d-photo">
            <option value="">${Lang.t("common.none")}</option>
            ${photos.map(p => `<option value="${p.id}" ${d?.photoId === p.id ? "selected" : ""}>${App.esc(p.caption || Lang.fmtDateTime(new Date(p.createdAt)))}</option>`).join("")}
          </select></div>
      </div>
      <button class="btn" id="d-save">${Lang.t("common.save")}</button>
      ${d ? `<button class="btn danger" id="d-del" style="margin-top:10px">${Lang.t("defect.delete")}</button>` : ""}`);

    Voice.attach(App.el.querySelector("#d-desc"));

    App.el.querySelector("#d-save").onclick = async () => {
      const title = App.el.querySelector("#d-title").value.trim();
      if (!title) { App.el.querySelector("#d-title").focus(); return; }
      const data = {
        visitId: vid, title,
        description: App.el.querySelector("#d-desc").value,
        building: App.el.querySelector("#d-bld").value,
        floor: App.el.querySelector("#d-floor").value,
        room: App.el.querySelector("#d-room").value,
        priority: App.el.querySelector("#d-prio").value,
        status: App.el.querySelector("#d-status").value,
        photoId: App.el.querySelector("#d-photo").value || null
      };
      if (d) Object.assign(d, data);
      else d = data;
      await Store.saveDefect(d);
      location.hash = `#/visit/${vid}`;
    };

    const del = App.el.querySelector("#d-del");
    if (del) del.onclick = async () => {
      if (await App.confirm(Lang.t("defect.delete"), Lang.t("defect.deleteConfirm"))) {
        await Store.deleteDefect(d.id);
        location.hash = `#/visit/${vid}`;
      }
    };
  },

  // ================= TASKS =================
  _taskFilter: null,

  async viewTasks() {
    App.setTab("tasks");
    const tasks = await Store.listTasks();
    const order = { inProgress: 0, open: 1, done: 2 };
    const filtered = tasks
      .filter(t => !App._taskFilter || t.status === App._taskFilter)
      .sort((a, b) => (order[a.status] - order[b.status]) || ((a.dueDate || Infinity) - (b.dueDate || Infinity)));

    let html = App.topbar(Lang.t("tasks.title"));
    html += `<div class="pill-seg">
      <button data-f="" class="${!App._taskFilter ? "active" : ""}">${Lang.t("filter.all")}</button>
      ${["open", "inProgress", "done"].map(s =>
        `<button data-f="${s}" class="${App._taskFilter === s ? "active" : ""}">${App.esc(tStatus(s))}</button>`).join("")}
    </div>`;

    if (!filtered.length) {
      html += `<div class="empty">${Lang.t("tasks.empty")}</div>`;
    } else {
      for (const t of filtered) {
        const proj = t.projectId ? await Store.getProject(t.projectId) : null;
        const done = t.status === "done";
        html += `<div class="card">
          <div class="task-row">
            <button class="task-check ${done ? "done" : ""}" data-id="${t.id}">${done ? "✓" : ""}</button>
            <div style="flex:1" onclick="location.hash='#/task/${t.id}'">
              <div class="card-title ${done ? "strike" : ""}">${App.esc(t.description)}</div>
              <div class="card-meta">
                ${proj ? `<span>${App.esc(proj.name)}</span>` : ""}
                ${t.dueDate ? `<span>📅 ${Lang.fmtDate(new Date(t.dueDate))}</span>` : ""}
                ${App.statusBadge(t.status)}
              </div>
            </div>
          </div>
        </div>`;
      }
    }
    html += `<button class="btn" onclick="location.hash='#/task-new'">＋ ${Lang.t("tasks.new")}</button>`;
    App.set(html);

    App.el.querySelectorAll(".pill-seg button").forEach(b => b.onclick = () => {
      App._taskFilter = b.dataset.f || null; App.viewTasks();
    });
    App.el.querySelectorAll(".task-check").forEach(b => b.onclick = async () => {
      const t = await Store.getTask(b.dataset.id);
      t.status = t.status === "done" ? "open" : "done";
      await Store.saveTask(t);
      App.viewTasks();
    });
  },

  async viewTaskForm(id, presetProjectId) {
    const t = id ? await Store.getTask(id) : null;
    const projects = (await Store.listProjects()).filter(p => !p.isArchived);
    const pid = t?.projectId || presetProjectId || (projects[0] && projects[0].id);
    const defects = pid ? await Store.defectsOfProject(pid) : [];

    if (!t && !projects.length) {
      App.set(`${App.topbar(Lang.t("tasks.new"), true)}
        <div class="empty">${Lang.t("projects.empty")}</div>`);
      return;
    }

    App.set(`${App.topbar(Lang.t(t ? "common.edit" : "tasks.new"), true)}
      <div class="card">
        <div class="field"><label>${Lang.t("task.description")}</label>
          <textarea id="t-desc">${App.esc(t?.description)}</textarea></div>
        <div class="field"><label>${Lang.t("task.project")}</label>
          <select id="t-proj">${projects.map(p =>
            `<option value="${p.id}" ${pid === p.id ? "selected" : ""}>${App.esc(p.name)}</option>`).join("")}
          </select></div>
        <div class="field"><label>${Lang.t("task.defect")}</label>
          <select id="t-defect">
            <option value="">${Lang.t("task.none")}</option>
            ${defects.map(d => `<option value="${d.id}" ${t?.defectId === d.id ? "selected" : ""}>${App.esc(d.title)}</option>`).join("")}
          </select></div>
        <div class="field"><label>${Lang.t("task.dueDate")}</label>
          <input id="t-due" type="date" value="${t?.dueDate ? new Date(t.dueDate).toISOString().slice(0, 10) : ""}"></div>
        <div class="field"><label>${Lang.t("task.status")}</label>
          <select id="t-status">${["open", "inProgress", "done"].map(s =>
            `<option value="${s}" ${t?.status === s ? "selected" : ""}>${App.esc(tStatus(s))}</option>`).join("")}
          </select></div>
      </div>
      <button class="btn" id="t-save">${Lang.t("common.save")}</button>
      ${t ? `<button class="btn danger" id="t-del" style="margin-top:10px">${Lang.t("common.delete")}</button>` : ""}`);

    Voice.attach(App.el.querySelector("#t-desc"));

    App.el.querySelector("#t-proj").onchange = async e => {
      // refresh defect options when project changes
      const dd = await Store.defectsOfProject(e.target.value);
      const sel = App.el.querySelector("#t-defect");
      sel.innerHTML = `<option value="">${Lang.t("task.none")}</option>` +
        dd.map(x => `<option value="${x.id}">${App.esc(x.title)}</option>`).join("");
    };

    App.el.querySelector("#t-save").onclick = async () => {
      const desc = App.el.querySelector("#t-desc").value.trim();
      if (!desc) { App.el.querySelector("#t-desc").focus(); return; }
      const projId = App.el.querySelector("#t-proj").value;
      if (!projId) { App.el.querySelector("#t-proj").focus(); return; }
      const due = App.el.querySelector("#t-due").value;
      const data = {
        description: desc,
        projectId: projId,
        defectId: App.el.querySelector("#t-defect").value || null,
        dueDate: due ? new Date(due + "T00:00:00").getTime() : null,
        status: App.el.querySelector("#t-status").value
      };
      if (t) Object.assign(t, data);
      else Object.assign(data, {});
      await Store.saveTask(t ? t : data);
      location.hash = "#/tasks";
    };

    const del = App.el.querySelector("#t-del");
    if (del) del.onclick = async () => {
      await Store.deleteTask(t.id);
      location.hash = "#/tasks";
    };
  },

  // ================= REPORT =================
  async reportSheet(visit) {
    let lang = "fr";
    let titleTouched = false;
    const titleInput = () => App.modal.querySelector("#r-title");
    const setTitle = () => {
      titleInput().value = Lang.rt(lang, "report.defaultTitle");
    };
    App.modal.innerHTML = `
      <div class="modal-overlay"><div class="modal">
        <h2>${Lang.t("report.title")}</h2>
        <div class="field"><label>${Lang.t("report.titleLabel")}</label>
          <input id="r-title"></div>
        <div class="field"><label>${Lang.t("report.language")}</label></div>
        <div class="pill-seg">
          ${Lang.supported.map(l => `<button data-l="${l}" class="${l === lang ? "active" : ""}">${Lang.names[l]}</button>`).join("")}
        </div>
        <button class="btn" id="r-gen">${Lang.t("report.create")}</button>
        <button class="btn secondary" id="r-cancel">${Lang.t("common.cancel")}</button>
      </div></div>`;
    setTitle();
    titleInput().addEventListener("input", () => { titleTouched = true; });
    App.modal.querySelectorAll(".pill-seg button").forEach(b => b.onclick = () => {
      lang = b.dataset.l;
      App.modal.querySelectorAll(".pill-seg button").forEach(x => x.classList.toggle("active", x === b));
      if (!titleTouched) setTitle();
    });
    App.modal.querySelector("#r-cancel").onclick = () => App.closeModal();
    App.modal.querySelector("#r-gen").onclick = async () => {
      const title = titleInput().value.trim() || Lang.rt(lang, "report.defaultTitle");
      App.busy(Lang.t("report.generating"));
      try {
        const { blob, filename } = await PDF.generate(visit.id, lang, title);
        App.closeModal();
        await App.download(blob, filename);
      } catch (e) {
        console.error(e);
        App.closeModal();
        alert(Lang.t("report.error") + (e && e.message ? "\n" + e.message : ""));
      }
    };
  },

  // ================= EXPORT =================
  async exportProject(p) {
    App.busy(Lang.t("export.creating"));
    try {
      const visits = await Store.visitsOfProject(p.id);
      const tasks = (await DB.byIndex("tasks", "projectId", p.id));
      const files = [];
      const manifest = {
        formatVersion: 1, exportedAt: new Date().toISOString(),
        appVersion: "1.0.0",
        project: {
          id: p.id, name: p.name, client: p.client, address: p.address,
          description: p.description, createdAt: p.createdAt, isArchived: p.isArchived,
          visits: [], tasks: []
        }
      };

      for (const v of visits) {
        const photos = await Store.photosOfVisit(v.id);
        const defects = await Store.defectsOfVisit(v.id);
        const remarks = await Store.remarksOfVisit(v.id);
        const photoDTOs = [];
        for (const photo of photos) {
          const fileName = `photos/${photo.id}.jpg`;
          files.push({ name: fileName, data: new Uint8Array(await photo.blob.arrayBuffer()) });
          let markedName = null;
          if (photo.markedBlob) {
            markedName = `photos/${photo.id}_marked.jpg`;
            files.push({ name: markedName, data: new Uint8Array(await photo.markedBlob.arrayBuffer()) });
          }
          photoDTOs.push({
            id: photo.id, file: fileName, markedFile: markedName,
            remarkId: photo.remarkId || null,
            caption: photo.caption, annotations: photo.annotations,
            orderIndex: photo.orderIndex, createdAt: photo.createdAt
          });
        }
        manifest.project.visits.push({
          id: v.id, date: v.date, endDate: v.endDate, description: v.description,
          lat: v.lat, lon: v.lon,
          remarks: remarks.map(r => ({
            id: r.id, text: r.text, orderIndex: r.orderIndex, createdAt: r.createdAt
          })),
          photos: photoDTOs,
          defects: defects.map(d => ({
            id: d.id, title: d.title, description: d.description,
            building: d.building, floor: d.floor, room: d.room,
            priority: d.priority, status: d.status,
            createdAt: d.createdAt, photoId: d.photoId
          }))
        });
      }
      manifest.project.tasks = tasks.map(t => ({
        id: t.id, description: t.description, dueDate: t.dueDate,
        status: t.status, defectId: t.defectId
      }));

      files.unshift({
        name: "manifest.json",
        data: new TextEncoder().encode(JSON.stringify(manifest, null, 2))
      });

      const zipBytes = await Zip.build(files);
      const blob = new Blob([zipBytes], { type: "application/zip" });
      const stamp = new Date().toISOString().slice(0, 10);
      const safe = (p.name || "Project").replace(/[/\\?%*|"<>":]/g, "-");
      App.closeModal();
      await App.download(blob, `RapportVisite_${safe}_${stamp}.zip`);
    } catch (e) {
      console.error(e);
      App.closeModal();
      alert(Lang.t("export.error"));
    }
  },

  // ================= SETTINGS =================
  async viewSettings() {
    App.setTab("settings");

    let photosSize = 0;
    const photos = await DB.all("photos");
    photos.forEach(p => {
      photosSize += (p.blob?.size || 0) + (p.thumbBlob?.size || 0) + (p.markedBlob?.size || 0);
    });
    const fmt = n => n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.round(n / 1024) + " KB";

    App.set(`${App.topbar(Lang.t("settings.title"))}
      <div class="section-title">${Lang.t("settings.language")}</div>
      <div class="lang-list">
        ${Lang.supported.map(l => `<button data-lang="${l}">
          <span>${Lang.names[l]}</span>
          <span class="check">${Lang.current === l ? "✓" : ""}</span>
        </button>`).join("")}
      </div>
      <div class="section-title">${Lang.t("settings.storage")}</div>
      <div class="card">
        <div class="kv"><span class="k">${Lang.t("settings.photos")}</span><span>${fmt(photosSize)} (${photos.length})</span></div>
      </div>
      <div class="section-title">${Lang.t("settings.backup")}</div>
      <div class="card" id="backup-card">
        <p style="color:var(--muted);font-size:13px;margin:0">${Lang.t("settings.backupInfo")}</p>
        <div id="backup-list" style="margin-top:8px"><div class="kv"><span class="k">${Lang.t("settings.backupLast")}</span><span>…</span></div></div>
      </div>
      <div class="section-title">${Lang.t("settings.about")}</div>
      <div class="card">
        <div class="kv"><span class="k">${Lang.t("settings.version")}</span><span>1.0.0</span></div>
        <p style="color:var(--muted);font-size:13px;margin:10px 0 0">${Lang.t("settings.aboutText")}</p>
        <p style="color:var(--muted);font-size:13px;margin:6px 0 0">${Lang.t("settings.exportNote")}</p>
      </div>`);

    App.el.querySelectorAll("[data-lang]").forEach(b => b.onclick = () => {
      Lang.set(b.dataset.lang);
      App.applyI18n();
      App.viewSettings();
    });

    // Backup snapshots (pre-migration copies) — emergency restore.
    const snaps = await DB.snapshots();
    const list = App.el.querySelector("#backup-list");
    if (list) {
      if (!snaps.length) {
        list.innerHTML = `<p style="color:var(--muted);font-size:13px;margin:0">${Lang.t("settings.backupNone")}</p>`;
      } else {
        const s = snaps[0];
        const dateStr = new Date(s.ts).toLocaleString(Lang.localeTag());
        const total = Object.values(s.counts).reduce((a, b) => a + b, 0);
        list.innerHTML = `<div class="kv"><span class="k">${Lang.t("settings.backupLast")}</span><span>${dateStr} (${total})</span></div>
          <button class="btn secondary small" id="btn-restore" style="margin-top:10px">${Lang.t("settings.backupRestore")}</button>`;
        list.querySelector("#btn-restore").onclick = async ev => {
          if (!confirm(Lang.t("settings.backupConfirm", dateStr))) return;
          ev.target.disabled = true;
          ev.target.textContent = Lang.t("settings.backupRestoring");
          try {
            await DB.restore(s.ts);
            alert(Lang.t("settings.backupDone"));
            location.reload();
          } catch (err) {
            console.error(err);
            ev.target.disabled = false;
            ev.target.textContent = Lang.t("settings.backupRestore");
          }
        };
      }
    }
  },

  applyI18n() {
    document.querySelectorAll("[data-i18n]").forEach(el => {
      el.textContent = Lang.t(el.dataset.i18n);
    });
  }
};
