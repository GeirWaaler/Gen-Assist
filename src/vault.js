/* ---------------------------------------------------------------- the vault: one folder of Markdown notes per case
   Copies the Horizons approach: the folder handle is kept in IndexedDB, every write first checks that the
   file on disk is still the one we read, renames update links and keep the old name as an alias. */
const FOLDERS = { person: "Persons", source: "Sources", log: "Log", case: "" };
const vault = { root: null, notes: new Map(), byName: new Map(), byAlias: new Map(), writing: 0, scanning: false, demo: false };

const allNotes = () => [...vault.notes.values()].filter(n => !n.error);
const notesOf = type => allNotes().filter(n => n.type === type);
const caseNote = () => notesOf("case")[0] || null;
function resolve(target) {
  if (!target) return null;
  const k = String(target).trim().toLowerCase().replace(/\.md$/, "");
  const base = k.includes("/") ? k.split("/").pop() : k;
  return vault.byName.get(base) || vault.byAlias.get(base) || null;
}
const resolveProp = (n, key) => n ? resolve(firstLink(n.props[key])) : null;
const resolveList = (n, key) => n ? asList(n.props[key]).flatMap(linkTargets).map(resolve).filter(Boolean) : [];

/* every change to the notes bumps vault.version, so work that depends on them is only redone when something changed */
const memo = {};
function cached(name, fn) {
  const k = `${vault.version || 0}:${vault.syncVersion || 0}`;
  if (memo[name] && memo[name].k === k) return memo[name].v;
  const v = fn(); memo[name] = { k, v }; return v;
}
function indexNotes() {
  vault.version = (vault.version || 0) + 1;
  vault.byName.clear(); vault.byAlias.clear();
  for (const n of allNotes()) vault.byName.set(n.name.toLowerCase(), n);
  for (const n of allNotes()) for (const a of asList(n.props.aliases)) { const k = String(a).toLowerCase(); if (!vault.byName.has(k) && !vault.byAlias.has(k)) vault.byAlias.set(k, n); }
}

/* ---------------------------------------------------------------- remembered folders (IndexedDB) */
function idb(mode, fn) {
  return new Promise((res, rej) => {
    try {
      const rq = indexedDB.open("gen-assist", 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore("kv");
      rq.onsuccess = () => { try { const tx = rq.result.transaction("kv", mode); const r = fn(tx.objectStore("kv")); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); } catch (e) { rej(e); } };
      rq.onerror = () => rej(rq.error);
    } catch (e) { rej(e); }
  });
}
/* the recent vaults: [{ name, handle, opened }] – newest first */
async function recentVaults() { try { return (await idb("readonly", st => st.get("recent"))) || []; } catch { return []; } }
async function rememberVault(h) {
  if (vault.demo) return;
  const list = await recentVaults(), out = [{ name: h.name, handle: h, opened: Date.now() }];
  for (const v of list) { let same = false; try { same = await v.handle.isSameEntry(h); } catch {} if (!same) out.push(v); }
  try { await idb("readwrite", st => st.put(out.slice(0, 12), "recent")); } catch {}
}
async function forgetVault(i) { const list = await recentVaults(); list.splice(i, 1); try { await idb("readwrite", st => st.put(list, "recent")); } catch {} }
async function permitted(h, ask) {
  if (!h.queryPermission) return true;
  let p = await h.queryPermission({ mode: "readwrite" });
  if (p !== "granted" && ask) p = await h.requestPermission({ mode: "readwrite" });
  return p === "granted";
}

/* ---------------------------------------------------------------- reading */
async function readNoteFile(path, dirPath, dir, fileName, handle) {
  const file = await handle.getFile();
  const old = vault.notes.get(path);
  if (old && old.lastModified === file.lastModified && old.size === file.size) return false;
  const text = await file.text();
  const n = { path, dirPath, dir, handle, fileName, name: fileName.replace(/\.md$/i, ""), lastModified: file.lastModified, size: file.size, text };
  try { const p = parseNote(text); n.props = p.props; n.keys = p.keys; n.body = p.body; n.type = String(p.props.type || "note").toLowerCase(); }
  catch (e) { n.error = e.message; n.props = {}; n.keys = []; n.body = ""; n.type = "?"; }
  vault.notes.set(path, n);
  return true;
}
/* One note that can't be read (online-only in OneDrive, locked by another program) must never stop the
   whole read – before 0.7.1 it did, and the app went on with only the notes read so far. Try once more,
   then skip it and keep the copy read earlier, if any. The second try comes after all the
   other notes, so a few failures don't slow the read down. (0.7.1) */
async function readNoteSafe(f, failed) {
  try { return await readNoteFile(...f); }
  catch (e) { failed.push([f, e]); return false; }
}
/* How many notes the vault had the last time it was read in full – kept in the browser, to warn when far fewer turn up. */
function lastCount(name, n) {
  const k = "ga-count:" + name;
  try { if (n === undefined) return +localStorage.getItem(k) || 0; localStorage.setItem(k, String(n)); } catch (e) { return 0; }
}
/* Read the vault: first list every note, then read them 16 at a time. onProgress(done, total) lets the
   app show "Read x of N notes" – with 17,000 notes the first read takes a while. (0.4.1) */
async function scanVault(onProgress) {
  if (!vault.root || vault.scanning) return 0;
  vault.scanning = true;
  const root = vault.root;
  let changed = 0; const seen = new Set(), files = [], skipped = [], failed = [];
  try {
    const walk = async (dir, dirPath) => {
      try {
        for await (const [name, h] of dir.entries()) {
          if (name.startsWith(".") || (!dirPath && name === "Backups")) continue;      /* .obsidian, .trash, .genassist; the backups */
          const path = dirPath ? `${dirPath}/${name}` : name;
          if (h.kind === "directory") await walk(h, path);
          else if (/\.md$/i.test(name)) { seen.add(path); files.push([path, dirPath, dir, name, h]); if (onProgress && files.length % 500 === 0) onProgress(0, files.length, true); }
        }
      } catch (e) {                                                                  /* a folder that can't be listed: skip it, keep its notes we already have (0.7.1) */
        skipped.push({ path: dirPath || "(the vault folder)", folder: true, why: e.message || e.name });
        for (const p of vault.notes.keys()) if (p.startsWith(dirPath + "/")) seen.add(p);
      }
    };
    await walk(root, "");
    if (onProgress) onProgress(0, files.length);
    for (let i = 0; i < files.length; i += 16) {
      if (vault.root !== root) return 0;                                             /* another vault was opened meanwhile */
      const res = await Promise.all(files.slice(i, i + 16).map(f => readNoteSafe(f, failed)));
      changed += res.filter(Boolean).length;
      if (onProgress && (i % 400 === 0 || i + 16 >= files.length)) onProgress(Math.min(i + 16, files.length), files.length);
    }
    if (failed.length) {                                                             /* one more try for the notes that failed */
      await new Promise(r => setTimeout(r, 400));
      const again = []; changed += (await Promise.all(failed.map(([f]) => readNoteSafe(f, again)))).filter(Boolean).length;
      for (const [f, e] of again) skipped.push({ path: f[0], why: e.message || e.name });
    }
    if (vault.root !== root) return 0;
    for (const p of [...vault.notes.keys()]) if (!seen.has(p)) { vault.notes.delete(p); changed++; }
    vault.skipped = skipped; vault.found = files.length;
    indexNotes();
  } finally { vault.scanning = false; }
  return changed;
}

/* ---------------------------------------------------------------- writing */
class ConflictError extends Error { constructor(note) { super(`"${note.name}" was changed somewhere else (Obsidian or another PC) after it was read. It has been reloaded – please make your change again.`); this.note = note; } }
async function writeFile(handle, text) { const w = await handle.createWritable(); await w.write(text); await w.close(); }
async function dirFor(path, create = true) {
  let d = vault.root;
  for (const part of String(path).split("/").filter(Boolean)) d = await d.getDirectoryHandle(part, { create });
  return d;
}
async function writeLock(fn) { while (vault.writing) await new Promise(r => setTimeout(r, 20)); vault.writing++; try { return await fn(); } finally { vault.writing--; } }

/* Is the file on disk still the one we read? If not, re-read it and throw ConflictError. */
async function assertUnchanged(n) {
  const file = await n.handle.getFile();
  if (file.lastModified === n.lastModified && file.size === n.size) return;
  const text = await file.text();
  if (text === n.text) { n.lastModified = file.lastModified; n.size = file.size; return; }
  vault.notes.delete(n.path);
  await readNoteFile(n.path, n.dirPath, n.dir, n.fileName, n.handle); indexNotes();
  throw new ConflictError(vault.notes.get(n.path));
}
async function uniqueName(dir, base, taken) {
  for (let i = 1; ; i++) {
    const name = `${base}${i === 1 ? "" : ` (${i})`}.md`;
    if (taken && taken.has(name.toLowerCase())) continue;
    try { await dir.getFileHandle(name); } catch { return name; }
  }
}
/* a new note in the folder for its kind; returns the note */
async function createNote(type, base, props, keys, body, opts = {}) {
  return writeLock(async () => {
    const dirPath = opts.folder ?? FOLDERS[type] ?? "";
    const dir = dirPath ? await dirFor(dirPath) : vault.root;
    const fileName = await uniqueName(dir, safeFileName(base), opts.taken);
    if (opts.taken) opts.taken.add(fileName.toLowerCase());
    const handle = await dir.getFileHandle(fileName, { create: true });
    await writeFile(handle, serializeNote(props, keys, body));
    const path = dirPath ? `${dirPath}/${fileName}` : fileName;
    await readNoteFile(path, dirPath, dir, fileName, handle);
    if (!opts.noIndex) indexNotes();
    return vault.notes.get(path);
  });
}
/* change properties (and optionally the body) of a note – never without the conflict check */
async function saveNote(n, changes, body) {
  return writeLock(async () => {
    await assertUnchanged(n);
    const props = Object.assign({}, n.props, changes);
    for (const [k, v] of Object.entries(changes)) if (v === undefined) delete props[k];
    await writeFile(n.handle, serializeNote(props, n.keys, body === undefined ? n.body : body));
    vault.notes.delete(n.path);
    await readNoteFile(n.path, n.dirPath, n.dir, n.fileName, n.handle); indexNotes();
    return vault.notes.get(n.path);
  });
}
/* rename the file; every link to it follows, and the old name stays as an alias */
async function renameNote(n, newBase) {
  return writeLock(async () => {
    newBase = safeFileName(newBase);
    if (newBase === n.name) return { note: n, updated: 0, failed: [] };
    const clash = vault.byName.get(newBase.toLowerCase());
    if (clash && clash !== n) throw new Error(`There is already a note called "${newBase}".`);
    await assertUnchanged(n);
    const oldName = n.name, re = new RegExp(`\\[\\[${oldName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[\\]|#])`, "gi");
    const linkers = allNotes().filter(x => x !== n && linkTargets(x.text).some(t => t.toLowerCase() === oldName.toLowerCase()));
    const props = Object.assign({}, n.props);
    const al = asList(props.aliases).map(String); if (!al.some(a => a.toLowerCase() === oldName.toLowerCase())) props.aliases = [...al, oldName];
    const keys = n.keys.includes("aliases") ? n.keys : [...n.keys, "aliases"];
    const fileName = await uniqueName(n.dir, newBase), handle = await n.dir.getFileHandle(fileName, { create: true });
    await writeFile(handle, serializeNote(props, keys, n.body).replace(re, `[[${fileName.replace(/\.md$/, "")}`));
    await n.dir.removeEntry(n.fileName);
    vault.notes.delete(n.path);
    const path = n.dirPath ? `${n.dirPath}/${fileName}` : fileName;
    await readNoteFile(path, n.dirPath, n.dir, fileName, handle);
    let updated = 0; const failed = [];
    for (const l of linkers) {
      try {
        await assertUnchanged(l);
        const text = l.text.replace(re, `[[${fileName.replace(/\.md$/, "")}`);
        if (text !== l.text) { await writeFile(l.handle, text); vault.notes.delete(l.path); await readNoteFile(l.path, l.dirPath, l.dir, l.fileName, l.handle); updated++; }
      } catch { failed.push(l.name); }
    }
    indexNotes();
    return { note: vault.notes.get(path), updated, failed };
  });
}

/* ---------------------------------------------------------------- the vault check (0.2)
   An empty folder gets the standard folders straight away; a case vault that is missing one gets it back.
   A folder with other content and no case note is left alone (it may be the wrong folder). Only adds – never moves or deletes. */
async function folderIsEmpty() {
  for await (const [name] of vault.root.entries()) if (!name.startsWith(".")) return false;
  return true;
}
async function ensureFolders() {
  if (!vault.root) return [];
  if (!caseNote() && !(await folderIsEmpty())) return [];
  const added = [];
  for (const f of new Set(Object.values(FOLDERS).filter(Boolean))) {
    try { await vault.root.getDirectoryHandle(f); }
    catch { await vault.root.getDirectoryHandle(f, { create: true }); added.push(f); }
  }
  return added;
}

/* ---------------------------------------------------------------- a new case vault */
const CASE_KEYS = ["type", "title", "status", "question", "for", "mainPerson", "knownSide", "created"];
async function setUpVault(title, question, forWhom) {
  for (const f of Object.values(FOLDERS)) if (f) await dirFor(f);
  const props = { type: "case", title, status: "open", question, for: forWhom, mainPerson: "", knownSide: "", created: todayISO() };
  const body = "## Where we left off\n\n\n## Next steps\n\n- [ ] \n\n## Candidates for the father\n\n| Candidate | Status | Reason |\n| --- | --- | --- |\n";
  return createNote("case", title, props, CASE_KEYS, body);
}
/* a log entry, linked to the case */
async function addLog(title, result, details) {
  const c = caseNote();
  const props = { type: "log", date: todayISO(), case: c ? toLink(c.name) : "", result };
  return createNote("log", `${todayISO()} ${title}`, props, ["type", "date", "case", "result"], details);
}
