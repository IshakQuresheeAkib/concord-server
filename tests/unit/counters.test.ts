import { describe, expect, it } from 'vitest';
import { getNextBiodataId } from '../../src/db/counters.js';
import type { BiodataDocument, CounterDocument } from '../../src/shared/types.js';

function createInMemoryCounterDeps(initialBiodatas: Pick<BiodataDocument, 'BiodataId'>[] = []) {
  const counters = new Map<string, CounterDocument>();

  const counterCollection = {
    findOneAndUpdate(
      filter: { _id: string },
      update: { $inc: { seq: number } },
    ): Promise<CounterDocument | null> {
      const existing = counters.get(filter._id);
      if (!existing) {
        return Promise.resolve(null);
      }
      const next = { _id: existing._id, seq: existing.seq + update.$inc.seq };
      counters.set(filter._id, next);
      return Promise.resolve(next);
    },
    updateOne(
      filter: { _id: string },
      update: { $setOnInsert: { seq: number } },
    ): Promise<void> {
      if (!counters.has(filter._id)) {
        counters.set(filter._id, {
          _id: filter._id,
          seq: update.$setOnInsert.seq,
        });
      }
      return Promise.resolve();
    },
  };

  const biodataCollection = {
    find() {
      const sorted = [...initialBiodatas].sort((a, b) => b.BiodataId - a.BiodataId);
      return {
        sort() {
          return this;
        },
        limit(n: number) {
          const sliced = sorted.slice(0, n);
          return {
            toArray() {
              return Promise.resolve(sliced);
            },
          };
        },
      };
    },
  };

  return { counterCollection, biodataCollection, counters };
}

describe('getNextBiodataId', () => {
  it('starts at 1 when biodatas collection is empty', async () => {
    const { counterCollection, biodataCollection } = createInMemoryCounterDeps([]);

    const first = await getNextBiodataId(counterCollection, biodataCollection);
    const second = await getNextBiodataId(counterCollection, biodataCollection);

    expect(first).toBe(1);
    expect(second).toBe(2);
  });

  it('seeds from existing max(BiodataId) so new IDs never collide', async () => {
    const { counterCollection, biodataCollection } = createInMemoryCounterDeps([
      { BiodataId: 4 },
      { BiodataId: 19 },
      { BiodataId: 7 },
    ]);

    const first = await getNextBiodataId(counterCollection, biodataCollection);
    const second = await getNextBiodataId(counterCollection, biodataCollection);

    expect(first).toBe(20);
    expect(second).toBe(21);
  });

  it('recovers when a concurrent caller seeds the counter first (11000 duplicate key)', async () => {
    const { counters, biodataCollection } = createInMemoryCounterDeps([{ BiodataId: 5 }]);
    let calls = 0;

    const racingCounter = {
      findOneAndUpdate(
        filter: { _id: string },
        update: { $inc: { seq: number } },
      ): Promise<CounterDocument | null> {
        calls += 1;
        if (calls === 1) {
          counters.set(filter._id, { _id: filter._id, seq: 6 });
          return Promise.resolve(null);
        }
        const existing = counters.get(filter._id);
        if (!existing) {
          return Promise.resolve(null);
        }
        const next = { _id: existing._id, seq: existing.seq + update.$inc.seq };
        counters.set(filter._id, next);
        return Promise.resolve(next);
      },
      updateOne(): Promise<void> {
        return Promise.reject(Object.assign(new Error('dup key'), { code: 11000 }));
      },
    };

    const nextId = await getNextBiodataId(racingCounter, biodataCollection);
    expect(nextId).toBe(7);
  });
});
