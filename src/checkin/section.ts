// Seção e ação de check-in plugadas na página de gestão da F02 (spec F06 §5, DL1, DL5).
import { registerManageAction, registerManageSection } from '../events/manage-sections.js';
import { esc } from '../html.js';
import { checkIn } from './checkin.js';

export const CHECKIN_SECTION_ORDER = 10;

export function renderCheckinSection(opts: { eventId: string; result?: string }): string {
  const result = opts.result === undefined ? '' : `\n  <p data-checkin-result>${esc(opts.result)}</p>`;
  return `<section data-section="checkin">
  <h2>Check-in</h2>
  <form method="post" action="/org/events/${esc(opts.eventId)}/checkin">
    <label>Código <input name="code" autocomplete="off" maxlength="64"></label> <button type="submit">Fazer check-in</button>
  </form>${result}
</section>`;
}

function flashMessage(flash: Readonly<Record<string, unknown>>): string | undefined {
  const entry = flash.checkin;
  if (typeof entry !== 'object' || entry === null) return undefined;
  const message = (entry as { message?: unknown }).message;
  return typeof message === 'string' ? message : undefined;
}

registerManageSection({
  id: 'checkin',
  order: CHECKIN_SECTION_ORDER,
  render: (ctx) => renderCheckinSection({ eventId: ctx.event.id, result: flashMessage(ctx.flash) }),
});

registerManageAction({
  name: 'checkin',
  async handle(input) {
    const message = await checkIn({ eventId: input.event.id, code: input.body.code ?? '' });
    return { kind: 'render', status: 200, flash: { checkin: { message } } };
  },
});
