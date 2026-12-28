import type { RevisionEntry } from '../types';

export const REVISIONS_STORAGE_KEY = 'ditib_revisions_v1';
export const CUSTOM_PERMISSIONS_STORAGE_KEY = 'ditib_custom_permissions_v1';
const MAX_REVISIONS = 10;

export function loadRevisions(): RevisionEntry[] {
  try {
    const raw = localStorage.getItem(REVISIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RevisionEntry[];
      if (Array.isArray(parsed)) return parsed.slice(0, MAX_REVISIONS);
    }
  } catch {
    // ignore corrupt storage
  }
  return [];
}

export function saveRevisions(list: RevisionEntry[]): void {
  try {
    localStorage.setItem(REVISIONS_STORAGE_KEY, JSON.stringify(list.slice(0, MAX_REVISIONS)));
  } catch {
    // Trim older snapshots aggressively if storage quota is tight
    try {
      localStorage.setItem(REVISIONS_STORAGE_KEY, JSON.stringify(list.slice(0, 8)));
    } catch {
      // ignore if browser completely blocks storage
    }
  }
}

export function createRevisionEntry(
  params: Omit<RevisionEntry, 'id' | 'timestamp'>,
): RevisionEntry {
  return {
    id: `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toISOString(),
    ...params,
  };
}
