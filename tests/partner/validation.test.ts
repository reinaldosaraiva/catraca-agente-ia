import { describe, expect, it } from 'vitest';
import { isJsonContentType, isPartnerEmail, parsePurchaseBody } from '../../src/partner/validation.js';

const VALID = { buyerEmail: 'ana@example.com', cardNumber: '4000000000000001' };

describe('parsePurchaseBody (spec F05 §6.3.1)', () => {
  it('aceita o exemplo do brief e ignora campos extras', () => {
    expect(parsePurchaseBody(VALID)).toEqual(VALID);
    expect(parsePurchaseBody({ ...VALID, extra: 1 })).toEqual(VALID);
  });

  it.each([
    ['nulo', null],
    ['array', [VALID]],
    ['string', 'x'],
    ['número', 42],
    ['sem e-mail', { cardNumber: VALID.cardNumber }],
    ['sem cartão', { buyerEmail: VALID.buyerEmail }],
    ['cartão número JSON', { ...VALID, cardNumber: 4000000000000001 }],
    ['e-mail número', { ...VALID, buyerEmail: 1 }],
    ['cartão com 15 dígitos', { ...VALID, cardNumber: '400000000000000' }],
    ['cartão com 17 dígitos', { ...VALID, cardNumber: '40000000000000011' }],
    ['cartão com letra', { ...VALID, cardNumber: '400000000000000A' }],
    ['cartão com espaço', { ...VALID, cardNumber: '4000 00000000001' }],
    ['e-mail sem arroba', { ...VALID, buyerEmail: 'ana.example.com' }],
    ['e-mail sem ponto no domínio', { ...VALID, buyerEmail: 'ana@example' }],
    ['e-mail com dois arrobas', { ...VALID, buyerEmail: 'a@b@c.com' }],
    ['e-mail com espaço', { ...VALID, buyerEmail: 'a na@example.com' }],
    ['e-mail longo demais', { ...VALID, buyerEmail: `${'a'.repeat(250)}@x.com` }],
  ])('rejeita %s', (_label, body) => {
    expect(parsePurchaseBody(body)).toBeNull();
  });
});

describe('isPartnerEmail', () => {
  it.each(['a@b.c', 'x.y@sub.dominio.com.br', 'a@b.c.'])('aceita %s', (email) => {
    expect(isPartnerEmail(email)).toBe(true);
  });

  it.each(['', '@b.c', 'a@.c', 'a@b.', 'a@bc', 'a@.'])('rejeita %j', (email) => {
    expect(isPartnerEmail(email)).toBe(false);
  });
});

describe('isJsonContentType', () => {
  it('aceita application/json com ou sem charset', () => {
    expect(isJsonContentType('application/json')).toBe(true);
    expect(isJsonContentType('Application/JSON; charset=utf-8')).toBe(true);
  });

  it('rejeita ausente, texto e formulário', () => {
    expect(isJsonContentType(undefined)).toBe(false);
    expect(isJsonContentType('text/plain')).toBe(false);
    expect(isJsonContentType('application/x-www-form-urlencoded')).toBe(false);
  });
});
