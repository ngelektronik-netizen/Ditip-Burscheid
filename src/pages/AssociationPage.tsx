import { useEffect, useState } from 'react';
import { Calendar, Database, Download, GitBranch, Plus, Save, Trash2, X } from 'lucide-react';
import type { Translations } from '../i18n';
import { formatDateDisplay, todayIso } from '../lib/format';
import type {
  CommunityEvent,
  EventCategory,
  GitHubSyncStatus,
  Language,
  PrivateConfig,
  PublicConfig,
  SyncLog,
} from '../types';

interface AssociationPageProps {
  t: Translations;
  lang: Language;
  isAdmin: boolean;
  publicConfig: PublicConfig;
  privateConfig: PrivateConfig;
  events: CommunityEvent[];
  syncLogs: SyncLog[];
  githubStatus: GitHubSyncStatus;
  onSavePublicConfig: (cfg: PublicConfig) => Promise<void>;
  onSavePrivateConfig: (cfg: PrivateConfig) => Promise<void>;
  onSaveEvent: (
    data: Omit<CommunityEvent, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>,
    editId?: string,
  ) => Promise<void>;
  onDeleteEvent: (id: string) => Promise<void>;
  onDownloadJsonBackup: () => void;
  onSeedPublicSamples: () => Promise<void>;
}

const EVENT_CATS: EventCategory[] = ['religious', 'kermes', 'youth', 'women', 'meeting', 'education'];

export function AssociationPage({
  t,
  lang,
  isAdmin,
  publicConfig,
  privateConfig,
  events,
  syncLogs,
  githubStatus,
  onSavePublicConfig,
  onSavePrivateConfig,
  onSaveEvent,
  onDeleteEvent,
  onDownloadJsonBackup,
  onSeedPublicSamples,
}: AssociationPageProps) {
  const [pubDraft, setPubDraft] = useState<PublicConfig>(publicConfig);
  const [privDraft, setPrivDraft] = useState<PrivateConfig>(privateConfig);
  const [savingPub, setSavingPub] = useState(false);
  const [savingPriv, setSavingPriv] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [evtModalOpen, setEvtModalOpen] = useState(false);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtCat, setEvtCat] = useState<EventCategory>('religious');
  const [evtDate, setEvtDate] = useState(todayIso());
  const [evtTime, setEvtTime] = useState('19:00');
  const [evtLocation, setEvtLocation] = useState('Massiefen 1, 51399 Burscheid');
  const [evtDesc, setEvtDesc] = useState('');

  useEffect(() => {
    setPubDraft(publicConfig);
  }, [publicConfig]);

  useEffect(() => {
    setPrivDraft(privateConfig);
  }, [privateConfig]);

  const handleSavePub = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPub(true);
    try {
      await onSavePublicConfig(pubDraft);
    } finally {
      setSavingPub(false);
    }
  };

  const handleSavePriv = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPriv(true);
    try {
      await onSavePrivateConfig(privDraft);
    } finally {
      setSavingPriv(false);
    }
  };

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evtTitle.trim()) return;
    await onSaveEvent({
      title: evtTitle.trim(),
      category: evtCat,
      date: evtDate,
      time: evtTime.trim(),
      location: evtLocation.trim(),
      description: evtDesc.trim(),
    });
    setEvtModalOpen(false);
    setEvtTitle('');
    setEvtDesc('');
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedPublicSamples();
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="pb-4 border-b border-[#E2E5E9]">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#14181F]">
          {t.assocTitle}
        </h1>
        <p className="text-sm text-[#525B68] mt-1">{t.assocSubtitle}</p>
      </div>

      {/* Events Calendar Section (Visible to all, editable by admin) */}
      <section className="bg-white border border-[#E2E5E9]">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-[#E2E5E9]">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#C81018]" />
            <h2 className="text-base font-semibold text-[#14181F]">{t.eventsManageTitle}</h2>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setEvtModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#C81018] hover:bg-[#A10D13] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.addEventBtn}
            </button>
          )}
        </div>
        {events.length === 0 ? (
          <p className="p-6 text-sm text-[#525B68]">{t.noRecordsLabel}</p>
        ) : (
          <div className="divide-y divide-[#E2E5E9]">
            {[...events]
              .sort((a, b) => a.date.localeCompare(b.date))
              .map((ev) => (
                <div key={ev.id} className="px-6 py-4 flex items-center justify-between gap-4">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs text-[#525B68]">
                      {t.evtCategories[ev.category]} ·{' '}
                      <span className="font-mono tabular-nums" dir="ltr">
                        {formatDateDisplay(ev.date, lang)}
                        {ev.time ? ` ${ev.time}` : ''}
                      </span>
                      {ev.location ? ` · ${ev.location}` : ''}
                    </p>
                    <h3 className="text-sm font-semibold text-[#14181F]">{ev.title}</h3>
                    {ev.description && <p className="text-xs text-[#525B68]">{ev.description}</p>}
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(t.confirmDelete)) onDeleteEvent(ev.id);
                      }}
                      className="p-1.5 text-[#525B68] hover:text-[#C81018] hover:bg-[#FDF2F2] shrink-0 cursor-pointer"
                      title={t.deleteBtn}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
          </div>
        )}
      </section>

      {/* Admin-only Configuration Forms */}
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* Public Contact & Prayer Times */}
          <form onSubmit={handleSavePub} className="bg-white border border-[#E2E5E9] p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#14181F] pb-3 border-b border-[#E2E5E9]">
              {t.publicDataTitle}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">Verein (Kurzname)</label>
                <input
                  type="text"
                  required
                  value={pubDraft.clubName}
                  onChange={(e) => setPubDraft({ ...pubDraft, clubName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">{t.phoneLabel}</label>
                <input
                  type="text"
                  required
                  value={pubDraft.phone}
                  onChange={(e) => setPubDraft({ ...pubDraft, phone: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] font-mono"
                  dir="ltr"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525B68] mb-1">Offizieller Name</label>
              <input
                type="text"
                required
                value={pubDraft.legalName}
                onChange={(e) => setPubDraft({ ...pubDraft, legalName: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">Straße</label>
                <input
                  type="text"
                  required
                  value={pubDraft.street}
                  onChange={(e) => setPubDraft({ ...pubDraft, street: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">PLZ / Ort</label>
                <input
                  type="text"
                  required
                  value={pubDraft.postalCity}
                  onChange={(e) => setPubDraft({ ...pubDraft, postalCity: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">{t.emailLabel}</label>
                <input
                  type="email"
                  value={pubDraft.publicEmail}
                  onChange={(e) => setPubDraft({ ...pubDraft, publicEmail: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">{t.prayerCityLabel}</label>
                <input
                  type="text"
                  value={pubDraft.prayerCity}
                  onChange={(e) => setPubDraft({ ...pubDraft, prayerCity: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525B68] mb-1">{t.openingHoursLabel}</label>
              <input
                type="text"
                value={pubDraft.openingHours}
                onChange={(e) => setPubDraft({ ...pubDraft, openingHours: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#525B68] mb-1">{t.ibanLabel}</label>
                <input
                  type="text"
                  value={pubDraft.iban}
                  onChange={(e) => setPubDraft({ ...pubDraft, iban: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] font-mono"
                  dir="ltr"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">{t.bicLabel}</label>
                <input
                  type="text"
                  value={pubDraft.bic}
                  onChange={(e) => setPubDraft({ ...pubDraft, bic: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9] font-mono"
                  dir="ltr"
                />
              </div>
            </div>

            {/* Prayer Times */}
            <div className="pt-3 border-t border-[#E2E5E9]">
              <p className="text-xs font-semibold text-[#14181F] mb-2">{t.prayerTimesTitle}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha', 'jumuah1', 'jumuah2'] as const).map((k) => (
                  <div key={k}>
                    <label className="block text-[11px] text-[#525B68] mb-0.5">
                      {k === 'jumuah1' ? 'Cuma 1' : k === 'jumuah2' ? 'Cuma 2' : t[k]}
                    </label>
                    <input
                      type="text"
                      value={pubDraft.prayerTimes[k]}
                      onChange={(e) =>
                        setPubDraft({
                          ...pubDraft,
                          prayerTimes: { ...pubDraft.prayerTimes, [k]: e.target.value },
                        })
                      }
                      className="w-full px-2 py-1.5 text-xs font-mono border border-[#E2E5E9]"
                      dir="ltr"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#525B68] mb-1">{t.funeralFundNoteLabel}</label>
              <textarea
                rows={2}
                value={pubDraft.funeralFundNote}
                onChange={(e) => setPubDraft({ ...pubDraft, funeralFundNote: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
              />
            </div>

            <button
              type="submit"
              disabled={savingPub}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#C81018] disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {savingPub ? t.savingBtn : t.saveBtn}
            </button>
          </form>

          {/* Private Finanzamt / Registry Config */}
          <div className="space-y-6">
            <form onSubmit={handleSavePriv} className="bg-white border border-[#E2E5E9] p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#14181F] pb-3 border-b border-[#E2E5E9]">
                {t.taxDataTitle}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.steuernummerLabel}</label>
                  <input
                    type="text"
                    value={privDraft.steuernummer}
                    onChange={(e) => setPrivDraft({ ...privDraft, steuernummer: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] font-mono"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.finanzamtLabel}</label>
                  <input
                    type="text"
                    value={privDraft.finanzamt}
                    onChange={(e) => setPrivDraft({ ...privDraft, finanzamt: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.vereinsregisterLabel}</label>
                  <input
                    type="text"
                    value={privDraft.vereinsregister}
                    onChange={(e) => setPrivDraft({ ...privDraft, vereinsregister: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.amtsgerichtLabel}</label>
                  <input
                    type="text"
                    value={privDraft.amtsgericht}
                    onChange={(e) => setPrivDraft({ ...privDraft, amtsgericht: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.freistellungDatumLabel}</label>
                  <input
                    type="date"
                    value={privDraft.freistellungDatum}
                    onChange={(e) => setPrivDraft({ ...privDraft, freistellungDatum: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.freistellungZeitraumLabel}</label>
                  <input
                    type="text"
                    value={privDraft.freistellungZeitraum}
                    onChange={(e) => setPrivDraft({ ...privDraft, freistellungZeitraum: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">{t.beguenstigterZweckLabel}</label>
                <input
                  type="text"
                  value={privDraft.beguenstigterZweck}
                  onChange={(e) => setPrivDraft({ ...privDraft, beguenstigterZweck: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#E2E5E9]">
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.vorsitzenderLabel}</label>
                  <input
                    type="text"
                    value={privDraft.vorsitzenderName}
                    onChange={(e) => setPrivDraft({ ...privDraft, vorsitzenderName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.kassiererLabel}</label>
                  <input
                    type="text"
                    value={privDraft.kassiererName}
                    onChange={(e) => setPrivDraft({ ...privDraft, kassiererName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.imamLabel}</label>
                  <input
                    type="text"
                    value={privDraft.imamName}
                    onChange={(e) => setPrivDraft({ ...privDraft, imamName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingPriv}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#14181F] hover:bg-[#C81018] disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingPriv ? t.savingBtn : t.saveBtn}
              </button>
            </form>

            {/* GitHub Sync & Backup Logs */}
            <section className="bg-white border border-[#E2E5E9] p-6 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E2E5E9]">
                <div className="flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-[#C81018]" />
                  <h2 className="text-base font-semibold text-[#14181F]">{t.syncHistoryTitle}</h2>
                </div>
                <button
                  type="button"
                  onClick={onDownloadJsonBackup}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#14181F] border border-[#E2E5E9] hover:bg-[#F1F3F6] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {t.downloadBackup}
                </button>
              </div>

              <div className="text-xs text-[#525B68] bg-[#F8F9FA] border border-[#E2E5E9] p-3">
                {githubStatus.configured ? (
                  <span>
                    <strong className="text-[#15803D]">{t.githubConnected}</strong> ·{' '}
                    <span className="font-mono">{githubStatus.repo}</span> ({githubStatus.branch})
                  </span>
                ) : (
                  <span>{t.githubNotConfigured}</span>
                )}
              </div>

              {syncLogs.length === 0 ? (
                <p className="text-xs text-[#525B68]">{t.noSyncLogs}</p>
              ) : (
                <div className="divide-y divide-[#E2E5E9] border border-[#E2E5E9] text-xs">
                  {syncLogs.slice(0, 6).map((log) => (
                    <div key={log.id} className="px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-[#14181F]">
                        {log.status.toUpperCase()} · {log.summary || `${log.memberCount} / ${log.txCount}`}
                      </span>
                      {log.commitSha && (
                        <span className="font-mono text-[#525B68]">{log.commitSha.slice(0, 7)}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-3 border-t border-[#E2E5E9] flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#525B68] max-w-sm">{t.seedSampleHint}</p>
                <button
                  type="button"
                  onClick={handleSeed}
                  disabled={seeding}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#14181F] border border-[#E2E5E9] hover:bg-[#F1F3F6] disabled:opacity-60 cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5" />
                  {t.seedSampleBtn}
                </button>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Add Event Modal */}
      {evtModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white border border-[#E2E5E9] w-full max-w-lg">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E5E9]">
              <h3 className="text-base font-semibold text-[#14181F]">{t.addEventBtn}</h3>
              <button
                type="button"
                onClick={() => setEvtModalOpen(false)}
                className="text-[#525B68] hover:text-[#14181F] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddEvent} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">{t.titleLabel}</label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={evtTitle}
                  onChange={(e) => setEvtTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.categoryLabel}</label>
                  <select
                    value={evtCat}
                    onChange={(e) => setEvtCat(e.target.value as EventCategory)}
                    className="w-full px-2 py-2 text-sm border border-[#E2E5E9] bg-white"
                  >
                    {EVENT_CATS.map((c) => (
                      <option key={c} value={c}>
                        {t.evtCategories[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.dateLabel}</label>
                  <input
                    type="date"
                    required
                    value={evtDate}
                    onChange={(e) => setEvtDate(e.target.value)}
                    className="w-full px-2 py-2 text-sm border border-[#E2E5E9] tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#525B68] mb-1">{t.timeLabel}</label>
                  <input
                    type="text"
                    value={evtTime}
                    onChange={(e) => setEvtTime(e.target.value)}
                    className="w-full px-2 py-2 text-sm border border-[#E2E5E9] font-mono"
                    dir="ltr"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">{t.locationLabel}</label>
                <input
                  type="text"
                  maxLength={160}
                  value={evtLocation}
                  onChange={(e) => setEvtLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#525B68] mb-1">{t.descriptionLabel}</label>
                <textarea
                  rows={2}
                  maxLength={1200}
                  value={evtDesc}
                  onChange={(e) => setEvtDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#E2E5E9]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E5E9]">
                <button
                  type="button"
                  onClick={() => setEvtModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium border border-[#E2E5E9] cursor-pointer"
                >
                  {t.cancelBtn}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#C81018] hover:bg-[#A10D13] cursor-pointer"
                >
                  {t.saveBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
