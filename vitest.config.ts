import { defineConfig } from 'vitest/config';

// Core tests run under plain Node: src/core never touches the DOM.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
