import { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { formatCurrency } from '../lib/format';
import { isTeaHouseCategory } from '../lib/pdf';
import type { CashTransaction, Language } from '../types';

export type StatsSeriesKey =
  | 'all'
  | 'tea_house'
  | 'contribution_cash'
  | 'contribution_bank'
  | 'donation'
  | 'expenses';

interface KasseStatsPanelProps {
  lang: Language;
  year: number;
  transactions: CashTransaction[];
}

const MONTH_SHORT: Record<Language, string[]> = {
  tr: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
  de: ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'],
  ar: ['ينا', 'فبر', 'مار', 'أبر', 'ماي', 'يون', 'يول', 'أغس', 'سبت', 'أكت', 'نوف', 'ديس'],
};

const SERIES_META: Record<
  StatsSeriesKey,
  { color: string; label: Record<Language, string> }
> = {
  all: {
    color: '#0B2D59',
    label: { tr: 'Tüm Hepsi (Gelir / Gider / Net)', de: 'Alle (Gesamt)', ar: 'الكل' },
  },
  tea_house: {
    color: '#D97706',
    label: { tr: 'Çay Ocağı (Net)', de: 'Teestube (Netto)', ar: 'المقهى' },
  },
  contribution_cash: {
    color: '#15803D',
    label: { tr: 'Elden Aidat', de: 'Beitrag Bar', ar: 'اشتراك نقدي' },
  },
  contribution_bank: {
    color: '#0284C7',
    label: { tr: 'Banka Aidatları', de: 'Beitrag Bank', ar: 'اشتراك بنكي' },
  },
  donation: {
    color: '#7C3AED',
    label: { tr: 'Bağışlar', de: 'Spenden', ar: 'التبرعات' },
  },
  expenses: {
    color: '#E3010B',
    label: { tr: 'Giderler', de: 'Ausgaben', ar: 'المصروفات' },
  },
};

function computeMonthlySeries(yearTxs: CashTransaction[], key: StatsSeriesKey): number[] {
  return Array.from({ length: 12 }, (_, idx) => {
    const m = idx + 1;
    const list = yearTxs.filter((tx) => tx.month === m);
    if (key === 'tea_house') {
      const inc = list.filter((x) => x.type === 'income' && x.category === 'tea_house').reduce((s, x) => s + x.amount, 0);
      const exp = list.filter((x) => x.type === 'expense' && x.category === 'canteen_expense').reduce((s, x) => s + x.amount, 0);
      return inc - exp;
    }
    if (key === 'contribution_cash') {
      return list.filter((x) => x.type === 'income' && x.category === 'contribution_cash').reduce((s, x) => s + x.amount, 0);
    }
    if (key === 'contribution_bank') {
      return list.filter((x) => x.type === 'income' && x.category === 'contribution_bank').reduce((s, x) => s + x.amount, 0);
    }
    if (key === 'donation') {
      return list.filter((x) => x.type === 'income' && x.category === 'donation').reduce((s, x) => s + x.amount, 0);
    }
    if (key === 'expenses') {
      return list.filter((x) => x.type === 'expense').reduce((s, x) => s + x.amount, 0);
    }
    // all -> net income - expense
    const inc = list.filter((x) => x.type === 'income').reduce((s, x) => s + x.amount, 0);
    const exp = list.filter((x) => x.type === 'expense').reduce((s, x) => s + x.amount, 0);
    return inc - exp;
  });
}

export function KasseStatsPanel({ lang, year, transactions }: KasseStatsPanelProps) {
  const [selected, setSelected] = useState<StatsSeriesKey>('all');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const yearTxs = useMemo(() => transactions.filter((tx) => tx.year === year), [transactions, year]);

  const activeSeries = useMemo(() => {
    if (selected === 'all') {
      return [
        { key: 'tea_house' as const, data: computeMonthlySeries(yearTxs, 'tea_house'), color: SERIES_META.tea_house.color, label: SERIES_META.tea_house.label[lang] },
        { key: 'contribution_cash' as const, data: computeMonthlySeries(yearTxs, 'contribution_cash'), color: SERIES_META.contribution_cash.color, label: SERIES_META.contribution_cash.label[lang] },
        { key: 'contribution_bank' as const, data: computeMonthlySeries(yearTxs, 'contribution_bank'), color: SERIES_META.contribution_bank.color, label: SERIES_META.contribution_bank.label[lang] },
        { key: 'donation' as const, data: computeMonthlySeries(yearTxs, 'donation'), color: SERIES_META.donation.color, label: SERIES_META.donation.label[lang] },
        { key: 'expenses' as const, data: computeMonthlySeries(yearTxs, 'expenses'), color: SERIES_META.expenses.color, label: SERIES_META.expenses.label[lang] },
      ];
    }
    return [
      {
        key: selected,
        data: computeMonthlySeries(yearTxs, selected),
        color: SERIES_META[selected].color,
        label: SERIES_META[selected].label[lang],
      },
    ];
  }, [yearTxs, selected, lang]);

  const totals = useMemo(() => {
    const teaIn = yearTxs.filter((x) => x.type === 'income' && x.category === 'tea_house').reduce((s, x) => s + x.amount, 0);
    const teaOut = yearTxs.filter((x) => x.type === 'expense' && isTeaHouseCategory(x.category)).reduce((s, x) => s + x.amount, 0);
    const cash = yearTxs.filter((x) => x.type === 'income' && x.category === 'contribution_cash').reduce((s, x) => s + x.amount, 0);
    const bank = yearTxs.filter((x) => x.type === 'income' && x.category === 'contribution_bank').reduce((s, x) => s + x.amount, 0);
    const donation = yearTxs.filter((x) => x.type === 'income' && x.category === 'donation').reduce((s, x) => s + x.amount, 0);
    const exp = yearTxs.filter((x) => x.type === 'expense').reduce((s, x) => s + x.amount, 0);
    return { teaNet: teaIn - teaOut, cash, bank, donation, exp };
  }, [yearTxs]);

  // SVG chart dimensions
  const width = 820;
  const height = 310;
  const padL = 62;
  const padR = 24;
  const padT = 20;
  const padB = 38;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allValues = activeSeries.flatMap((s) => s.data);
  const rawMin = Math.min(0, ...allValues);
  const rawMax = Math.max(100, ...allValues);
  const span = Math.max(1, rawMax - rawMin);

  const xFor = (i: number) => padL + (i / 11) * plotW;
  const yFor = (val: number) => padT + plotH - ((val - rawMin) / span) * plotH;

  const yTicks = 4;
  const tickValues = Array.from({ length: yTicks + 1 }, (_, i) => rawMin + (span * i) / yTicks);

  return (
    <section className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E5E9]">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-[#E3010B]" />
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#14181F]">
              {lang === 'de'
                ? `Kassenstatistik ${year}`
                : lang === 'ar'
                ? `إحصائيات الصندوق ${year}`
                : `Kasa İstatistikleri (${year})`}
            </h2>
            <p className="text-xs text-[#525B68]">
              {lang === 'de'
                ? 'Monatliche Entwicklung als Liniendiagramm'
                : lang === 'ar'
                ? 'مخطط خطي شهري لجميع الإيرادات والمصروفات'
                : 'Seçilen kategoriye göre aylık çizgisel grafik görünümü'}
            </p>
          </div>
        </div>

        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value as StatsSeriesKey)}
          className="px-3.5 py-2 text-sm font-semibold bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl text-[#14181F]"
        >
          {(Object.keys(SERIES_META) as StatsSeriesKey[]).map((key) => (
            <option key={key} value={key}>
              {SERIES_META[key].label[lang]}
            </option>
          ))}
        </select>
      </div>

      {/* Summary Chips */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
        {[
          { k: 'tea_house' as const, val: totals.teaNet },
          { k: 'contribution_cash' as const, val: totals.cash },
          { k: 'contribution_bank' as const, val: totals.bank },
          { k: 'donation' as const, val: totals.donation },
          { k: 'expenses' as const, val: -totals.exp },
        ].map((item) => (
          <button
            key={item.k}
            type="button"
            onClick={() => setSelected(item.k)}
            className={`text-start p-3 rounded-xl border transition-all cursor-pointer ${
              selected === item.k
                ? 'bg-[#F8F9FA] border-[#14181F]'
                : 'bg-white border-[#E2E5E9] hover:bg-[#F8F9FA]'
            }`}
          >
            <span className="flex items-center gap-1.5 text-[11px] text-[#525B68]">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: SERIES_META[item.k].color }}
              />
              <span className="truncate">{SERIES_META[item.k].label[lang]}</span>
            </span>
            <p className="font-mono text-sm font-bold text-[#14181F] mt-1 tabular-nums">
              {formatCurrency(item.val, lang)}
            </p>
          </button>
        ))}
      </div>

      {/* Responsive SVG Line Chart */}
      <div className="w-full overflow-x-auto bg-[#F8F9FA]/60 border border-[#E2E5E9] rounded-2xl p-3">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full min-w-[540px] h-auto">
          {/* Gridlines */}
          {tickValues.map((tv, idx) => {
            const y = yFor(tv);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#E2E5E9"
                  strokeDasharray={tv === 0 ? undefined : '4 4'}
                  strokeWidth={tv === 0 ? 1.5 : 1}
                />
                <text
                  x={padL - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#525B68] text-[10px] font-mono"
                >
                  {Math.round(tv)}€
                </text>
              </g>
            );
          })}

          {/* X-axis month labels */}
          {MONTH_SHORT[lang].map((mLabel, i) => (
            <text
              key={mLabel}
              x={xFor(i)}
              y={height - 12}
              textAnchor="middle"
              className={`text-[11px] font-semibold ${hoveredIdx === i ? 'fill-[#E3010B]' : 'fill-[#525B68]'}`}
            >
              {mLabel}
            </text>
          ))}

          {/* Series polylines & points */}
          {activeSeries.map((s) => {
            const pts = s.data.map((v, i) => `${xFor(i)},${yFor(v)}`).join(' ');
            return (
              <g key={s.key}>
                <polyline
                  fill="none"
                  stroke={s.color}
                  strokeWidth={selected === 'all' ? 2.4 : 3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={pts}
                />
                {s.data.map((v, i) => (
                  <circle
                    key={i}
                    cx={xFor(i)}
                    cy={yFor(v)}
                    r={hoveredIdx === i ? 5 : 3.5}
                    fill="#FFFFFF"
                    stroke={s.color}
                    strokeWidth={2}
                    onMouseEnter={() => setHoveredIdx(i)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <title>{`${s.label} · ${MONTH_SHORT[lang][i]}: ${formatCurrency(v, lang)}`}</title>
                  </circle>
                ))}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-xs">
        {activeSeries.map((s) => (
          <div key={s.key} className="inline-flex items-center gap-1.5 font-semibold text-[#14181F]">
            <span className="w-3 h-1 rounded-full" style={{ backgroundColor: s.color }} />
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      {/* Monthly Table */}
      <div className="overflow-x-auto border border-[#E2E5E9] rounded-xl">
        <table className="w-full text-xs border-collapse min-w-[520px]">
          <thead>
            <tr className="bg-[#F8F9FA] border-b border-[#E2E5E9] text-[#525B68]">
              <th className="py-2 px-3 text-start">{lang === 'de' ? 'Monat' : lang === 'ar' ? 'الشهر' : 'Ay'}</th>
              {activeSeries.map((s) => (
                <th key={s.key} className="py-2 px-3 text-end" style={{ color: s.color }}>
                  {s.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E5E9]">
            {MONTH_SHORT[lang].map((mLabel, i) => (
              <tr key={mLabel} className="hover:bg-[#F8F9FA]">
                <td className="py-2 px-3 font-semibold text-[#14181F]">{mLabel}</td>
                {activeSeries.map((s) => (
                  <td key={s.key} className="py-2 px-3 text-end font-mono tabular-nums text-[#14181F]">
                    {formatCurrency(s.data[i], lang)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
