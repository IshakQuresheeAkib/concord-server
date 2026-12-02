import { type Collection, type Db, MongoClient, ServerApiVersion } from 'mongodb';
import { type AppEnv, buildMongoUri } from '../config/env.js';
import type { AppLogger } from '../shared/logger.js';
import type {
  BiodataDocument,
  ContactRequestDocument,
  CounterDocument,
  FavoriteDocument,
  PremiumRequestDocument,
  SuccessStoryDocument,
  UserDocument,
} from '../shared/types.js';
import { ensureSrvDnsServers } from './dns-fallback.js';
import { ensureDatabaseIndexes } from './indexes.js';

export interface DatabaseCollections {
  users: Collection<UserDocument>;
  biodatas: Collection<BiodataDocument>;
  favorites: Collection<FavoriteDocument>;
  premiumRequests: Collection<PremiumRequestDocument>;
  contactRequests: Collection<ContactRequestDocument>;
  successStories: Collection<SuccessStoryDocument>;
  counters: Collection<CounterDocument>;
}

export interface DatabaseConnection {
  client: MongoClient;
  db: Db;
  collections: DatabaseCollections;
}

interface MongoGlobalCache {
  connectionPromise?: Promise<DatabaseConnection>;
  client?: MongoClient;
}

const globalCache = globalThis as typeof globalThis & {
  __concordMongoCache?: MongoGlobalCache;
};

function getCache(): MongoGlobalCache {
  globalCache.__concordMongoCache ??= {};
  return globalCache.__concordMongoCache;
}

export function getCollections(db: Db): DatabaseCollections {
  return {
    users: db.collection<UserDocument>('users'),
    biodatas: db.collection<BiodataDocument>('biodatas'),
    favorites: db.collection<FavoriteDocument>('favorites'),
    premiumRequests: db.collection<PremiumRequestDocument>('premiumRequest'),
    contactRequests: db.collection<ContactRequestDocument>('contactRequests'),
    successStories: db.collection<SuccessStoryDocument>('successStories'),
    counters: db.collection<CounterDocument>('counters'),
  };
}

/**
 * Connects to MongoDB Atlas once per runtime container and ensures indexes exist.
 */
export function connectToDatabase(
  env: AppEnv,
  logger: AppLogger,
): Promise<DatabaseConnection> {
  const cache = getCache();
  if (cache.connectionPromise) {
    return cache.connectionPromise;
  }

  const uri = buildMongoUri(env);
  const client = new MongoClient(uri, {
    serverApi: {
      version: ServerApiVersion.v1,
      strict: true,
      deprecationErrors: true,
    },
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
  });

  const promise = (async (): Promise<DatabaseConnection> => {
    try {
      await ensureSrvDnsServers(uri, logger);
      await client.connect();
      const db = client.db('concordDB');
      await client.db('admin').command({ ping: 1 });
      await ensureDatabaseIndexes(db, logger);
      cache.client = client;
      logger.info('connected to MongoDB concordDB');
      return {
        client,
        db,
        collections: getCollections(db),
      };
    } catch (err) {
      cache.connectionPromise = undefined;
      await client.close().catch(() => undefined);
      throw err;
    }
  })();

  cache.connectionPromise = promise;
  return promise;
}

export async function pingDatabase(client: MongoClient): Promise<boolean> {
  try {
    await client.db('admin').command({ ping: 1 });
    return true;
  } catch {
    return false;
  }
}

export async function closeDatabase(): Promise<void> {
  const cache = getCache();
  const client = cache.client;
  cache.connectionPromise = undefined;
  cache.client = undefined;
  if (client) {
    await client.close();
  }
}
