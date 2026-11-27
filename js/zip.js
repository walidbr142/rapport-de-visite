/* Minimal ZIP writer (store method) — same format as the native version. */

const Zip = {
  _crcTable: null,

  crcTable() {
    if (Zip._crcTable) return Zip._crcTable;
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c;
    }
    Zip._crcTable = t;
    return t;
  },

  crc32(bytes) {
    const t = Zip.crcTable();
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc = t[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  },

  /* entries: [{ name: "path/in/zip", data: Uint8Array }] → Uint8Array */
  async build(entries) {
    const enc = new TextEncoder();
    const chunks = [];
    const central = [];
    let offset = 0;

    const u16 = v => { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v, true); return b; };
    const u32 = v => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v, true); return b; };

    const now = new Date();
    const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | ((now.getSeconds() / 2) | 0);
    const dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

    for (const e of entries) {
      const name = enc.encode(e.name);
      const data = e.data;
      const crc = Zip.crc32(data);

      const local = [
        u32(0x04034b50), u16(20), u16(0x0800), u16(0),
        u16(dosTime), u16(dosDate), u32(crc),
        u32(data.length), u32(data.length),
        u16(name.length), u16(0), name, data
      ];
      const localSize = local.reduce((s, c) => s + c.length, 0);
      central.push([
        u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0),
        u16(dosTime), u16(dosDate), u32(crc),
        u32(data.length), u32(data.length),
        u16(name.length), u16(0), u16(0), u16(0), u16(0), u32(0),
        u32(offset), name
      ]);
      chunks.push(...local);
      offset += localSize;
    }

    const centralStart = offset;
    let centralSize = 0;
    for (const rec of central) {
      chunks.push(...rec);
      centralSize += rec.reduce((s, c) => s + c.length, 0);
    }

    chunks.push(
      u32(0x06054b50), u16(0), u16(0),
      u16(entries.length), u16(entries.length),
      u32(centralSize), u32(centralStart), u16(0)
    );

    const total = chunks.reduce((s, c) => s + c.length, 0);
    const out = new Uint8Array(total);
    let pos = 0;
    for (const c of chunks) { out.set(c, pos); pos += c.length; }
    return out;
  }
};
