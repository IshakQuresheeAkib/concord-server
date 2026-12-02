import type { ObjectId } from 'mongodb';

export type UserRole = 'user' | 'premium' | 'admin';

export interface JwtPayload {
  email: string;
  iat?: number;
  exp?: number;
}

export interface UserDocument {
  _id?: ObjectId | string;
  name: string;
  email: string;
  role?: UserRole | (string & {});
}

export interface BiodataDocument {
  _id?: ObjectId | string;
  BiodataId: number;
  Name: string;
  ProfileImageLink?: string;
  DateOfBirth?: string;
  Age: number | string;
  BiodataType: string;
  FathersName?: string;
  MothersName?: string;
  ExpectedPartnerAge?: number | string;
  Height?: string;
  Weight?: string;
  Race?: string;
  Occupation?: string;
  PresentDivision?: string;
  PermanentDivision?: string;
  ExpectedPartnerHeight?: string;
  ExpectedPartnerWeight?: string;
  ContactEmail: string;
  MobileNumber?: string | number;
}

export type BiodataPublicDocument = Omit<
  BiodataDocument,
  'ContactEmail' | 'MobileNumber'
>;

export interface FavoriteDocument {
  _id?: ObjectId | string;
  BiodataId: number | string;
  Name?: string;
  PermanentDivision?: string;
  Occupation?: string;
  userEmail: string;
}

export interface PremiumRequestDocument {
  _id?: ObjectId | string;
  Name?: string;
  Email: string;
  BiodataId?: number | string;
}

export type ContactRequestStatus = 'Pending' | 'Approved' | 'Rejected';

export interface ContactRequestDocument {
  _id?: ObjectId | string;
  BiodataId: number | string;
  Name?: string;
  MobileNumber?: string | number | null;
  ContactEmail?: string | null;
  Status: ContactRequestStatus | (string & {});
  UserEmail: string;
}

export interface SuccessStoryDocument {
  _id?: ObjectId | string;
  UserName: string;
  Location?: string;
  Review: string;
  MarriageDate?: string;
  UserImage?: string;
}

export interface CounterDocument {
  _id: string;
  seq: number;
}

export interface InsertResult {
  acknowledged: boolean;
  insertedId: string | ObjectId | null;
}

export interface UpdateResult {
  acknowledged: boolean;
  matchedCount: number;
  modifiedCount: number;
}

export interface DeleteResult {
  acknowledged: boolean;
  deletedCount: number;
}

declare module 'express-serve-static-core' {
  interface Request {
    decode?: JwtPayload;
  }
}
