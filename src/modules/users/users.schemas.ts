import { z } from 'zod';

export const CreateUserBodySchema = z.object({
  name: z
    .string()
    .nullable()
    .optional()
    .transform((value) => value?.trim() ?? ''),
  email: z.email(),
});

export const ListUsersQuerySchema = z.object({
  userName: z.string().optional(),
});

export const UpdateUserRoleBodySchema = z.object({
  role: z.enum(['admin', 'premium', 'user']),
});

export const EmailParamSchema = z.object({
  email: z.string().min(1),
});

export type CreateUserDto = z.infer<typeof CreateUserBodySchema>;
export type UpdateUserRoleDto = z.infer<typeof UpdateUserRoleBodySchema>;
