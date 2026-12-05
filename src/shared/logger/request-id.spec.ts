import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { resolveRequestId } from './request-id.js';

const fakeRequest = (headers: Record<string, string> = {}) =>
  ({ headers }) as unknown as IncomingMessage & { id?: unknown };

describe('resolveRequestId', () => {
  it("riusa l'x-request-id del chiamante se valido", () => {
    expect(resolveRequestId(fakeRequest({ 'x-request-id': 'abc-12345' }))).toBe('abc-12345');
  });

  it('genera un UUID se il valore in ingresso non è valido', () => {
    const id = resolveRequestId(fakeRequest({ 'x-request-id': 'bad id\n' }));
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('restituisce sempre lo stesso id per la stessa richiesta', () => {
    const req = fakeRequest();
    expect(resolveRequestId(req)).toBe(resolveRequestId(req));
  });
});
