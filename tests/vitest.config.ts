import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Mantido em tests/ (o escopo da F01 não inclui a raiz para este arquivo).
// root aponta para a raiz do projeto para que os caminhos abaixo sejam relativos a ela.
export default defineConfig({
  root: fileURLToPath(new URL('..', import.meta.url)),
  test: {
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
