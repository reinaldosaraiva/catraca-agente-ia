// Validação R01 do formulário de evento (spec F02 §4.2). Cortes de tamanho antes de qualquer regex.
import { parseLocalDateTime, parseReaisToCents } from '../format.js';

export const MAX_TEXT_LENGTH = 120;
const MAX_CAPACITY_DIGITS = 6;
const CAPACITY_PATTERN = /^\d{1,6}$/;

export const EVENT_INPUT_MESSAGES = Object.freeze({
  name: 'Informe o nome do evento.',
  startsAtFormat: 'Data e hora inválidas.',
  startsAtPast: 'A data de início precisa estar no futuro.',
  venue: 'Informe o local.',
  capacity: 'A lotação precisa ser um número inteiro maior ou igual a 1.',
  price: 'O preço precisa ser maior que zero.',
});

export interface ValidEventInput {
  name: string;
  venue: string;
  startsAt: Date;
  capacity: number;
  priceCents: number;
}

export type EventInputResult = { ok: true; value: ValidEventInput } | { ok: false; errors: string[] };

type FieldResult<T> = { value: T } | { error: string };

function asString(raw: unknown): string {
  return typeof raw === 'string' ? raw : '';
}

function parseText(raw: unknown, error: string): FieldResult<string> {
  const value = asString(raw).trim();
  return value.length >= 1 && value.length <= MAX_TEXT_LENGTH ? { value } : { error };
}

function parseStartsAt(raw: unknown, now: Date): FieldResult<Date> {
  const startsAt = parseLocalDateTime(asString(raw));
  if (!startsAt) return { error: EVENT_INPUT_MESSAGES.startsAtFormat };
  if (startsAt.getTime() <= now.getTime()) return { error: EVENT_INPUT_MESSAGES.startsAtPast };
  return { value: startsAt };
}

function parseCapacity(raw: unknown): FieldResult<number> {
  const text = asString(raw).trim();
  if (text.length > MAX_CAPACITY_DIGITS || !CAPACITY_PATTERN.test(text)) return { error: EVENT_INPUT_MESSAGES.capacity };
  const capacity = Number(text);
  return capacity >= 1 ? { value: capacity } : { error: EVENT_INPUT_MESSAGES.capacity };
}

function parsePrice(raw: unknown): FieldResult<number> {
  const cents = parseReaisToCents(asString(raw));
  return cents !== null && cents > 0 ? { value: cents } : { error: EVENT_INPUT_MESSAGES.price };
}

export function validateEventInput(raw: Record<string, unknown>, now: Date = new Date()): EventInputResult {
  const name = parseText(raw.name, EVENT_INPUT_MESSAGES.name);
  const startsAt = parseStartsAt(raw.startsAt, now);
  const venue = parseText(raw.venue, EVENT_INPUT_MESSAGES.venue);
  const capacity = parseCapacity(raw.capacity);
  const priceCents = parsePrice(raw.price);
  const fields = [name, startsAt, venue, capacity, priceCents];
  const errors = fields.flatMap((field) => ('error' in field ? [field.error] : []));
  if ('error' in name || 'error' in startsAt || 'error' in venue || 'error' in capacity || 'error' in priceCents) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    value: { name: name.value, venue: venue.value, startsAt: startsAt.value, capacity: capacity.value, priceCents: priceCents.value },
  };
}
