import { Clock, History, RotateCcw, Trash2, User } from 'lucide-react';
import type { Language, RevisionEntry } from '../types';

interface RevisionsPageProps {
  lang: Language;
  revisions: RevisionEntry[];
  canManage: boolean;
  onRestore: (entry: RevisionEntry) => void;
  onDelete: (id: string) => void;
  onCreateManualSnapshot: () => void;
}

export function RevisionsPage({
  lang,
  revisions,
  canManage,
  onRestore,
  onDelete,
  onCreateManualSnapshot,
}: RevisionsPageProps) {
  const fmtDateTime = (iso: string) => {
    try {
      const d = new Date(iso);
      const locale = lang === 'de' ? 'de-DE' : lang === 'ar' ? 'ar-EG' : 'tr-TR';
      return d.toLocaleString(locale, {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const visibleRevisions = revisions.slice(0, 10);

  return (
    <div className="space-y-6">
      <section className="bg-white border border-[#E2E5E9] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-bold tracking-tight flex items-center gap-2.5">
            <History className="w-6 h-6 text-[#E3010B]" />
            <span>
              {lang === 'de'
                ? 'Revisionsverlauf & Wiederherstellung'
                : lang === 'ar'
                ? 'سجل المراجعات والاستعادة'
                : 'Revizyon Kayıtları & Geri Yükleme'}
            </span>
          </h1>
          <p className="text-sm text-[#525B68]">
            {lang === 'de'
              ? 'Die letzten 10 Speicher- und Änderungsstände mit Datum, Uhrzeit und Benutzer.'
              : lang === 'ar'
              ? 'آخر 10 تعديلات بالتاريخ والوقت والمستخدم مع إمكانية الاستعادة.'
              : 'Son 10 sürüm kaydı tarih, saat ve kullanıcı bilgisiyle listelenir. İstediğiniz kaydı tek tıkla geri yükleyebilirsiniz.'}
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={onCreateManualSnapshot}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#E3010B] hover:bg-[#B80009] rounded-xl cursor-pointer self-start sm:self-auto whitespace-nowrap"
          >
            <History className="w-4 h-4" />
            {lang === 'de'
              ? 'Stand jetzt sichern'
              : lang === 'ar'
              ? 'حفظ نسخة الآن'
              : 'Şimdi Revizyon Al'}
          </button>
        )}
      </section>

      {visibleRevisions.length === 0 ? (
        <section className="bg-white border border-[#E2E5E9] rounded-2xl p-12 text-center space-y-2">
          <History className="w-10 h-10 mx-auto text-[#E3010B]/40" />
          <p className="text-sm text-[#525B68]">
            {lang === 'de'
              ? 'Noch keine Revisionen vorhanden. Beim Speichern wird automatisch ein Stand angelegt.'
              : lang === 'ar'
              ? 'لا توجد مراجعات بعد. يتم حفظ نسخة تلقائياً عند الحفظ.'
              : 'Henüz revizyon kaydı yok. Kaydet butonuna bastığınızda veya değişiklik yapıldığında otomatik oluşturulur.'}
          </p>
        </section>
      ) : (
        <div className="bg-white border border-[#E2E5E9] rounded-2xl overflow-hidden divide-y divide-[#E2E5E9]">
          {visibleRevisions.map((rev, idx) => (
            <div
              key={rev.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F8F9FA]/70 transition-colors"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-[#F1F3F6] text-[#14181F]">
                    #{visibleRevisions.length - idx}
                  </span>
                  <span className="text-sm font-bold text-[#14181F]">{rev.action}</span>
                  <span className="inline-flex items-center gap-1 text-xs text-[#525B68] font-mono tabular-nums" dir="ltr">
                    <Clock className="w-3.5 h-3.5 text-[#E3010B]" />
                    {fmtDateTime(rev.timestamp)}
                  </span>
                </div>
                <p className="text-xs text-[#525B68]">{rev.summary}</p>
                <p className="text-xs text-[#525B68] inline-flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" />
                  <span className="font-medium text-[#14181F]">{rev.userName || rev.userEmail}</span>
                  <span dir="ltr">({rev.userEmail})</span>
                  <span className="uppercase text-[10px] font-bold text-[#E3010B]">{rev.userRole}</span>
                </p>
              </div>

              {canManage && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const msg =
                        lang === 'de'
                          ? `Stand vom ${fmtDateTime(rev.timestamp)} wirklich wiederherstellen?`
                          : lang === 'ar'
                          ? `هل تريد استعادة نسخة ${fmtDateTime(rev.timestamp)}؟`
                          : `${fmtDateTime(rev.timestamp)} tarihli revizyon geri yüklensin mi?`;
                      if (window.confirm(msg)) onRestore(rev);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#14181F] bg-white border border-[#E2E5E9] hover:border-[#E3010B] hover:text-[#E3010B] rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    {lang === 'de' ? 'Wiederherstellen' : lang === 'ar' ? 'استعادة' : 'Geri Yükle'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(rev.id)}
                    title={lang === 'de' ? 'Löschen' : lang === 'ar' ? 'حذف' : 'Sil'}
                    className="p-2 rounded-lg text-[#E3010B] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
