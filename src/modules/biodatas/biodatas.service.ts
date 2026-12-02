import { AppError } from '../../middleware/error-handler.js';
import {
  isDuplicateKeyError,
  parseStrictPositiveInt,
} from '../../shared/mongo-errors.js';
import type {
  BiodataDocument,
  BiodataPublicDocument,
  DeleteResult,
  InsertResult,
  PremiumRequestDocument,
  UpdateResult,
} from '../../shared/types.js';
import type { UsersRepository } from '../users/users.repository.js';
import {
  type BiodatasRepository,
  parseBiodataListFilters,
} from './biodatas.repository.js';
import type {
  BiodataListQueryDto,
  BiodataUpdateDto,
  BiodataWriteDto,
  PremiumRequestBodyDto,
} from './biodatas.schemas.js';

export interface DuplicatePremiumRequestResult {
  message: 'exist';
  status: 403;
}

export interface BiodataCountResponse {
  totalBiodata: number;
  maleBiodata: number;
  femaleBiodata: number;
  premiumBiodata: number;
}

/**
 * Coordinates biodata browsing, ownership-enforced editing, and premium requests.
 */
export function createBiodatasService(
  biodatasRepo: BiodatasRepository,
  usersRepo: UsersRepository,
) {
  return {
    listPublicBiodatas(
      query: BiodataListQueryDto,
    ): Promise<BiodataPublicDocument[]> {
      const filters = parseBiodataListFilters(query);
      return biodatasRepo.findPublicList(filters);
    },

    async listPremiumBiodatas(): Promise<BiodataPublicDocument[]> {
      const premiumEmails = await usersRepo.findPremiumEmails();
      return biodatasRepo.findPremiumPublic(premiumEmails, 6);
    },

    async getCounts(): Promise<BiodataCountResponse> {
      const [stats, premiumBiodata] = await Promise.all([
        biodatasRepo.countStats(),
        usersRepo.countPremium(),
      ]);
      return { ...stats, premiumBiodata };
    },

    async getOwnOrAdminBiodata(
      targetEmail: string,
      requesterEmail: string,
    ): Promise<BiodataDocument | null> {
      if (targetEmail === 'undefined' || targetEmail === 'null') {
        return null;
      }
      if (targetEmail !== requesterEmail) {
        const requester = await usersRepo.findByEmail(requesterEmail);
        if (requester?.role !== 'admin') {
          throw new AppError('Forbidden access', 403, 'FORBIDDEN');
        }
      }
      return biodatasRepo.findByEmail(targetEmail);
    },

    async getDetailsById(rawId: string): Promise<BiodataDocument | null> {
      const parsedId = parseStrictPositiveInt(rawId);
      if (parsedId === undefined) {
        return null;
      }
      return biodatasRepo.findByBiodataId(parsedId);
    },

    async createBiodata(
      dto: BiodataWriteDto,
      requesterEmail: string,
    ): Promise<InsertResult> {
      if (dto.ContactEmail && dto.ContactEmail !== requesterEmail) {
        throw new AppError('Forbidden access', 403, 'FORBIDDEN');
      }
      const existing = await biodatasRepo.findByEmail(requesterEmail);
      if (existing) {
        throw new AppError('Biodata already exists', 409, 'CONFLICT');
      }
      return biodatasRepo.createBiodata({
        ...dto,
        ContactEmail: requesterEmail,
      });
    },

    updateBiodata(
      dto: BiodataUpdateDto,
      requesterEmail: string,
    ): Promise<UpdateResult> {
      if (dto.ContactEmail && dto.ContactEmail !== requesterEmail) {
        throw new AppError('Forbidden access', 403, 'FORBIDDEN');
      }
      return biodatasRepo.updateBiodataByEmail(requesterEmail, {
        ...dto,
        ContactEmail: requesterEmail,
      });
    },

    async submitPremiumRequest(
      dto: PremiumRequestBodyDto,
      requesterEmail: string,
    ): Promise<InsertResult | DuplicatePremiumRequestResult> {
      if (dto.Email !== requesterEmail) {
        throw new AppError('Forbidden access', 403, 'FORBIDDEN');
      }
      const existing = await biodatasRepo.findPremiumRequestByEmail(dto.Email);
      if (existing) {
        // Legacy frontend ViewBiodata.jsx checks res.data.status === 403 on HTTP 200.
        return { message: 'exist', status: 403 };
      }
      try {
        return await biodatasRepo.insertPremiumRequest(dto);
      } catch (err) {
        if (isDuplicateKeyError(err)) {
          return { message: 'exist', status: 403 };
        }
        throw err;
      }
    },

    listPremiumRequests(): Promise<PremiumRequestDocument[]> {
      return biodatasRepo.listPremiumRequests();
    },

    deletePremiumRequest(email: string): Promise<DeleteResult> {
      return biodatasRepo.deletePremiumRequestByEmail(email);
    },
  };
}

export type BiodatasService = ReturnType<typeof createBiodatasService>;
