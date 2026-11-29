// Corpo da compra de parceiro (spec F05 §6.3.1). Só varreduras lineares depois do corte de tamanho.
export const MAX_BUYER_EMAIL_LENGTH = 254;
const CARD_PATTERN = /^[0-9]{16}$/;
const CARD_LENGTH = 16;
const WHITESPACE = /\s/;

export interface PartnerPurchaseBody {
  buyerEmail: string;
  cardNumber: string;
}

// Equivale a ^[^\s@]+@[^\s@]+\.[^\s@]+$ sem regex de quantificadores sobrepostos.
export function isPartnerEmail(value: string): boolean {
  if (value.length === 0 || value.length > MAX_BUYER_EMAIL_LENGTH || WHITESPACE.test(value)) return false;
  const at = value.indexOf('@');
  if (at <= 0 || at !== value.lastIndexOf('@')) return false;
  const domain = value.slice(at + 1);
  const dot = domain.indexOf('.', 1);
  return dot > 0 && dot < domain.length - 1;
}

export function isPartnerCard(value: string): boolean {
  return value.length === CARD_LENGTH && CARD_PATTERN.test(value);
}

export function parsePurchaseBody(body: unknown): PartnerPurchaseBody | null {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const { buyerEmail, cardNumber } = body as Record<string, unknown>;
  if (typeof buyerEmail !== 'string' || typeof cardNumber !== 'string') return null;
  if (!isPartnerEmail(buyerEmail) || !isPartnerCard(cardNumber)) return null;
  return { buyerEmail, cardNumber };
}

export function isJsonContentType(header: string | undefined): boolean {
  if (typeof header !== 'string' || header.length > 256) return false;
  const media = (header.split(';', 1)[0] ?? '').trim().toLowerCase();
  return media === 'application/json';
}
