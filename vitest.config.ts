import { defineConfig } from 'vitest/config';

// The tests run under plain Node: the domain and the application never touch the DOM,
// and the rules of the interface are pure modules (tests/architecture.test.ts).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
