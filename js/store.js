// Simple localStorage-backed data store for Gen Assist.
// All data lives in one JSON object so it can be exported/imported as a single file.
const Store = (() => {
  const KEY = 'gen-assist-data-v1';
  const empty = () => ({ version: 1, cases: [], persons: [], sources: [], log: [] });

  let data = load();

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? { ...empty(), ...JSON.parse(raw) } : empty();
    } catch (e) {
      console.error('Could not load data', e);
      return empty();
    }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      console.error('Could not save data', e);
      alert('Could not save — browser storage may be full or disabled. Export your data now.');
    }
  }

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  return {
    all: (type) => data[type] || [],
    get: (type, id) => (data[type] || []).find((r) => r.id === id),
    upsert(type, record) {
      const now = new Date().toISOString();
      if (record.id) {
        const i = data[type].findIndex((r) => r.id === record.id);
        data[type][i] = { ...data[type][i], ...record, updated: now };
      } else {
        data[type].push({ ...record, id: uid(), created: now, updated: now });
      }
      save();
    },
    remove(type, id) {
      data[type] = data[type].filter((r) => r.id !== id);
      save();
    },
    exportJSON: () => JSON.stringify(data, null, 2),
    importJSON(text) {
      const parsed = JSON.parse(text);
      data = { ...empty(), ...parsed };
      save();
    },
  };
})();
