import type { Request, Response } from 'express';
import { getAuthenticatedEmail } from '../../middleware/auth.js';
import { parseSchema } from '../../middleware/validate.js';
import {
  ContactRequestIdParamSchema,
  ContactRequestQuerySchema,
  type CreateContactRequestDto,
  type UpdateContactRequestDto,
} from './contact-requests.schemas.js';
import type { ContactRequestsService } from './contact-requests.service.js';

export function createContactRequestsController(
  service: ContactRequestsService,
) {
  return {
    createRequest: async (req: Request, res: Response): Promise<void> => {
      const requesterEmail = getAuthenticatedEmail(req);
      const dto = req.body as CreateContactRequestDto;
      const result = await service.createRequest(dto, requesterEmail);
      res.status(200).json(result);
    },

    getRequests: async (req: Request, res: Response): Promise<void> => {
      const requesterEmail = getAuthenticatedEmail(req);
      const query = parseSchema(ContactRequestQuerySchema, req.query);
      const result = await service.getRequests(query, requesterEmail);
      res.status(200).json(result);
    },

    updateStatus: async (req: Request, res: Response): Promise<void> => {
      const { id } = parseSchema(ContactRequestIdParamSchema, req.params);
      const dto = req.body as UpdateContactRequestDto;
      const result = await service.updateStatus(id, dto);
      res.status(200).json(result);
    },
  };
}
