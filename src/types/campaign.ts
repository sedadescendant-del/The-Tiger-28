export type UserRole = 'super_admin' | 'coordinator' | 'delegate';
export type UserStatus = 'active' | 'suspended';
export type BiometricType = 'webauthn' | 'passkey_pin' | 'none';
export type TerritoryLevel = 'region' | 'district' | 'constituent' | 'section' | 'zone';
export type DelegateSex = 'Male' | 'Female' | 'Other';
export type DelegateStatus = 'active' | 'on_field' | 'inactive';
export type DonationStatus = 'pending' | 'verified' | 'flagged';
export type CurrencyCode = 'SLL' | 'USD';
export type PaymentMethod = 'Mobile Money' | 'Bank Transfer' | 'Cash' | 'Card';
export type DonorCategory = 'Individual' | 'Grassroots Group' | 'Diaspora' | 'Patron';
export type AuditCategory =
  | 'auth'
  | 'biometric'
  | 'delegate'
  | 'donation'
  | 'geolocation'
  | 'territory'
  | 'export'
  | 'settings';

export const FIELD_LIMITS = {
  NAME_MAX: 120,
  POSITION_MAX: 80,
  TELEPHONE_MAX: 40,
  ADDRESS_MAX: 240,
  NOTES_MAX: 400,
  SUMMARY_MAX: 300,
  PICTURE_MAX: 300000,
} as const;

export interface UserAccount {
  uid: string;
  username?: string;
  displayName: string;
  role: UserRole;
  status: UserStatus;
  biometricEnrolled: boolean;
  biometricType: BiometricType;
  biometricCredentialId?: string;
  assignedRegionId?: string;
  email?: string;
  telephone?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TerritoryUnit {
  id: string;
  campaignId: 'ak28';
  level: TerritoryLevel;
  name: string;
  code: string;
  parentId?: string;
  regionId?: string;
  districtId?: string;
  constituentId?: string;
  sectionId?: string;
  lat: number;
  lng: number;
  targetVolunteers: number;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TerritoryFilter {
  regionId: string;
  districtId: string;
  constituentId: string;
  sectionId: string;
  zoneId: string;
}

export interface DelegateRecord {
  id: string;
  campaignId: 'ak28';
  fullName: string;
  position: string;
  sex: DelegateSex;
  pictureUrl: string;
  regionId: string;
  districtId: string;
  constituentId: string;
  sectionId: string;
  zoneId: string;
  territoryPath: string;
  lat: number;
  lng: number;
  status: DelegateStatus;
  ownerId: string;
  viewerIds: string[];
  telephone?: string;
  address?: string;
  lastCheckInAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DonationRecord {
  id: string;
  campaignId: 'ak28';
  donorName: string;
  donorCategory: DonorCategory;
  amount: number;
  currency: CurrencyCode;
  method: PaymentMethod;
  receiptRef: string;
  regionId: string;
  districtId?: string;
  constituentId?: string;
  sectionId?: string;
  zoneId?: string;
  territoryPath: string;
  status: DonationStatus;
  notes?: string;
  recordedByUid: string;
  recordedByName: string;
  viewerIds: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GpsCheckIn {
  id: string;
  delegateId: string;
  delegateName: string;
  territoryPath: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  activityNote?: string;
  ownerId: string;
  viewerIds: string[];
  createdAt?: unknown;
}

export interface AuditLogEntry {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  category: AuditCategory;
  summary: string;
  viewerIds: string[];
  createdAt?: unknown;
}

export interface CampaignSettings {
  campaignName: string;
  flagBearerName: string;
  slogan: string;
  fundraisingGoal: number;
  defaultCurrency: CurrencyCode;
  autoExportLogThreshold: number;
  requireBiometricForSensitive: boolean;
  requireBiometricUnlock: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export const CAMPAIGN_SETTINGS_DOC_ID = 'campaign';
