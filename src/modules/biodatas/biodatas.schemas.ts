import { z } from 'zod';

const OptionalCoercedNumber = z.preprocess((value) => {
  if (value === '' || value === null || value === undefined) {
    return undefined;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : value;
}, z.union([z.number(), z.string()]).optional());

const OptionalNonEmptyString = z.preprocess((value) => {
  if (typeof value === 'string' && value.trim() === '') {
    return undefined;
  }
  return value;
}, z.string().trim().optional());

export const BiodataWriteSchema = z.object({
  Name: z.string().trim().min(1),
  ProfileImageLink: z.string().optional(),
  DateOfBirth: z.string().optional(),
  Age: z.coerce.number().int().min(18).max(120),
  BiodataType: z.string().trim().min(1),
  FathersName: z.string().optional(),
  MothersName: z.string().optional(),
  ExpectedPartnerAge: OptionalCoercedNumber,
  Height: z.string().optional(),
  Weight: z.string().optional(),
  Race: z.string().optional(),
  Occupation: z.string().optional(),
  PresentDivision: z.string().optional(),
  PermanentDivision: z.string().optional(),
  ExpectedPartnerHeight: z.string().optional(),
  ExpectedPartnerWeight: z.string().optional(),
  ContactEmail: z.email().optional(),
  MobileNumber: z.union([z.string(), z.number()]).optional(),
});

// EditBiodata.jsx can submit PUT without untouched Select values or with empty DateOfBirth.
export const BiodataUpdateSchema = z.object({
  Name: OptionalNonEmptyString,
  ProfileImageLink: OptionalNonEmptyString,
  DateOfBirth: OptionalNonEmptyString,
  Age: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : v),
    z.coerce.number().int().min(18).max(120).optional(),
  ),
  BiodataType: OptionalNonEmptyString,
  FathersName: OptionalNonEmptyString,
  MothersName: OptionalNonEmptyString,
  ExpectedPartnerAge: OptionalCoercedNumber,
  Height: OptionalNonEmptyString,
  Weight: OptionalNonEmptyString,
  Race: OptionalNonEmptyString,
  Occupation: OptionalNonEmptyString,
  PresentDivision: OptionalNonEmptyString,
  PermanentDivision: OptionalNonEmptyString,
  ExpectedPartnerHeight: OptionalNonEmptyString,
  ExpectedPartnerWeight: OptionalNonEmptyString,
  ContactEmail: z.email().optional(),
  MobileNumber: z.union([z.string(), z.number()]).optional(),
});

export const BiodataListQuerySchema = z.object({
  type: z.string().optional(),
  location: z.string().optional(),
  minAge: z.string().optional(),
  maxAge: z.string().optional(),
});

export const PremiumRequestBodySchema = z.object({
  Name: z.string().optional(),
  Email: z.email(),
  BiodataId: z.coerce.number().int().positive(),
});

export const BiodataEmailParamSchema = z.object({
  email: z.string().min(1),
});

export const BiodataIdParamSchema = z.object({
  id: z.string().min(1),
});

export type BiodataWriteDto = z.infer<typeof BiodataWriteSchema>;
export type BiodataUpdateDto = z.infer<typeof BiodataUpdateSchema>;
export type BiodataListQueryDto = z.infer<typeof BiodataListQuerySchema>;
export type PremiumRequestBodyDto = z.infer<typeof PremiumRequestBodySchema>;
