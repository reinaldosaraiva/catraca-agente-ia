import { EVENT_STATUS_LABEL, type EventRow } from '../domain.js';
import { formatBRL, formatDateTimeBR, toLocalInputValue } from '../format.js';
import { esc, errorMessage } from '../html.js';

export interface EventFormValues {
  name: string;
  startsAt: string;
  venue: string;
  capacity: string;
  price: string;
}

export interface ManagePageView {
  event: EventRow;
  sectionsBefore: readonly string[];
  sectionsAfter: readonly string[];
  errors: readonly string[];
}

const EMPTY_FORM: EventFormValues = Object.freeze({ name: '', startsAt: '', venue: '', capacity: '', price: '' });

function errorList(errors: readonly string[]): string {
  return errors.map(errorMessage).join('\n');
}

function centsToReaisInput(cents: number): string {
  return `${Math.floor(cents / 100)},${String(cents % 100).padStart(2, '0')}`;
}

export function eventFormValues(event: EventRow): EventFormValues {
  return {
    name: event.name,
    startsAt: toLocalInputValue(event.startsAt),
    venue: event.venue,
    capacity: String(event.capacity),
    price: centsToReaisInput(event.priceCents),
  };
}

function eventFields(values: EventFormValues): string {
  return `<label>Nome <input name="name" maxlength="120" required value="${esc(values.name)}"></label>
<label>Início <input type="datetime-local" name="startsAt" required value="${esc(values.startsAt)}"></label>
<label>Local <input name="venue" maxlength="120" required value="${esc(values.venue)}"></label>
<label>Lotação <input name="capacity" inputmode="numeric" required value="${esc(values.capacity)}"></label>
<label>Preço (R$) <input name="price" inputmode="decimal" required value="${esc(values.price)}"></label>`;
}

function eventListItem(event: EventRow): string {
  return `<li data-event-id="${esc(event.id)}"><a href="/org/events/${esc(event.id)}">${esc(event.name)}</a>
 ${esc(formatDateTimeBR(event.startsAt))} <span>${esc(EVENT_STATUS_LABEL[event.status])}</span></li>`;
}

export function renderEventList(events: readonly EventRow[]): string {
  const items = events.length > 0 ? events.map(eventListItem).join('\n') : '<li>Nenhum evento ainda.</li>';
  return `<h1>Área do organizador</h1>
<p><a href="/org/events/new">Criar evento</a></p>
<ul data-event-list>
${items}
</ul>`;
}

export function renderEventForm(values: EventFormValues = EMPTY_FORM, errors: readonly string[] = []): string {
  return `<h1>Novo evento</h1>
${errorList(errors)}
<form method="post" action="/org/events/new" data-form="new">
${eventFields(values)}
<button type="submit">Criar rascunho</button>
</form>`;
}

function manageHeader(event: EventRow): string {
  return `<h1 data-event-name>${esc(event.name)}</h1>
<p>Status: <span data-event-status="${esc(event.status)}">${esc(EVENT_STATUS_LABEL[event.status])}</span></p>
<dl>
<dt>Local</dt><dd>${esc(event.venue)}</dd>
<dt>Início</dt><dd>${esc(formatDateTimeBR(event.startsAt))}</dd>
<dt>Lotação</dt><dd>${esc(event.capacity)}</dd>
<dt>Preço</dt><dd>${esc(formatBRL(event.priceCents))}</dd>
</dl>`;
}

function editBlock(event: EventRow): string {
  if (event.status === 'cancelled') return '';
  const edit = `<form method="post" action="/org/events/${esc(event.id)}/edit" data-form="edit">
${eventFields(eventFormValues(event))}
<button type="submit">Salvar</button>
</form>`;
  if (event.status !== 'draft') return edit;
  return `${edit}
<form method="post" action="/org/events/${esc(event.id)}/publish" data-form="publish">
<button type="submit">Publicar</button>
</form>`;
}

export function renderManagePage(view: ManagePageView): string {
  return [
    manageHeader(view.event),
    errorList(view.errors),
    ...view.sectionsBefore,
    `<section data-section="edit">${editBlock(view.event)}</section>`,
    ...view.sectionsAfter,
    '<p><a href="/org/events">Voltar à lista</a></p>',
  ].join('\n');
}
