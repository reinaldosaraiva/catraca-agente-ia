// Dinheiro, data/hora e e-mail (D12). Toda regex aplicada a entrada externa só roda depois de um corte de
// tamanho e não tem quantificadores sobrepostos (sem backtracking super-linear).

export const TIME_ZONE = 'America/Sao_Paulo';

const SAO_PAULO_OFFSET_MS = -3 * 60 * 60 * 1000; // -03:00 fixo (sem horário de verão desde 2019)
const SAO_PAULO_OFFSET_LABEL = '-03:00';

export const MAX_REAIS_INPUT_LENGTH = 10; // 7 dígitos + separador + 2 casas
export const REAIS_PATTERN = /^(\d{1,7})(?:[.,](\d{1,2}))?$/;

export const LOCAL_DATETIME_LENGTH = 16; // 'YYYY-MM-DDTHH:MM'
export const LOCAL_DATETIME_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

export const MAX_EMAIL_LENGTH = 254;
const WHITESPACE = /\s/;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

function groupThousands(digits: string): string {
  let out = '';
  for (let i = 0; i < digits.length; i += 1) {
    const remaining = digits.length - i;
    if (i > 0 && remaining % 3 === 0) out += '.';
    out += digits[i];
  }
  return out;
}

export function formatBRL(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(cents));
  const reais = groupThousands(String(Math.floor(abs / 100)));
  return `${sign}R$ ${reais},${pad2(abs % 100)}`;
}

export function parseReaisToCents(raw: string): number | null {
  if (typeof raw !== 'string' || raw.length > MAX_REAIS_INPUT_LENGTH * 2) return null;
  const value = raw.trim();
  if (value.length > MAX_REAIS_INPUT_LENGTH) return null;
  const match = REAIS_PATTERN.exec(value);
  if (!match) return null;
  const reais = Number(match[1]);
  const fraction = (match[2] ?? '').padEnd(2, '0');
  return reais * 100 + Number(fraction);
}

function saoPauloParts(d: Date): { y: number; mo: number; da: number; h: number; mi: number; s: number } {
  const shifted = new Date(d.getTime() + SAO_PAULO_OFFSET_MS);
  return {
    y: shifted.getUTCFullYear(),
    mo: shifted.getUTCMonth() + 1,
    da: shifted.getUTCDate(),
    h: shifted.getUTCHours(),
    mi: shifted.getUTCMinutes(),
    s: shifted.getUTCSeconds(),
  };
}

export function parseLocalDateTime(raw: string): Date | null {
  if (typeof raw !== 'string' || raw.length !== LOCAL_DATETIME_LENGTH) return null;
  const match = LOCAL_DATETIME_PATTERN.exec(raw);
  if (!match) return null;
  const [y, mo, da, h, mi] = match.slice(1).map(Number) as [number, number, number, number, number];
  if (mo < 1 || mo > 12 || h > 23 || mi > 59) return null;
  const date = new Date(Date.UTC(y, mo - 1, da, h, mi) - SAO_PAULO_OFFSET_MS);
  const back = saoPauloParts(date);
  const roundTrips = back.y === y && back.mo === mo && back.da === da && back.h === h && back.mi === mi;
  return roundTrips ? date : null;
}

export function toLocalInputValue(d: Date): string {
  const p = saoPauloParts(d);
  return `${p.y}-${pad2(p.mo)}-${pad2(p.da)}T${pad2(p.h)}:${pad2(p.mi)}`;
}

export function toIsoSaoPaulo(d: Date): string {
  const p = saoPauloParts(d);
  return `${toLocalInputValue(d)}:${pad2(p.s)}${SAO_PAULO_OFFSET_LABEL}`;
}

export function formatDateTimeBR(d: Date): string {
  const p = saoPauloParts(d);
  return `${pad2(p.da)}/${pad2(p.mo)}/${p.y} ${pad2(p.h)}:${pad2(p.mi)}`;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

const MIN_DOMAIN_LABELS = 2;

// Parte local sem espaço nem '@' e domínio com pelo menos 2 rótulos não vazios ('a@b..c', 'a@.b', 'a@b.' são
// rejeitados). Corte de 254 caracteres antes de tudo; só varreduras lineares, sem regex com quantificadores.
export function isValidEmail(email: string): boolean {
  if (typeof email !== 'string' || email.length > MAX_EMAIL_LENGTH) return false;
  if (WHITESPACE.test(email)) return false;
  const at = email.indexOf('@');
  if (at <= 0 || at !== email.lastIndexOf('@')) return false;
  const labels = email.slice(at + 1).split('.');
  return labels.length >= MIN_DOMAIN_LABELS && labels.every((label) => label.length > 0);
}
