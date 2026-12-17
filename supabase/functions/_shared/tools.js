// The things Claude (through the connector, or @Helm in Slack) can do in LCX Helm.
// Each tool runs as the person who is signed in, with their role.

const str = (description, extra = {}) => ({ type: 'string', description, ...extra });
const itemFields = {
  title: str('Short title of the item'),
  description: str('Longer description. Markdown-lite: **bold**, lists, links'),
  type: str('Epic, Story, Task, Bug, Launch gate or Subtask'),
  status: str('Status name in that workspace, e.g. "Not started", "In progress", "Blocked", "In review", "Done"'),
  assignee: str('Person to assign, by name, first name, email or "me". Several: comma separated. "none" to unassign'),
  priority: str('Critical, High, Normal or Low'),
  due: str('Due date, YYYY-MM-DD'),
  points: { type: 'number', description: 'Story points' },
  labels: { type: 'array', items: { type: 'string' }, description: 'Labels' },
  sprint: str('Sprint name, "active" for the running sprint, or "backlog"'),
  parent: str('Key of the parent epic or item, e.g. LIB-12'),
  release: str('Release (version) name in that workspace'),
};

export const TOOLS = [
  {
    name: 'whoami',
    description: 'Who you are acting as in LCX Helm, and whether you can make changes.',
    inputSchema: { type: 'object', properties: {} },
    readOnly: true,
    run: (h, ctx) => h.whoami(ctx),
  },
  {
    name: 'list_workspaces',
    description: 'List LCX Helm workspaces (projects) with their key, statuses, running sprint and open releases.',
    inputSchema: { type: 'object', properties: {} },
    readOnly: true,
    run: (h, ctx) => h.listSpaces(ctx),
  },
  {
    name: 'list_people',
    description: 'List the people who can be assigned work.',
    inputSchema: { type: 'object', properties: {} },
    readOnly: true,
    run: (h, ctx) => h.listPeople(ctx),
  },
  {
    name: 'list_sprints',
    description: 'List sprints with their state (active, future, closed) and progress.',
    inputSchema: { type: 'object', properties: { space: str('Workspace key or name, e.g. LIB') } },
    readOnly: true,
    run: (h, ctx, a) => h.listSprints(ctx, a),
  },
  {
    name: 'find_items',
    description: 'Search work items. By default only open (not done) items are returned, most important first.',
    inputSchema: {
      type: 'object',
      properties: {
        text: str('Words to look for in the key, title, description or labels'),
        space: str('Workspace key or name'),
        assignee: str('Name, email, "me", or "none" for unassigned'),
        status: str('A status name, "open" or "done"'),
        type: str('Epic, Story, Task, Bug, Launch gate or Subtask'),
        priority: str('Critical, High, Normal or Low'),
        sprint: str('Sprint name or "active"'),
        label: str('A label'),
        overdue: { type: 'boolean', description: 'Only items past their due date and not done' },
        open_only: { type: 'boolean', description: 'Default true. Set false to include done items' },
        limit: { type: 'number', description: 'How many to return, up to 50 (default 20)' },
      },
    },
    readOnly: true,
    run: (h, ctx, a) => h.findItems(ctx, a),
  },
  {
    name: 'get_item',
    description: 'Full details of one item by key (e.g. LIB-12): description, sub-items and the latest comments.',
    inputSchema: { type: 'object', properties: { key: str('Item key, e.g. LIB-12') }, required: ['key'] },
    readOnly: true,
    run: (h, ctx, a) => h.getItem(ctx, a),
  },
  {
    name: 'create_item',
    description: 'Create a work item. Defaults: workspace LCX Liberty (or the parent\'s workspace), type Task, priority Normal, first "to do" status.',
    inputSchema: {
      type: 'object',
      properties: { space: str('Workspace key or name, e.g. LIB'), ...itemFields },
      required: ['title'],
    },
    run: (h, ctx, a) => h.createItem(ctx, a),
  },
  {
    name: 'update_item',
    description: 'Change an item: assign it, move it to another status, rename it, set priority, due date, points, labels, sprint, parent epic or release. Only the fields you give are changed.',
    inputSchema: {
      type: 'object',
      properties: { key: str('Item key, e.g. LIB-12'), ...itemFields, flagged: { type: 'boolean', description: 'Flag or unflag the item' } },
      required: ['key'],
    },
    run: (h, ctx, a) => h.updateItem(ctx, a),
  },
  {
    name: 'add_comment',
    description: 'Add a comment to an item. Mention people with @Full Name to notify them.',
    inputSchema: { type: 'object', properties: { key: str('Item key, e.g. LIB-12'), text: str('The comment') }, required: ['key', 'text'] },
    run: (h, ctx, a) => h.addComment(ctx, a),
  },
];

export async function runTool(helm, ctx, name, args) {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) throw new Error(`Unknown tool ${name}`);
  return t.run(helm, ctx, args || {});
}

// Claude API (Messages) wants input_schema instead of inputSchema
export const anthropicTools = () => TOOLS.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema }));
