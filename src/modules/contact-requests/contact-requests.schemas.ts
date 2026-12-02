import { z } from 'zod';

export const CreateContactRequestSchema = z.object({
  BiodataId: z.coerce.number().int().positive(),
  Name: z.string().optional(),
  MobileNumber: z.union([z.string(), z.number()]).optional(),
  ContactEmail: z.string().optional(),
  Status: z.string().optional(),
  UserEmail: z.email(),
});

export const ContactRequestQuerySchema = z.object({
  id: z.string().optional(),
  UserEmail: z.string().optional(),
});

export const ContactRequestIdParamSchema = z.object({
  id: z.string().min(1),
});

export const UpdateContactRequestBodySchema = z.object({
  Status: z.enum(['Pending', 'Approved', 'Rejected']),
});

export type CreateContactRequestDto = z.infer<typeof CreateContactRequestSchema>;
export type ContactRequestQueryDto = z.infer<typeof ContactRequestQuerySchema>;
export type UpdateContactRequestDto = z.infer<typeof UpdateContactRequestBodySchema>;
