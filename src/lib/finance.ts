import {
  type CashTransaction,
  type Member,
  type MemberYearPayment,
  MONTH_KEYS,
} from '../types';

export const AUTO_DUES_PREFIX = 'auto_dues_';
export const KASSE_TAG = '[KASSE]';
export const FINANZ_TAG = '[FINANZ]';
export const WOMEN_BRANCH_TAG = '[KADIN_KOLLARI]';
export const YOUTH_BRANCH_TAG = '[GENCLIK_KOLLARI]';

export type LedgerScope = 'kasse' | 'finanz';

export function isSyntheticDuesTx(tx: CashTransaction): boolean {
  return tx.id.startsWith(AUTO_DUES_PREFIX);
}

/**
 * Stamps internal ledger origin tag into `notes` so Finanzamt/Steuererklärung
 * includes everything created under Finanz while excluding entries created in Kasse.
 */
export function tagNotesWithLedger(notes: string, scope: LedgerScope): string {
  const clean = stripLedgerTag(notes);
  const tag = scope === 'finanz' ? FINANZ_TAG : KASSE_TAG;
  return clean ? `${clean} ${tag}` : tag;
}

export function tagNotesWithBranchAndFinanz(
  notes: string,
  branch: 'women' | 'youth',
): string {
  const branchTag = branch === 'women' ? WOMEN_BRANCH_TAG : YOUTH_BRANCH_TAG;
  const clean = stripLedgerTag(notes)
    .replace(/\[KADIN_KOLLARI\]/gi, '')
    .replace(/\[GENCLIK_KOLLARI\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return clean ? `${clean} ${branchTag} ${FINANZ_TAG}` : `${branchTag} ${FINANZ_TAG}`;
}

export function stripLedgerTag(notes?: string | null): string {
  if (!notes) return '';
  return notes
    .replace(/\[KASSE\]/gi, '')
    .replace(/\[FINANZ\]/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function formatLedgerNotesDisplay(notes?: string | null): string {
  if (!notes) return '';
  return stripLedgerTag(notes)
    .replace(/\[KADIN_KOLLARI\]/gi, 'Kadın Kolları')
    .replace(/\[GENCLIK_KOLLARI\]/gi, 'Gençlik Kolları')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function getTxLedgerScope(tx: CashTransaction): LedgerScope | null {
  const n = tx.notes || '';
  if (n.includes(KASSE_TAG)) return 'kasse';
  if (n.includes(FINANZ_TAG)) return 'finanz';
  return null;
}

/**
 * Determines whether a transaction belongs in Finanzamt / Steuererklärung & Vergi/PDF:
 * - Çay Ocağı / Teestube entries (`tea_house`, `canteen_expense`) -> ALWAYS EXCLUDED.
 * - Any entry created in the `Kasse` page (tagged `[KASSE]`) -> ALWAYS EXCLUDED.
 * - Any auto-included member dues entry from `Üye Aidat Takibi` -> INCLUDED.
 * - Any non-Teestube entry created in the `Finanz` page (tagged `[FINANZ]`) -> INCLUDED.
 * - Legacy untagged non-Teestube entries -> INCLUDED.
 */
export function isIncludedInFinanzamt(tx: CashTransaction): boolean {
  if (tx.category === 'tea_house' || tx.category === 'canteen_expense') return false;
  if (isSyntheticDuesTx(tx)) return true;
  const scope = getTxLedgerScope(tx);
  if (scope === 'kasse') return false;
  return true;
}

/**
 * Contribution (Überweisung / Bar) and donation (Spende) income entries are
 * mirrored into `Kasse` (Çay Ocağı / Teestube) so both pages display identical
 * contribution and donation records without duplicating Firestore documents.
 */
export function isMirroredContributionOrDonation(tx: CashTransaction): boolean {
  return (
    tx.type === 'income' &&
    (tx.category === 'contribution_bank' ||
      tx.category === 'contribution_cash' ||
      tx.category === 'donation')
  );
}

/**
 * Partitions transactions between `Kasse` and `Finanz`:
 * - `finanz`: `[FINANZ]` entries, auto-generated member dues, and legacy untagged non-tea-house entries.
 * - `kasse`: `[KASSE]` entries, legacy untagged `tea_house` / `canteen_expense` entries,
 *   plus mirrored `contribution_bank`, `contribution_cash`, and `donation` incomes.
 */
export function belongsToLedgerScope(tx: CashTransaction, scope: LedgerScope): boolean {
  if (isSyntheticDuesTx(tx)) return true;
  if (scope === 'kasse' && isMirroredContributionOrDonation(tx)) return true;
  const txScope = getTxLedgerScope(tx);
  if (txScope === 'kasse') return scope === 'kasse';
  if (txScope === 'finanz') return scope === 'finanz';
  const isTea = tx.category === 'tea_house' || tx.category === 'canteen_expense';
  return scope === 'kasse' ? isTea : !isTea;
}

/**
 * Combines ledger CashTransactions with paid monthly member dues recorded in
 * `memberPayments` (Üye Aidat Takibi) for the target fiscal year, preventing
 * double counting if a real CashTransaction already exists for that member+month.
 */
export function buildUnifiedYearTransactions(
  year: number,
  transactions: CashTransaction[],
  members: Member[],
  yearPayments: Record<string, MemberYearPayment>,
): CashTransaction[] {
  const realYearTxs = transactions.filter((tx) => tx.year === year);

  const coveredById = new Set<string>();
  const coveredByName = new Set<string>();

  for (const tx of realYearTxs) {
    if (
      tx.type === 'income' &&
      (tx.category === 'contribution_cash' || tx.category === 'contribution_bank')
    ) {
      if (tx.memberId) {
        coveredById.add(`${tx.memberId}_${tx.month}`);
      }
      const normName = (tx.personName || '').trim().toLocaleLowerCase('tr');
      if (normName) {
        coveredByName.add(`${normName}_${tx.month}`);
      }
    }
  }

  const synthetic: CashTransaction[] = [];

  for (const member of members) {
    const fee = Number(member.monthlyFee || 0);
    if (!Number.isFinite(fee) || fee <= 0) continue;

    const pay = yearPayments[member.id];
    if (!pay || (pay.year && pay.year !== year)) continue;

    const normName = member.fullName.trim().toLocaleLowerCase('tr');

    MONTH_KEYS.forEach((mk, idx) => {
      if (!pay.months?.[mk]) return;
      const mNum = idx + 1;

      if (coveredById.has(`${member.id}_${mNum}`)) return;
      if (normName && coveredByName.has(`${normName}_${mNum}`)) return;

      const isBank = member.paymentMethod === 'bank';
      synthetic.push({
        id: `${AUTO_DUES_PREFIX}${member.id}_${year}_${mk}`,
        type: 'income',
        category: isBank ? 'contribution_bank' : 'contribution_cash',
        date: `${year}-${mk}-01`,
        year,
        month: mNum,
        amount: Math.round(fee * 100) / 100,
        paymentMethod: isBank ? 'bank' : 'cash',
        description: `Mitgliedsbeitrag / Aidat (${mk}/${year})`,
        personName: member.fullName,
        memberId: member.id,
        notes: member.memberNo
          ? `ID: ${member.memberNo} · Üye Aidat Takibi`
          : 'Üye Aidat Takibi',
        accountCode: '2000',
        createdBy: 'system',
      });
    });
  }

  return [...realYearTxs, ...synthetic].sort((a, b) => b.date.localeCompare(a.date));
}
