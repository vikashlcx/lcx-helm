// Runs a parsed /helm command and builds the Slack reply.
import { HELP, itemCard, itemLine, itemListText, esc, link } from './slack.js';
import { HelmError } from './helm.js';

// deps: { helm, ctx, who, channel, emailOfSlackUser(id), connect(space, channel|null), ask(text)|null }
export async function runCommand(cmd, deps) {
  const { helm, ctx, who } = deps;
  const mine = (t) => ({ response_type: 'ephemeral', text: t });
  const all = (t, blocks) => ({ response_type: 'in_channel', text: t, ...(blocks ? { blocks } : {}) });
  const assigneeFrom = async (c) => {
    if (c.slackUsers?.length) {
      const names = [];
      for (const id of c.slackUsers) {
        const email = await deps.emailOfSlackUser(id);
        const name = email && (await helm.personByEmail(email));
        if (!name) throw new HelmError(`<@${id}> isn't in the LCX Helm team list yet (no match for their Slack email).`);
        names.push(name);
      }
      return names.join(', ');
    }
    return c.assignee || '';
  };

  try {
    switch (cmd.action) {
      case 'help': return mine(HELP);
      case 'show': {
        if (!cmd.key) return mine('Which item? For example `/helm show LIB-12`.');
        const it = await helm.getItem(ctx, { key: cmd.key });
        return { response_type: 'ephemeral', text: `${it.key} ${it.title}`, blocks: itemCard(it) };
      }
      case 'mine': return mine(itemListText(await helm.findItems(ctx, { assignee: 'me', space: cmd.space || undefined }), 'Your open items'));
      case 'find': {
        if (!cmd.text) return mine('What should I look for? For example `/helm find wallet bridge`.');
        return mine(itemListText(await helm.findItems(ctx, { text: cmd.text }), `Open items matching "${esc(cmd.text)}"`));
      }
      case 'create': {
        if (!cmd.title) return mine('Give the item a title, for example `/helm bug Login fails on Safari @rahul`.');
        const assignee = await assigneeFrom(cmd);
        const it = await helm.createItem(ctx, {
          title: cmd.title, type: cmd.type || undefined, space: cmd.space || undefined, priority: cmd.priority || undefined,
          due: cmd.due || undefined, parent: cmd.parent || undefined, assignee: assignee || undefined,
        });
        return all(`${esc(who.name)} created ${itemLine(it)}`);
      }
      case 'assign': {
        if (!cmd.key) return mine('Which item? For example `/helm assign LIB-12 @rahul`.');
        const assignee = await assigneeFrom(cmd);
        if (!assignee) return mine('Who should it go to? Mention them, or use `me` or `none`.');
        const it = await helm.updateItem(ctx, { key: cmd.key, assignee });
        return all(`${esc(who.name)} assigned ${link(it)} ${esc(it.title)} to ${esc(it.assignee)}`);
      }
      case 'move': {
        if (!cmd.key || !cmd.status) return mine('Say the item and the status, for example `/helm move LIB-12 In review`.');
        const it = await helm.updateItem(ctx, { key: cmd.key, status: cmd.status });
        return all(`${esc(who.name)} moved ${link(it)} ${esc(it.title)} to *${esc(it.status)}*`);
      }
      case 'comment': {
        if (!cmd.key || !cmd.text) return mine('Say the item and the comment, for example `/helm comment LIB-12 Shipping today`.');
        const r = await helm.addComment(ctx, { key: cmd.key, text: cmd.text });
        return all(`${esc(who.name)} commented on ${r.url ? `<${r.url}|${esc(r.key)}>` : esc(r.key)}: ${esc(r.comment)}`);
      }
      case 'connect':
      case 'disconnect': {
        if (who.role !== 'admin') return mine('Only LCX Helm admins can connect channels.');
        if (!cmd.space) return mine('Which workspace? For example `/helm connect LIB`.');
        const p = await helm.spaceOf(cmd.space);
        await deps.connect(p._id, cmd.action === 'connect' ? deps.channel : null);
        return cmd.action === 'connect'
          ? all(`This channel will now get updates from *${esc(p.name)}*: new items, status changes and releases. (Invite @LCX Helm here if it isn't already.)`)
          : mine(`*${esc(p.name)}* updates won't be posted here any more.`);
      }
      case 'ask':
        if (!deps.ask) return mine(`I didn't recognise that command.\n\n${HELP}`);
        return mine(await deps.ask(cmd.text));
      default: return mine(HELP);
    }
  } catch (e) {
    if (e instanceof HelmError) return mine(`⚠️ ${e.message}`);
    throw e;
  }
}
