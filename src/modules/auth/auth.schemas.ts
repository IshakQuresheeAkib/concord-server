import { z } from 'zod';

export const JwtBodySchema = z.object({
  email: z.email(),
});

export type JwtBodyDto = z.infer<typeof JwtBodySchema>;
