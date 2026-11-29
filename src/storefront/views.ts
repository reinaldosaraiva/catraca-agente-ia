// Render puro da vitrine, da página do evento e de "Meus ingressos" (spec F04 §6, marcadores D13 e L8).
import type { UserRole } from '../domain.js';
import type { PublicEvent } from '../events/service.js';
import { errorMessage, esc } from '../html.js';
import type { UserTicketView } from '../tickets/types.js';
import { formatBRL, formatDateTime } from './format.js';
import { statusLabel } from './labels.js';

export const SOLD_OUT_HTML = '<p data-soldout>Ingressos esgotados</p>';
export const UNAVAILABLE_MESSAGE = 'Evento indisponível.';
export const INVALID_CARD_MESSAGE = 'Número do cartão inválido: informe 16 dígitos.';

export interface EventPageContext {
  role: UserRole | null;
  error?: string;
  soldOut?: boolean;
}

function eventSummary(e: PublicEvent): string {
  return `${esc(formatDateTime(e.startsAt))} · ${esc(e.venue)} · ${esc(formatBRL(e.priceCents))} · <span data-available>${esc(e.availableSeats)}</span> vagas`;
}

export function renderStorefront(events: readonly PublicEvent[]): string {
  if (events.length === 0) return '<h1>Eventos à venda</h1>\n<p data-empty>Nenhum evento à venda.</p>';
  const items = events
    .map((e) => `  <li data-event-id="${esc(e.id)}"><a href="/events/${esc(e.id)}">${esc(e.name)}</a> · ${eventSummary(e)}</li>`)
    .join('\n');
  return `<h1>Eventos à venda</h1>\n<ul data-events>\n${items}\n</ul>`;
}

function purchaseBlock(e: PublicEvent, ctx: EventPageContext): string {
  if (ctx.soldOut || e.availableSeats <= 0) return SOLD_OUT_HTML;
  if (ctx.role === null) return `<p><a href="/login?next=/events/${esc(e.id)}">Entre para comprar</a></p>`;
  if (ctx.role === 'organizer') return '<p>Compras são feitas por participantes.</p>';
  return `<form method="post" action="/events/${esc(e.id)}/purchase">
  <label>Número do cartão <input name="cardNumber" required inputmode="numeric" maxlength="32" autocomplete="off"></label>
  <button type="submit">Comprar</button>
</form>`;
}

export function renderEventPage(e: PublicEvent, ctx: EventPageContext): string {
  const error = ctx.error === undefined ? '' : `${errorMessage(ctx.error)}\n`;
  return `<h1 data-event-name>${esc(e.name)}</h1>
<p>${eventSummary(e)}</p>
${error}${purchaseBlock(e, ctx)}`;
}

export function renderUnavailable(): string {
  return errorMessage(UNAVAILABLE_MESSAGE);
}

export function renderMyTickets(tickets: readonly UserTicketView[]): string {
  if (tickets.length === 0) return '<h1>Meus ingressos</h1>\n<p data-empty>Você ainda não tem ingressos.</p>';
  const rows = tickets
    .map(
      (t) =>
        `    <tr data-ticket="${esc(t.code)}"><td data-event>${esc(t.eventName)}</td><td data-status>${esc(statusLabel(t.status))}</td><td data-code>${esc(t.code)}</td></tr>`,
    )
    .join('\n');
  return `<h1>Meus ingressos</h1>
<table data-tickets>
  <thead><tr><th>Evento</th><th>Status</th><th>Código</th></tr></thead>
  <tbody>
${rows}
  </tbody>
</table>`;
}
