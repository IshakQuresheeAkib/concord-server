import type { Request, Response } from 'express';
import { getAuthenticatedEmail } from '../../middleware/auth.js';
import { parseSchema } from '../../middleware/validate.js';
import {
  BiodataEmailParamSchema,
  BiodataIdParamSchema,
  BiodataListQuerySchema,
  type BiodataUpdateDto,
  type BiodataWriteDto,
  type PremiumRequestBodyDto,
} from './biodatas.schemas.js';
import type { BiodatasService } from './biodatas.service.js';

export function createBiodatasController(service: BiodatasService) {
  return {
    listPublic: async (req: Request, res: Response): Promise<void> => {
      const query = parseSchema(BiodataListQuerySchema, req.query);
      const result = await service.listPublicBiodatas(query);
      res.status(200).json(result);
    },

    listPremium: async (_req: Request, res: Response): Promise<void> => {
      const result = await service.listPremiumBiodatas();
      res.status(200).json(result);
    },

    getCount: async (_req: Request, res: Response): Promise<void> => {
      const counts = await service.getCounts();
      res.status(200).json(counts);
    },

    getByEmail: async (req: Request, res: Response): Promise<void> => {
      const { email } = parseSchema(BiodataEmailParamSchema, req.params);
      const requesterEmail = getAuthenticatedEmail(req);
      const biodata = await service.getOwnOrAdminBiodata(email, requesterEmail);
      res.status(200).json(biodata);
    },

    getDetails: async (req: Request, res: Response): Promise<void> => {
      const { id } = parseSchema(BiodataIdParamSchema, req.params);
      const biodata = await service.getDetailsById(id);
      res.status(200).json(biodata);
    },

    createBiodata: async (req: Request, res: Response): Promise<void> => {
      const requesterEmail = getAuthenticatedEmail(req);
      const dto = req.body as BiodataWriteDto;
      const result = await service.createBiodata(dto, requesterEmail);
      res.status(200).json(result);
    },

    updateBiodata: async (req: Request, res: Response): Promise<void> => {
      const requesterEmail = getAuthenticatedEmail(req);
      const dto = req.body as BiodataUpdateDto;
      const result = await service.updateBiodata(dto, requesterEmail);
      res.status(200).json(result);
    },

    submitPremiumRequest: async (
      req: Request,
      res: Response,
    ): Promise<void> => {
      const requesterEmail = getAuthenticatedEmail(req);
      const dto = req.body as PremiumRequestBodyDto;
      const result = await service.submitPremiumRequest(dto, requesterEmail);
      res.status(200).json(result);
    },

    listPremiumRequests: async (_req: Request, res: Response): Promise<void> => {
      const requests = await service.listPremiumRequests();
      res.status(200).json(requests);
    },

    deletePremiumRequest: async (
      req: Request,
      res: Response,
    ): Promise<void> => {
      const { email } = parseSchema(BiodataEmailParamSchema, req.params);
      const result = await service.deletePremiumRequest(email);
      res.status(200).json(result);
    },
  };
}
