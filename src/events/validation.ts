import { parseLocalDateTime, parseReaisToCents } from '../format.js';

export interface ValidEventInput {
  name: string;
  venue: string;
  startsAt: Date;
  capacity: number;
  priceCents: number;
}

export type EventInputResult = { ok: true; value: ValidEventInput } | { ok: false; errors: string[] };

export const MAX_TEXT_LENGTH = 120;
const MAX_CAPACITY_DIGITS = 6;
const CAPACITY_PATTERN = /^\d{1,6}$/;

export const EVENT_INPUT_MESSAGES = Object.freeze({
  name: 'Informe o nome do evento.',
  startsAtInvalid: 'Data e hora inválidas.',
  startsAtPast: 'A data de início precisa estar no futuro.',
  venue: 'Informe o local.',
  capacity: 'A lotação precisa ser um número inteiro maior ou igual a 1.',
  price: 'O preço precisa ser maior que zero.',
});

type FieldResult<T> = { value: T } | { error: string };

function readText(raw: unknown, error: string): FieldResult<string> {
  if (typeof raw !== 'string') return { error };
  const value = raw.trim();
  return value.length >= 1 && value.length <= MAX_TEXT_LENGTH ? { value } : { error };
}

function readStartsAt(raw: unknown, now: Date): FieldResult<Date> {
  const value = typeof raw === 'string' ? parseLocalDateTime(raw) : null;
  if (!value) return { error: EVENT_INPUT_MESSAGES.startsAtInvalid };
  return value.getTime() > now.getTime() ? { value } : { error: EVENT_INPUT_MESSAGES.startsAtPast };
}

function readCapacity(raw: unknown): FieldResult<number> {
  const error = EVENT_INPUT_MESSAGES.capacity;
  if (typeof raw !== 'string' || raw.length > MAX_CAPACITY_DIGITS) return { error };
  if (!CAPACITY_PATTERN.test(raw)) return { error };
  const value = Number(raw);
  return value >= 1 ? { value } : { error };
}

function readPrice(raw: unknown): FieldResult<number> {
  const value = typeof raw === 'string' ? parseReaisToCents(raw) : null;
  return value !== null && value > 0 ? { value } : { error: EVENT_INPUT_MESSAGES.price };
}

function errorOf(field: FieldResult<unknown>): string[] {
  return 'error' in field ? [field.error] : [];
}

export function validateEventInput(raw: Record<string, unknown>, now: Date = new Date()): EventInputResult {
  const name = readText(raw.name, EVENT_INPUT_MESSAGES.name);
  const startsAt = readStartsAt(raw.startsAt, now);
  const venue = readText(raw.venue, EVENT_INPUT_MESSAGES.venue);
  const capacity = readCapacity(raw.capacity);
  const price = readPrice(raw.price);
  const errors = [name, startsAt, venue, capacity, price].flatMap(errorOf);
  if (!('value' in name && 'value' in startsAt && 'value' in venue && 'value' in capacity && 'value' in price)) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: { name: name.value, venue: venue.value, startsAt: startsAt.value, capacity: capacity.value, priceCents: price.value },
  };
}
