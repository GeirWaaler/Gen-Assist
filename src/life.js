/* ---------------------------------------------------------------- 0.5: dates, colour groups, to-dos, life story and the consistency checker */

/* when a person was added: their own `created` date, or for notes from earlier GEDCOM imports the date of the first import */
function firstImportDate() { return cached("importDate", () => notesOf("log").filter(l => /GEDCOM import/i.test(l.name)).map(l => String(l.props.date || "")).filter(Boolean).sort()[0] || ""); }
const createdOf = n => String(n.props.created || "").slice(0, 10) || (n.props.gedcomId ? firstImportDate() : "");

/* ---- colour groups for DNA matches (Leeds-style), like Ancestry's coloured dots and MyHeritage's tags.
   A person's groups are in their `groups` property; the case note's `groupLabels` names them ("Blue: Bagøien cluster"). */
const GROUP_COLOURS = { Red: "#d64545", Orange: "#e8871e", Yellow: "#d9b21f", Green: "#3f9b4f", Teal: "#2a9d9b", Blue: "#3b6fd6", Purple: "#8a56c2", Pink: "#d65a9c" };
const groupsOf = n => asList(n.props.groups).map(String).filter(g => GROUP_COLOURS[g]);
function groupLabels() {
  const c = caseNote(), out = {};
  for (const l of asList(c && c.props.groupLabels)) { const m = String(l).match(/^(\w+)\s*:\s*(.*)$/); if (m && GROUP_COLOURS[m[1]]) out[m[1]] = m[2].trim(); }
  return out;
}
const groupTitle = g => { const l = groupLabels()[g]; return l ? `${g}: ${l}` : g; };
const dotsHtml = n => groupsOf(n).map(g => `<span class="gdot" style="background:${GROUP_COLOURS[g]}" title="${esc(groupTitle(g))}"></span>`).join("");

/* ---- research to-dos: Obsidian tasks (- [ ] …) in the person's note body */
const TODO_RE = /^(\s*[-*] \[)( |x|X)(\] )(.*)$/;
function todosOf(n) { return String(n.body || "").split("\n").map((line, i) => { const m = line.match(TODO_RE); return m && m[4].trim() ? { i, done: m[2] !== " ", text: m[4].trim() } : null; }).filter(Boolean); }
function openTodos() { return cached("todos", () => notesOf("person").flatMap(n => todosOf(n).filter(t => !t.done).map(t => ({ n, text: t.text })))); }
function bodyWithTodo(body, text) {
  const lines = String(body || "").replace(/\s+$/, "").split("\n"), h = lines.findIndex(l => /^## To-do\s*$/.test(l));
  if (h < 0) return (lines.join("\n").trim() ? lines.join("\n") + "\n\n" : "") + `## To-do\n\n- [ ] ${text}`;
  let at = h + 1;
  for (let j = h + 1; j < lines.length && !/^#/.test(lines[j]); j++) if (TODO_RE.test(lines[j])) at = j + 1; else if (lines[j].trim()) break;
  if (at === h + 1) { lines.splice(at, 0, "", `- [ ] ${text}`); } else lines.splice(at, 0, `- [ ] ${text}`);
  return lines.join("\n");
}
function bodyToggleTodo(body, i) {
  const lines = String(body || "").split("\n"), m = lines[i] && lines[i].match(TODO_RE);
  if (m) lines[i] = m[1] + (m[2] === " " ? "x" : " ") + m[3] + m[4];
  return lines.join("\n");
}

/* ---- life story: a person's events in order, with their age */
const yearNum = s => { const y = yearOf(s); return y ? +y : null; };
function lifeEvents(n) {
  const b = yearNum(n.props.born) ?? yearNum(n.props.baptised), ev = [];
  const age = y => b !== null && y !== null && y >= b ? ` (age ${y - b})` : "";
  if (n.props.born) ev.push({ y: yearNum(n.props.born), text: `Born ${n.props.born}${n.props.birthPlace ? ", " + n.props.birthPlace : ""}`, kind: "birth" });
  if (n.props.baptised) ev.push({ y: yearNum(n.props.baptised), text: `Baptised ${n.props.baptised}`, kind: "birth" });
  const firstChild = Math.min(...childrenOf(n).map(c => yearNum(c.props.born) ?? yearNum(c.props.baptised)).filter(y => y !== null), 9998);
  for (const p of partnersOf(n)) ev.push({ y: null, sortY: firstChild !== 9998 ? firstChild - 0.5 : (b !== null ? b + 20 : null), text: `Partner: ${nameOf(p)} ${lifeOf(p)}`, kind: "partner", p, pre: "Partner: ", post: ` ${lifeOf(p)}` });
  for (const c of childrenOf(n)) { const cy = yearNum(c.props.born) ?? yearNum(c.props.baptised); ev.push({ y: cy, text: `Child born: ${nameOf(c)}${age(cy)}`, kind: "child", p: c, pre: "Child born: ", post: age(cy) }); }
  if (n.props.emigrated) ev.push({ y: yearNum(n.props.emigrated), text: `Emigrated: ${n.props.emigrated}${age(yearNum(n.props.emigrated))}`, kind: "emig" });
  if (n.props.died) ev.push({ y: yearNum(n.props.died), text: `Died ${n.props.died}${n.props.deathPlace ? ", " + n.props.deathPlace : ""}${age(yearNum(n.props.died))}`, kind: "death" });
  const order = { birth: 0, partner: 1, child: 2, emig: 3, death: 4 };
  const key = e => e.y ?? e.sortY ?? (e.kind === "death" ? 9999 : e.kind === "birth" ? -1 : 5000);
  return ev.sort((a, c) => key(a) - key(c) || order[a.kind] - order[c.kind]);
}

/* ---- consistency checker (like MyHeritage's): impossible or suspicious dates */
function issuesOf(n) {
  const out = [], b = yearNum(n.props.born) ?? yearNum(n.props.baptised), d = yearNum(n.props.died);
  if (b !== null && d !== null && d < b) out.push(`Died (${d}) before being born (${b})`);
  if (b !== null && d !== null && d - b > 105) out.push(`Lived to ${d - b} – check the dates`);
  if (b !== null) {
    const f = fatherOf(n), m = motherOf(n);
    for (const [par, who, lo, hi] of [[m, "mother", 13, 55], [f, "father", 13, 80]]) {
      if (!par) continue;
      const pb = yearNum(par.props.born) ?? yearNum(par.props.baptised), pd = yearNum(par.props.died);
      if (pb !== null && b - pb < 0) out.push(`Born (${b}) before the ${who} ${nameOf(par)} (${pb})`);
      else if (pb !== null && b - pb < lo) out.push(`Born when the ${who} was ${b - pb}`);
      else if (pb !== null && b - pb > hi) out.push(`Born when the ${who} was ${b - pb}`);
      if (pd !== null && who === "mother" && b > pd) out.push(`Born (${b}) after the mother died (${pd})`);
      if (pd !== null && who === "father" && b > pd + 1) out.push(`Born (${b}) more than a year after the father died (${pd})`);
    }
  }
  return out;
}
function consistencyList() { return cached("issues", () => notesOf("person").map(n => ({ n, issues: issuesOf(n) })).filter(r => r.issues.length).sort((a, b) => byBirth(a.n, b.n))); }
