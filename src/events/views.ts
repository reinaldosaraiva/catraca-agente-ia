// HTML da área do organizador (spec F02 §5, §5.1, D13). Todo valor dinâmico passa por esc.
import type { EventRow } from '../domain.js';
import { EVENT_STATUS_LABEL } from '../domain.js';
import { formatBRL, formatDateTimeBR, toLocalInputValue } from '../format.js';
import { errorMessage, esc } from '../html.js';

export type EventFormValues = Readonly<Record<'name' | 'startsAt' | 'venue' | 'capacity' | 'price', string>>;

export const EMPTY_FORM: EventFormValues = Object.freeze({ name: '', startsAt: '', venue: '', capacity: '', price: '' });

export function errorList(errors: readonly string[]): string {
  return errors.map(errorMessage).join('\n');
}

export function centsToReaisInput(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;
}

export function formValuesOf(event: EventRow): EventFormValues {
  return {
    name: event.name,
    startsAt: toLocalInputValue(event.startsAt),
    venue: event.venue,
    capacity: String(event.capacity),
    price: centsToReaisInput(event.priceCents),
  };
}

function eventListItem(event: EventRow): string {
  return `<li data-event-id="${esc(event.id)}"><a href="/org/events/${esc(event.id)}">${esc(event.name)}</a> - ${esc(
    formatDateTimeBR(event.startsAt),
  )} - ${esc(EVENT_STATUS_LABEL[event.status])}</li>`;
}

export function renderEventList(events: readonly EventRow[]): string {
  const items = events.length ? `<ul>\n${events.map(eventListItem).join('\n')}\n</ul>` : '<p>Nenhum evento ainda.</p>';
  return `<h1>Área do organizador</h1>\n<p><a href="/org/events/new">Novo evento</a></p>\n${items}`;
}

function eventFields(values: EventFormValues): string {
  return [
    `<label>Nome <input name="name" maxlength="120" required value="${esc(values.name)}"></label>`,
    `<label>Data e hora <input type="datetime-local" name="startsAt" required value="${esc(values.startsAt)}"></label>`,
    `<label>Local <input name="venue" maxlength="120" required value="${esc(values.venue)}"></label>`,
    `<label>Lotação <input name="capacity" inputmode="numeric" required value="${esc(values.capacity)}"></label>`,
    `<label>Preço (R$) <input name="price" inputmode="decimal" required value="${esc(values.price)}"></label>`,
  ].join('\n');
}

export function renderNewEventForm(values: EventFormValues, errors: readonly string[] = []): string {
  return `<h1>Novo evento</h1>
${errorList(errors)}
<form method="post" action="/org/events/new" data-form="new">
${eventFields(values)}
<button type="submit">Criar rascunho</button>
</form>`;
}

function renderHeader(event: EventRow): string {
  return `<h1 data-event-name>${esc(event.name)}</h1>
<p>Status: <span data-event-status="${esc(event.status)}">${esc(EVENT_STATUS_LABEL[event.status])}</span></p>
<dl>
<dt>Local</dt><dd>${esc(event.venue)}</dd>
<dt>Data</dt><dd>${esc(formatDateTimeBR(event.startsAt))}</dd>
<dt>Lotação</dt><dd>${esc(event.capacity)}</dd>
<dt>Preço</dt><dd>${esc(formatBRL(event.priceCents))}</dd>
</dl>`;
}

function renderEditForms(event: EventRow, values: EventFormValues): string {
  if (event.status === 'cancelled') return '';
  const base = `/org/events/${esc(event.id)}`;
  const edit = `<form method="post" action="${base}/edit" data-form="edit">\n${eventFields(values)}\n<button type="submit">Salvar</button>\n</form>`;
  if (event.status !== 'draft') return edit;
  return `${edit}\n<form method="post" action="${base}/publish" data-form="publish"><button type="submit">Publicar</button></form>`;
}

export interface ManagePageParts {
  event: EventRow;
  errors: readonly string[];
  values?: EventFormValues;
  sectionsBefore: readonly string[];
  sectionsAfter: readonly string[];
}

export function renderManagePage(parts: ManagePageParts): string {
  const values = parts.values ?? formValuesOf(parts.event);
  return [
    renderHeader(parts.event),
    errorList(parts.errors),
    ...parts.sectionsBefore,
    `<section data-section="edit">\n${renderEditForms(parts.event, values)}\n</section>`,
    ...parts.sectionsAfter,
  ].join('\n');
}
