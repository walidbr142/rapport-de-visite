/* Data access layer — all reads/writes through here.
   Mirrors the SwiftData model of the native app. */

const Store = {
  uuid() {
    return (crypto.randomUUID ? crypto.randomUUID()
      : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
          const r = Math.random() * 16 | 0;
          return (c === "x" ? r : (r & 0x3 | 0x8)).toString(16);
        }));
  },

  // ---------- Projects ----------
  listProjects: () => DB.all("projects"),
  getProject: id => DB.get("projects", id),

  async createProject(data) {
    const p = {
      id: Store.uuid(),
      name: (data.name || "").trim(),
      client: data.client || "",
      address: data.address || "",
      description: data.description || "",
      createdAt: Date.now(),
      isArchived: false
    };
    await DB.put("projects", p);
    return p;
  },

  updateProject: p => DB.put("projects", p),

  async deleteProjectCascade(projectId) {
    const visits = await DB.byIndex("visits", "projectId", projectId);
    for (const v of visits) await Store.deleteVisitCascade(v.id);
    const tasks = await DB.byIndex("tasks", "projectId", projectId);
    for (const t of tasks) await DB.del("tasks", t.id);
    await DB.del("projects", projectId);
  },

  // ---------- Visits ----------
  visitsOfProject: async projectId =>
    (await DB.byIndex("visits", "projectId", projectId)).sort((a, b) => b.date - a.date),
  getVisit: id => DB.get("visits", id),

  async createVisit(projectId, coords) {
    const v = {
      id: Store.uuid(), projectId,
      date: Date.now(), endDate: null,
      description: "",
      lat: coords ? coords.latitude : null,
      lon: coords ? coords.longitude : null
    };
    await DB.put("visits", v);
    return v;
  },

  updateVisit: v => DB.put("visits", v),

  async deleteVisitCascade(visitId) {
    const photos = await DB.byIndex("photos", "visitId", visitId);
    for (const p of photos) await DB.del("photos", p.id);
    const defects = await DB.byIndex("defects", "visitId", visitId);
    for (const d of defects) await Store.deleteDefect(d.id);
    await DB.del("visits", visitId);
  },

  // ---------- Photos ----------
  photosOfVisit: async visitId =>
    (await DB.byIndex("photos", "visitId", visitId)).sort((a, b) => a.orderIndex - b.orderIndex),
  getPhoto: id => DB.get("photos", id),

  async addPhoto(visitId, file, remarkId = null) {
    const { full, thumb } = await Img.prepare(file);
    const existing = await DB.byIndex("photos", "visitId", visitId);
    const p = {
      id: Store.uuid(), visitId, remarkId,
      blob: full, thumbBlob: thumb, markedBlob: null,
      caption: "", annotations: [],
      orderIndex: existing.length, createdAt: Date.now()
    };
    await DB.put("photos", p);
    return p;
  },

  updatePhoto: p => DB.put("photos", p),
  deletePhoto: id => DB.del("photos", id),

  async attachPhotoToRemark(photo, remarkId) {
    photo.remarkId = remarkId;
    await DB.put("photos", photo);
  },

  async movePhoto(photo, targetVisitId) {
    const target = await DB.byIndex("photos", "visitId", targetVisitId);
    photo.visitId = targetVisitId;
    photo.orderIndex = target.length;
    await DB.put("photos", photo);
  },

  // ---------- Defects ----------
  defectsOfVisit: async visitId =>
    (await DB.byIndex("defects", "visitId", visitId)).sort((a, b) => a.createdAt - b.createdAt),
  getDefect: id => DB.get("defects", id),

  async defectsOfProject(projectId) {
    const visits = await DB.byIndex("visits", "projectId", projectId);
    const out = [];
    for (const v of visits) out.push(...await DB.byIndex("defects", "visitId", v.id));
    return out;
  },

  async saveDefect(data) {
    const d = data.id ? data : { id: Store.uuid(), createdAt: Date.now(), ...data };
    await DB.put("defects", d);
    return d;
  },

  async deleteDefect(defectId) {
    // nullify task links
    const tasks = await DB.all("tasks");
    for (const t of tasks) {
      if (t.defectId === defectId) { t.defectId = null; await DB.put("tasks", t); }
    }
    await DB.del("defects", defectId);
  },

  // ---------- Tasks ----------
  listTasks: () => DB.all("tasks"),
  getTask: id => DB.get("tasks", id),

  async saveTask(data) {
    const t = data.id ? data : { id: Store.uuid(), createdAt: Date.now(), ...data };
    await DB.put("tasks", t);
    return t;
  },

  deleteTask: id => DB.del("tasks", id),

  // ---------- Remarks (numbered report sections) ----------
  remarksOfVisit: async visitId =>
    (await DB.byIndex("remarks", "visitId", visitId))
      .sort((a, b) => (a.orderIndex - b.orderIndex) || (a.createdAt - b.createdAt)),
  getRemark: id => DB.get("remarks", id),

  async createRemark(visitId) {
    const existing = await DB.byIndex("remarks", "visitId", visitId);
    const r = {
      id: Store.uuid(), visitId, text: "", kind: "remark",
      orderIndex: existing.length, createdAt: Date.now()
    };
    await DB.put("remarks", r);
    return r;
  },

  updateRemark: r => DB.put("remarks", r),

  /* Photos belonging to a remark. */
  remarkPhotos(remark, visitPhotos) {
    return visitPhotos.filter(p => p.remarkId === remark.id);
  },

  async deleteRemark(remarkId) {
    const photos = await DB.byIndex("photos", "remarkId", remarkId);
    for (const p of photos) { p.remarkId = null; await DB.put("photos", p); }
    await DB.del("remarks", remarkId);
  }
};
