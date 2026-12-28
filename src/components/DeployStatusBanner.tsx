import {
  CheckCircle2,
  Cloud,
  ExternalLink,
  GitCommit,
  Loader2,
  RefreshCw,
  X,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import type { Language } from '../types';

export interface CloudflareDeployStatus {
  state: 'waiting' | 'pending' | 'success' | 'failure' | 'permission_missing' | 'unknown';
  workerName: string;
  checkName: string;
  summary: string;
  detailsUrl: string;
  updatedAt: string;
}

export interface GitHubSyncReport {
  running: boolean;
  backup: {
    status: 'idle' | 'ok' | 'skipped' | 'unconfigured' | 'error';
    message?: string;
  };
  source: {
    status: 'idle' | 'ok' | 'skipped' | 'unconfigured' | 'forbidden' | 'error';
    repo: string;
    branch: string;
    commitSha?: string;
    commitUrl?: string;
    changedCount?: number;
    deletedCount?: number;
    totalFiles?: number;
    message?: string;
  };
  cloudflare?: CloudflareDeployStatus | null;
  checkingCloudflare?: boolean;
}

interface DeployStatusBannerProps {
  lang: Language;
  report: GitHubSyncReport;
  onRefreshCloudflare: () => void;
  onClose: () => void;
}

function safeHttpsUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function DeployStatusBanner({
  lang,
  report,
  onRefreshCloudflare,
  onClose,
}: DeployStatusBannerProps) {
  const commitLink = safeHttpsUrl(report.source.commitUrl);
  const cfLink = safeHttpsUrl(report.cloudflare?.detailsUrl);

  const shortSha = report.source.commitSha ? report.source.commitSha.slice(0, 7) : '';

  const backupLabel =
    report.backup.status === 'ok'
      ? lang === 'de'
        ? 'JSON-Backup aktualisiert'
        : 'JSON yedek güncellendi'
      : report.backup.status === 'skipped'
      ? lang === 'de'
        ? 'Unverändert (kein neuer Commit)'
        : 'Değişiklik yok (atlandı)'
      : report.backup.status === 'unconfigured'
      ? lang === 'de'
        ? 'GITHUB_TOKEN fehlt'
        : 'GITHUB_TOKEN tanımlı değil'
      : report.backup.status === 'error'
      ? report.backup.message || (lang === 'de' ? 'Backup-Fehler' : 'Yedek hatası')
      : lang === 'de'
      ? 'Wird geprüft…'
      : 'Kontrol ediliyor…';

  const sourceLabel = (() => {
    if (report.source.status === 'ok') {
      return lang === 'de'
        ? `Commit erstellt (${report.source.changedCount || 0} geändert, ${report.source.deletedCount || 0} entfernt)`
        : `Commit oluşturuldu (${report.source.changedCount || 0} değişti, ${report.source.deletedCount || 0} silindi)`;
    }
    if (report.source.status === 'skipped') {
      return lang === 'de'
        ? 'Aktuell — kein unnötiger Commit erstellt'
        : 'Güncel — gereksiz commit oluşturulmadı';
    }
    if (report.source.status === 'unconfigured') {
      return lang === 'de' ? 'GITHUB_TOKEN fehlt in Secrets' : 'Secrets bölümünde GITHUB_TOKEN eksik';
    }
    if (report.source.status === 'forbidden') {
      return lang === 'de' ? 'Nur für Admin-Konto' : 'Sadece yetkili yönetici hesabı için';
    }
    if (report.source.status === 'error') {
      return report.source.message || (lang === 'de' ? 'GitHub-Fehler' : 'GitHub hatası');
    }
    return lang === 'de' ? 'Quellcode wird verglichen…' : 'Kaynak dosyalar karşılaştırılıyor…';
  })();

  const cf = report.cloudflare;
  const cfStateIcon = (() => {
    if (!cf || cf.state === 'waiting' || cf.state === 'pending' || report.checkingCloudflare) {
      return <Loader2 className="w-3.5 h-3.5 text-[#D97706] animate-spin shrink-0 mt-0.5" />;
    }
    if (cf.state === 'success') {
      return <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />;
    }
    if (cf.state === 'failure') {
      return <XCircle className="w-3.5 h-3.5 text-[#B91C1C] shrink-0 mt-0.5" />;
    }
    return <AlertCircle className="w-3.5 h-3.5 text-[#92400E] shrink-0 mt-0.5" />;
  })();

  return (
    <div
      role="status"
      className="no-print fixed bottom-20 md:bottom-5 left-3 sm:left-5 z-[55] w-[calc(100vw-1.5rem)] max-w-sm rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl p-4 space-y-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-[#0B2D59]">
            {lang === 'de' ? 'GitHub & Cloudflare Status' : 'GitHub & Cloudflare Durumu'}
          </p>
          <p className="text-[11px] font-mono text-[#525B68] truncate" dir="ltr">
            {report.source.repo} · {report.source.branch}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={lang === 'de' ? 'Schließen' : 'Kapat'}
          className="p-1 text-[#525B68] hover:bg-[#F1F3F6] rounded-lg cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-2 text-xs">
        {/* JSON Backup row */}
        <div className="flex items-start gap-2 rounded-xl bg-[#F8FAFC] border border-[#E2E5E9] px-3 py-2">
          {report.running && report.backup.status === 'idle' ? (
            <Loader2 className="w-3.5 h-3.5 text-[#0B2D59] animate-spin shrink-0 mt-0.5" />
          ) : report.backup.status === 'ok' || report.backup.status === 'skipped' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
          ) : report.backup.status === 'error' ? (
            <XCircle className="w-3.5 h-3.5 text-[#B91C1C] shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-[#14181F]">
              {lang === 'de' ? 'JSON-Datensicherung' : 'JSON Veri Yedeği'}
            </p>
            <p className="text-[11px] text-[#525B68] break-words">{backupLabel}</p>
          </div>
        </div>

        {/* Source Code Commit row */}
        <div className="flex items-start gap-2 rounded-xl bg-[#F8FAFC] border border-[#E2E5E9] px-3 py-2">
          {report.running && report.source.status === 'idle' ? (
            <Loader2 className="w-3.5 h-3.5 text-[#0B2D59] animate-spin shrink-0 mt-0.5" />
          ) : report.source.status === 'ok' || report.source.status === 'skipped' ? (
            <GitCommit className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
          ) : report.source.status === 'error' ? (
            <XCircle className="w-3.5 h-3.5 text-[#B91C1C] shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-[#14181F]">
                {lang === 'de' ? 'Quellcode (GitHub)' : 'Kaynak Kodu (GitHub)'}
              </p>
              {shortSha && commitLink && (
                <a
                  href={commitLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold text-[#0B2D59] hover:text-[#E3010B] hover:underline shrink-0"
                >
                  {shortSha}
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
            <p className="text-[11px] text-[#525B68] break-words">{sourceLabel}</p>
          </div>
        </div>

        {/* Cloudflare Worker deploy row */}
        {report.source.commitSha && (
          <div className="flex items-start gap-2 rounded-xl bg-[#F8FAFC] border border-[#E2E5E9] px-3 py-2">
            {cfStateIcon}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-[#14181F] inline-flex items-center gap-1">
                  <Cloud className="w-3.5 h-3.5 text-[#F38020]" />
                  <span>{cf?.workerName || 'ditip-burscheid'}</span>
                </p>
                {cfLink && (
                  <a
                    href={cfLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#0B2D59] hover:text-[#E3010B] hover:underline shrink-0"
                  >
                    {lang === 'de' ? 'Logs' : 'Detay'}
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
              <p className="text-[11px] text-[#525B68] break-words">
                {cf?.summary ||
                  (lang === 'de'
                    ? 'Cloudflare-Build wird geprüft…'
                    : 'Cloudflare build durumu kontrol ediliyor…')}
              </p>
            </div>
          </div>
        )}
      </div>

      {report.source.commitSha && (
        <div className="flex items-center justify-end gap-2 pt-0.5">
          <button
            type="button"
            disabled={report.checkingCloudflare}
            onClick={onRefreshCloudflare}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B2D59] bg-white border border-[#0B2D59]/30 rounded-lg hover:bg-[#EFF6FF] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${report.checkingCloudflare ? 'animate-spin' : ''}`} />
            {lang === 'de' ? 'Status prüfen' : 'Durumu Yenile'}
          </button>
        </div>
      )}
    </div>
  );
}
