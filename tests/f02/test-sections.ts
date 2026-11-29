// Seções e ações de teste (prefixo test-), registradas fora de src/events/sections/index.ts (spec F02 §9).
import { registerManageAction, registerManageSection, type ManageActionInput } from '../../src/events/manage-sections.js';
import { esc } from '../../src/html.js';

export const pingCalls: ManageActionInput[] = [];

registerManageSection({ id: 'test-after', order: 200, render: () => '<section data-section="test-after">depois</section>' });
registerManageSection({
  id: 'test-before',
  order: 10,
  render: (ctx) =>
    `<section data-section="test-before" data-occupied="${ctx.stats.occupied}">${esc(ctx.flash['test-before'] ?? 'antes')}</section>`,
});

registerManageAction({
  name: 'test-ping',
  async handle(input) {
    pingCalls.push(input);
    if (input.body.mode === 'redirect') return { kind: 'redirect' };
    return { kind: 'render', status: 201, flash: { 'test-before': `pong <${input.body.msg ?? ''}>` } };
  },
});
