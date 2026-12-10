// Made-up data for the browser tests. No real LCX work items or people.
window.__SEED = [
  { path: 'projects/lib', data: {
    key: 'LIB', name: 'LCX Liberty', lead: 'Asha Admin', color: '#0C66E4', launches: true,
    statuses: [
      { id: 's1', name: 'Not started', cat: 'todo' },
      { id: 's2', name: 'In progress', cat: 'doing' },
      { id: 's3', name: 'Blocked', cat: 'doing' },
      { id: 's4', name: 'In review', cat: 'doing' },
      { id: 's5', name: 'Done', cat: 'done' },
    ],
    components: [], versions: [],
  } },
  { path: 'meta/team', data: { members: [
    { name: 'Asha Admin', role: 'Launch owner', email: 'admin@example.com', aliases: ['Asha'] },
    { name: 'Mona Member', role: 'Engineering', email: 'member@example.com', aliases: ['Mona'] },
    { name: 'Vik Viewer', role: 'Compliance', email: 'viewer@example.com', aliases: ['Vik'] },
    { name: 'Nina New', role: 'Marketing', email: 'nina@example.com', aliases: ['Nina'] },
  ] } },
  { path: 'launches/l1', data: { code: 'L1', name: 'Test wallet launch', product: 'Wallet', status: 'In Progress', target: '2030-01-15', order: 1 } },
  { path: 'issues/lg-1', data: { key: 'LG-1', kind: 'gate', title: 'Security review done', product: 'Wallet', launch: 'L1', owner: 'Asha', owners: ['Asha'], priority: 'Critical', status: 'In progress', due: '2030-01-10', baseline: '2030-01-10', gateRefs: [] } },
  { path: 'issues/lg-2', data: { key: 'LG-2', kind: 'gate', title: 'Terms of service live', product: 'Wallet', launch: 'L1', owner: 'Mona', owners: ['Mona'], priority: 'High', status: 'Not started', due: '2030-01-12', gateRefs: [] } },
  { path: 'issues/t-1', data: { key: 'T-1', kind: 'task', title: 'Write release notes', product: 'Wallet', owner: 'Mona', owners: ['Mona'], priority: 'Normal', status: 'Not started', gateRefs: ['lg-2'] } },
  { path: 'issues/t-2', data: { key: 'T-2', kind: 'bug', title: 'Balance shows twice', product: 'Wallet', owner: 'Mona', owners: ['Mona'], priority: 'High', status: 'In progress', gateRefs: [] } },
  { path: 'issues/t-3', data: { key: 'T-3', kind: 'task', title: 'Plan launch post', product: 'Wallet', owner: 'Nina', owners: ['Nina'], priority: 'Low', status: 'Done', completedOn: '2029-12-01', gateRefs: [] } },
];
