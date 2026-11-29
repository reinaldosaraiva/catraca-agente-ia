// Ação e seção de cancelamento plugadas na página de gestão da F02 (spec F07 §5, DL1, DL2, DL5, DL9).
import type { EventRow } from '../domain.js';
import { registerManageAction, registerManageSection } from '../events/manage-sections.js';
import { errorMessage, esc } from '../html.js';
import { cancelEvent } from './cancel.js';

export const CANCEL_SECTION_ORDER = 200;
export const NOT_PUBLISHED_MESSAGE = 'Só evento publicado pode ser cancelado';

function flashError(flash: Readonly<Record<string, unknown>> | undefined): string | undefined {
  const entry = flash?.cancel;
  if (typeof entry !== 'object' || entry === null) return undefined;
  const error = (entry as { error?: unknown }).error;
  return typeof error === 'string' ? error : undefined;
}

export function renderCancelSection(event: EventRow, flash?: Readonly<Record<string, unknown>>): string {
  const error = flashError(flash);
  const parts: string[] = [];
  if (error !== undefined) parts.push(errorMessage(error));
  if (event.status === 'published') {
    parts.push(
      `<form method="post" action="/org/events/${esc(event.id)}/cancel"><button type="submit">Cancelar evento</button></form>`,
    );
  } else if (event.status === 'cancelled') {
    parts.push('<p data-event-cancelled>Evento cancelado</p>');
  }
  if (parts.length === 0) return '';
  return `<section data-section="cancel">\n${parts.join('\n')}\n</section>`;
}

registerManageSection({
  id: 'cancel',
  order: CANCEL_SECTION_ORDER,
  render: (ctx) => renderCancelSection(ctx.event, ctx.flash),
});

registerManageAction({
  name: 'cancel',
  async handle(input) {
    const result = await cancelEvent({ orgId: input.organizer.id, eventId: input.event.id });
    if (result === 'cancelled') return { kind: 'redirect' };
    // Inalcançável hoje (o despachante já conferiu o dono); a F02 relê o evento pelo organizador e responde 404 genérico.
    if (result === 'not_found') return { kind: 'render', status: 404, flash: {} };
    return { kind: 'render', status: 409, flash: { cancel: { error: NOT_PUBLISHED_MESSAGE } } };
  },
});
