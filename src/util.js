/* ---------------------------------------------------------------- small helpers */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad2 = n => String(n).padStart(2, "0");
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };
const nowISO = () => { const d = new Date(); return `${todayISO()}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`; };
const asList = v => Array.isArray(v) ? v : (v === undefined || v === null || v === "" ? [] : [v]);
const asText = v => Array.isArray(v) ? v.join(", ") : (v ?? "");
const plural = (n, w) => `${n} ${n === 1 ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + "ies" : /(ch|sh|s|x)$/.test(w) ? w + "es" : w + "s"}`;
const yearOf = s => { const m = String(s ?? "").match(/\b(\d{4})\b/); return m ? m[1] : ""; };

/* Obsidian links: [[Target]], [[Target|Alias]], [[Target#Heading]] */
const LINK_RE = /\[\[([^\]|#\n]+)(?:#[^\]|\n]*)?(?:\|([^\]\n]*))?\]\]/g;
const linkTargets = s => { const out = []; String(s ?? "").replace(LINK_RE, (_, t) => { out.push(t.trim()); return ""; }); return out; };
const firstLink = v => linkTargets(asText(v))[0] || "";
const toLink = name => name ? `[[${name}]]` : "";
const stripLinks = s => String(s ?? "").replace(LINK_RE, (_, t, a) => (a || t).trim());
function safeFileName(s) {
  return stripLinks(s).replace(/[\\/:*?"<>|#^[\]]+/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 100) || "Untitled";
}

/* ---------------------------------------------------------------- YAML front matter (the subset Obsidian writes; same as Horizons) */
function unquote(v) {
  v = v.trim();
  if (v.length >= 2 && v.startsWith('"') && v.endsWith('"')) return v.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
  if (v.length >= 2 && v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}
function splitInline(s) {
  const out = []; let cur = "", q = null, depth = 0;
  for (const ch of s) {
    if (q) { cur += ch; if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === "[") depth++; if (ch === "]") depth--;
    if (ch === "," && depth === 0) { out.push(cur); cur = ""; continue; }
    cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map(unquote).filter(x => x !== "");
}
function parseNote(text) {
  const t = text.replace(/^﻿/, "");
  const m = t.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/);
  if (!m) return { props: {}, keys: [], body: t.replace(/\s+$/, "") };
  const props = {}, keys = [], emptyKeys = new Set();
  let listKey = null;
  for (const raw of m[1].split(/\r?\n/)) {
    if (!raw.trim() || raw.trim().startsWith("#")) continue;
    const item = raw.match(/^\s+-\s?(.*)$/) || (listKey && raw.match(/^-\s(.*)$/));
    if (item && listKey) { const v = unquote(item[1]); if (v !== "") { props[listKey].push(v); emptyKeys.delete(listKey); } continue; }
    const kv = raw.match(/^([^\s:][^:]*):(?:\s(.*)|)$/);
    if (!kv) throw new Error(`unreadable property line: ${raw}`);
    const k = kv[1].trim(), v = (kv[2] ?? "").trim();
    if (!keys.includes(k)) keys.push(k);
    listKey = null;
    if (v === "") { props[k] = []; listKey = k; emptyKeys.add(k); }
    else if (v.startsWith("[") && v.endsWith("]") && !v.startsWith("[[")) props[k] = splitInline(v.slice(1, -1));
    else props[k] = unquote(v);
  }
  for (const k of emptyKeys) if (Array.isArray(props[k]) && props[k].length === 0) props[k] = "";
  return { props, keys, body: m[2].replace(/^\r?\n/, "").replace(/\s+$/, "") };
}
function yamlScalar(v) {
  const s = String(v ?? "");
  if (s === "") return '""';
  if (/^[A-Za-z0-9ÆØÅæøåÄÖÜäöüé][A-Za-z0-9ÆØÅæøåÄÖÜäöüé _./()+@-]*$/.test(s) && !/^(true|false|null|yes|no|~)$/i.test(s) && !s.includes(": ")) return s;
  return '"' + s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, " ") + '"';
}
function serializeNote(props, keys, body) {
  const order = [...keys, ...Object.keys(props).filter(k => !keys.includes(k))];
  const lines = ["---"];
  for (const k of order) {
    if (!(k in props)) continue;
    const v = props[k];
    if (Array.isArray(v)) { if (!v.length) lines.push(`${k}: []`); else { lines.push(`${k}:`); for (const x of v) lines.push(`  - ${yamlScalar(x)}`); } }
    else lines.push(v === "" || v === undefined || v === null ? `${k}:` : `${k}: ${yamlScalar(v)}`);
  }
  lines.push("---", "");
  return lines.join("\n") + (body && body.trim() ? body.replace(/\s+$/, "") + "\n" : "");
}

/* ---------------------------------------------------------------- status line */
function setStatus(html, kind) {
  const s = $("status"); if (!s) return;
  s.hidden = !html; s.className = "status " + (kind || ""); s.innerHTML = html || "";
}
