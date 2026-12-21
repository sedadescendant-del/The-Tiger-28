import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  buildRosterMatchMap,
  inferDelegateSex,
  normalizeDelegateName,
  resolveTerritoryForOfficialEntry,
  type DelegateMergeSettings,
  type OfficialDelegateEntry,
} from '../data/slpp14thDelegates';
import {
  CAMPAIGN_SETTINGS_DOC_ID,
  FIELD_LIMITS,
  type AuditCategory,
  type CampaignSettings,
  type CurrencyCode,
  type DelegateRecord,
  type DelegateSex,
  type DelegateStatus,
  type DonationStatus,
  type DonorCategory,
  type PaymentMethod,
  type TerritoryLevel,
  type TerritoryUnit,
  type UserRole,
  type UserStatus,
} from '../types/campaign';

export function makeSafeId(prefix: string): string {
  const rand = crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 12);
  return `${prefix}_${Date.now()}_${rand}`;
}

export async function recordAuditLog(params: {
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  category: AuditCategory;
  summary: string;
  viewerIds?: string[];
}): Promise<void> {
  const id = makeSafeId('log');
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      id,
      actorUid: params.actorUid,
      actorName: params.actorName.slice(0, FIELD_LIMITS.NAME_MAX),
      actorRole: params.actorRole,
      action: params.action.slice(0, 100),
      category: params.category,
      summary: params.summary.slice(0, FIELD_LIMITS.SUMMARY_MAX),
      viewerIds: (params.viewerIds && params.viewerIds.length > 0 ? params.viewerIds : [params.actorUid]).slice(0, 10),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createOrUpdateDelegate(params: {
  id?: string;
  fullName: string;
  position: string;
  sex: DelegateSex;
  pictureUrl: string;
  telephone: string;
  address: string;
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
}): Promise<string> {
  const isEdit = Boolean(params.id);
  const id = params.id || makeSafeId('del');
  const batch = writeBatch(db);

  const safePicture =
    params.pictureUrl.length > FIELD_LIMITS.PICTURE_MAX
      ? '/src/assets/images/delegate_portrait_1_1795948656857.jpg'
      : params.pictureUrl;

  const delegateRef = doc(db, 'delegates', id);
  const contactRef = doc(db, 'delegates', id, 'private', 'contact');

  if (isEdit) {
    batch.update(delegateRef, {
      fullName: params.fullName.trim().slice(0, FIELD_LIMITS.NAME_MAX),
      position: params.position.trim().slice(0, FIELD_LIMITS.POSITION_MAX),
      sex: params.sex,
      pictureUrl: safePicture,
      regionId: params.regionId,
      districtId: params.districtId,
      constituentId: params.constituentId,
      sectionId: params.sectionId,
      zoneId: params.zoneId,
      territoryPath: params.territoryPath.slice(0, 300),
      lat: params.lat,
      lng: params.lng,
      status: params.status,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      contactRef,
      {
        delegateId: id,
        ownerId: params.ownerId,
        telephone: params.telephone.trim().slice(0, FIELD_LIMITS.TELEPHONE_MAX),
        address: params.address.trim().slice(0, FIELD_LIMITS.ADDRESS_MAX),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } else {
    batch.set(delegateRef, {
      id,
      campaignId: 'ak28',
      fullName: params.fullName.trim().slice(0, FIELD_LIMITS.NAME_MAX),
      position: params.position.trim().slice(0, FIELD_LIMITS.POSITION_MAX),
      sex: params.sex,
      pictureUrl: safePicture,
      regionId: params.regionId,
      districtId: params.districtId,
      constituentId: params.constituentId,
      sectionId: params.sectionId,
      zoneId: params.zoneId,
      territoryPath: params.territoryPath.slice(0, 300),
      lat: params.lat,
      lng: params.lng,
      status: params.status,
      ownerId: params.ownerId,
      viewerIds: (params.viewerIds.length > 0 ? params.viewerIds : [params.ownerId]).slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(contactRef, {
      delegateId: id,
      ownerId: params.ownerId,
      telephone: params.telephone.trim().slice(0, FIELD_LIMITS.TELEPHONE_MAX),
      address: params.address.trim().slice(0, FIELD_LIMITS.ADDRESS_MAX),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, isEdit ? OperationType.UPDATE : OperationType.CREATE, `delegates/${id}`);
  }
}

export async function removeDelegate(id: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'delegates', id, 'private', 'contact'));
    batch.delete(doc(db, 'delegates', id));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `delegates/${id}`);
  }
}

export async function batchMergeOfficialDelegates(params: {
  entries: OfficialDelegateEntry[];
  territories: TerritoryUnit[];
  existingDelegates: DelegateRecord[];
  mergeSettings: DelegateMergeSettings;
  ownerId: string;
  viewerIds: string[];
  defaultPictureUrl: string;
}): Promise<{
  mergedCount: number;
  skippedCount: number;
  mergedIds: string[];
  contacts: Record<string, { telephone: string; address: string }>;
}> {
  const capped = params.entries.slice(0, Math.min(25, Math.max(1, params.mergeSettings.batchMergeSize)));
  const rosterIds = new Set(params.existingDelegates.map((d) => d.id));
  const rosterMatchMap = buildRosterMatchMap(
    params.existingDelegates,
    params.mergeSettings.stripHonorifics
  );
  const safePicture =
    params.defaultPictureUrl.length > FIELD_LIMITS.PICTURE_MAX
      ? '/src/assets/images/delegate_portrait_1_1795948656857.jpg'
      : params.defaultPictureUrl;
  const viewerList = Array.from(new Set([params.ownerId, ...params.viewerIds])).slice(0, 10);

  const batch = writeBatch(db);
  const mergedIds: string[] = [];
  const contacts: Record<string, { telephone: string; address: string }> = {};
  const seenKeys = new Set<string>();
  let skippedCount = 0;

  for (const entry of capped) {
    const normKey = normalizeDelegateName(entry.fullName, params.mergeSettings.stripHonorifics);
    if (
      rosterIds.has(entry.id) ||
      (normKey && rosterMatchMap[normKey]) ||
      (normKey && seenKeys.has(normKey))
    ) {
      skippedCount += 1;
      continue;
    }

    const resolved = resolveTerritoryForOfficialEntry(entry, params.territories);
    if (!resolved) {
      continue;
    }

    if (normKey) seenKeys.add(normKey);

    const safeName = entry.fullName.trim().slice(0, FIELD_LIMITS.NAME_MAX);
    const rawPos = params.mergeSettings.preferDocumentPosition
      ? entry.position.trim()
      : entry.category;
    const safePosition = (rawPos.length >= 2 ? rawPos : 'Official Delegate').slice(
      0,
      FIELD_LIMITS.POSITION_MAX
    );
    const telephone = 'Pending (+232)';
    const address = `${entry.district} — 14th NDC p.${entry.page}`.slice(
      0,
      FIELD_LIMITS.ADDRESS_MAX
    );

    const delegateRef = doc(db, 'delegates', entry.id);
    const contactRef = doc(db, 'delegates', entry.id, 'private', 'contact');

    batch.set(delegateRef, {
      id: entry.id,
      campaignId: 'ak28',
      fullName: safeName,
      position: safePosition,
      sex: inferDelegateSex(entry.position, entry.fullName),
      pictureUrl: safePicture,
      regionId: resolved.regionId,
      districtId: resolved.districtId,
      constituentId: resolved.constituentId,
      sectionId: resolved.sectionId,
      zoneId: resolved.zoneId,
      territoryPath: resolved.territoryPath.slice(0, 300),
      lat: resolved.lat,
      lng: resolved.lng,
      status: params.mergeSettings.defaultMergeStatus,
      ownerId: params.ownerId,
      viewerIds: viewerList,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(contactRef, {
      delegateId: entry.id,
      ownerId: params.ownerId,
      telephone,
      address: address.length >= 3 ? address : 'Sierra Leone',
      updatedAt: serverTimestamp(),
    });

    mergedIds.push(entry.id);
    contacts[entry.id] = { telephone, address };
  }

  if (mergedIds.length === 0) {
    return { mergedCount: 0, skippedCount, mergedIds: [], contacts: {} };
  }

  try {
    await batch.commit();
    return {
      mergedCount: mergedIds.length,
      skippedCount,
      mergedIds,
      contacts,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'delegates_batch_merge');
  }
}

export async function fetchDelegatePrivateContact(
  delegateId: string
): Promise<{ telephone: string; address: string } | null> {
  const path = `delegates/${delegateId}/private/contact`;
  try {
    const snap = await getDoc(doc(db, 'delegates', delegateId, 'private', 'contact'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      telephone: String(data.telephone || ''),
      address: String(data.address || ''),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function recordGpsCheckIn(params: {
  delegateId: string;
  delegateName: string;
  territoryPath: string;
  lat: number;
  lng: number;
  accuracyMeters: number;
  activityNote: string;
  ownerId: string;
  viewerIds: string[];
}): Promise<string> {
  const id = makeSafeId('chk');
  const batch = writeBatch(db);

  batch.set(doc(db, 'gpsCheckins', id), {
    id,
    delegateId: params.delegateId,
    delegateName: params.delegateName.slice(0, FIELD_LIMITS.NAME_MAX),
    territoryPath: params.territoryPath.slice(0, 300),
    lat: params.lat,
    lng: params.lng,
    accuracyMeters: Math.max(0, Math.round(params.accuracyMeters)),
    activityNote: params.activityNote.trim().slice(0, 240),
    ownerId: params.ownerId,
    viewerIds: (params.viewerIds.length > 0 ? params.viewerIds : [params.ownerId]).slice(0, 10),
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'delegates', params.delegateId), {
    lat: params.lat,
    lng: params.lng,
    status: 'on_field',
    lastCheckInAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `gpsCheckins/${id}`);
  }
}

export async function createDonation(params: {
  donorName: string;
  donorCategory: DonorCategory;
  amount: number;
  currency: CurrencyCode;
  method: PaymentMethod;
  regionId: string;
  districtId?: string;
  constituentId?: string;
  sectionId?: string;
  zoneId?: string;
  territoryPath: string;
  notes?: string;
  recordedByUid: string;
  recordedByName: string;
  viewerIds: string[];
  initialStatus?: DonationStatus;
}): Promise<string> {
  const id = makeSafeId('don');
  const receiptRef = `AK28-REC-${Math.floor(100000 + Math.random() * 900000)}`;
  const path = `donations/${id}`;
  try {
    await setDoc(doc(db, 'donations', id), {
      id,
      campaignId: 'ak28',
      donorName: params.donorName.trim().slice(0, FIELD_LIMITS.NAME_MAX),
      donorCategory: params.donorCategory,
      amount: Number(params.amount),
      currency: params.currency,
      method: params.method,
      receiptRef,
      regionId: params.regionId,
      ...(params.districtId ? { districtId: params.districtId } : {}),
      ...(params.constituentId ? { constituentId: params.constituentId } : {}),
      ...(params.sectionId ? { sectionId: params.sectionId } : {}),
      ...(params.zoneId ? { zoneId: params.zoneId } : {}),
      territoryPath: params.territoryPath.slice(0, 300),
      status: params.initialStatus || 'pending',
      notes: (params.notes || '').trim().slice(0, FIELD_LIMITS.NOTES_MAX),
      recordedByUid: params.recordedByUid,
      recordedByName: params.recordedByName.slice(0, FIELD_LIMITS.NAME_MAX),
      viewerIds: (params.viewerIds.length > 0 ? params.viewerIds : [params.recordedByUid]).slice(0, 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateDonationStatus(
  donationId: string,
  status: DonationStatus
): Promise<void> {
  const path = `donations/${donationId}`;
  try {
    await updateDoc(doc(db, 'donations', donationId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function createTerritoryUnit(params: {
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
}): Promise<string> {
  const id = makeSafeId(params.level.slice(0, 3));
  const path = `territories/${id}`;
  try {
    await setDoc(doc(db, 'territories', id), {
      id,
      campaignId: 'ak28',
      level: params.level,
      name: params.name.trim().slice(0, FIELD_LIMITS.NAME_MAX),
      code: params.code.trim().toUpperCase().slice(0, 40),
      ...(params.parentId ? { parentId: params.parentId } : {}),
      ...(params.regionId ? { regionId: params.regionId } : {}),
      ...(params.districtId ? { districtId: params.districtId } : {}),
      ...(params.constituentId ? { constituentId: params.constituentId } : {}),
      ...(params.sectionId ? { sectionId: params.sectionId } : {}),
      lat: params.lat,
      lng: params.lng,
      targetVolunteers: Math.max(0, Math.round(params.targetVolunteers)),
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteTerritoryUnit(id: string): Promise<void> {
  const path = `territories/${id}`;
  try {
    await deleteDoc(doc(db, 'territories', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function updateCampaignSettings(
  settings: Omit<CampaignSettings, 'updatedAt'>
): Promise<void> {
  const path = `settings/${CAMPAIGN_SETTINGS_DOC_ID}`;
  try {
    await setDoc(doc(db, 'settings', CAMPAIGN_SETTINGS_DOC_ID), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminUpdateUserRoleAndStatus(params: {
  targetUid: string;
  role: UserRole;
  status: UserStatus;
  adminUid: string;
  assignedRegionId?: string;
}): Promise<void> {
  const path = `users/${params.targetUid}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', params.targetUid), {
      role: params.role,
      status: params.status,
      ...(params.assignedRegionId ? { assignedRegionId: params.assignedRegionId } : {}),
      updatedAt: serverTimestamp(),
    });

    if (params.role === 'super_admin') {
      batch.set(doc(db, 'admins', params.targetUid), {
        uid: params.targetUid,
        grantedBy: params.adminUid,
        createdAt: serverTimestamp(),
      });
    } else if (params.targetUid !== params.adminUid) {
      batch.delete(doc(db, 'admins', params.targetUid));
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
