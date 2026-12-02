import { isDuplicateKeyError } from '../shared/mongo-errors.js';
import type { BiodataDocument, CounterDocument } from '../shared/types.js';

const BIODATA_COUNTER_ID = 'biodataId';

export interface CounterCollectionLike {
  findOneAndUpdate(
    filter: { _id: string },
    update: { $inc: { seq: number } },
    options: { returnDocument: 'after' },
  ): Promise<CounterDocument | null>;
  updateOne(
    filter: { _id: string },
    update: { $setOnInsert: { seq: number } },
    options: { upsert: true },
  ): Promise<unknown>;
}

export interface BiodataMaxCursorLike {
  sort(spec: { BiodataId: -1 }): BiodataMaxCursorLike;
  limit(n: number): { toArray(): Promise<Pick<BiodataDocument, 'BiodataId'>[]> };
}

export interface BiodataMaxReader {
  find(
    filter: Record<string, never>,
    options: { projection: { BiodataId: 1 } },
  ): BiodataMaxCursorLike;
}

/**
 * Allocates the next monotonic BiodataId atomically, seeding from existing max(BiodataId) on first run.
 */
export async function getNextBiodataId(
  counters: CounterCollectionLike,
  biodatas: BiodataMaxReader,
): Promise<number> {
  const incremented = await counters.findOneAndUpdate(
    { _id: BIODATA_COUNTER_ID },
    { $inc: { seq: 1 } },
    { returnDocument: 'after' },
  );
  if (incremented) {
    return incremented.seq;
  }

  const maxDocs = await biodatas
    .find({}, { projection: { BiodataId: 1 } })
    .sort({ BiodataId: -1 })
    .limit(1)
    .toArray();

  const existingMax = maxDocs[0]?.BiodataId ?? 0;
  const seedValue = Number.isFinite(existingMax) && existingMax > 0 ? existingMax : 0;

  try {
    await counters.updateOne(
      { _id: BIODATA_COUNTER_ID },
      { $setOnInsert: { seq: seedValue } },
      { upsert: true },
    );
  } catch (err) {
    // Another concurrent cold-start request initialized the counter first.
    if (!isDuplicateKeyError(err)) {
      throw err;
    }
  }

  const seeded = await counters.findOneAndUpdate(
    { _id: BIODATA_COUNTER_ID },
    { $inc: { seq: 1 } },
    { returnDocument: 'after' },
  );
  if (!seeded) {
    throw new Error('Failed to increment biodataId counter');
  }
  return seeded.seq;
}
