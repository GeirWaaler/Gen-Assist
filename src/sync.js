/* ---------------------------------------------------------------- Not yet on Ancestry (0.3)
   Ancestry can't merge a GEDCOM into an existing tree, so what is added or changed in Gen Assist has to be entered
   there by hand. The app keeps a snapshot of each person as Ancestry has them – taken at the GEDCOM import, and again
   when Geir ticks "Added to Ancestry" – in .genassist/ancestry-sync.json (a dot folder: Obsidian and the scan skip it).
   Only what goes into an Ancestry tree is compared: names, dates, places, emigration and family links. */
const SYNC_DIR = ".genassist", SYNC_NAME = "ancestry-sync.json";
const SYNC_FIELDS = [["givenName", "Given name"], ["patronymic", "Patronymic"], ["farmName", "Farm / surname"], ["sex", "Sex"],
  ["born", "Born"], ["birthPlace", "Birth place"], ["baptised", "Baptised"], ["died", "Died"], ["deathPlace", "Death place"], ["emigrated", "Emigrated"]];
const newGaId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
/* who a person is, whatever their note is called: the id Gen Assist gave them (or, for notes from 0.1–0.2, the GEDCOM id) */
const syncKey = n => n && n.props.gaId ? String(n.props.gaId) : n && n.props.gedcomId ? "g:" + n.props.gedcomId : "";
const refOf = p => p ? (syncKey(p) || "name:" + p.name) : "";
function personSnap(n) {
  const s = {};
  for (const [k] of SYNC_FIELDS) s[k] = String(n.props[k] ?? "").trim();
  s.father = refOf(fatherOf(n)); s.mother = refOf(motherOf(n));
  s.partners = resolveList(n, "partners").filter(p => p.type === "person").map(refOf).sort();
  return s;
}
async function readSync() {
  try {
    const d = await vault.root.getDirectoryHandle(SYNC_DIR);
    const j = JSON.parse(await (await (await d.getFileHandle(SYNC_NAME)).getFile()).text());
    return j && j.people ? j : { people: {} };
  } catch { return null; }
}
async function writeSync(sync) {
  return writeLock(async () => {
    const d = await vault.root.getDirectoryHandle(SYNC_DIR, { create: true });
    await writeFile(await d.getFileHandle(SYNC_NAME, { create: true }), JSON.stringify(sync, null, 1));
    vault.sync = sync; vault.syncVersion = (vault.syncVersion || 0) + 1;
  });
}
/* the snapshot for people as they are now (after a GEDCOM import, or the first time a vault from 0.1–0.2 is opened) */
async function snapPeople(notes) {
  const sync = (await readSync()) || { people: {} };
  for (const n of notes) { const k = syncKey(n); if (k) sync.people[k] = personSnap(n); }
  sync.updated = nowISO();
  await writeSync(sync);
}
async function ensureSync() {
  vault.sync = await readSync(); vault.syncVersion = (vault.syncVersion || 0) + 1;
  if (!vault.sync && notesOf("person").some(syncKey)) await snapPeople(notesOf("person"));   /* a vault from before 0.3: what's there now counts as on Ancestry */
  if (!vault.sync) vault.sync = { people: {} };
}

/* what differs from the snapshot: [{ n, kind: "new" | "changed", changes: [text] }] */
function ancestryList() { return cached("ancestry", ancestryListNow); }
function ancestryListNow() {
  const sync = vault.sync || { people: {} }, keyed = new Map();
  for (const p of notesOf("person")) { const k = syncKey(p); if (k) keyed.set(k, p); }
  const label = ref => { if (!ref) return "none"; const p = ref.startsWith("name:") ? resolve(ref.slice(5)) : keyed.get(ref); return p ? nameOf(p) + (lifeOf(p) ? ` (${lifeOf(p)})` : "") : "someone no longer in the vault"; };
  const out = [];
  for (const n of notesOf("person")) {
    const k = syncKey(n), old = k && sync.people[k];
    if (!old) { out.push({ n, kind: "new", changes: [] }); continue; }
    const now = personSnap(n), changes = [];
    for (const [f, l] of SYNC_FIELDS) if ((old[f] || "") !== now[f]) changes.push(`${l}: ${old[f] || "–"} → ${now[f] || "–"}`);
    if ((old.father || "") !== now.father) changes.push(`Father: ${label(old.father)} → ${label(now.father)}`);
    if ((old.mother || "") !== now.mother) changes.push(`Mother: ${label(old.mother)} → ${label(now.mother)}`);
    const op = asList(old.partners), np = now.partners;
    for (const r of np.filter(x => !op.includes(x))) changes.push(`New partner: ${label(r)}`);
    for (const r of op.filter(x => !np.includes(x))) changes.push(`Partner removed: ${label(r)}`);
    if (changes.length) out.push({ n, kind: "changed", changes });
  }
  return out.sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "new" ? -1 : 1) || byBirth(a.n, b.n));
}
/* "Added to Ancestry": the person as they are now becomes the snapshot */
async function markOnAncestry(n) {
  if (!syncKey(n)) n = await saveNote(n, { gaId: newGaId() });
  const sync = vault.sync || { people: {} };
  sync.people[syncKey(n)] = personSnap(n); sync.updated = nowISO();
  await writeSync(sync);
}
