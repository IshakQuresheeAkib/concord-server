import { z } from 'zod';

export const AddFavoriteBodySchema = z.object({
  Name: z.string().optional(),
  BiodataId: z.coerce.number().int().positive(),
  PermanentDivision: z.string().optional(),
  Occupation: z.string().optional(),
  userEmail: z.email(),
});

export const FavoritesQuerySchema = z.object({
  email: z.string().optional(),
});

export const FavoriteIdParamSchema = z.object({
  id: z.string().min(1),
});

export type AddFavoriteDto = z.infer<typeof AddFavoriteBodySchema>;
