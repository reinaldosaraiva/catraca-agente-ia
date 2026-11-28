// Cartão simulado (D5): só os 4 últimos dígitos são persistidos; o número completo nunca sai daqui.
const CARD_LENGTH = 16;
const CARD_PATTERN = /^\d{16}$/;

export function isValidCardNumber(value: unknown): value is string {
  return typeof value === 'string' && value.length === CARD_LENGTH && CARD_PATTERN.test(value);
}

export function cardLast4(cardNumber: string): string {
  return cardNumber.slice(-4);
}
