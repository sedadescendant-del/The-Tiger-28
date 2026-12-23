import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Check, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { DelegateMergeSettings } from '../data/slpp14thDelegates';
import { db, handleFirestoreError, OperationType, toIsoString } from '../lib/firebase';
import type { DelegateRecord, TerritoryUnit, UserRole } from '../types/campaign';

const CAMPAIGN_ID = 'ak28';
const COLLECTION_NAME = 'iemocMembers';

const REGIONAL_EXECUTIVE_REGIONS = [
  'Eastern Region',
  'Southern Region',
  'North East Region',
  'North West Region',
  'Western Region',
];

const DISTRICTS_BY_REGION: Record<string, string[]> = {
  'Eastern Region': ['Kailahun District', 'Kenema District', 'Kono District'],
  'Southern Region': ['Bo District', 'Bonthe District', 'Moyamba District', 'Pujehun District'],
  'North East Region': [
    'Bombali District',
    'Falaba District',
    'Koinadugu District',
    'Tonkolili District',
  ],
  'North West Region': ['Kambia District', 'Karene District', 'Port Loko District'],
  'Western Region': [
    'Western Rural District',
    'Western Urban District',
    'East Rural District',
    'Central District',
    'West Urban District',
    'East Urban District',
    'Western Central-West',
    'Western East-Urban',
  ],
};

const PARLIAMENT_DISTRICTS = [
  'Kailahun District',
  'Kenema District',
  'Kono District',
  'Falaba District',
  'Koinadugu District',
  'Tonkolili District',
  'Bombali District',
  'Kambia District',
  'Karene District',
  'Port Loko District',
  'Bo District',
  'Bonthe District',
  'Moyamba District',
  'Pujehun District',
  'Western Rural District',
  'Western Urban District',
  'Western Central-West',
  'Western East-Urban',
];

const COUNCILLOR_DISTRICTS = [
  'Kailahun District',
  'Kenema District',
  'Kono District',
  'Bo District',
  'Bonthe District',
  'Moyamba District',
  'Pujehun District',
  'Falaba District',
  'Koinadugu District',
  'Bombali District',
  'Tonkolili District',
  'Kambia District',
  'Karene District',
  'Port Loko District',
  'Western Area',
  'Western Rural District',
  'Western Urban District',
  'Western Central-West',
  'Western East-Urban',
];

const DISTRICT_EXECUTIVE_DISTRICTS = [
  'Kailahun District',
  'Kenema District',
  'Kono District',
  'Bo District',
  'Bonthe District',
  'Moyamba District',
  'Pujehun District',
  'Tonkolili District',
  'Bombali District',
  'Koinadugu District',
  'Falaba District',
  'Port Loko District',
  'Kambia District',
  'Karene District',
  'Western Rural District',
  'East Rural District',
  'Central District',
  'West Urban District',
  'East Urban District',
  'Western Central-West',
  'Western East-Urban',
];

const DIASPORA_COUNTRIES = [
  'North America Region',
  'United Kingdom and Ireland',
  'Canada',
  'France',
  'Turkey',
  'Holland',
  'Australia',
  'Liberia',
  'Gambia',
  'Guinea',
  'Ghana',
];

function makeConstituencyRange(start: number, end: number): string[] {
  const list: string[] = [];
  for (let i = start; i <= end; i += 1) {
    list.push(`Constituency ${String(i).padStart(3, '0')}`);
  }
  return list;
}

const CONSTITUENCIES_BY_DISTRICT: Record<string, string[]> = {
  'Kailahun District': makeConstituencyRange(1, 10),
  'Kenema District': makeConstituencyRange(11, 21),
  'Kono District': makeConstituencyRange(22, 30),
  'Bombali District': makeConstituencyRange(31, 38),
  'Falaba District': makeConstituencyRange(39, 42),
  'Koinadugu District': makeConstituencyRange(43, 46),
  'Tonkolili District': makeConstituencyRange(47, 56),
  'Kambia District': makeConstituencyRange(57, 62),
  'Karene District': makeConstituencyRange(63, 67),
  'Port Loko District': makeConstituencyRange(68, 77),
  'Bo District': makeConstituencyRange(78, 88),
  'Bonthe District': makeConstituencyRange(89, 98),
  'Moyamba District': [],
  'Pujehun District': makeConstituencyRange(99, 104),
  'East Rural District': makeConstituencyRange(105, 108),
  'Western Rural District': makeConstituencyRange(109, 112),
  'East Urban District': makeConstituencyRange(113, 123),
  'Central District': makeConstituencyRange(124, 125),
  'Western Urban District': makeConstituencyRange(126, 132),
  'Western Central-West': [],
  'Western East-Urban': [],
};

const CONSTITUENCY_DISTRICTS = Object.keys(CONSTITUENCIES_BY_DISTRICT);

interface CommitteeEntryRecord {
  id: string;
  campaignId: string;
  section: string;
  region?: string;
  district?: string;
  constituent?: string;
  fullName: string;
  role: string;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

interface SectionConfig {
  sectionKey: string;
  title: string;
  idPrefix: string;
  hasRegion?: boolean;
  regionAsInput?: boolean;
  regionLabel?: string;
  regionPlaceholder?: string;
  regionOptions?: string[];
  hasDistrict?: boolean;
  districtLabel?: string;
  districtOptions?: string[];
  districtsByRegion?: Record<string, string[]>;
  hasConstituent?: boolean;
  constituentLabel?: string;
  constituentPlaceholder?: string;
  constituentsByDistrict?: Record<string, string[]>;
  hideRole?: boolean;
  defaultRoleValue?: string;
  nameLabel: string;
  namePlaceholder: string;
  roleLabel: string;
  rolePlaceholder: string;
  tableNameHeader: string;
  tableRoleHeader: string;
  itemSingular: string;
  itemPlural: string;
  auditEntity: string;
  emptyMessage: string;
  loadingMessage: string;
  subSections?: {
    key: string;
    label: string;
    sectionKey?: string;
    defaultRoleValue?: string;
    isDefaultFallback?: boolean;
    emptyMessage: string;
  }[];
}

const DELEGATE_SECTIONS: SectionConfig[] = [
  {
    sectionKey: 'IEMOC MEMBERS',
    title: 'NAMES OF IEMOC MEMBERS',
    idPrefix: 'iemoc',
    nameLabel: 'New Members',
    namePlaceholder: 'Enter member full name',
    roleLabel: 'Role',
    rolePlaceholder: 'Enter member role',
    tableNameHeader: 'Member Name',
    tableRoleHeader: 'Role',
    itemSingular: 'member',
    itemPlural: 'members',
    auditEntity: 'IEMOC Member',
    emptyMessage:
      'No IEMOC members added yet. Enter a name under New Members and their Role above to save.',
    loadingMessage: 'Loading IEMOC members...',
  },
  {
    sectionKey: 'NATIONAL OFFICERS',
    title: 'NATIONAL OFFICERS',
    idPrefix: 'nat_officer',
    nameLabel: 'New Member',
    namePlaceholder: 'Enter officer full name',
    roleLabel: 'Position',
    rolePlaceholder: 'Enter officer position',
    tableNameHeader: 'Officer Name',
    tableRoleHeader: 'Position',
    itemSingular: 'officer',
    itemPlural: 'officers',
    auditEntity: 'National Officer',
    emptyMessage:
      'No National Officers added yet. Enter a name under New Member and their Position above to save.',
    loadingMessage: 'Loading National Officers...',
    subSections: [
      {
        key: 'present',
        label: 'Present',
        sectionKey: 'NATIONAL OFFICERS',
        emptyMessage:
          'No Present National Officers added yet. Enter a name under New Member and their Position above to save.',
      },
      {
        key: 'former',
        label: 'Former',
        sectionKey: 'NATIONAL OFFICERS - FORMER',
        emptyMessage:
          'No Former National Officers added yet. Enter a name under New Member and their Position above to save.',
      },
    ],
  },
  {
    sectionKey: 'FORMER LEADERS AND DEPUTY LEADERS',
    title:
      'FORMER LEADERS AND DEPUTY LEADERS, CHAIRMEN, DEPUTY CHAIRMEN, SECRETARIES GENERAL, MAYORS AND CHAIRMEN, DELEGATES',
    idPrefix: 'former_leader',
    nameLabel: 'New Member',
    namePlaceholder: 'Enter member full name',
    roleLabel: 'Position',
    rolePlaceholder: 'Enter member position',
    tableNameHeader: 'Member Name',
    tableRoleHeader: 'Position',
    itemSingular: 'member',
    itemPlural: 'members',
    auditEntity: 'Former Leader',
    emptyMessage:
      'No entries added yet. Enter a name under New Member and their Position above to save.',
    loadingMessage: 'Loading Former Leaders & Delegates...',
  },
  {
    sectionKey: 'REGIONAL EXECUTIVE DELEGATES',
    title: 'REGIONAL EXECUTIVE DELEGATES',
    idPrefix: 'reg_exec',
    hasRegion: true,
    regionLabel: 'Region',
    regionOptions: REGIONAL_EXECUTIVE_REGIONS,
    nameLabel: 'New Member',
    namePlaceholder: 'Enter member full name',
    roleLabel: 'Title',
    rolePlaceholder: 'Enter member title',
    tableNameHeader: 'Member Name',
    tableRoleHeader: 'Title',
    itemSingular: 'delegate',
    itemPlural: 'delegates',
    auditEntity: 'Regional Executive',
    emptyMessage:
      'No Regional Executive Delegates added yet. Select a Region, then enter a New Member and Title above to save.',
    loadingMessage: 'Loading Regional Executive Delegates...',
  },
  {
    sectionKey: 'MEMBERS OF PARLIAMENT',
    title: 'MEMBERS OF PARLIAMENT',
    idPrefix: 'mp',
    hasDistrict: true,
    districtLabel: 'District',
    districtOptions: PARLIAMENT_DISTRICTS,
    hideRole: true,
    defaultRoleValue: 'Member of Parliament',
    nameLabel: 'New Member',
    namePlaceholder: 'Enter MP full name',
    roleLabel: 'Title',
    rolePlaceholder: '',
    tableNameHeader: 'Member Name',
    tableRoleHeader: 'Title',
    itemSingular: 'member',
    itemPlural: 'members',
    auditEntity: 'Member of Parliament',
    emptyMessage:
      'No Members of Parliament added yet. Select a District and enter a New Member above to save.',
    loadingMessage: 'Loading Members of Parliament...',
    subSections: [
      {
        key: 'present',
        label: 'Present',
        defaultRoleValue: 'Present',
        isDefaultFallback: true,
        emptyMessage:
          'No Present Members of Parliament added yet. Select a District and enter a New Member above to save.',
      },
      {
        key: 'former',
        label: 'FORMER/PREVIOUS',
        defaultRoleValue: 'Former',
        emptyMessage:
          'No Former/Previous Members of Parliament added yet. Select a District and enter a New Member above to save.',
      },
    ],
  },
  {
    sectionKey: 'COUNCILLOR',
    title: 'COUNCILLOR',
    idPrefix: 'councillor',
    hasDistrict: true,
    districtLabel: 'District',
    districtOptions: COUNCILLOR_DISTRICTS,
    hideRole: true,
    defaultRoleValue: 'Councillor',
    nameLabel: 'Name/Title',
    namePlaceholder: 'Enter councillor name or title',
    roleLabel: 'Title',
    rolePlaceholder: '',
    tableNameHeader: 'Name/Title',
    tableRoleHeader: 'Title',
    itemSingular: 'councillor',
    itemPlural: 'councillors',
    auditEntity: 'Councillor',
    emptyMessage:
      'No Councillors added yet. Select a District and enter a Name/Title above to save.',
    loadingMessage: 'Loading Councillors...',
  },
  {
    sectionKey: 'DISTRICT EXECUTIVE DELEGATES',
    title: 'DISTRICT EXECUTIVE DELEGATES',
    idPrefix: 'dist_exec',
    hasDistrict: true,
    districtLabel: 'District',
    districtOptions: DISTRICT_EXECUTIVE_DISTRICTS,
    nameLabel: 'Name',
    namePlaceholder: 'Enter delegate full name',
    roleLabel: 'Position',
    rolePlaceholder: 'Enter position (e.g. Chairman, Secretary)',
    tableNameHeader: 'Name',
    tableRoleHeader: 'Position',
    itemSingular: 'delegate',
    itemPlural: 'delegates',
    auditEntity: 'District Executive',
    emptyMessage:
      'No District Executive Delegates added yet. Select a District, then enter a Name and Position above to save.',
    loadingMessage: 'Loading District Executive Delegates...',
  },
  {
    sectionKey: 'DIASPORA REGIONAL EXECUTIVE',
    title: 'DIASPORA REGIONAL EXECUTIVE DELEGATES',
    idPrefix: 'diaspora_exec',
    hasRegion: true,
    regionAsInput: true,
    regionLabel: 'Country',
    regionPlaceholder: 'Select or type country / region',
    regionOptions: DIASPORA_COUNTRIES,
    nameLabel: 'Name',
    namePlaceholder: 'Enter delegate full name',
    roleLabel: 'Position',
    rolePlaceholder: 'Enter position (e.g. Regional Vice, Chairman, Secretary)',
    tableNameHeader: 'Name',
    tableRoleHeader: 'Position',
    itemSingular: 'delegate',
    itemPlural: 'delegates',
    auditEntity: 'Diaspora Executive',
    emptyMessage:
      'No Diaspora Regional Executive Delegates added yet. Enter a Country, Name, and Position above to save.',
    loadingMessage: 'Loading Diaspora Regional Executive Delegates...',
  },
  {
    sectionKey: 'CONSTITUENT DELEGATES',
    title: 'CONSTITUENT DELEGATES',
    idPrefix: 'constituent',
    hasDistrict: true,
    districtLabel: 'District',
    districtOptions: CONSTITUENCY_DISTRICTS,
    hasConstituent: true,
    constituentLabel: 'Constituent',
    constituentPlaceholder: 'Select or type constituent (e.g. Constituency 001)',
    constituentsByDistrict: CONSTITUENCIES_BY_DISTRICT,
    nameLabel: 'Name',
    namePlaceholder: 'Enter delegate full name',
    roleLabel: 'Position',
    rolePlaceholder: 'Enter position (e.g. Chairman, Secretary)',
    tableNameHeader: 'Name',
    tableRoleHeader: 'Position',
    itemSingular: 'delegate',
    itemPlural: 'delegates',
    auditEntity: 'Constituent Delegate',
    emptyMessage:
      'No Constituent Delegates added yet. Select a District, enter a Constituent, Name, and Position above to save.',
    loadingMessage: 'Loading Constituent Delegates...',
  },
  {
    sectionKey: 'NATIONAL COUNCIL OF ELDERS',
    title: 'NATIONAL COUNCIL OF ELDERS',
    idPrefix: 'council_elders',
    hasRegion: true,
    regionLabel: 'Region',
    regionOptions: REGIONAL_EXECUTIVE_REGIONS,
    nameLabel: 'Name',
    namePlaceholder: 'Enter elder full name',
    roleLabel: 'Title',
    rolePlaceholder: 'Enter title (e.g. Rev., Hon., Elder)',
    tableNameHeader: 'Name',
    tableRoleHeader: 'Title',
    itemSingular: 'elder',
    itemPlural: 'elders',
    auditEntity: 'Council of Elders',
    emptyMessage:
      'No National Council of Elders members added yet. Select a Region, then enter a Name and Title above to save.',
    loadingMessage: 'Loading National Council of Elders...',
  },
  {
    sectionKey: 'PARTY ORGANISATIONS EXECUTIVE DELEGATES',
    title: 'PARTY ORGANISATIONS EXECUTIVE DELEGATES',
    idPrefix: 'party_org',
    hasRegion: true,
    regionAsInput: true,
    regionLabel: 'Organisational Name',
    regionPlaceholder: 'Enter organisational name',
    nameLabel: 'New Member',
    namePlaceholder: 'Enter member full name',
    roleLabel: 'Position',
    rolePlaceholder: 'Enter position (e.g. Chairman, Secretary)',
    tableNameHeader: 'New Member',
    tableRoleHeader: 'Position',
    itemSingular: 'delegate',
    itemPlural: 'delegates',
    auditEntity: 'Party Organisation Delegate',
    emptyMessage:
      'No Party Organisations Executive Delegates added yet. Enter an Organisational Name, New Member, and Position above to save.',
    loadingMessage: 'Loading Party Organisations Executive Delegates...',
  },
  {
    sectionKey: 'STUDENT MEMBERSHIP',
    title: 'STUDENT MEMBERSHIP',
    idPrefix: 'student_member',
    nameLabel: 'New Member',
    namePlaceholder: 'Enter student full name',
    roleLabel: 'Institution',
    rolePlaceholder: 'Enter institution name',
    tableNameHeader: 'New Member',
    tableRoleHeader: 'Institution',
    itemSingular: 'member',
    itemPlural: 'members',
    auditEntity: 'Student Member',
    emptyMessage:
      'No Student Membership entries added yet. Enter a name under New Member and their Institution above to save.',
    loadingMessage: 'Loading Student Membership...',
  },
];

interface Props {
  delegates: DelegateRecord[];
  allDelegates?: DelegateRecord[];
  territories: TerritoryUnit[];
  currentUserUid: string;
  currentUserRole: UserRole;
  viewerIds: string[];
  mergeSettings?: DelegateMergeSettings;
  onUpdateMergeSettings?: (next: DelegateMergeSettings) => void;
  subTab?: 'roster' | 'merge';
  onChangeSubTab?: (tab: 'roster' | 'merge') => void;
  onAudit: (action: string, summary: string) => Promise<void>;
  onExportPdf: (enriched: DelegateRecord[]) => void;
  onExportExcel: (enriched: DelegateRecord[]) => void;
}

function getReadableError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed?.error) {
      if (parsed.error.toLowerCase().includes('permission')) {
        return 'Permission denied while saving. Please make sure you are signed in with access to edit this entry.';
      }
      return parsed.error;
    }
  } catch {
    // plain error string
  }
  if (raw.toLowerCase().includes('permission')) {
    return 'Permission denied while saving. Please make sure you are signed in with access to edit this entry.';
  }
  if (raw.toLowerCase().includes('offline')) {
    return 'Unable to reach the database right now. Please check your connection and try again.';
  }
  return fallback;
}

function generateEntryId(prefix: string): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${ts}_${rand}`;
}

interface SectionCardProps {
  config: SectionConfig;
  entries: CommitteeEntryRecord[];
  loading: boolean;
  loadError: string | null;
  currentUserUid: string;
  isAdmin: boolean;
  onAudit: (action: string, summary: string) => Promise<void>;
  embedded?: boolean;
  subLabel?: string;
}

const CommitteeSectionCard: React.FC<SectionCardProps> = ({
  config,
  entries,
  loading,
  loadError,
  currentUserUid,
  isAdmin,
  onAudit,
  embedded = false,
  subLabel,
}) => {
  const defaultRegion = config.regionAsInput ? '' : (config.regionOptions?.[0] ?? '');
  const getDistricts = (reg: string): string[] => {
    if (config.districtOptions && config.districtOptions.length > 0) {
      return config.districtOptions;
    }
    return config.districtsByRegion?.[reg] ?? [];
  };
  const defaultDistrict = getDistricts(defaultRegion)[0] ?? '';

  const [newRegion, setNewRegion] = useState(defaultRegion);
  const [newDistrict, setNewDistrict] = useState(defaultDistrict);
  const [newConstituent, setNewConstituent] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRegion, setEditRegion] = useState('');
  const [editDistrict, setEditDistrict] = useState('');
  const [editConstituent, setEditConstituent] = useState('');
  const [editName, setEditName] = useState('');
  const [editRole, setEditRole] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const regionInputId = `${config.idPrefix}-region`;
  const regionListId = `${config.idPrefix}-region-options`;
  const districtInputId = `${config.idPrefix}-district`;
  const constituentInputId = `${config.idPrefix}-constituent`;
  const constituentListId = `${config.idPrefix}-constituent-options`;
  const nameInputId = `${config.idPrefix}-new-member`;
  const roleInputId = `${config.idPrefix}-member-role`;

  const availableDistricts = getDistricts(newRegion);
  const editAvailableDistricts = getDistricts(editRegion);
  const availableConstituents = config.constituentsByDistrict?.[newDistrict] ?? [];
  const editAvailableConstituents = config.constituentsByDistrict?.[editDistrict] ?? [];

  const canModify = (entry: CommitteeEntryRecord): boolean => {
    return isAdmin || entry.ownerId === currentUserUid;
  };

  const handleRegionChange = (nextRegion: string) => {
    setNewRegion(nextRegion);
    if (config.hasDistrict) {
      const nextDistricts = getDistricts(nextRegion);
      setNewDistrict(nextDistricts[0] ?? '');
    }
    if (feedback) setFeedback(null);
  };

  const handleEditRegionChange = (nextRegion: string) => {
    setEditRegion(nextRegion);
    if (config.hasDistrict) {
      const nextDistricts = getDistricts(nextRegion);
      setEditDistrict(nextDistricts[0] ?? '');
    }
  };

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedRegion = newRegion.trim();
    const trimmedDistrict = newDistrict.trim();
    const trimmedConstituent = newConstituent.trim();
    const trimmedName = newName.trim();
    const resolvedRole = config.hideRole ? (config.defaultRoleValue ?? 'Member') : newRole.trim();

    if (config.hasRegion && !trimmedRegion) {
      const label = (config.regionLabel ?? 'region').toLowerCase();
      setFeedback({
        type: 'error',
        message: config.regionAsInput ? `Please enter a valid ${label}.` : `Please select a ${label}.`,
      });
      return;
    }
    if (config.hasDistrict && !trimmedDistrict) {
      setFeedback({ type: 'error', message: 'Please select a district.' });
      return;
    }
    if (config.hasConstituent && !trimmedConstituent) {
      setFeedback({ type: 'error', message: 'Please enter or select a constituent.' });
      return;
    }
    if (trimmedName.length < 2) {
      setFeedback({
        type: 'error',
        message: `Please enter a valid ${config.itemSingular} name (at least 2 characters).`,
      });
      return;
    }
    if (!config.hideRole && resolvedRole.length < 2) {
      setFeedback({
        type: 'error',
        message: `Please enter a valid ${config.roleLabel.toLowerCase()} (at least 2 characters).`,
      });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    const id = generateEntryId(config.idPrefix);
    const docPath = `${COLLECTION_NAME}/${id}`;

    const payload: Record<string, unknown> = {
      id,
      campaignId: CAMPAIGN_ID,
      section: config.sectionKey,
      fullName: trimmedName,
      role: resolvedRole,
      ownerId: currentUserUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (config.hasRegion) {
      payload.region = trimmedRegion;
    }
    if (config.hasDistrict) {
      payload.district = trimmedDistrict;
    }
    if (config.hasConstituent) {
      payload.constituent = trimmedConstituent;
    }

    try {
      await setDoc(doc(db, COLLECTION_NAME, id), payload);

      setNewName('');
      setNewRole('');
      const locationLabel = [
        config.hasRegion ? trimmedRegion : '',
        config.hasDistrict ? trimmedDistrict : '',
        config.hasConstituent ? trimmedConstituent : '',
      ]
        .filter(Boolean)
        .join(' / ');
      setFeedback({
        type: 'success',
        message: config.hideRole
          ? locationLabel
            ? `${trimmedName} added (${locationLabel}).`
            : `${trimmedName} added.`
          : locationLabel
            ? `${trimmedName} added as ${resolvedRole} (${locationLabel}).`
            : `${trimmedName} added as ${resolvedRole}.`,
      });

      try {
        const locationTag = locationLabel ? ` [${locationLabel}]` : '';
        const roleTag = config.hideRole ? '' : ` (${resolvedRole})`;
        const summary = `Added ${trimmedName}${roleTag}${locationTag} to ${config.title}`.slice(
          0,
          295
        );
        await onAudit(`Add ${config.auditEntity}`, summary);
      } catch {
        // non-blocking audit log
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, docPath);
      } catch (wrappedErr) {
        setFeedback({
          type: 'error',
          message: getReadableError(wrappedErr, `Could not add ${config.itemSingular}.`),
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (entry: CommitteeEntryRecord) => {
    const initialRegion = entry.region ?? defaultRegion;
    const initialDistricts = getDistricts(initialRegion);
    setConfirmDeleteId(null);
    setFeedback(null);
    setEditingId(entry.id);
    setEditRegion(initialRegion);
    setEditDistrict(entry.district ?? initialDistricts[0] ?? '');
    setEditConstituent(entry.constituent ?? '');
    setEditName(entry.fullName);
    setEditRole(entry.role);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditRegion('');
    setEditDistrict('');
    setEditConstituent('');
    setEditName('');
    setEditRole('');
  };

  const handleSaveEdit = async (entry: CommitteeEntryRecord) => {
    const trimmedRegion = editRegion.trim();
    const trimmedDistrict = editDistrict.trim();
    const trimmedConstituent = editConstituent.trim();
    const trimmedName = editName.trim();
    const resolvedRole = config.hideRole
      ? (entry.role && entry.role.length >= 2 ? entry.role : config.defaultRoleValue ?? 'Member')
      : editRole.trim();

    if (config.hasRegion && !trimmedRegion) {
      const label = (config.regionLabel ?? 'region').toLowerCase();
      setFeedback({
        type: 'error',
        message: config.regionAsInput
          ? `Please enter a valid ${label}.`
          : `Please select a valid ${label}.`,
      });
      return;
    }
    if (config.hasDistrict && !trimmedDistrict) {
      setFeedback({ type: 'error', message: 'Please select a valid district.' });
      return;
    }
    if (config.hasConstituent && !trimmedConstituent) {
      setFeedback({ type: 'error', message: 'Please enter or select a valid constituent.' });
      return;
    }
    if (trimmedName.length < 2 || (!config.hideRole && resolvedRole.length < 2)) {
      setFeedback({
        type: 'error',
        message: config.hideRole
          ? `${config.tableNameHeader} must be at least 2 characters.`
          : `Both ${config.tableNameHeader.toLowerCase()} and ${config.tableRoleHeader.toLowerCase()} must be at least 2 characters.`,
      });
      return;
    }

    setSavingEdit(true);
    setFeedback(null);
    const docPath = `${COLLECTION_NAME}/${entry.id}`;

    const updatePayload: Record<string, unknown> = {
      fullName: trimmedName,
      role: resolvedRole,
      updatedAt: serverTimestamp(),
    };
    if (config.hasRegion) {
      updatePayload.region = trimmedRegion;
    }
    if (config.hasDistrict) {
      updatePayload.district = trimmedDistrict;
    }
    if (config.hasConstituent) {
      updatePayload.constituent = trimmedConstituent;
    }

    try {
      await updateDoc(doc(db, COLLECTION_NAME, entry.id), updatePayload);

      cancelEdit();
      setFeedback({ type: 'success', message: `Updated ${trimmedName}.` });

      try {
        const locationLabel = [
          config.hasRegion ? trimmedRegion : '',
          config.hasDistrict ? trimmedDistrict : '',
          config.hasConstituent ? trimmedConstituent : '',
        ]
          .filter(Boolean)
          .join(' / ');
        const locationTag = locationLabel ? ` [${locationLabel}]` : '';
        const roleTag = config.hideRole ? '' : ` (${resolvedRole})`;
        const summary = `Updated ${entry.fullName} to ${trimmedName}${roleTag}${locationTag}`.slice(
          0,
          295
        );
        await onAudit(`Update ${config.auditEntity}`, summary);
      } catch {
        // non-blocking audit log
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, docPath);
      } catch (wrappedErr) {
        setFeedback({
          type: 'error',
          message: getReadableError(wrappedErr, `Could not update ${config.itemSingular}.`),
        });
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteEntry = async (entry: CommitteeEntryRecord) => {
    setDeletingId(entry.id);
    setFeedback(null);
    const docPath = `${COLLECTION_NAME}/${entry.id}`;

    try {
      await deleteDoc(doc(db, COLLECTION_NAME, entry.id));
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', message: `Removed ${entry.fullName}.` });

      try {
        const summary = `Removed ${entry.fullName} (${entry.role}) from ${config.title}`.slice(
          0,
          295
        );
        await onAudit(`Remove ${config.auditEntity}`, summary);
      } catch {
        // non-blocking audit log
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, docPath);
      } catch (wrappedErr) {
        setFeedback({
          type: 'error',
          message: getReadableError(wrappedErr, `Could not remove ${config.itemSingular}.`),
        });
      }
    } finally {
      setDeletingId(null);
    }
  };

  const isSubmitDisabled =
    submitting ||
    !newName.trim() ||
    (!config.hideRole && !newRole.trim()) ||
    (Boolean(config.hasRegion) && !newRegion.trim()) ||
    (Boolean(config.hasDistrict) && !newDistrict.trim()) ||
    (Boolean(config.hasConstituent) && !newConstituent.trim());

  const content = (
    <>
      {embedded && subLabel && (
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-emerald-200/80">
          <h3 className="font-display text-base font-bold tracking-wide text-[#042411] uppercase">
            {subLabel}
          </h3>
          {!loading && (
            <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
              {entries.length} {entries.length === 1 ? config.itemSingular : config.itemPlural}
            </span>
          )}
        </div>
      )}
      <div className={embedded ? 'space-y-4 pt-4' : 'p-6 sm:p-8 space-y-6'}>
        {/* Add Entry Form */}
        <form
          onSubmit={handleAddEntry}
          className="rounded-lg border border-emerald-200/90 bg-emerald-50/40 p-4 sm:p-5 space-y-4"
        >
          {(config.hasRegion || config.hasDistrict || config.hasConstituent) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {config.hasRegion && (
                <div className="space-y-1.5">
                  <label
                    htmlFor={regionInputId}
                    className="block text-sm font-semibold text-[#042411]"
                  >
                    {config.regionLabel ?? 'Region'}
                  </label>
                  {config.regionAsInput ? (
                    <>
                      <input
                        id={regionInputId}
                        type="text"
                        list={config.regionOptions?.length ? regionListId : undefined}
                        value={newRegion}
                        onChange={(e) => handleRegionChange(e.target.value)}
                        placeholder={config.regionPlaceholder ?? 'Select or type country'}
                        maxLength={80}
                        required
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#042411] focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                      {config.regionOptions && config.regionOptions.length > 0 && (
                        <datalist id={regionListId}>
                          {config.regionOptions.map((reg) => (
                            <option key={reg} value={reg} />
                          ))}
                        </datalist>
                      )}
                    </>
                  ) : (
                    <select
                      id={regionInputId}
                      value={newRegion}
                      onChange={(e) => handleRegionChange(e.target.value)}
                      required
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#042411] focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    >
                      {(config.regionOptions ?? []).map((reg) => (
                        <option key={reg} value={reg}>
                          {reg}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {config.hasDistrict && (
                <div className="space-y-1.5">
                  <label
                    htmlFor={districtInputId}
                    className="block text-sm font-semibold text-[#042411]"
                  >
                    {config.districtLabel ?? 'District'}
                  </label>
                  <select
                    id={districtInputId}
                    value={newDistrict}
                    onChange={(e) => {
                      setNewDistrict(e.target.value);
                      if (config.hasConstituent) {
                        setNewConstituent('');
                      }
                      if (feedback) setFeedback(null);
                    }}
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#042411] focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  >
                    {availableDistricts.map((dist) => (
                      <option key={dist} value={dist}>
                        {dist}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {config.hasConstituent && (
                <div className="space-y-1.5">
                  <label
                    htmlFor={constituentInputId}
                    className="block text-sm font-semibold text-[#042411]"
                  >
                    {config.constituentLabel ?? 'Constituent'}
                  </label>
                  <input
                    id={constituentInputId}
                    type="text"
                    list={constituentListId}
                    value={newConstituent}
                    onChange={(e) => {
                      setNewConstituent(e.target.value);
                      if (feedback) setFeedback(null);
                    }}
                    placeholder={
                      config.constituentPlaceholder ?? 'Select or type constituent'
                    }
                    maxLength={80}
                    required
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#042411] focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                  <datalist id={constituentListId}>
                    {availableConstituents.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className={`${config.hideRole ? 'md:col-span-10' : 'md:col-span-5'} space-y-1.5`}>
              <label htmlFor={nameInputId} className="block text-sm font-semibold text-[#042411]">
                {config.nameLabel}
              </label>
              <input
                id={nameInputId}
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (feedback) setFeedback(null);
                }}
                placeholder={config.namePlaceholder}
                maxLength={120}
                required
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#042411] focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            {!config.hideRole && (
              <div className="md:col-span-5 space-y-1.5">
                <label htmlFor={roleInputId} className="block text-sm font-semibold text-[#042411]">
                  {config.roleLabel}
                </label>
                <input
                  id={roleInputId}
                  type="text"
                  value={newRole}
                  onChange={(e) => {
                    setNewRole(e.target.value);
                    if (feedback) setFeedback(null);
                  }}
                  placeholder={config.rolePlaceholder}
                  maxLength={120}
                  required
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#042411] focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            )}

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={isSubmitDisabled}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#FBBF24] hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed text-[#042411] font-semibold text-sm px-4 py-2.5 transition-colors"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    Add
                  </>
                )}
              </button>
            </div>
          </div>

          {feedback && (
            <p
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`text-sm font-medium ${
                feedback.type === 'error' ? 'text-red-700' : 'text-emerald-800'
              }`}
            >
              {feedback.message}
            </p>
          )}
        </form>

        {/* Saved Entries Table */}
        {loadError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {loadError}
          </div>
        ) : loading ? (
          <div className="min-h-[140px] flex items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            {config.loadingMessage}
          </div>
        ) : entries.length === 0 ? (
          <div className="w-full min-h-[140px] rounded-lg border border-dashed border-slate-300 bg-slate-50/60 flex items-center justify-center p-6 text-center">
            <p className="text-sm text-slate-500">{config.emptyMessage}</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase tracking-wider text-slate-600">
                  <th className="py-3 px-4 w-12">#</th>
                  {config.hasRegion && (
                    <th className="py-3 px-4">{config.regionLabel ?? 'Region'}</th>
                  )}
                  {config.hasDistrict && (
                    <th className="py-3 px-4">{config.districtLabel ?? 'District'}</th>
                  )}
                  {config.hasConstituent && (
                    <th className="py-3 px-4">{config.constituentLabel ?? 'Constituent'}</th>
                  )}
                  <th className="py-3 px-4">{config.tableNameHeader}</th>
                  {!config.hideRole && <th className="py-3 px-4">{config.tableRoleHeader}</th>}
                  <th className="py-3 px-4 w-32 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {entries.map((entry, index) => {
                  const isEditing = editingId === entry.id;
                  const editable = canModify(entry);
                  const isConfirmingDelete = confirmDeleteId === entry.id;

                  return (
                    <tr key={entry.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 text-slate-400 font-medium">{index + 1}</td>

                      {config.hasRegion && (
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {isEditing ? (
                            config.regionAsInput ? (
                              <input
                                type="text"
                                list={config.regionOptions?.length ? regionListId : undefined}
                                value={editRegion}
                                onChange={(e) => handleEditRegionChange(e.target.value)}
                                maxLength={80}
                                aria-label={`Edit ${(config.regionLabel ?? 'region').toLowerCase()}`}
                                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-[#042411] focus:outline-none focus:ring-1 focus:ring-emerald-500/30"
                              />
                            ) : (
                              <select
                                value={editRegion}
                                onChange={(e) => handleEditRegionChange(e.target.value)}
                                aria-label={`Edit ${(config.regionLabel ?? 'region').toLowerCase()}`}
                                className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-[#042411] focus:outline-none focus:ring-1 focus:ring-emerald-500/30"
                              >
                                {(config.regionOptions ?? []).map((reg) => (
                                  <option key={reg} value={reg}>
                                    {reg}
                                  </option>
                                ))}
                              </select>
                            )
                          ) : (
                            <span className="font-medium text-emerald-900">
                              {entry.region || '—'}
                            </span>
                          )}
                        </td>
                      )}

                      {config.hasDistrict && (
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {isEditing ? (
                            <select
                              value={editDistrict}
                              onChange={(e) => {
                                setEditDistrict(e.target.value);
                                if (config.hasConstituent) {
                                  setEditConstituent('');
                                }
                              }}
                              aria-label="Edit district"
                              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-[#042411] focus:outline-none focus:ring-1 focus:ring-emerald-500/30"
                            >
                              {editAvailableDistricts.map((dist) => (
                                <option key={dist} value={dist}>
                                  {dist}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span>{entry.district || '—'}</span>
                          )}
                        </td>
                      )}

                      {config.hasConstituent && (
                        <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                          {isEditing ? (
                            <>
                              <input
                                type="text"
                                list={`${config.idPrefix}-edit-constituent-options`}
                                value={editConstituent}
                                onChange={(e) => setEditConstituent(e.target.value)}
                                maxLength={80}
                                aria-label="Edit constituent"
                                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:border-[#042411] focus:outline-none focus:ring-1 focus:ring-emerald-500/30"
                              />
                              <datalist id={`${config.idPrefix}-edit-constituent-options`}>
                                {editAvailableConstituents.map((item) => (
                                  <option key={item} value={item} />
                                ))}
                              </datalist>
                            </>
                          ) : (
                            <span>{entry.constituent || '—'}</span>
                          )}
                        </td>
                      )}

                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {isEditing ? (
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            maxLength={120}
                            aria-label={`Edit ${config.tableNameHeader.toLowerCase()}`}
                            className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm font-normal focus:border-[#042411] focus:outline-none focus:ring-1 focus:ring-emerald-500/30"
                          />
                        ) : (
                          entry.fullName
                        )}
                      </td>

                      {!config.hideRole && (
                        <td className="py-3 px-4 text-slate-700">
                          {isEditing ? (
                            <input
                              type="text"
                              value={editRole}
                              onChange={(e) => setEditRole(e.target.value)}
                              maxLength={120}
                              aria-label={`Edit ${config.tableRoleHeader.toLowerCase()}`}
                              className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm focus:border-[#042411] focus:outline-none focus:ring-1 focus:ring-emerald-500/30"
                            />
                          ) : (
                            entry.role
                          )}
                        </td>
                      )}

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {!editable ? (
                          <span className="text-xs text-slate-400">—</span>
                        ) : isEditing ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(entry)}
                              disabled={savingEdit}
                              title="Save changes"
                              className="inline-flex items-center justify-center rounded-md bg-emerald-700 hover:bg-emerald-800 text-white p-1.5 disabled:opacity-50"
                            >
                              {savingEdit ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={cancelEdit}
                              disabled={savingEdit}
                              title="Cancel edit"
                              className="inline-flex items-center justify-center rounded-md bg-slate-200 hover:bg-slate-300 text-slate-700 p-1.5 disabled:opacity-50"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDeleteEntry(entry)}
                              disabled={deletingId === entry.id}
                              className="text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded px-2 py-1 disabled:opacity-50"
                            >
                              {deletingId === entry.id ? 'Removing...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={deletingId === entry.id}
                              className="text-xs font-medium text-slate-600 hover:text-slate-900 px-1.5 py-1"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => startEdit(entry)}
                              title={`Edit ${entry.fullName}`}
                              className="inline-flex items-center justify-center rounded-md text-slate-500 hover:text-[#042411] hover:bg-emerald-50 p-1.5 transition-colors"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                cancelEdit();
                                setConfirmDeleteId(entry.id);
                              }}
                              title={`Remove ${entry.fullName}`}
                              className="inline-flex items-center justify-center rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 p-1.5 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );

  if (embedded) {
    return <div>{content}</div>;
  }

  return (
    <section className="bg-white text-slate-900 rounded-xl border border-emerald-200 overflow-hidden shadow-sm">
      <div className="bg-[#042411] text-emerald-50 px-6 py-4 border-b border-emerald-800 flex items-center justify-between gap-4">
        <h2 className="font-display text-lg font-bold tracking-wide text-amber-300">
          {config.title}
        </h2>
        {!loading && (
          <span className="text-xs font-medium text-emerald-200/80 whitespace-nowrap shrink-0">
            {entries.length} {entries.length === 1 ? config.itemSingular : config.itemPlural}
          </span>
        )}
      </div>
      {content}
    </section>
  );
};

export const DelegatesManager: React.FC<Props> = ({
  currentUserUid,
  currentUserRole,
  onAudit,
}) => {
  const [entries, setEntries] = useState<CommitteeEntryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const isAdmin = currentUserRole === 'super_admin';

  useEffect(() => {
    const q = query(
      collection(db, COLLECTION_NAME),
      where('campaignId', '==', CAMPAIGN_ID),
      limit(1000)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items: CommitteeEntryRecord[] = snapshot.docs
          .map((snap) => {
            const d = snap.data() as Record<string, unknown>;
            return {
              id: String(d.id ?? snap.id),
              campaignId: String(d.campaignId ?? CAMPAIGN_ID),
              section: String(d.section ?? ''),
              region: typeof d.region === 'string' ? d.region : undefined,
              district: typeof d.district === 'string' ? d.district : undefined,
              constituent: typeof d.constituent === 'string' ? d.constituent : undefined,
              fullName: String(d.fullName ?? ''),
              role: String(d.role ?? ''),
              ownerId: String(d.ownerId ?? ''),
              createdAt: toIsoString(d.createdAt),
              updatedAt: toIsoString(d.updatedAt),
            };
          })
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

        setEntries(items);
        setLoadError(null);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, COLLECTION_NAME);
        } catch (wrappedErr) {
          setLoadError(getReadableError(wrappedErr, 'Failed to load National Delegate entries.'));
        }
      }
    );

    return () => unsubscribe();
  }, []);

  const entriesBySection = useMemo(() => {
    const grouped: Record<string, CommitteeEntryRecord[]> = {};
    for (const sec of DELEGATE_SECTIONS) {
      grouped[sec.sectionKey] = [];
      if (sec.subSections) {
        for (const sub of sec.subSections) {
          if (sub.sectionKey) {
            grouped[sub.sectionKey] = [];
          }
        }
      }
    }
    for (const item of entries) {
      if (grouped[item.section]) {
        grouped[item.section].push(item);
      }
    }
    return grouped;
  }, [entries]);

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <header className="pt-1">
        <h1 className="font-display text-3xl font-bold text-white tracking-tight">
          National Delegate
        </h1>
      </header>

      {/* Delegate Committee Sections */}
      {DELEGATE_SECTIONS.map((config) => {
        const sectionEntries = entriesBySection[config.sectionKey] ?? [];
        if (config.subSections && config.subSections.length > 0) {
          const allSectionKeys = new Set<string>([config.sectionKey]);
          for (const sub of config.subSections) {
            if (sub.sectionKey) {
              allSectionKeys.add(sub.sectionKey);
            }
          }
          const totalSectionCount = Array.from(allSectionKeys).reduce(
            (sum, key) => sum + (entriesBySection[key]?.length ?? 0),
            0
          );

          return (
            <section
              key={config.sectionKey}
              className="bg-white text-slate-900 rounded-xl border border-emerald-200 overflow-hidden shadow-sm"
            >
              <div className="bg-[#042411] text-emerald-50 px-6 py-4 border-b border-emerald-800 flex items-center justify-between gap-4">
                <h2 className="font-display text-lg font-bold tracking-wide text-amber-300">
                  {config.title}
                </h2>
                {!loading && (
                  <span className="text-xs font-medium text-emerald-200/80 whitespace-nowrap shrink-0">
                    {totalSectionCount}{' '}
                    {totalSectionCount === 1 ? config.itemSingular : config.itemPlural}
                  </span>
                )}
              </div>
              <div className="p-6 sm:p-8 space-y-8">
                {config.subSections.map((sub) => {
                  const subEntries = sub.sectionKey
                    ? (entriesBySection[sub.sectionKey] ?? [])
                    : sectionEntries.filter((entry) => {
                        const targetRole = (sub.defaultRoleValue ?? '').toLowerCase();
                        const normalizedRole = entry.role.trim().toLowerCase();
                        if (targetRole && normalizedRole === targetRole) {
                          return true;
                        }
                        if (sub.isDefaultFallback) {
                          const matchesOtherSub = config.subSections?.some(
                            (other) =>
                              other.key !== sub.key &&
                              other.defaultRoleValue &&
                              normalizedRole === other.defaultRoleValue.toLowerCase()
                          );
                          return !matchesOtherSub;
                        }
                        return false;
                      });

                  const subConfig: SectionConfig = {
                    ...config,
                    sectionKey: sub.sectionKey ?? config.sectionKey,
                    title: `${config.title} - ${sub.label}`,
                    idPrefix: `${config.idPrefix}_${sub.key}`,
                    defaultRoleValue: sub.defaultRoleValue ?? config.defaultRoleValue,
                    emptyMessage: sub.emptyMessage,
                    subSections: undefined,
                  };

                  return (
                    <CommitteeSectionCard
                      key={`${config.sectionKey}_${sub.key}`}
                      config={subConfig}
                      entries={subEntries}
                      loading={loading}
                      loadError={loadError}
                      currentUserUid={currentUserUid}
                      isAdmin={isAdmin}
                      onAudit={onAudit}
                      embedded
                      subLabel={sub.label}
                    />
                  );
                })}
              </div>
            </section>
          );
        }

        return (
          <CommitteeSectionCard
            key={config.sectionKey}
            config={config}
            entries={sectionEntries}
            loading={loading}
            loadError={loadError}
            currentUserUid={currentUserUid}
            isAdmin={isAdmin}
            onAudit={onAudit}
          />
        );
      })}

      {/* Reserved Space for Additional Sections */}
      <section
        aria-label="Space for additional sections"
        className="min-h-[240px] rounded-xl border-2 border-dashed border-emerald-500/40 bg-[#042411]/35 p-8 flex flex-col items-center justify-center text-center"
      >
        <div className="w-full max-w-md space-y-1.5">
          <p className="font-display text-sm font-semibold text-emerald-100/80 tracking-wide">
            Space for Additional Delegate Sections
          </p>
        </div>
      </section>
    </div>
  );
};
