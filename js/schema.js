// Field definitions for each record type. Add or change fields here
// and the editor form and cards will follow automatically.
const Schema = {
  cases: {
    label: 'Case',
    title: (r) => r.name || 'Untitled case',
    meta: (r) => [r.client, r.status].filter(Boolean).join(' · '),
    body: (r) => r.question,
    fields: [
      { key: 'name', label: 'Case name', required: true },
      { key: 'client', label: 'For (client / family member)' },
      { key: 'status', label: 'Status', type: 'select', options: ['Open', 'Waiting', 'Solved', 'Paused'] },
      { key: 'question', label: 'Research question', type: 'textarea' },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  persons: {
    label: 'Person',
    title: (r) => [r.givenName, r.surname].filter(Boolean).join(' ') || 'Unnamed person',
    meta: (r) => [
      r.birth && `b. ${r.birth}${r.birthPlace ? ', ' + r.birthPlace : ''}`,
      r.death && `d. ${r.death}`,
    ].filter(Boolean).join(' · '),
    body: (r) => r.notes,
    fields: [
      { key: 'givenName', label: 'Given name(s)', required: true },
      { key: 'surname', label: 'Surname / farm name' },
      { key: 'sex', label: 'Sex', type: 'select', options: ['', 'Male', 'Female', 'Unknown'] },
      { key: 'birth', label: 'Birth date' },
      { key: 'birthPlace', label: 'Birth place' },
      { key: 'death', label: 'Death date' },
      { key: 'deathPlace', label: 'Death place' },
      { key: 'caseId', label: 'Case', type: 'ref', ref: 'cases' },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
  },
  sources: {
    label: 'Source',
    title: (r) => r.title || 'Untitled source',
    meta: (r) => [r.kind, r.repository].filter(Boolean).join(' · '),
    body: (r) => r.citation,
    fields: [
      { key: 'title', label: 'Title', required: true },
      { key: 'kind', label: 'Type', type: 'select', options: ['Church book', 'Census', 'DNA match', 'Archive record', 'Book / article', 'Website', 'Interview', 'Other'] },
      { key: 'repository', label: 'Repository (e.g. Digitalarkivet, MyHeritage)' },
      { key: 'url', label: 'Link', type: 'url' },
      { key: 'citation', label: 'Citation / reference', type: 'textarea' },
      { key: 'caseId', label: 'Case', type: 'ref', ref: 'cases' },
    ],
  },
  log: {
    label: 'Log entry',
    title: (r) => r.summary || 'Log entry',
    meta: (r) => [r.date, r.result].filter(Boolean).join(' · '),
    body: (r) => r.details,
    fields: [
      { key: 'date', label: 'Date', type: 'date', default: () => new Date().toISOString().slice(0, 10) },
      { key: 'summary', label: 'What did you search / do?', required: true },
      { key: 'result', label: 'Result', type: 'select', options: ['Found', 'Nothing found', 'Partial', 'To follow up'] },
      { key: 'caseId', label: 'Case', type: 'ref', ref: 'cases' },
      { key: 'details', label: 'Details', type: 'textarea' },
    ],
  },
};
