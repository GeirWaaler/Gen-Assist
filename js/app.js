// Gen Assist — UI wiring: tabs, list rendering, editor dialog, export/import.
(() => {
  const $ = (sel) => document.querySelector(sel);
  const listEl = $('#list');
  const searchEl = $('#search');
  const dialog = $('#editor');
  const form = $('#editor-form');
  const fieldsEl = $('#editor-fields');

  let view = 'cases';
  let editingId = null;

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  function caseName(id) {
    const c = id && Store.get('cases', id);
    return c ? c.name : '';
  }

  function render() {
    const schema = Schema[view];
    const q = searchEl.value.trim().toLowerCase();
    const records = Store.all(view)
      .filter((r) => !q || JSON.stringify(r).toLowerCase().includes(q))
      .sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));

    $('#btn-new').textContent = `+ New ${schema.label.toLowerCase()}`;

    if (!records.length) {
      listEl.innerHTML = `<div class="empty">${q ? 'No matches.' : `No ${schema.label.toLowerCase()}s yet — click “New” to add one.`}</div>`;
      return;
    }

    listEl.innerHTML = records.map((r) => {
      const linked = view !== 'cases' && caseName(r.caseId);
      const body = schema.body(r);
      return `
        <article class="card" data-id="${esc(r.id)}">
          <h3>${esc(schema.title(r))}</h3>
          <div class="meta">${linked ? `<span class="badge">${esc(linked)}</span>` : ''}${esc(schema.meta(r))}</div>
          ${body ? `<div class="body">${esc(body.length > 220 ? body.slice(0, 220) + '…' : body)}</div>` : ''}
        </article>`;
    }).join('');
  }

  function fieldHTML(f, value) {
    const id = `f-${f.key}`;
    const v = value ?? (f.default ? f.default() : '');
    const req = f.required ? 'required' : '';
    let input;
    if (f.type === 'textarea') {
      input = `<textarea id="${id}" name="${f.key}" ${req}>${esc(v)}</textarea>`;
    } else if (f.type === 'select') {
      input = `<select id="${id}" name="${f.key}">${f.options.map((o) =>
        `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    } else if (f.type === 'ref') {
      const opts = Store.all(f.ref).map((r) =>
        `<option value="${esc(r.id)}" ${r.id === v ? 'selected' : ''}>${esc(Schema[f.ref].title(r))}</option>`);
      input = `<select id="${id}" name="${f.key}"><option value="">—</option>${opts.join('')}</select>`;
    } else {
      input = `<input id="${id}" name="${f.key}" type="${f.type || 'text'}" value="${esc(v)}" ${req}>`;
    }
    return `<div class="field"><label for="${id}">${esc(f.label)}</label>${input}</div>`;
  }

  function openEditor(id = null) {
    const schema = Schema[view];
    const record = id ? Store.get(view, id) : {};
    editingId = id;
    $('#editor-title').textContent = id ? `Edit ${schema.label.toLowerCase()}` : `New ${schema.label.toLowerCase()}`;
    fieldsEl.innerHTML = schema.fields.map((f) => fieldHTML(f, record[f.key])).join('');
    $('#btn-delete').hidden = !id;
    dialog.showModal();
  }

  form.addEventListener('submit', (e) => {
    if (e.submitter?.value !== 'save') return;
    const record = Object.fromEntries(new FormData(form).entries());
    if (editingId) record.id = editingId;
    Store.upsert(view, record);
    render();
  });

  $('#btn-delete').addEventListener('click', () => {
    if (editingId && confirm('Delete this record?')) {
      Store.remove(view, editingId);
      dialog.close();
      render();
    }
  });

  document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
    view = tab.dataset.view;
    searchEl.value = '';
    render();
  }));

  listEl.addEventListener('click', (e) => {
    const card = e.target.closest('.card');
    if (card) openEditor(card.dataset.id);
  });

  $('#btn-new').addEventListener('click', () => openEditor());
  searchEl.addEventListener('input', render);

  $('#btn-export').addEventListener('click', () => {
    const blob = new Blob([Store.exportJSON()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gen-assist-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $('#file-import').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!confirm('Importing replaces all current data in this browser. Continue?')) return;
    try {
      Store.importJSON(await file.text());
      render();
    } catch (err) {
      alert('Could not read that file: ' + err.message);
    }
    e.target.value = '';
  });

  render();
})();
