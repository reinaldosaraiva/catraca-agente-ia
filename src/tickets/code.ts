import { randomInt } from 'node:crypto';

// D12: sem I, O, 0 e 1 para evitar confusão na leitura do código pelo portaria.
export const TICKET_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TICKET_CODE_LENGTH = 8;

export function generateTicketCode(pick: (max: number) => number = randomInt): string {
  let code = '';
  for (let i = 0; i < TICKET_CODE_LENGTH; i += 1) {
    code += TICKET_CODE_ALPHABET[pick(TICKET_CODE_ALPHABET.length)];
  }
  return code;
}
