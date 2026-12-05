import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import OpenAI from 'openai';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seed, type SeedResult } from '../../db/seed.js';
import { createApiApp } from '../../src/api.factory.js';
import { loadConfig } from '../../src/shared/config/index.js';
import { startTestDatabase, type TestDatabase } from '../integration/support/postgres.js';
import { startTestRedis, type TestRedis } from '../integration/support/redis.js';

const PEPPER = 'e2e-pepper-e2e-pepper-e2e-pepper-1234';

describe('gateway end-to-end (HTTP, Postgres e Redis veri, provider Mock)', () => {
  let tdb: TestDatabase;
  let redis: TestRedis;
  let app: NestFastifyApplication;
  let baseUrl: string;
  let keys: SeedResult;

  const call = (path: string, init: RequestInit & { key?: string } = {}) =>
    fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(init.key ? { authorization: `Bearer ${init.key}` } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    });

  beforeAll(async () => {
    [tdb, redis] = await Promise.all([startTestDatabase(), startTestRedis()]);
    const seeded = await seed(tdb.url, PEPPER);
    if (!seeded) throw new Error('seed non applicato');
    keys = seeded;

    const config = loadConfig({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      DATABASE_URL: tdb.url,
      REDIS_URL: redis.url,
      SQS_USAGE_QUEUE_URL: 'http://localhost:9324/000000000000/usage-events',
      SQS_ENDPOINT: 'http://localhost:9324',
      API_KEY_PEPPER: PEPPER,
      PROVIDER_SECRETS_KEY: Buffer.alloc(32, 7).toString('base64'),
    });
    app = await createApiApp(config);
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  });

  afterAll(async () => {
    await app?.close();
    await Promise.all([tdb?.stop(), redis?.stop()]);
  });

  it('una chiave valida riceve la risposta del Mock in formato OpenAI', async () => {
    const res = await call('/v1/chat/completions', {
      method: 'POST',
      key: keys.inferenceKey,
      headers: { 'x-request-id': 'e2e-request-0001' },
      body: JSON.stringify({ model: 'fast', messages: [{ role: 'user', content: 'ciao' }] }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-request-id')).toBe('e2e-request-0001');
    expect(res.headers.get('x-gateway-provider')).toBeTruthy();
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      object: 'chat.completion',
      model: 'fast',
      choices: [
        {
          index: 0,
          message: { role: 'assistant', content: 'Risposta mock a: ciao' },
          finish_reason: 'stop',
        },
      ],
      usage: { prompt_tokens: 1, completion_tokens: 6, total_tokens: 7 },
    });
  });

  it("l'SDK ufficiale openai funziona cambiando solo l'URL base (ADR 0003)", async () => {
    const client = new OpenAI({ apiKey: keys.inferenceKey, baseURL: `${baseUrl}/v1` });
    const completion = await client.chat.completions.create({
      model: 'fast',
      messages: [{ role: 'user', content: 'dal SDK' }],
    });
    expect(completion.choices[0]?.message.content).toBe('Risposta mock a: dal SDK');
    const models = await client.models.list();
    expect(models.data.map((m) => m.id).sort()).toEqual(['fast', 'smart']);
  });

  it('senza chiave o con chiave sconosciuta → 401 con lo stesso messaggio', async () => {
    const missing = await call('/v1/models');
    const unknown = await call('/v1/models', { key: `gw_live_${'x'.repeat(43)}` });
    expect(missing.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await missing.json()).toEqual(await unknown.json());
  });

  it('chiave inference sull’admin plane → 403 in formato RFC 9457', async () => {
    const res = await call('/admin/v1/teams', { key: keys.inferenceKey });
    expect(res.status).toBe(403);
    expect(res.headers.get('content-type')).toContain('application/problem+json');
    expect(await res.json()).toMatchObject({ status: 403, title: 'Insufficient scope' });
  });

  it('ciclo di vita di una chiave: creazione, uso, rotazione, revoca → 401', async () => {
    const teams = (await (await call('/admin/v1/teams', { key: keys.adminKey })).json()) as {
      data: { id: string; name: string }[];
    };
    const team = teams.data.find((t) => t.name === 'App demo')!;

    const created = await call(`/admin/v1/teams/${team.id}/keys`, {
      method: 'POST',
      key: keys.adminKey,
      body: JSON.stringify({ name: 'e2e', allowed_aliases: ['fast'] }),
    });
    expect(created.status).toBe(201);
    const { id, key } = (await created.json()) as { id: string; key: string };

    const listed = (await (
      await call(`/admin/v1/teams/${team.id}/keys`, { key: keys.adminKey })
    ).json()) as {
      data: Record<string, unknown>[];
    };
    expect(JSON.stringify(listed)).not.toContain(key);
    expect(listed.data.every((k) => !('key_hash' in k) && !('key' in k))).toBe(true);

    const forbidden = await call('/v1/chat/completions', {
      method: 'POST',
      key,
      body: JSON.stringify({ model: 'smart', messages: [{ role: 'user', content: 'x' }] }),
    });
    expect(forbidden.status).toBe(403);

    const rotated = await call(`/admin/v1/keys/${id}/rotate`, {
      method: 'POST',
      key: keys.adminKey,
      body: JSON.stringify({ grace_seconds: 0 }),
    });
    expect(rotated.status).toBe(201);
    const { key: newKey } = (await rotated.json()) as { key: string };
    expect((await call('/v1/models', { key })).status).toBe(401);
    expect((await call('/v1/models', { key: newKey })).status).toBe(200);
  });

  it('una chiave revocata è rifiutata subito, anche se era in cache', async () => {
    const teams = (await (await call('/admin/v1/teams', { key: keys.adminKey })).json()) as {
      data: { id: string }[];
    };
    const created = (await (
      await call(`/admin/v1/teams/${teams.data[0]!.id}/keys`, {
        method: 'POST',
        key: keys.adminKey,
        body: JSON.stringify({ name: 'revoca' }),
      })
    ).json()) as { id: string; key: string };

    expect((await call('/v1/models', { key: created.key })).status).toBe(200);
    const revoked = await call(`/admin/v1/keys/${created.id}/revoke`, {
      method: 'POST',
      key: keys.adminKey,
    });
    expect(revoked.status).toBe(200);
    expect((await call('/v1/models', { key: created.key })).status).toBe(401);
  });

  it('admin plane: provider, deployment e alias creati via API sono subito instradabili', async () => {
    const provider = (await (
      await call('/admin/v1/providers', {
        method: 'POST',
        key: keys.adminKey,
        body: JSON.stringify({ name: 'mock-e2e', type: 'mock', api_key: 'segreto-provider' }),
      })
    ).json()) as { id: string; has_api_key: boolean };
    expect(provider.has_api_key).toBe(true);
    expect(JSON.stringify(provider)).not.toContain('segreto-provider');

    const deployment = (await (
      await call('/admin/v1/deployments', {
        method: 'POST',
        key: keys.adminKey,
        body: JSON.stringify({
          provider_id: provider.id,
          provider_model: 'echo',
          input_price_micros_per_mtok: 100,
          output_price_micros_per_mtok: 200,
          context_window: 4096,
        }),
      })
    ).json()) as { id: string };

    const alias = await call('/admin/v1/aliases', {
      method: 'POST',
      key: keys.adminKey,
      body: JSON.stringify({
        alias: 'e2e',
        routes: [{ deployment_id: deployment.id, priority: 1 }],
      }),
    });
    expect(alias.status).toBe(201);

    const res = await call('/v1/chat/completions', {
      method: 'POST',
      key: keys.inferenceKey,
      body: JSON.stringify({ model: 'e2e', messages: [{ role: 'user', content: 'nuovo alias' }] }),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-gateway-provider')).toBe(deployment.id);
  });

  it('errori del data plane in formato OpenAI', async () => {
    const res = await call('/v1/chat/completions', {
      method: 'POST',
      key: keys.inferenceKey,
      body: JSON.stringify({ model: 'inesistente', messages: [{ role: 'user', content: 'x' }] }),
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({
      error: {
        message: 'Il modello "inesistente" non esiste',
        type: 'invalid_request_error',
        code: 'model_not_found',
        param: null,
      },
    });
  });

  it('JSON malformato → 400, body troppo grande → 413', async () => {
    const bad = await call('/v1/chat/completions', {
      method: 'POST',
      key: keys.inferenceKey,
      body: '{oops',
    });
    expect(bad.status).toBe(400);
    expect(await bad.json()).toMatchObject({ error: { type: 'invalid_request_error' } });

    const huge = await call('/v1/chat/completions', {
      method: 'POST',
      key: keys.inferenceKey,
      body: JSON.stringify({
        model: 'fast',
        messages: [{ role: 'user', content: 'x'.repeat(2 * 1024 * 1024) }],
      }),
    });
    expect(huge.status).toBe(413);
  });

  it('pubblica la specifica OpenAPI dell’admin plane', async () => {
    const res = await call('/admin/docs/openapi.json');
    expect(res.status).toBe(200);
    const spec = (await res.json()) as { paths: Record<string, unknown> };
    expect(Object.keys(spec.paths)).toContain('/admin/v1/teams/{id}/keys');
    expect(Object.keys(spec.paths).some((p) => p.startsWith('/v1'))).toBe(false);
  });
});
