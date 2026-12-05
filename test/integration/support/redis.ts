import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';
import { Redis } from 'ioredis';

export interface TestRedis {
  container: StartedRedisContainer;
  client: Redis;
  url: string;
  stop(): Promise<void>;
}

export async function startTestRedis(): Promise<TestRedis> {
  const container = await new RedisContainer('redis:7-alpine').start();
  const url = container.getConnectionUrl();
  const client = new Redis(url);
  return {
    container,
    client,
    url,
    stop: async () => {
      client.disconnect();
      await container.stop();
    },
  };
}
