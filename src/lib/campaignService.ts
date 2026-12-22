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

const SAFE_BATCH_MAX_DELEGATES = 3;

function buildDelegatePayload(params: {
  entry: OfficialDelegateEntry;
  resolved: NonNullable<ReturnType<typeof resolveTerritoryForOfficialEntry>>;
  mergeSettings: DelegateMergeSettings;
  ownerId: string;
  viewerList: string[];
  safePicture: string;
}) {
  const { entry, resolved, mergeSettings, ownerId, viewerList, safePicture } = params;
  const safeName = entry.fullName.trim().slice(0, FIELD_LIMITS.NAME_MAX);
  const rawPos = mergeSettings.preferDocumentPosition ? entry.position.trim() : entry.category;
  const safePosition = (rawPos.length >= 2 ? rawPos : 'Official Delegate').slice(
    0,
    FIELD_LIMITS.POSITION_MAX
  );
  const telephone = 'Pending (+232)';
  const rawAddress = `${entry.district} — 14th NDC p.${entry.page}`.slice(
    0,
    FIELD_LIMITS.ADDRESS_MAX
  );
  const address = rawAddress.length >= 3 ? rawAddress : 'Sierra Leone';

  return {
    delegateData: {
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
      status: mergeSettings.defaultMergeStatus,
      ownerId,
      viewerIds: viewerList,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    contactData: {
      delegateId: entry.id,
      ownerId,
      telephone,
      address,
      updatedAt: serverTimestamp(),
    },
    contactCacheEntry: { telephone, address },
  };
}

function isFatalQuotaOrAuthError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /quota|resource-exhausted|unauthenticated|network-request-failed|unavailable/i.test(msg);
}

export async function batchMergeOfficialDelegates(params: {
  entries: OfficialDelegateEntry[];
  territories: TerritoryUnit[];
  existingDelegates: DelegateRecord[];
  mergeSettings: DelegateMergeSettings;
  ownerId: string;
  viewerIds: string[];
  defaultPictureUrl: string;
  batchLimit?: number;
  preSeenKeys?: Set<string>;
  preSeenIds?: Set<string>;
}): Promise<{
  mergedCount: number;
  skippedCount: number;
  failedCount: number;
  mergedIds: string[];
  mergedKeys: string[];
  contacts: Record<string, { telephone: string; address: string }>;
  lastError?: string;
}> {
  const maxAllowed = Math.min(
    50,
    Math.max(1, params.batchLimit ?? params.mergeSettings.batchMergeSize)
  );
  const capped = params.entries.slice(0, maxAllowed);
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

  const seenKeys = new Set<string>(params.preSeenKeys || []);
  const seenIds = new Set<string>(params.preSeenIds || []);

  const candidates: Array<{
    entry: OfficialDelegateEntry;
    normKey: string;
    payload: ReturnType<typeof buildDelegatePayload>;
  }> = [];
  let skippedCount = 0;

  for (const entry of capped) {
    const normKey = normalizeDelegateName(entry.fullName, params.mergeSettings.stripHonorifics);
    if (
      rosterIds.has(entry.id) ||
      seenIds.has(entry.id) ||
      (normKey && rosterMatchMap[normKey]) ||
      (normKey && seenKeys.has(normKey))
    ) {
      skippedCount += 1;
      continue;
    }

    const resolved = resolveTerritoryForOfficialEntry(entry, params.territories);
    if (!resolved) {
      skippedCount += 1;
      continue;
    }

    seenIds.add(entry.id);
    if (normKey) seenKeys.add(normKey);

    candidates.push({
      entry,
      normKey,
      payload: buildDelegatePayload({
        entry,
        resolved,
        mergeSettings: params.mergeSettings,
        ownerId: params.ownerId,
        viewerList,
        safePicture,
      }),
    });
  }

  if (candidates.length === 0) {
    return {
      mergedCount: 0,
      skippedCount,
      failedCount: 0,
      mergedIds: [],
      mergedKeys: [],
      contacts: {},
    };
  }

  const mergedIds: string[] = [];
  const mergedKeys: string[] = [];
  const contacts: Record<string, { telephone: string; address: string }> = {};
  let failedCount = 0;
  let lastError: string | undefined;

  // Commit in atomic sub-batches of <= 3 delegates (<= 6 docs, <= 15 rule lookups)
  // so we never hit Firestore's 20 get()/exists()/existsAfter() calls per writeBatch limit.
  for (let i = 0; i < candidates.length; i += SAFE_BATCH_MAX_DELEGATES) {
    const subChunk = candidates.slice(i, i + SAFE_BATCH_MAX_DELEGATES);

    // For a single entry, check if the document already exists first so we skip cleanly
    // instead of failing immutable createdAt rules on update.
    if (subChunk.length === 1) {
      const item = subChunk[0];
      const delegateRef = doc(db, 'delegates', item.entry.id);
      const contactRef = doc(db, 'delegates', item.entry.id, 'private', 'contact');
      try {
        const existingSnap = await getDoc(delegateRef);
        if (existingSnap.exists()) {
          skippedCount += 1;
          continue;
        }
        const batch = writeBatch(db);
        batch.set(delegateRef, item.payload.delegateData);
        batch.set(contactRef, item.payload.contactData);
        await batch.commit();

        mergedIds.push(item.entry.id);
        if (item.normKey) mergedKeys.push(item.normKey);
        contacts[item.entry.id] = item.payload.contactCacheEntry;
      } catch (err) {
        if (isFatalQuotaOrAuthError(err)) {
          handleFirestoreError(err, OperationType.WRITE, `delegates/${item.entry.id}`);
        }
        failedCount += 1;
        lastError = err instanceof Error ? err.message : String(err);
      }
      continue;
    }

    const batch = writeBatch(db);
    for (const item of subChunk) {
      batch.set(doc(db, 'delegates', item.entry.id), item.payload.delegateData);
      batch.set(doc(db, 'delegates', item.entry.id, 'private', 'contact'), item.payload.contactData);
    }

    try {
      await batch.commit();
      for (const item of subChunk) {
        mergedIds.push(item.entry.id);
        if (item.normKey) mergedKeys.push(item.normKey);
        contacts[item.entry.id] = item.payload.contactCacheEntry;
      }
    } catch (err) {
      if (isFatalQuotaOrAuthError(err)) {
        handleFirestoreError(err, OperationType.WRITE, 'delegates_batch_merge');
      }
      // Sub-batch failed (likely one conflicting/existing doc or rule error):
      // retry each delegate individually so valid entries still merge cleanly.
      for (const item of subChunk) {
        const delegateRef = doc(db, 'delegates', item.entry.id);
        const contactRef = doc(db, 'delegates', item.entry.id, 'private', 'contact');
        try {
          const existingSnap = await getDoc(delegateRef);
          if (existingSnap.exists()) {
            skippedCount += 1;
            continue;
          }
          const singleBatch = writeBatch(db);
          singleBatch.set(delegateRef, item.payload.delegateData);
          singleBatch.set(contactRef, item.payload.contactData);
          await singleBatch.commit();

          mergedIds.push(item.entry.id);
          if (item.normKey) mergedKeys.push(item.normKey);
          contacts[item.entry.id] = item.payload.contactCacheEntry;
        } catch (singleErr) {
          if (isFatalQuotaOrAuthError(singleErr)) {
            handleFirestoreError(singleErr, OperationType.WRITE, `delegates/${item.entry.id}`);
          }
          failedCount += 1;
          lastError = singleErr instanceof Error ? singleErr.message : String(singleErr);
        }
      }
    }
  }

  // If every single candidate failed without a fatal quota/auth error, surface the error clearly.
  if (mergedIds.length === 0 && failedCount > 0 && lastError) {
    handleFirestoreError(new Error(lastError), OperationType.WRITE, 'delegates_batch_merge');
  }

  return {
    mergedCount: mergedIds.length,
    skippedCount,
    failedCount,
    mergedIds,
    mergedKeys,
    contacts,
    lastError,
  };
}

export interface MergeAllProgress {
  processed: number;
  total: number;
  mergedTotal: number;
  skippedTotal: number;
  failedTotal: number;
  chunkIndex: number;
  totalChunks: number;
}

export async function mergeAllOfficialDelegates(params: {
  entries: OfficialDelegateEntry[];
  territories: TerritoryUnit[];
  existingDelegates: DelegateRecord[];
  mergeSettings: DelegateMergeSettings;
  ownerId: string;
  viewerIds: string[];
  defaultPictureUrl: string;
  chunkSize?: number;
  shouldStop?: () => boolean;
  onProgress?: (
    progress: MergeAllProgress,
    chunkContacts: Record<string, { telephone: string; address: string }>
  ) => void;
}): Promise<{
  mergedTotal: number;
  skippedTotal: number;
  failedTotal: number;
  processed: number;
  total: number;
  cancelled: boolean;
}> {
  const chunkSize = Math.min(12, Math.max(SAFE_BATCH_MAX_DELEGATES, params.chunkSize ?? 6));
  const total = params.entries.length;
  const totalChunks = Math.max(1, Math.ceil(total / chunkSize));

  const seenKeys = new Set<string>();
  const seenIds = new Set<string>();
  let mergedTotal = 0;
  let skippedTotal = 0;
  let failedTotal = 0;
  let processed = 0;
  let cancelled = false;

  for (let i = 0; i < total; i += chunkSize) {
    if (params.shouldStop?.()) {
      cancelled = true;
      break;
    }

    const chunkIndex = Math.floor(i / chunkSize) + 1;
    const chunk = params.entries.slice(i, i + chunkSize);

    const res = await batchMergeOfficialDelegates({
      entries: chunk,
      territories: params.territories,
      existingDelegates: params.existingDelegates,
      mergeSettings: params.mergeSettings,
      ownerId: params.ownerId,
      viewerIds: params.viewerIds,
      defaultPictureUrl: params.defaultPictureUrl,
      batchLimit: chunk.length,
      preSeenKeys: seenKeys,
      preSeenIds: seenIds,
    });

    for (const id of res.mergedIds) seenIds.add(id);
    for (const key of res.mergedKeys) seenKeys.add(key);

    mergedTotal += res.mergedCount;
    skippedTotal += res.skippedCount;
    failedTotal += res.failedCount;
    processed += chunk.length;

    params.onProgress?.(
      {
        processed,
        total,
        mergedTotal,
        skippedTotal,
        failedTotal,
        chunkIndex,
        totalChunks,
      },
      res.contacts
    );
  }

  return { mergedTotal, skippedTotal, failedTotal, processed, total, cancelled };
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
