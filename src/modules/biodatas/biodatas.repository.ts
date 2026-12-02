import type { Collection, Filter } from 'mongodb';
import { getNextBiodataId } from '../../db/counters.js';
import { parseStrictPositiveInt } from '../../shared/mongo-errors.js';
import type {
  BiodataDocument,
  BiodataPublicDocument,
  CounterDocument,
  DeleteResult,
  InsertResult,
  PremiumRequestDocument,
  UpdateResult,
} from '../../shared/types.js';
import type { BiodataListQueryDto } from './biodatas.schemas.js';

export interface BiodataListFilters {
  matchNone: boolean;
  type?: string;
  location?: string;
  minAge?: number;
  maxAge?: number;
}

export interface BiodataStatsCounts {
  totalBiodata: number;
  maleBiodata: number;
  femaleBiodata: number;
}

export type BiodataUpdateFields = Partial<
  Omit<BiodataDocument, '_id' | 'BiodataId'>
>;

export interface BiodatasRepository {
  findPublicList(filters: BiodataListFilters): Promise<BiodataPublicDocument[]>;
  findPremiumPublic(
    emails: string[],
    limit: number,
  ): Promise<BiodataPublicDocument[]>;
  countStats(): Promise<BiodataStatsCounts>;
  findByEmail(email: string): Promise<BiodataDocument | null>;
  findByBiodataId(biodataId: number): Promise<BiodataDocument | null>;
  createBiodata(
    payload: Omit<BiodataDocument, '_id' | 'BiodataId'>,
  ): Promise<InsertResult>;
  updateBiodataByEmail(
    email: string,
    payload: BiodataUpdateFields,
  ): Promise<UpdateResult>;
  findPremiumRequestByEmail(
    email: string,
  ): Promise<PremiumRequestDocument | null>;
  insertPremiumRequest(
    request: Omit<PremiumRequestDocument, '_id'>,
  ): Promise<InsertResult>;
  listPremiumRequests(): Promise<PremiumRequestDocument[]>;
  deletePremiumRequestByEmail(email: string): Promise<DeleteResult>;
}

const PUBLIC_PROJECTION = {
  ContactEmail: 0,
  MobileNumber: 0,
} as const;

function normalizeOptionalFilter(raw?: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') {
    return undefined;
  }
  return trimmed;
}

/**
 * Parses GET /biodatas query parameters while handling pre-load "undefined" client quirks.
 */
export function parseBiodataListFilters(
  query: BiodataListQueryDto,
): BiodataListFilters {
  if (query.type === 'undefined' || query.type === 'null') {
    return { matchNone: true };
  }

  return {
    matchNone: false,
    type: normalizeOptionalFilter(query.type),
    location: normalizeOptionalFilter(query.location),
    minAge: parseStrictPositiveInt(query.minAge),
    maxAge: parseStrictPositiveInt(query.maxAge),
  };
}

/**
 * Builds a MongoDB filter supporting inclusive numeric and legacy string Age values.
 */
export function buildBiodataMongoFilter(
  filters: BiodataListFilters,
): Filter<BiodataDocument> {
  const mongoFilter: Filter<BiodataDocument> = {};

  if (filters.type) {
    mongoFilter.BiodataType = filters.type;
  }
  if (filters.location) {
    mongoFilter.PermanentDivision = filters.location;
  }

  if (filters.minAge !== undefined || filters.maxAge !== undefined) {
    const convertedAge = {
      $convert: { input: '$Age', to: 'double', onError: null, onNull: null },
    };
    const conditions: Record<string, unknown>[] = [{ $ne: [convertedAge, null] }];
    if (filters.minAge !== undefined) {
      conditions.push({ $gte: [convertedAge, filters.minAge] });
    }
    if (filters.maxAge !== undefined) {
      conditions.push({ $lte: [convertedAge, filters.maxAge] });
    }
    mongoFilter.$expr = { $and: conditions };
  }

  return mongoFilter;
}

export function stripBiodataPii(doc: BiodataDocument): BiodataPublicDocument {
  const { ContactEmail: _email, MobileNumber: _mobile, ...publicFields } = doc;
  return publicFields;
}

export function omitUndefinedFields<T extends object>(obj: T): Partial<T> {
  const entries = Object.entries(obj).filter(([, v]) => v !== undefined);
  return Object.fromEntries(entries) as Partial<T>;
}

/**
 * MongoDB-backed repository for biodatas and premium upgrade requests.
 */
export function createMongoBiodatasRepository(
  biodatas: Collection<BiodataDocument>,
  premiumRequests: Collection<PremiumRequestDocument>,
  counters: Collection<CounterDocument>,
): BiodatasRepository {
  return {
    async findPublicList(
      filters: BiodataListFilters,
    ): Promise<BiodataPublicDocument[]> {
      if (filters.matchNone) {
        return [];
      }
      const mongoFilter = buildBiodataMongoFilter(filters);
      return biodatas
        .find(mongoFilter, { projection: PUBLIC_PROJECTION })
        .toArray();
    },

    async findPremiumPublic(
      emails: string[],
      limit: number,
    ): Promise<BiodataPublicDocument[]> {
      if (emails.length === 0) {
        return [];
      }
      return biodatas
        .aggregate<BiodataPublicDocument>([
          { $match: { ContactEmail: { $in: emails } } },
          {
            $addFields: {
              _sortAge: {
                $convert: {
                  input: '$Age',
                  to: 'double',
                  onError: 999,
                  onNull: 999,
                },
              },
            },
          },
          { $sort: { _sortAge: 1 } },
          { $limit: limit },
          {
            $project: {
              ContactEmail: 0,
              MobileNumber: 0,
              _sortAge: 0,
            },
          },
        ])
        .toArray();
    },

    async countStats(): Promise<BiodataStatsCounts> {
      const [totalBiodata, maleBiodata, femaleBiodata] = await Promise.all([
        biodatas.countDocuments({}),
        biodatas.countDocuments({ BiodataType: 'Male' }),
        biodatas.countDocuments({ BiodataType: 'Female' }),
      ]);
      return { totalBiodata, maleBiodata, femaleBiodata };
    },

    findByEmail(email: string): Promise<BiodataDocument | null> {
      return biodatas.findOne({ ContactEmail: email });
    },

    findByBiodataId(biodataId: number): Promise<BiodataDocument | null> {
      return biodatas.findOne({ BiodataId: biodataId });
    },

    async createBiodata(
      payload: Omit<BiodataDocument, '_id' | 'BiodataId'>,
    ): Promise<InsertResult> {
      const BiodataId = await getNextBiodataId(counters, biodatas);
      const result = await biodatas.insertOne({ ...payload, BiodataId });
      return {
        acknowledged: result.acknowledged,
        insertedId: result.insertedId,
      };
    },

    async updateBiodataByEmail(
      email: string,
      payload: BiodataUpdateFields,
    ): Promise<UpdateResult> {
      const definedFields = omitUndefinedFields(payload);
      if (Object.keys(definedFields).length === 0) {
        return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
      }
      const result = await biodatas.updateOne(
        { ContactEmail: email },
        { $set: definedFields },
      );
      return {
        acknowledged: result.acknowledged,
        matchedCount: result.matchedCount,
        modifiedCount: result.modifiedCount,
      };
    },

    findPremiumRequestByEmail(
      email: string,
    ): Promise<PremiumRequestDocument | null> {
      return premiumRequests.findOne({ Email: email });
    },

    async insertPremiumRequest(
      request: Omit<PremiumRequestDocument, '_id'>,
    ): Promise<InsertResult> {
      const result = await premiumRequests.insertOne(request);
      return {
        acknowledged: result.acknowledged,
        insertedId: result.insertedId,
      };
    },

    listPremiumRequests(): Promise<PremiumRequestDocument[]> {
      return premiumRequests.find().toArray();
    },

    async deletePremiumRequestByEmail(email: string): Promise<DeleteResult> {
      const result = await premiumRequests.deleteOne({ Email: email });
      return {
        acknowledged: result.acknowledged,
        deletedCount: result.deletedCount,
      };
    },
  };
}
