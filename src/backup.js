/* ---------------------------------------------------------------- backups (0.4)
   The whole vault as one zip file – before every GEDCOM import, and whenever Geir asks. By default in the vault's
   Backups folder; a setting (kept in this browser, like all settings) can point to a folder elsewhere, e.g. a USB stick.
   The app suggests a new backup when the last one is more than two weeks old. */
const BACKUP_FOLDER = "Backups", BACKUP_DAYS = 14;

/* ---- a small zip writer: deflate when the browser can, otherwise stored */
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
async function deflate(bytes) {
  if (typeof CompressionStream === "undefined") return null;
  try { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()); } catch { return null; }
}
function dosTime(d) { return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() }; }
async function makeZip(files) {   /* files: [{ name, bytes, date }] */
  const parts = [], central = []; let offset = 0;
  const enc = new TextEncoder();
  for (const f of files) {
    const name = enc.encode(f.name), crc = crc32(f.bytes), packed = f.bytes.length > 64 ? await deflate(f.bytes) : null;
    const useDeflate = packed && packed.length < f.bytes.length, data = useDeflate ? packed : f.bytes, { time, date } = dosTime(f.date || new Date());
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, useDeflate ? 8 : 0, true);
    h.setUint16(10, time, true); h.setUint16(12, date, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, f.bytes.length, true);
    h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(h.buffer, name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, useDeflate ? 8 : 0, true);
    c.setUint16(12, time, true); c.setUint16(14, date, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, f.bytes.length, true);
    c.setUint16(28, name.length, true); c.setUint32(42, offset, true);
    central.push(c.buffer, name);
    offset += 30 + name.length + data.length;
  }
  const size = central.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, e.buffer], { type: "application/zip" });
}

/* ---- settings (in this browser) */
async function backupSetting() { try { return (await idb("readonly", st => st.get("backupDir"))) || null; } catch { return null; } }
async function setBackupSetting(h) { try { await idb("readwrite", st => h ? st.put(h, "backupDir") : st.delete("backupDir")); } catch {} }
async function lastBackups() { try { return (await idb("readonly", st => st.get("lastBackup"))) || {}; } catch { return {}; } }
async function lastBackupOf(name) {
  const known = (await lastBackups())[name];
  if (known) return known;
  /* not recorded in this browser: look at the newest zip in the vault's Backups folder */
  try {
    const d = await vault.root.getDirectoryHandle(BACKUP_FOLDER); let newest = "";
    for await (const [n] of d.entries()) { const m = n.match(/(\d{4}-\d{2}-\d{2}) (\d{2})(\d{2})\.zip$/); if (m && `${m[1]}T${m[2]}:${m[3]}` > newest) newest = `${m[1]}T${m[2]}:${m[3]}`; }
    return newest || null;
  } catch { return null; }
}
const daysSince = iso => iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : Infinity;

/* ---- making one */
async function backupTarget(ask) {
  const h = await backupSetting();
  if (h) {
    if (await permitted(h, ask)) return { dir: h, where: `the folder <b>${esc(h.name)}</b>` };
    if (!ask) return null;
    throw new Error(`No permission to write to the backup folder "${h.name}".`);
  }
  return { dir: await vault.root.getDirectoryHandle(BACKUP_FOLDER, { create: true }), where: `the vault's <b>${BACKUP_FOLDER}</b> folder` };
}
async function backUpVault(onProgress, ask = true) {
  if (!vault.root) throw new Error("No vault is open.");
  const target = await backupTarget(ask);
  if (!target) throw new Error("The backup folder needs your permission again – press Back up now.");
  const files = [];
  const walk = async (dir, prefix) => {
    for await (const [name, h] of dir.entries()) {
      if (!prefix && name === BACKUP_FOLDER) continue;          /* never back up the backups */
      if (h.kind === "directory") await walk(h, prefix + name + "/");
      else { const f = await h.getFile(); files.push({ name: prefix + name, file: f }); }
    }
  };
  await walk(vault.root, "");
  const entries = [];
  for (let i = 0; i < files.length; i++) {
    entries.push({ name: files[i].name, bytes: new Uint8Array(await files[i].file.arrayBuffer()), date: new Date(files[i].file.lastModified) });
    if (onProgress && i % 200 === 0) onProgress(i, files.length);
  }
  const zip = await makeZip(entries), d = new Date();
  const fileName = `${safeFileName(vault.root.name)} backup ${todayISO()} ${pad2(d.getHours())}${pad2(d.getMinutes())}.zip`;
  await writeFile(await target.dir.getFileHandle(fileName, { create: true }), zip);
  const all = await lastBackups(); all[vault.root.name] = nowISO();
  try { await idb("readwrite", st => st.put(all, "lastBackup")); } catch {}
  return { fileName, where: target.where, count: entries.length, size: zip.size };
}
