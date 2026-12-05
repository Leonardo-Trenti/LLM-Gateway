import { Inject, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { DRIZZLE, type Database } from '../../../shared/database/database.module.js';
import { providers } from '../../../shared/database/schema/index.js';
import type { ProviderRepository } from '../application/index.js';
import { Provider } from '../domain/index.js';

@Injectable()
export class DrizzleProviderRepository implements ProviderRepository {
  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async findById(id: string): Promise<Provider | null> {
    const [row] = await this.db.select().from(providers).where(eq(providers.id, id)).limit(1);
    return row ? Provider.restore(row) : null;
  }

  async list(): Promise<Provider[]> {
    const rows = await this.db.select().from(providers).orderBy(asc(providers.createdAt));
    return rows.map((row) => Provider.restore(row));
  }

  async save(provider: Provider): Promise<void> {
    const s = provider.toSnapshot();
    await this.db
      .insert(providers)
      .values(s)
      .onConflictDoUpdate({
        target: providers.id,
        set: {
          name: s.name,
          baseUrl: s.baseUrl,
          encryptedApiKey: s.encryptedApiKey,
          enabled: s.enabled,
        },
      });
  }
}
