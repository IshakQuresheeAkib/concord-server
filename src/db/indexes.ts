import type { Db, IndexSpecification, CreateIndexesOptions } from 'mongodb';
import type { AppLogger } from '../shared/logger.js';

interface IndexDefinition {
  collection: string;
  spec: IndexSpecification;
  options?: CreateIndexesOptions;
}

const INDEX_DEFINITIONS: IndexDefinition[] = [
  { collection: 'users', spec: { email: 1 }, options: { unique: true } },
  { collection: 'users', spec: { role: 1 } },
  { collection: 'users', spec: { name: 1 } },
  { collection: 'biodatas', spec: { BiodataId: 1 }, options: { unique: true } },
  { collection: 'biodatas', spec: { ContactEmail: 1 } },
  {
    collection: 'biodatas',
    spec: { BiodataType: 1, PermanentDivision: 1, Age: 1 },
  },
  {
    collection: 'favorites',
    spec: { userEmail: 1, BiodataId: 1 },
    options: { unique: true },
  },
  { collection: 'premiumRequest', spec: { Email: 1 }, options: { unique: true } },
  { collection: 'contactRequests', spec: { UserEmail: 1, BiodataId: 1 } },
];

/**
 * Creates idempotent indexes while tolerating legacy duplicate/conflict issues on startup.
 */
export async function ensureDatabaseIndexes(
  db: Db,
  logger: AppLogger,
): Promise<void> {
  await Promise.all(
    INDEX_DEFINITIONS.map(async ({ collection, spec, options }) => {
      try {
        await db.collection(collection).createIndex(spec, options);
      } catch (err) {
        logger.warn(
          { collection, spec, err },
          'failed to create index cleanly, continuing with existing data',
        );
      }
    }),
  );
}
