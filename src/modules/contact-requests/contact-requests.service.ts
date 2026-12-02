import { AppError } from '../../middleware/error-handler.js';
import {
  isStrictObjectId,
  parseStrictPositiveInt,
} from '../../shared/mongo-errors.js';
import type {
  ContactRequestDocument,
  InsertResult,
  UpdateResult,
} from '../../shared/types.js';
import type { BiodatasRepository } from '../biodatas/biodatas.repository.js';
import type { UsersRepository } from '../users/users.repository.js';
import type { ContactRequestsRepository } from './contact-requests.repository.js';
import type {
  ContactRequestQueryDto,
  CreateContactRequestDto,
  UpdateContactRequestDto,
} from './contact-requests.schemas.js';

function maskPendingContacts(
  requests: ContactRequestDocument[],
): ContactRequestDocument[] {
  return requests.map((item) => {
    if (item.Status === 'Approved') {
      return item;
    }
    return {
      ...item,
      ContactEmail: null,
      MobileNumber: null,
    };
  });
}

/**
 * Coordinates paid contact request creation, lookup, contact masking, and admin approval.
 */
export function createContactRequestsService(
  contactRepo: ContactRequestsRepository,
  biodatasRepo: BiodatasRepository,
  usersRepo: UsersRepository,
) {
  return {
    async createRequest(
      dto: CreateContactRequestDto,
      requesterEmail: string,
    ): Promise<InsertResult> {
      if (dto.UserEmail !== requesterEmail) {
        throw new AppError('Forbidden access', 403, 'FORBIDDEN');
      }

      const target = await biodatasRepo.findByBiodataId(dto.BiodataId);
      if (!target) {
        throw new AppError('Target biodata not found', 404, 'NOT_FOUND');
      }

      return contactRepo.insertRequest({
        BiodataId: dto.BiodataId,
        Name: target.Name,
        MobileNumber: target.MobileNumber ?? dto.MobileNumber,
        ContactEmail: target.ContactEmail,
        Status: 'Pending',
        UserEmail: requesterEmail,
      });
    },

    async getRequests(
      query: ContactRequestQueryDto,
      requesterEmail: string,
    ): Promise<
      ContactRequestDocument[] | { message: 'requested' } | Record<string, never>
    > {
      const targetEmail =
        query.UserEmail &&
        query.UserEmail !== 'undefined' &&
        query.UserEmail !== 'null'
          ? query.UserEmail
          : undefined;
      const biodataId = parseStrictPositiveInt(query.id);

      if (targetEmail && targetEmail === requesterEmail && biodataId !== undefined) {
        const existing = await contactRepo.findByBiodataAndUser(
          biodataId,
          targetEmail,
        );
        return existing ? { message: 'requested' } : {};
      }

      const requester = await usersRepo.findByEmail(requesterEmail);
      const isAdmin = requester?.role === 'admin';

      if (targetEmail) {
        if (targetEmail !== requesterEmail && !isAdmin) {
          throw new AppError('Forbidden access', 403, 'FORBIDDEN');
        }
        if (biodataId !== undefined) {
          const existing = await contactRepo.findByBiodataAndUser(
            biodataId,
            targetEmail,
          );
          return existing ? { message: 'requested' } : {};
        }
        const userRequests = await contactRepo.listByUserEmail(targetEmail);
        return isAdmin ? userRequests : maskPendingContacts(userRequests);
      }

      if (!isAdmin) {
        throw new AppError('Forbidden Access', 401, 'UNAUTHORIZED');
      }
      return contactRepo.listAll();
    },

    async updateStatus(
      id: string,
      dto: UpdateContactRequestDto,
    ): Promise<UpdateResult> {
      if (!isStrictObjectId(id)) {
        throw new AppError('Invalid contact request id', 400, 'BAD_REQUEST');
      }
      return contactRepo.updateStatusById(id, dto.Status);
    },
  };
}

export type ContactRequestsService = ReturnType<
  typeof createContactRequestsService
>;
