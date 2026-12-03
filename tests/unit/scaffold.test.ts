import { describe, it, expect } from 'vitest';

describe('scaffold', () => {
  it('runs with vitest and fast-check', async () => {
    const fc = await import('fast-check');
    expect(fc.default.integer).toBeDefined();
    expect(1 + 1).toBe(2);
  });
});
