/* ---------------------------------------------------------------- GEDCOM import
   Reads a GEDCOM 5.5 / 5.5.1 file (as exported by Ancestry, MyHeritage, Geni, FamilySearch …) into
   individuals and families, then turns each individual into a person note. */

/* the text, whatever the file's encoding: UTF-8 (with or without BOM), UTF-16, or Windows-1252/ANSI */
function decodeGedcom(buf) {
  const b = new Uint8Array(buf);
  if (b[0] === 0xFF && b[1] === 0xFE) return { text: new TextDecoder("utf-16le").decode(b), enc: "UTF-16" };
  if (b[0] === 0xFE && b[1] === 0xFF) return { text: new TextDecoder("utf-16be").decode(b), enc: "UTF-16" };
  const head = new TextDecoder("latin1").decode(b.slice(0, 4000));
  const ch = (head.match(/\n\s*1\s+CHAR\s+(\S+)/i) || [])[1] || "";
  if (/ANSI|WINDOWS|1252|IBMPC|ASCII/i.test(ch) && !/UTF/i.test(ch)) return { text: new TextDecoder("windows-1252").decode(b), enc: ch.toUpperCase() };
  try { return { text: new TextDecoder("utf-8", { fatal: true }).decode(b), enc: ch.toUpperCase() || "UTF-8" }; }
  catch { return { text: new TextDecoder("windows-1252").decode(b), enc: (ch || "unknown").toUpperCase() + " (read as Windows-1252)", odd: true }; }
}

/* lines → a tree of records: { tag, xref, value, kids: [] } */
function parseGedcomTree(text) {
  const top = [], stack = [];
  for (const raw of text.replace(/^﻿/, "").split(/\r\n|\r|\n/)) {
    const line = raw.replace(/^\s+/, "");
    if (!line) continue;
    const m = line.match(/^(\d+)\s+(?:(@[^@]+@)\s+)?(\S+)(?:\s(.*))?$/);
    if (!m) continue;
    const level = +m[1], node = { tag: m[3].toUpperCase(), xref: m[2] || "", value: m[4] ?? "", kids: [] };
    if (node.tag === "CONC" || node.tag === "CONT") {
      const parent = stack[level - 1];
      if (parent) parent.value += (node.tag === "CONT" ? "\n" : "") + node.value;
      continue;
    }
    stack.length = level; stack[level] = node;
    if (level === 0) top.push(node); else if (stack[level - 1]) stack[level - 1].kids.push(node);
  }
  return top;
}
const kid = (n, tag) => n && n.kids.find(k => k.tag === tag);
const kids = (n, tag) => n ? n.kids.filter(k => k.tag === tag) : [];
const val = (n, tag) => { const k = kid(n, tag); return k ? k.value.trim() : ""; };

/* GEDCOM dates → ISO where they are exact, readable text otherwise */
const MONTHS = { JAN: "01", FEB: "02", MAR: "03", APR: "04", MAY: "05", JUN: "06", JUL: "07", AUG: "08", SEP: "09", OCT: "10", NOV: "11", DEC: "12" };
function gedDate(s) {
  s = String(s || "").trim().toUpperCase().replace(/\s+/g, " ");
  if (!s) return "";
  const one = t => {
    let m = t.match(/^(\d{1,2}) ([A-Z]{3}) (\d{3,4})$/); if (m && MONTHS[m[2]]) return `${m[3].padStart(4, "0")}-${MONTHS[m[2]]}-${pad2(m[1])}`;
    m = t.match(/^([A-Z]{3}) (\d{3,4})$/); if (m && MONTHS[m[1]]) return `${m[2].padStart(4, "0")}-${MONTHS[m[1]]}`;
    m = t.match(/^(\d{3,4})$/); if (m) return m[1];
    return t.toLowerCase();
  };
  let m = s.match(/^(ABT|ABOUT|CIRCA|CA|EST|CAL|BEF|AFT)\.? (.+)$/);
  if (m) return `${{ ABT: "abt.", ABOUT: "abt.", CIRCA: "abt.", CA: "abt.", EST: "est.", CAL: "calc.", BEF: "bef.", AFT: "aft." }[m[1]]} ${one(m[2])}`;
  m = s.match(/^BET (.+) AND (.+)$/); if (m) return `${one(m[1])}–${one(m[2])}`;
  m = s.match(/^FROM (.+) TO (.+)$/); if (m) return `${one(m[1])}–${one(m[2])}`;
  return one(s);
}

/* "Gravråk, Melhus, Sør-Trøndelag, Norway" → farm, parish, county (a best guess – editable later) */
const COUNTRIES = /^(norway|norge|noreg|sweden|sverige|denmark|danmark|usa|united states( of america)?|america)$/i;
function placeParts(place) {
  const parts = String(place || "").split(",").map(s => s.trim()).filter(Boolean);
  if (parts.length > 1 && COUNTRIES.test(parts[parts.length - 1])) parts.pop();
  if (parts.length >= 3) return { farm: parts[0], parish: parts[1], county: parts[parts.length - 1] };
  if (parts.length === 2) return { farm: "", parish: parts[0], county: parts[1] };
  return { farm: "", parish: parts[0] || "", county: "" };
}

/* "Ole Olsen /Tronstad/" → given Ole, patronymic Olsen, farm name Tronstad */
const PATRONYMIC = /(sen|søn|sön|son|ssøn|datter|dotter|dtr\.?|dattr)$/i;
function splitName(nameRec) {
  const raw = nameRec ? nameRec.value : "";
  let given = val(nameRec, "GIVN"), surname = val(nameRec, "SURN");
  const m = raw.match(/^([^/]*)\/([^/]*)\/?(.*)$/);
  if (!given && !surname) {
    if (m) { given = m[1].trim(); surname = m[2].trim(); } else given = raw.trim();
  }
  let patronymic = "", farm = surname;
  const g = given.split(/\s+/).filter(Boolean);
  if (g.length > 1 && PATRONYMIC.test(g[g.length - 1])) patronymic = g.pop();
  if (!patronymic && farm && PATRONYMIC.test(farm) && !/\s/.test(farm)) { patronymic = farm; farm = ""; }
  return { given: g.join(" "), patronymic, farm };
}

function parseGedcom(text) {
  const recs = parseGedcomTree(text);
  const indi = new Map(), fam = new Map(), warnings = [];
  for (const r of recs) {
    if (r.tag === "INDI" && r.xref) indi.set(r.xref, r);
    else if (r.tag === "FAM" && r.xref) fam.set(r.xref, r);
  }
  const head = recs.find(r => r.tag === "HEAD");
  const source = head ? (val(kid(head, "SOUR"), "NAME") || val(head, "SOUR")) : "";
  const event = (r, ...tags) => { for (const t of tags) { const e = kid(r, t); if (e) return { date: gedDate(val(e, "DATE")), place: val(e, "PLAC"), tag: t }; } return null; };
  const persons = new Map();
  for (const [id, r] of indi) {
    const nm = splitName(kid(r, "NAME"));
    const birth = event(r, "BIRT"), bapt = event(r, "CHR", "BAPM"), death = event(r, "DEAT"), burial = event(r, "BURI"), emig = event(r, "EMIG");
    persons.set(id, { id, ...nm, sex: val(r, "SEX").toUpperCase().slice(0, 1), birth, bapt, death, burial, emig,
      famc: kids(r, "FAMC").map(k => ({ fam: k.value.trim(), pedi: val(k, "PEDI").toLowerCase() })), fams: kids(r, "FAMS").map(k => k.value.trim()),
      note: kids(r, "NOTE").map(k => k.value.startsWith("@") ? "" : k.value).filter(Boolean).join("\n\n") });
  }
  const families = new Map();
  for (const [id, r] of fam) {
    const f = { id, husb: val(r, "HUSB"), wife: val(r, "WIFE"), chil: kids(r, "CHIL").map(k => k.value.trim()), marr: event(r, "MARR") };
    for (const p of [f.husb, f.wife, ...f.chil]) if (p && !persons.has(p)) warnings.push(`Family ${id} points to ${p}, who isn't in the file.`);
    families.set(id, f);
  }
  /* parents: the first birth family (not adopted/foster); partners: the other spouse in each own family */
  for (const p of persons.values()) {
    const fc = p.famc.find(x => !/adopt|foster/.test(x.pedi)) || p.famc[0];
    const f = fc && families.get(fc.fam);
    p.father = f && persons.has(f.husb) ? f.husb : ""; p.mother = f && persons.has(f.wife) ? f.wife : "";
    p.partners = [];
    for (const fid of p.fams) { const f2 = families.get(fid); if (!f2) continue; const o = f2.husb === p.id ? f2.wife : f2.husb; if (o && persons.has(o) && !p.partners.includes(o)) p.partners.push(o); }
    /* a child listed only in the family record (no FAMC on the person) */
  }
  for (const f of families.values()) for (const c of f.chil) {
    const p = persons.get(c); if (!p || p.father || p.mother) continue;
    p.father = persons.has(f.husb) ? f.husb : ""; p.mother = persons.has(f.wife) ? f.wife : "";
  }
  return { persons, families, warnings, source };
}

/* the note name: full name + birth (or baptism) year */
function personDisplayName(p) {
  return [p.given || p.givenName, p.patronymic, p.farm || p.farmName].filter(Boolean).join(" ").replace(/\s+/g, " ").trim() || "Unknown";
}
const PERSON_KEYS = ["type", "givenName", "patronymic", "farmName", "sex", "born", "birthPlace", "birthFarm", "birthParish", "birthCounty",
  "baptised", "died", "deathPlace", "father", "mother", "partners", "emigrated", "treeLinks",
  "cM", "segments", "estRelationship", "dnaCompany", "dnaUsername", "cluster", "groups", "sharedMatches", "thread", "hunch", "gedcomId", "gaId", "created", "aliases"];
function personProps(p, nameOf) {
  const birth = p.birth || p.bapt, bp = placeParts(birth ? birth.place : "");
  return {
    type: "person", givenName: p.given, patronymic: p.patronymic, farmName: p.farm, sex: p.sex,
    born: birth ? birth.date : "", birthPlace: birth ? birth.place : "", birthFarm: bp.farm, birthParish: bp.parish, birthCounty: bp.county,
    baptised: p.bapt ? p.bapt.date : "",
    died: p.death ? p.death.date : (p.burial ? p.burial.date : ""), deathPlace: p.death ? p.death.place : (p.burial ? p.burial.place : ""),
    father: p.father ? toLink(nameOf(p.father)) : "", mother: p.mother ? toLink(nameOf(p.mother)) : "",
    partners: p.partners.map(x => toLink(nameOf(x))),
    emigrated: p.emig ? [yearOf(p.emig.date), p.emig.place].filter(Boolean).join(" ") : "",
    treeLinks: [], cM: "", segments: "", estRelationship: "", dnaCompany: "", dnaUsername: "", cluster: "", groups: [], sharedMatches: [], thread: "", hunch: "",
    gedcomId: p.id.replace(/@/g, ""), gaId: newGaId(), created: todayISO(), aliases: [],
  };
}

/* What an import would do: the note name for each person, and who is already in the vault (same name) */
function planImport(g) {
  const names = new Map(), taken = new Set(allNotes().map(n => n.name.toLowerCase())), plannedNames = new Set(), existing = new Map();
  for (const p of g.persons.values()) {
    const year = yearOf((p.birth || p.bapt || {}).date);
    const base = safeFileName(personDisplayName(p) + (year ? " " + year : ""));
    const already = vault.byName.get(base.toLowerCase());
    if (already && already.type === "person" && !plannedNames.has(base.toLowerCase())) { existing.set(p.id, already); names.set(p.id, already.name); plannedNames.add(base.toLowerCase()); continue; }
    let name = base;
    for (let i = 2; taken.has(name.toLowerCase()) || plannedNames.has(name.toLowerCase()); i++) name = `${base} (${i})`;
    plannedNames.add(name.toLowerCase()); names.set(p.id, name);
  }
  return { names, existing };
}
async function importGedcom(g, fileName, onProgress) {
  const plan = planImport(g), nameOf = id => plan.names.get(id);
  let made = 0, i = 0; const created = [];
  const total = g.persons.size;
  for (const p of g.persons.values()) {
    i++;
    if (!plan.existing.has(p.id)) {
      const body = p.note ? `## Notes from the GEDCOM file\n\n${p.note}` : "";
      created.push(await createNote("person", nameOf(p.id), personProps(p, nameOf), PERSON_KEYS, body, { noIndex: true }));
      made++;
    }
    if (onProgress && (i % 25 === 0 || i === total)) onProgress(i, total);
  }
  indexNotes();
  await snapPeople(created.map(n => vault.notes.get(n.path)).filter(Boolean));   /* these are on Ancestry (or wherever the file came from) as they are now */
  const details = [`Imported **${fileName}**${g.source ? ` (from ${g.source})` : ""}.`, "",
    `- ${plural(made, "new person note")}`, `- ${plural(plan.existing.size, "person")} already in the vault (same name and year) – left as they were`,
    `- ${plural(g.families.size, "family")} read`];
  if (g.warnings.length) details.push("", "Warnings:", ...g.warnings.slice(0, 50).map(w => `- ${w}`));
  await addLog("GEDCOM import", `${made} persons added`, details.join("\n"));
  return { made, skipped: plan.existing.size };
}
