import { randomInt } from 'node:crypto';

export type IdPrefix = 'usr' | 'evt' | 'tkt';

const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const ID_SUFFIX_LENGTH = 8;

export function newId(prefix: IdPrefix): string {
  let suffix = '';
  for (let i = 0; i < ID_SUFFIX_LENGTH; i += 1) {
    suffix += ID_ALPHABET[randomInt(ID_ALPHABET.length)];
  }
  return `${prefix}_${suffix}`;
}
