import { ObjectId } from 'mongodb';
import {
  type BiodatasRepository,
  omitUndefinedFields,
  stripBiodataPii,
} from '../../src/modules/biodatas/biodatas.repository.js';
import type { ContactRequestsRepository } from '../../src/modules/contact-requests/contact-requests.repository.js';
import type { FavoritesRepository } from '../../src/modules/favorites/favorites.repository.js';
import type { SuccessStoriesRepository } from '../../src/modules/success-stories/success-stories.repository.js';
import type { UsersRepository } from '../../src/modules/users/users.repository.js';
import type {
  BiodataDocument,
  ContactRequestDocument,
  ContactRequestStatus,
  FavoriteDocument,
  PremiumRequestDocument,
  SuccessStoryDocument,
  UserDocument,
  UserRole,
} from '../../src/shared/types.js';

export interface FakeDbState {
  users: UserDocument[];
  biodatas: BiodataDocument[];
  favorites: FavoriteDocument[];
  premiumRequests: PremiumRequestDocument[];
  contactRequests: ContactRequestDocument[];
  successStories: SuccessStoryDocument[];
}

export function createFakeDbState(seed?: Partial<FakeDbState>): FakeDbState {
  return {
    users: (seed?.users ?? []).map((u) => ({
      ...u,
      _id: u._id ?? new ObjectId().toHexString(),
    })),
    biodatas: (seed?.biodatas ?? []).map((b) => ({
      ...b,
      _id: b._id ?? new ObjectId().toHexString(),
    })),
    favorites: (seed?.favorites ?? []).map((f) => ({
      ...f,
      _id: f._id ?? new ObjectId().toHexString(),
    })),
    premiumRequests: (seed?.premiumRequests ?? []).map((p) => ({
      ...p,
      _id: p._id ?? new ObjectId().toHexString(),
    })),
    contactRequests: (seed?.contactRequests ?? []).map((c) => ({
      ...c,
      _id: c._id ?? new ObjectId().toHexString(),
    })),
    successStories: (seed?.successStories ?? []).map((s) => ({
      ...s,
      _id: s._id ?? new ObjectId().toHexString(),
    })),
  };
}

export function createFakeUsersRepository(state: FakeDbState): UsersRepository {
  return {
    findAll(userName?: string) {
      const trimmed = userName?.trim().toLowerCase();
      if (!trimmed) {
        return Promise.resolve([...state.users]);
      }
      return Promise.resolve(
        state.users.filter((u) => u.name.toLowerCase().includes(trimmed)),
      );
    },

    findByEmail(email: string) {
      return Promise.resolve(
        state.users.find((u) => u.email === email) ?? null,
      );
    },

    findPremiumEmails() {
      return Promise.resolve(
        state.users
          .filter((u) => u.role === 'premium')
          .map((u) => u.email),
      );
    },

    countPremium() {
      return Promise.resolve(
        state.users.filter((u) => u.role === 'premium').length,
      );
    },

    insertUser(user) {
      const _id = new ObjectId().toHexString();
      state.users.push({ ...user, _id });
      return Promise.resolve({ acknowledged: true, insertedId: _id });
    },

    updateRoleByEmail(email: string, role: UserRole) {
      const target = state.users.find((u) => u.email === email);
      if (!target) {
        return Promise.resolve({
          acknowledged: true,
          matchedCount: 0,
          modifiedCount: 0,
        });
      }
      const modified = target.role === role ? 0 : 1;
      target.role = role;
      return Promise.resolve({
        acknowledged: true,
        matchedCount: 1,
        modifiedCount: modified,
      });
    },
  };
}

export function createFakeBiodatasRepository(
  state: FakeDbState,
): BiodatasRepository {
  let seq = state.biodatas.reduce(
    (max, item) => Math.max(max, item.BiodataId || 0),
    0,
  );

  return {
    findPublicList(filters) {
      if (filters.matchNone) {
        return Promise.resolve([]);
      }
      const matches = state.biodatas.filter((item) => {
        if (filters.type && item.BiodataType !== filters.type) {
          return false;
        }
        if (filters.location && item.PermanentDivision !== filters.location) {
          return false;
        }
        if (filters.minAge !== undefined || filters.maxAge !== undefined) {
          const numericAge = Number.parseInt(String(item.Age), 10);
          if (!Number.isFinite(numericAge)) {
            return false;
          }
          if (filters.minAge !== undefined && numericAge < filters.minAge) {
            return false;
          }
          if (filters.maxAge !== undefined && numericAge > filters.maxAge) {
            return false;
          }
        }
        return true;
      });
      return Promise.resolve(matches.map(stripBiodataPii));
    },

    findPremiumPublic(emails: string[], limit: number) {
      if (emails.length === 0) {
        return Promise.resolve([]);
      }
      const emailSet = new Set(emails);
      const matches = state.biodatas
        .filter((b) => emailSet.has(b.ContactEmail))
        .sort((a, b) => Number(a.Age) - Number(b.Age))
        .slice(0, limit)
        .map(stripBiodataPii);
      return Promise.resolve(matches);
    },

    countStats() {
      return Promise.resolve({
        totalBiodata: state.biodatas.length,
        maleBiodata: state.biodatas.filter((b) => b.BiodataType === 'Male')
          .length,
        femaleBiodata: state.biodatas.filter((b) => b.BiodataType === 'Female')
          .length,
      });
    },

    findByEmail(email: string) {
      return Promise.resolve(
        state.biodatas.find((b) => b.ContactEmail === email) ?? null,
      );
    },

    findByBiodataId(biodataId: number) {
      return Promise.resolve(
        state.biodatas.find((b) => b.BiodataId === biodataId) ?? null,
      );
    },

    createBiodata(payload) {
      seq += 1;
      const _id = new ObjectId().toHexString();
      state.biodatas.push({ ...payload, BiodataId: seq, _id });
      return Promise.resolve({ acknowledged: true, insertedId: _id });
    },

    updateBiodataByEmail(email: string, payload) {
      const idx = state.biodatas.findIndex((b) => b.ContactEmail === email);
      if (idx === -1) {
        return Promise.resolve({
          acknowledged: true,
          matchedCount: 0,
          modifiedCount: 0,
        });
      }
      const existing = state.biodatas[idx];
      if (!existing) {
        return Promise.resolve({
          acknowledged: true,
          matchedCount: 0,
          modifiedCount: 0,
        });
      }
      const definedPayload = omitUndefinedFields(payload);
      if (Object.keys(definedPayload).length === 0) {
        return Promise.resolve({
          acknowledged: true,
          matchedCount: 1,
          modifiedCount: 0,
        });
      }
      state.biodatas[idx] = {
        ...existing,
        ...definedPayload,
        BiodataId: existing.BiodataId,
        _id: existing._id,
      };
      return Promise.resolve({
        acknowledged: true,
        matchedCount: 1,
        modifiedCount: 1,
      });
    },

    findPremiumRequestByEmail(email: string) {
      return Promise.resolve(
        state.premiumRequests.find((p) => p.Email === email) ?? null,
      );
    },

    insertPremiumRequest(req) {
      const _id = new ObjectId().toHexString();
      state.premiumRequests.push({ ...req, _id });
      return Promise.resolve({ acknowledged: true, insertedId: _id });
    },

    listPremiumRequests() {
      return Promise.resolve([...state.premiumRequests]);
    },

    deletePremiumRequestByEmail(email: string) {
      const initial = state.premiumRequests.length;
      state.premiumRequests = state.premiumRequests.filter(
        (p) => p.Email !== email,
      );
      const deletedCount = initial - state.premiumRequests.length;
      return Promise.resolve({ acknowledged: true, deletedCount });
    },
  };
}

export function createFakeFavoritesRepository(
  state: FakeDbState,
): FavoritesRepository {
  return {
    findDuplicate(biodataId: number, userEmail: string) {
      return Promise.resolve(
        state.favorites.find(
          (f) => Number(f.BiodataId) === biodataId && f.userEmail === userEmail,
        ) ?? null,
      );
    },

    insertFavorite(favorite) {
      const _id = new ObjectId().toHexString();
      state.favorites.push({ ...favorite, _id });
      return Promise.resolve({ acknowledged: true, insertedId: _id });
    },

    listByUserEmail(userEmail: string) {
      return Promise.resolve(
        state.favorites.filter((f) => f.userEmail === userEmail),
      );
    },

    findById(id: string) {
      return Promise.resolve(
        state.favorites.find((f) => String(f._id) === id) ?? null,
      );
    },

    deleteById(id: string) {
      const initial = state.favorites.length;
      state.favorites = state.favorites.filter((f) => String(f._id) !== id);
      return Promise.resolve({
        acknowledged: true,
        deletedCount: initial - state.favorites.length,
      });
    },
  };
}

export function createFakeContactRequestsRepository(
  state: FakeDbState,
): ContactRequestsRepository {
  return {
    insertRequest(request) {
      const _id = new ObjectId().toHexString();
      state.contactRequests.push({ ...request, _id });
      return Promise.resolve({ acknowledged: true, insertedId: _id });
    },

    findByBiodataAndUser(biodataId: number, userEmail: string) {
      return Promise.resolve(
        state.contactRequests.find(
          (c) => Number(c.BiodataId) === biodataId && c.UserEmail === userEmail,
        ) ?? null,
      );
    },

    listByUserEmail(userEmail: string) {
      return Promise.resolve(
        state.contactRequests.filter((c) => c.UserEmail === userEmail),
      );
    },

    listAll() {
      return Promise.resolve([...state.contactRequests]);
    },

    updateStatusById(id: string, status: ContactRequestStatus) {
      const target = state.contactRequests.find((c) => String(c._id) === id);
      if (!target) {
        return Promise.resolve({
          acknowledged: true,
          matchedCount: 0,
          modifiedCount: 0,
        });
      }
      const modified = target.Status === status ? 0 : 1;
      target.Status = status;
      return Promise.resolve({
        acknowledged: true,
        matchedCount: 1,
        modifiedCount: modified,
      });
    },
  };
}

export function createFakeSuccessStoriesRepository(
  state: FakeDbState,
): SuccessStoriesRepository {
  return {
    findAll() {
      return Promise.resolve([...state.successStories]);
    },
  };
}
