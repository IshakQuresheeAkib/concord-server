import { ObjectId } from 'mongodb';

export function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: unknown }).code === 11000
  );
}

export function isStrictObjectId(id: string): boolean {
  return /^[a-fA-F0-9]{24}$/.test(id) && ObjectId.isValid(id);
}

export function parseStrictPositiveInt(raw?: string): number | undefined {
  if (!raw) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return undefined;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
}
