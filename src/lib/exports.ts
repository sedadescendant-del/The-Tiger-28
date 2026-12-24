import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { SLPP_14TH_DELEGATE_LIST } from '../data/slpp14thDelegates';
import type { OfficialMatchLookup } from './delegateInsights';
import {
  formatTerritoryDisplayName,
  formatTerritoryLevelLabel,
  formatTerritoryPath,
  getEntryDisplayCategory,
  summarizeNationalDelegates,
  type CommitteeEntryRecord,
} from './nationalDelegates';
import { toIsoString } from './firebase';
import type {
  AuditLogEntry,
  CampaignSettings,
  DelegateRecord,
  DonationRecord,
  TerritoryUnit,
} from '../types/campaign';

const LION_SEAL_PATH = '/src/assets/images/lion_crest_seal_1795948656040.jpg';

async function loadImageDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function addBrandedHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  encryptedNotice?: string
): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(5, 46, 22); // #052E16 deep forest green
  doc.rect(0, 0, pageWidth, 34, 'F');

  const seal = await loadImageDataUrl(LION_SEAL_PATH);
  if (seal) {
    try {
      doc.addImage(seal, 'JPEG', 12, 5, 22, 22);
    } catch {
      // Proceed cleanly without image if decoding fails
    }
  }

  const textX = seal ? 39 : 14;
  doc.setTextColor(251, 191, 36); // amber-400 gold accent
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('AK 28 MOVEMENT VICTORY MAPPING SYSTEM', textX, 14);

  doc.setTextColor(236, 253, 245); // emerald-50
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(title, textX, 21);

  doc.setTextColor(167, 243, 208); // emerald-200
  doc.setFontSize(8);
  doc.text(`${subtitle} · Generated ${new Date().toLocaleString()}`, textX, 28);

  if (encryptedNotice) {
    doc.setFillColor(180, 83, 9);
    doc.rect(pageWidth - 62, 8, 50, 9, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(encryptedNotice, pageWidth - 59, 14);
  }

  return 42;
}

export async function exportDelegatesPdf(
  delegates: DelegateRecord[],
  scopeLabel: string,
  matchLookup?: OfficialMatchLookup,
  nationalDelegates?: CommitteeEntryRecord[]
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const matchedInExport = matchLookup
    ? delegates.filter((d) => Boolean(matchLookup.getOfficialMatchForDelegate(d))).length
    : 0;
  const nationalSummary = nationalDelegates
    ? summarizeNationalDelegates(nationalDelegates)
    : undefined;
  const parts = [`Scope: ${scopeLabel}`, `Roster Records: ${delegates.length}`];
  if (nationalSummary) {
    parts.push(
      `National Delegates: ${nationalSummary.total} (${nationalSummary.sectionsWithData}/${nationalSummary.totalSections} sections)`
    );
  }
  if (matchLookup) {
    parts.push(`14th NDC Verified: ${matchedInExport}`);
  }
  const startY = await addBrandedHeader(
    doc,
    'Delegates & National Delegate Summary Report',
    parts.join(' · ')
  );

  if (nationalSummary) {
    autoTable(doc, {
      startY,
      head: [['National Delegate Section', 'Breakdown', 'Total']],
      body: nationalSummary.sections.map((s) => [
        s.title,
        s.subBreakdown
          ? s.subBreakdown.map((sub) => `${sub.label}: ${sub.count}`).join(' | ')
          : `${s.count} ${s.count === 1 ? s.itemSingular : s.itemPlural}`,
        String(s.count),
      ]),
      foot: [
        [
          `Total National Delegate Entries (${nationalSummary.sectionsWithData}/${nationalSummary.totalSections} sections active)`,
          '',
          String(nationalSummary.total),
        ],
      ],
      styles: { fontSize: 7.5, cellPadding: 2 },
      headStyles: { fillColor: [4, 36, 17], textColor: [251, 191, 36], fontStyle: 'bold' },
      footStyles: { fillColor: [236, 253, 245], textColor: [4, 36, 17], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [240, 253, 244] },
    });
  }

  const nextStartY = nationalSummary
    ? ((doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? startY) + 8
    : startY;

  if (delegates.length > 0 || !nationalSummary) {
    autoTable(doc, {
      startY: nextStartY,
      head: [
        [
          'Full Name',
          'Position',
          'Sex',
          'Telephone',
          'Address',
          'Territory Hierarchy',
          '14th NDC Match',
          'Status',
          'Coordinates',
        ],
      ],
      body: delegates.map((d) => {
        const m = matchLookup?.getOfficialMatchForDelegate(d);
        return [
          d.fullName,
          d.position,
          d.sex,
          d.telephone || 'Protected',
          d.address || 'Protected',
          formatTerritoryPath(d.territoryPath),
          m ? `${m.category} (p.${m.page})` : 'Unlinked',
          d.status.toUpperCase(),
          `${d.lat.toFixed(4)}, ${d.lng.toFixed(4)}`,
        ];
      }),
      styles: { fontSize: 7.5, cellPadding: 2.2 },
      headStyles: { fillColor: [6, 78, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [240, 253, 244] },
    });
  }

  if (nationalDelegates && nationalDelegates.length > 0) {
    const entriesY =
      ((doc as jsPDF & { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? nextStartY) + 8;
    autoTable(doc, {
      startY: entriesY,
      head: [['Section', 'Region / Country / Org', 'District', 'Constituent', 'Name', 'Role / Position / Title / Institution']],
      body: nationalDelegates.map((entry) => [
        getEntryDisplayCategory(entry),
        entry.region || '',
        entry.district || '',
        entry.constituent || '',
        entry.fullName,
        entry.role,
      ]),
      styles: { fontSize: 7, cellPadding: 1.8 },
      headStyles: { fillColor: [6, 78, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [240, 253, 244] },
    });
  }

  doc.save(`AK28_Delegates_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportDonationsPdf(
  donations: DonationRecord[],
  scopeLabel: string,
  currency: string
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const totalVerified = donations
    .filter((d) => d.status === 'verified')
    .reduce((sum, d) => sum + d.amount, 0);

  const startY = await addBrandedHeader(
    doc,
    'Campaign Donation & Financial Verification Ledger',
    `Scope: ${scopeLabel} · Verified Total: ${currency} ${totalVerified.toLocaleString()}`
  );

  autoTable(doc, {
    startY,
    head: [['Receipt Ref', 'Donor Name', 'Category', 'Amount', 'Method', 'Territory', 'Recorded By', 'Status', 'Date']],
    body: donations.map((d) => [
      d.receiptRef,
      d.donorName,
      d.donorCategory,
      `${d.currency} ${d.amount.toLocaleString()}`,
      d.method,
      formatTerritoryPath(d.territoryPath),
      d.recordedByName,
      d.status.toUpperCase(),
      toIsoString(d.createdAt).slice(0, 16).replace('T', ' '),
    ]),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [6, 78, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [240, 253, 244] },
  });

  doc.save(`AK28_Donations_Ledger_${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportEncryptedAuditLogsPdf(
  logs: AuditLogEntry[],
  pdfPassword: string,
  triggerReason: 'automatic' | 'manual'
): Promise<{ filename: string; digestHex: string }> {
  const safePassword = pdfPassword.trim() || 'AK28-Secure-Log';
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    encryption: {
      userPassword: safePassword,
      ownerPassword: `${safePassword}-OWNER-KEY`,
      userPermissions: ['print'],
    },
  });

  const payloadString = logs.map((l) => `${l.id}|${l.actorUid}|${l.action}|${toIsoString(l.createdAt)}`).join('\n');
  const hashBuffer = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payloadString));
  const digestHex = Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 24)
    .toUpperCase();

  const startY = await addBrandedHeader(
    doc,
    `Encrypted Security & Activity Audit Logs (${triggerReason.toUpperCase()} ARCHIVE)`,
    `Entries: ${logs.length} · Integrity Digest: ${digestHex}`,
    'AES/RC4 ENCRYPTED PDF'
  );

  autoTable(doc, {
    startY,
    head: [['Timestamp (UTC)', 'Actor', 'Role', 'Category', 'Action', 'Operational Summary']],
    body: logs.map((l) => [
      toIsoString(l.createdAt).slice(0, 19).replace('T', ' '),
      l.actorName,
      l.actorRole.toUpperCase(),
      l.category.toUpperCase(),
      l.action,
      l.summary,
    ]),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [6, 78, 59], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [240, 253, 244] },
  });

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const filename = `AK28_Audit_Log_${timestamp}_ENCRYPTED.pdf`;
  doc.save(filename);

  return { filename, digestHex };
}

export async function exportCampaignExcel(params: {
  delegates: DelegateRecord[];
  nationalDelegates?: CommitteeEntryRecord[];
  donations: DonationRecord[];
  territories: TerritoryUnit[];
  auditLogs: AuditLogEntry[];
  settings: CampaignSettings;
  scopeLabel: string;
  matchLookup?: OfficialMatchLookup;
}): Promise<void> {
  const {
    delegates,
    nationalDelegates = [],
    donations,
    territories,
    auditLogs,
    settings,
    scopeLabel,
    matchLookup,
  } = params;
  const nationalSummary = summarizeNationalDelegates(nationalDelegates);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'AK 28 Movement Victory Mapping System';
  workbook.created = new Date();

  const styleHeader = (row: ExcelJS.Row) => {
    row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF064E3B' } };
    row.alignment = { vertical: 'middle', horizontal: 'left' };
    row.height = 24;
  };

  // Sheet 1: Summary
  const summarySheet = workbook.addWorksheet('Executive Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 42 },
    { header: 'Value', key: 'value', width: 42 },
  ];
  styleHeader(summarySheet.getRow(1));
  const verifiedSum = donations.filter((d) => d.status === 'verified').reduce((s, d) => s + d.amount, 0);
  summarySheet.addRows([
    { metric: 'Campaign Platform', value: 'AK 28 MOVEMENT VICTORY MAPPING SYSTEM' },
    { metric: 'Flag Bearer', value: settings.flagBearerName },
    { metric: 'Filter Scope', value: scopeLabel },
    { metric: 'National Delegate Page Total', value: nationalSummary.total },
    {
      metric: 'National Delegate Active Sections',
      value: `${nationalSummary.sectionsWithData} / ${nationalSummary.totalSections}`,
    },
    ...nationalSummary.sections.map((s) => ({
      metric: `Section: ${s.shortLabel}`,
      value: s.subBreakdown
        ? `${s.count} (${s.subBreakdown.map((sub) => `${sub.label}: ${sub.count}`).join(', ')})`
        : s.count,
    })),
    { metric: 'Total Grassroots Delegates / Volunteers', value: delegates.length },
    { metric: 'Active Field Units', value: delegates.filter((d) => d.status === 'on_field').length },
    ...(matchLookup
      ? [
          { metric: '14th NDC Official Entries', value: matchLookup.totalOfficial },
          { metric: '14th NDC Matched in Roster', value: matchLookup.matchedOfficialCount },
          { metric: '14th NDC Pending Merge', value: matchLookup.pendingOfficialCount },
          { metric: '14th NDC Merge Coverage', value: `${matchLookup.coveragePct}%` },
        ]
      : []),
    { metric: 'Territory Units Configured', value: territories.length },
    { metric: 'Verified Donations Total', value: `${settings.defaultCurrency} ${verifiedSum.toLocaleString()}` },
    { metric: 'Exported At', value: new Date().toISOString() },
  ]);

  // Sheet 2: Delegates
  const delSheet = workbook.addWorksheet('Delegates');
  delSheet.columns = [
    { header: 'Full Name', key: 'fullName', width: 26 },
    { header: 'Position', key: 'position', width: 22 },
    { header: 'Sex', key: 'sex', width: 10 },
    { header: 'Telephone', key: 'telephone', width: 18 },
    { header: 'Address', key: 'address', width: 30 },
    { header: 'Territory Hierarchy', key: 'territoryPath', width: 40 },
    { header: '14th NDC Category', key: 'officialCategory', width: 26 },
    { header: '14th NDC Page', key: 'officialPage', width: 14 },
    { header: 'Official Region / District', key: 'officialArea', width: 28 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Latitude', key: 'lat', width: 14 },
    { header: 'Longitude', key: 'lng', width: 14 },
  ];
  styleHeader(delSheet.getRow(1));
  delegates.forEach((d) => {
    const m = matchLookup?.getOfficialMatchForDelegate(d);
    delSheet.addRow({
      fullName: d.fullName,
      position: d.position,
      sex: d.sex,
      telephone: d.telephone || 'Protected',
      address: d.address || 'Protected',
      territoryPath: formatTerritoryPath(d.territoryPath),
      officialCategory: m ? m.category : 'Unlinked',
      officialPage: m ? m.page : '',
      officialArea: m ? `${m.region} / ${m.district}` : '',
      status: d.status,
      lat: d.lat,
      lng: d.lng,
    });
  });

  // Sheet 3: Donations
  const donSheet = workbook.addWorksheet('Donations');
  donSheet.columns = [
    { header: 'Receipt Ref', key: 'receiptRef', width: 20 },
    { header: 'Donor Name', key: 'donorName', width: 24 },
    { header: 'Category', key: 'donorCategory', width: 18 },
    { header: 'Currency', key: 'currency', width: 10 },
    { header: 'Amount', key: 'amount', width: 14 },
    { header: 'Method', key: 'method', width: 16 },
    { header: 'Territory', key: 'territoryPath', width: 34 },
    { header: 'Recorded By', key: 'recordedByName', width: 20 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Date', key: 'createdAt', width: 22 },
  ];
  styleHeader(donSheet.getRow(1));
  donations.forEach((d) =>
    donSheet.addRow({
      receiptRef: d.receiptRef,
      donorName: d.donorName,
      donorCategory: d.donorCategory,
      currency: d.currency,
      amount: d.amount,
      method: d.method,
      territoryPath: formatTerritoryPath(d.territoryPath),
      recordedByName: d.recordedByName,
      status: d.status,
      createdAt: toIsoString(d.createdAt),
    })
  );

  // Sheet 4: Territory Hierarchy
  const terSheet = workbook.addWorksheet('Territories');
  terSheet.columns = [
    { header: 'Level', key: 'level', width: 15 },
    { header: 'Code', key: 'code', width: 14 },
    { header: 'Name', key: 'name', width: 28 },
    { header: 'Target Volunteers', key: 'targetVolunteers', width: 18 },
    { header: 'Latitude', key: 'lat', width: 14 },
    { header: 'Longitude', key: 'lng', width: 14 },
  ];
  styleHeader(terSheet.getRow(1));
  territories.forEach((t) =>
    terSheet.addRow({
      level: formatTerritoryLevelLabel(t.level).toUpperCase(),
      code: t.code,
      name: formatTerritoryDisplayName(t.name),
      targetVolunteers: t.targetVolunteers,
      lat: t.lat,
      lng: t.lng,
    })
  );

  // Sheet 5: Audit Logs
  const logSheet = workbook.addWorksheet('Audit Logs');
  logSheet.columns = [
    { header: 'Timestamp', key: 'createdAt', width: 24 },
    { header: 'Actor', key: 'actorName', width: 22 },
    { header: 'Role', key: 'actorRole', width: 14 },
    { header: 'Category', key: 'category', width: 14 },
    { header: 'Action', key: 'action', width: 24 },
    { header: 'Summary', key: 'summary', width: 44 },
  ];
  styleHeader(logSheet.getRow(1));
  auditLogs.forEach((l) =>
    logSheet.addRow({
      createdAt: toIsoString(l.createdAt),
      actorName: l.actorName,
      actorRole: l.actorRole,
      category: l.category,
      action: l.action,
      summary: l.summary,
    })
  );

  // Sheet 6: 14th NDC Official List
  const officialSheet = workbook.addWorksheet('14th NDC Official List');
  officialSheet.columns = [
    { header: 'Full Name', key: 'fullName', width: 30 },
    { header: 'Position', key: 'position', width: 26 },
    { header: 'Category', key: 'category', width: 28 },
    { header: 'Region', key: 'region', width: 18 },
    { header: 'District', key: 'district', width: 22 },
    { header: 'Constituency', key: 'constituency', width: 20 },
    { header: 'PDF Page', key: 'page', width: 10 },
    { header: 'Merge Status', key: 'mergeStatus', width: 14 },
    { header: 'Linked Roster Name', key: 'linkedName', width: 26 },
  ];
  styleHeader(officialSheet.getRow(1));
  SLPP_14TH_DELEGATE_LIST.forEach((entry) => {
    const matched = matchLookup?.getRosterMatchForEntry(entry);
    officialSheet.addRow({
      fullName: entry.fullName,
      position: entry.position,
      category: entry.category,
      region: entry.region,
      district: entry.district,
      constituency: entry.constituency,
      page: entry.page,
      mergeStatus: matched ? 'Matched' : 'Pending',
      linkedName: matched ? matched.fullName : '',
    });
  });

  // Sheet 7: National Delegates (all sections from Delegate page)
  const nationalSheet = workbook.addWorksheet('National Delegates');
  nationalSheet.columns = [
    { header: 'Category / Section', key: 'category', width: 30 },
    { header: 'Region / Country / Org', key: 'region', width: 26 },
    { header: 'District', key: 'district', width: 24 },
    { header: 'Constituent', key: 'constituent', width: 22 },
    { header: 'Name', key: 'fullName', width: 30 },
    { header: 'Role / Position / Title / Institution', key: 'role', width: 30 },
    { header: 'Created At', key: 'createdAt', width: 22 },
  ];
  styleHeader(nationalSheet.getRow(1));
  nationalDelegates.forEach((entry) => {
    nationalSheet.addRow({
      category: getEntryDisplayCategory(entry),
      region: entry.region || '',
      district: entry.district || '',
      constituent: entry.constituent || '',
      fullName: entry.fullName,
      role: entry.role,
      createdAt: entry.createdAt,
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `AK28_Campaign_Workbook_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
