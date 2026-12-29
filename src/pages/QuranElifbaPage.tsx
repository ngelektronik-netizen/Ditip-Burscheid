import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Headphones,
  Loader2,
  Pause,
  Play,
  Volume2,
} from 'lucide-react';
import type { Language } from '../types';

interface QuranElifbaPageProps {
  lang: Language;
}

interface SurahMeta {
  number: number;
  name: string;
  englishName: string;
  numberOfAyahs: number;
  revelationType: string;
}

interface AyahItem {
  number: number; // global ayah number for audio
  numberInSurah: number;
  arabic: string;
  translation: string;
}

interface ElifbaLetter {
  name: string;
  ttsName: string;
  isolated: string;
  initial: string;
  medial: string;
  final: string;
  sound: string;
  type: 'kalin' | 'ince';
  tip: Record<Language, string>;
  haraka: { ustun: string; esre: string; otre: string };
}

interface ElifbaPracticeItem {
  ar: string;
  read: string;
  globalAyahNo?: number;
}

interface ElifbaPracticeLesson {
  id: string;
  title: Record<Language, string>;
  desc: Record<Language, string>;
  isSurah?: boolean;
  items: ElifbaPracticeItem[];
}

const TURKISH_SURAH_NAMES: Record<number, string> = {
  1: 'Fâtiha', 2: 'Bakara', 3: 'Âl-i İmrân', 4: 'Nisâ', 5: 'Mâide', 6: 'En’âm', 7: 'A’râf',
  8: 'Enfâl', 9: 'Tevbe', 10: 'Yûnus', 11: 'Hûd', 12: 'Yûsuf', 13: 'Ra’d', 14: 'İbrâhîm',
  15: 'Hicr', 16: 'Nahl', 17: 'İsrâ', 18: 'Kehf', 19: 'Meryem', 20: 'Tâ-Hâ', 21: 'Enbiyâ',
  22: 'Hac', 23: 'Mü’minûn', 24: 'Nûr', 25: 'Furkân', 26: 'Şuarâ', 27: 'Neml', 28: 'Kasas',
  29: 'Ankebût', 30: 'Rûm', 31: 'Lokmân', 32: 'Secde', 33: 'Ahzâb', 34: 'Sebe’', 35: 'Fâtır',
  36: 'Yâsîn', 37: 'Sâffât', 38: 'Sâd', 39: 'Zümer', 40: 'Mü’min', 41: 'Fussilet', 42: 'Şûrâ',
  43: 'Zuhruf', 44: 'Duhân', 45: 'Câsiye', 46: 'Ahkâf', 47: 'Muhammed', 48: 'Fetih', 49: 'Hucurât',
  50: 'Kâf', 51: 'Zâriyât', 52: 'Tûr', 53: 'Necm', 54: 'Kamer', 55: 'Rahmân', 56: 'Vâkıa',
  57: 'Hadîd', 58: 'Mücâdele', 59: 'Haşr', 60: 'Mümtehine', 61: 'Saf', 62: 'Cuma', 63: 'Münâfikûn',
  64: 'Tegâbün', 65: 'Talâk', 66: 'Tahrîm', 67: 'Mülk', 68: 'Kalem', 69: 'Hâkka', 70: 'Meâric',
  71: 'Nûh', 72: 'Cin', 73: 'Müzzemmil', 74: 'Müddessir', 75: 'Kıyâmet', 76: 'İnsân', 77: 'Mürselât',
  78: 'Nebe’', 79: 'Nâziât', 80: 'Abese', 81: 'Tekvîr', 82: 'İnfitâr', 83: 'Mutaffifîn', 84: 'İnşikâk',
  85: 'Bürûc', 86: 'Târık', 87: 'A’lâ', 88: 'Gâşiye', 89: 'Fecr', 90: 'Beled', 91: 'Şems',
  92: 'Leyl', 93: 'Duhâ', 94: 'İnşirâh', 95: 'Tîn', 96: 'Alak', 97: 'Kadir', 98: 'Beyyine',
  99: 'Zilzâl', 100: 'Âdiyât', 101: 'Kâria', 102: 'Tekâsür', 103: 'Asr', 104: 'Hümeze', 105: 'Fîl',
  106: 'Kureyş', 107: 'Mâûn', 108: 'Kevser', 109: 'Kâfirûn', 110: 'Nasr', 111: 'Tebbet', 112: 'İhlâs',
  113: 'Felak', 114: 'Nâs',
};

const RECITERS = [
  { id: 'ar.alafasy', label: 'Mishary Rashid Alafasy' },
  { id: 'ar.abdurrahmaansudais', label: 'Abdurrahman As-Sudais' },
  { id: 'ar.mahermuaiqly', label: 'Maher Al-Muaiqly' },
  { id: 'ar.husary', label: 'Mahmoud Khalil Al-Husary' },
];

const ELIFBA_LETTERS: ElifbaLetter[] = [
  { name: 'Elif', ttsName: 'أَلِف', isolated: 'ا', initial: 'ا', medial: 'ـا', final: 'ـا', sound: 'a / e', type: 'ince', tip: { tr: 'Boğazdan çıkar; kendisinden sonraya bitişmez.', de: 'Verbindet sich nicht mit dem nächsten Buchstaben.', ar: 'لا تتصل بما بعدها.' }, haraka: { ustun: 'اَ (e)', esre: 'اِ (i)', otre: 'اُ (ü)' } },
  { name: 'Be', ttsName: 'بَاء', isolated: 'ب', initial: 'بـ', medial: 'ـبـ', final: 'ـب', sound: 'b', type: 'ince', tip: { tr: 'İki dudak arasından çıkar; altında tek nokta vardır.', de: 'Lippenlaut mit einem Punkt unten.', ar: 'من الشفتين وتحتها نقطة.' }, haraka: { ustun: 'بَ (be)', esre: 'بِ (bi)', otre: 'بُ (bü)' } },
  { name: 'Te', ttsName: 'تَاء', isolated: 'ت', initial: 'تـ', medial: 'ـتـ', final: 'ـت', sound: 't', type: 'ince', tip: { tr: 'Dil ucu üst diş diplerine değer; üstte 2 nokta.', de: 'Mit zwei Punkten oben.', ar: 'فوقها نقطتان.' }, haraka: { ustun: 'تَ (te)', esre: 'تِ (ti)', otre: 'تُ (tü)' } },
  { name: 'Se', ttsName: 'ثَاء', isolated: 'ث', initial: 'ثـ', medial: 'ـثـ', final: 'ـث', sound: 's (peltek)', type: 'ince', tip: { tr: 'Dil ucu diş uçlarına değerek peltek okunur.', de: 'Sanftes englisches „th“.', ar: 'حرف لثوي.' }, haraka: { ustun: 'ثَ (se)', esre: 'ثِ (si)', otre: 'ثُ (sü)' } },
  { name: 'Cim', ttsName: 'جِيم', isolated: 'ج', initial: 'جـ', medial: 'ـجـ', final: 'ـج', sound: 'c', type: 'ince', tip: { tr: 'Dil ortası üst damağa değer; karnında tek nokta.', de: 'Wie deutsches „dsch“.', ar: 'في وسطها نقطة.' }, haraka: { ustun: 'جَ (ce)', esre: 'جِ (ci)', otre: 'جُ (cü)' } },
  { name: 'Ha', ttsName: 'حَاء', isolated: 'ح', initial: 'حـ', medial: 'ـحـ', final: 'ـح', sound: 'h (boğazdan)', type: 'ince', tip: { tr: 'Noktasızdır; boğaz ortasından nefesle çıkar.', de: 'Klares H aus dem Rachen, ohne Punkt.', ar: 'من وسط الحلق.' }, haraka: { ustun: 'حَ (ha)', esre: 'حِ (hi)', otre: 'حُ (hu)' } },
  { name: 'Hı', ttsName: 'خَاء', isolated: 'خ', initial: 'خـ', medial: 'ـخـ', final: 'ـخ', sound: 'h (hırıltılı)', type: 'kalin', tip: { tr: 'Kalın harftir; üstte tek nokta vardır.', de: 'Raues „ch“ wie in „Bach“.', ar: 'حرف مفخم فوقه نقطة.' }, haraka: { ustun: 'خَ (ha)', esre: 'خِ (hı)', otre: 'خُ (hu)' } },
  { name: 'Dal', ttsName: 'دَال', isolated: 'د', initial: 'د', medial: 'ـد', final: 'ـد', sound: 'd', type: 'ince', tip: { tr: 'Kendisinden sonraki harfe bitişmez.', de: 'Verbindet sich nicht nach links.', ar: 'لا تتصل بما بعدها.' }, haraka: { ustun: 'دَ (de)', esre: 'دِ (di)', otre: 'دُ (dü)' } },
  { name: 'Zel', ttsName: 'ذَال', isolated: 'ذ', initial: 'ذ', medial: 'ـذ', final: 'ـذ', sound: 'z (peltek)', type: 'ince', tip: { tr: 'Peltek z harfidir; sonraya bitişmez.', de: 'Stimmhaftes englisches „th“.', ar: 'حرف لثوي.' }, haraka: { ustun: 'ذَ (ze)', esre: 'ذِ (zi)', otre: 'ذُ (zü)' } },
  { name: 'Ra', ttsName: 'رَاء', isolated: 'ر', initial: 'ر', medial: 'ـر', final: 'ـر', sound: 'r', type: 'kalin', tip: { tr: 'Üstün ve ötrede kalın, esrede ince okunur.', de: 'Gerolltes R; verbindet sich nicht nach links.', ar: 'تفخم وتُرقق حسب حركتها.' }, haraka: { ustun: 'رَ (ra)', esre: 'رِ (ri)', otre: 'رُ (ru)' } },
  { name: 'Ze', ttsName: 'زَاي', isolated: 'ز', initial: 'ز', medial: 'ـز', final: 'ـز', sound: 'z', type: 'ince', tip: { tr: 'Keskin z sesidir; sonraya bitişmez.', de: 'Summendes S/Z; nicht nach links verbunden.', ar: 'لا تتصل بما بعدها.' }, haraka: { ustun: 'زَ (ze)', esre: 'زِ (zi)', otre: 'زُ (zü)' } },
  { name: 'Sin', ttsName: 'سِين', isolated: 'س', initial: 'سـ', medial: 'ـسـ', final: 'ـس', sound: 's', type: 'ince', tip: { tr: 'İnce ve keskin s sesidir; noktasızdır.', de: 'Scharfes dünnes S.', ar: 'ثلاث أسنان بدون نقاط.' }, haraka: { ustun: 'سَ (se)', esre: 'سِ (si)', otre: 'سُ (sü)' } },
  { name: 'Şın', ttsName: 'شِين', isolated: 'ش', initial: 'شـ', medial: 'ـشـ', final: 'ـش', sound: 'ş', type: 'ince', tip: { tr: 'Üstte 3 nokta bulunur; ş sesi verir.', de: 'Wie deutsches „sch“.', ar: 'فوقها ثلاث نقاط.' }, haraka: { ustun: 'شَ (şe)', esre: 'شِ (şi)', otre: 'شُ (şü)' } },
  { name: 'Sad', ttsName: 'صَاد', isolated: 'ص', initial: 'صـ', medial: 'ـصـ', final: 'ـص', sound: 's (kalın)', type: 'kalin', tip: { tr: 'Kalın s harfidir; dudaklar gerilmez.', de: 'Tiefer, kräftiger S-Laut.', ar: 'حرف مفخم.' }, haraka: { ustun: 'صَ (sa)', esre: 'صِ (sı)', otre: 'صُ (su)' } },
  { name: 'Dad', ttsName: 'ضَاد', isolated: 'ض', initial: 'ضـ', medial: 'ـضـ', final: 'ـض', sound: 'd (kalın)', type: 'kalin', tip: { tr: 'Kalın d harfidir; üstte tek nokta.', de: 'Tiefer D-Laut mit Punkt oben.', ar: 'حرف مفخم.' }, haraka: { ustun: 'ضَ (da)', esre: 'ضِ (dı)', otre: 'ضُ (du)' } },
  { name: 'Tı', ttsName: 'طَاء', isolated: 'ط', initial: 'طـ', medial: 'ـطـ', final: 'ـط', sound: 't (kalın)', type: 'kalin', tip: { tr: 'Kalın t harfidir.', de: 'Tiefer, kräftiger T-Laut.', ar: 'حرف مفخم.' }, haraka: { ustun: 'طَ (ta)', esre: 'طِ (tı)', otre: 'طُ (tu)' } },
  { name: 'Zı', ttsName: 'ظَاء', isolated: 'ظ', initial: 'ظـ', medial: 'ـظـ', final: 'ـظ', sound: 'z (kalın/peltek)', type: 'kalin', tip: { tr: 'Kalın ve peltek z sesidir.', de: 'Tiefer peltek Z-Laut.', ar: 'حرف لثوي مفخم.' }, haraka: { ustun: 'ظَ (za)', esre: 'ظِ (zı)', otre: 'ظُ (zu)' } },
  { name: 'Ayn', ttsName: 'عَيْن', isolated: 'ع', initial: 'عـ', medial: 'ـعـ', final: 'ـع', sound: 'a / ı (boğazdan)', type: 'ince', tip: { tr: 'Boğaz ortasından sıkılarak çıkar.', de: 'Kehlaut aus der Rachenmitte.', ar: 'من وسط الحلق.' }, haraka: { ustun: 'عَ (a)', esre: 'عِ (i)', otre: 'عُ (u)' } },
  { name: 'Gayn', ttsName: 'غَيْن', isolated: 'غ', initial: 'غـ', medial: 'ـغـ', final: 'ـغ', sound: 'ğ / g (kalın)', type: 'kalin', tip: { tr: 'Kalın gırtlak g sesidir; üstte nokta.', de: 'Wie weiches französisches R.', ar: 'حرف مفخم فوقه نقطة.' }, haraka: { ustun: 'غَ (ga)', esre: 'غِ (gı)', otre: 'غُ (gu)' } },
  { name: 'Fe', ttsName: 'فَاء', isolated: 'ف', initial: 'فـ', medial: 'ـفـ', final: 'ـف', sound: 'f', type: 'ince', tip: { tr: 'Üst ön dişler alt dudağa değer; tek nokta.', de: 'Wie deutsches F.', ar: 'فوقها نقطة واحدة.' }, haraka: { ustun: 'فَ (fe)', esre: 'فِ (fi)', otre: 'فُ (fü)' } },
  { name: 'Kaf', ttsName: 'قَاف', isolated: 'ق', initial: 'قـ', medial: 'ـقـ', final: 'ـق', sound: 'k (kalın)', type: 'kalin', tip: { tr: 'Küçük dilden çıkarılan kalın k harfidir; 2 nokta.', de: 'Tiefer K-Laut mit zwei Punkten.', ar: 'حرف مفخم فوقه نقطتان.' }, haraka: { ustun: 'قَ (ka)', esre: 'قِ (kı)', otre: 'قُ (ku)' } },
  { name: 'Kef', ttsName: 'كَاف', isolated: 'ك', initial: 'كـ', medial: 'ـكـ', final: 'ـك', sound: 'k', type: 'ince', tip: { tr: 'İnce k harfidir.', de: 'Helles K.', ar: 'حرف مرقق.' }, haraka: { ustun: 'كَ (ke)', esre: 'كِ (ki)', otre: 'كُ (kü)' } },
  { name: 'Lam', ttsName: 'لَام', isolated: 'ل', initial: 'لـ', medial: 'ـلـ', final: 'ـل', sound: 'l', type: 'ince', tip: { tr: 'İnce l sesidir.', de: 'Helles L.', ar: 'حرف مرقق.' }, haraka: { ustun: 'لَ (le)', esre: 'لِ (li)', otre: 'لُ (lü)' } },
  { name: 'Mim', ttsName: 'مِيم', isolated: 'م', initial: 'مـ', medial: 'ـمـ', final: 'ـم', sound: 'm', type: 'ince', tip: { tr: 'İki dudak kapanarak çıkar.', de: 'Lippenlaut M.', ar: 'من الشفتين.' }, haraka: { ustun: 'مَ (me)', esre: 'مِ (mi)', otre: 'مُ (mü)' } },
  { name: 'Nun', ttsName: 'نُون', isolated: 'ن', initial: 'نـ', medial: 'ـنـ', final: 'ـن', sound: 'n', type: 'ince', tip: { tr: 'Çanak içinde tek nokta vardır.', de: 'Wie deutsches N.', ar: 'فوقها نقطة واحدة.' }, haraka: { ustun: 'نَ (ne)', esre: 'نِ (ni)', otre: 'نُ (nü)' } },
  { name: 'Vav', ttsName: 'وَاو', isolated: 'و', initial: 'و', medial: 'ـو', final: 'ـو', sound: 'v', type: 'ince', tip: { tr: 'Dudaklar büzülür; sonraya bitişmez.', de: 'Wie englisches W; nicht nach links verbunden.', ar: 'لا تتصل بما بعدها.' }, haraka: { ustun: 'وَ (ve)', esre: 'وِ (vi)', otre: 'وُ (vü)' } },
  { name: 'He', ttsName: 'هَاء', isolated: 'ه', initial: 'هـ', medial: 'ـهـ', final: 'ـه', sound: 'h', type: 'ince', tip: { tr: 'Göğüsten yumuşak h sesi.', de: 'Weiches deutsches H.', ar: 'من أقصى الحلق.' }, haraka: { ustun: 'هَ (he)', esre: 'هِ (hi)', otre: 'هُ (hü)' } },
  { name: 'Ye', ttsName: 'يَاء', isolated: 'ي', initial: 'يـ', medial: 'ـيـ', final: 'ـي', sound: 'y', type: 'ince', tip: { tr: 'Altta 2 nokta bulunur.', de: 'Wie deutsches J.', ar: 'تحتها نقطتان.' }, haraka: { ustun: 'يَ (ye)', esre: 'يِ (yi)', otre: 'يُ (yü)' } },
];

const ELIFBA_PRACTICE_LESSONS: ElifbaPracticeLesson[] = [
  {
    id: 'haraka',
    title: { tr: 'Ders 1 · Harekeler (Üstün · Esre · Ötre)', de: 'Übung 1 · Vokalzeichen (Fatha · Kasra · Damma)', ar: 'الدرس 1 · الحركات (الفتحة · الكسرة · الضمة)' },
    desc: {
      tr: 'Üstün (ـَ) e/a, Esre (ـِ) i/ı, Ötre (ـُ) ü/u sesi verir. Sesli dinlemek için kelimenin üzerine dokunun.',
      de: 'Fatha (ـَ) = a/e, Kasra (ـِ) = i, Damma (ـُ) = u. Tippen Sie auf ein Wort zum Anhören.',
      ar: 'اضغط على أي كلمة للاستماع إلى النطق.',
    },
    items: [
      { ar: 'كَتَبَ', read: 'ke-te-be' },
      { ar: 'عَلِمَ', read: 'a-li-me' },
      { ar: 'خَلَقَ', read: 'ha-le-ka' },
      { ar: 'كُتِبَ', read: 'kü-ti-be' },
      { ar: 'قُرِئَ', read: 'ku-ri-e' },
      { ar: 'جَعَلَ', read: 'ce-a-le' },
    ],
  },
  {
    id: 'cezm_sedde',
    title: { tr: 'Ders 2 · Cezm ve Şedde', de: 'Übung 2 · Sukun (Cezm) & Schadda', ar: 'الدرس 2 · السكون والشدة' },
    desc: {
      tr: 'Cezm (ـْ) harfi harekesiz durdurur; Şedde (ـّ) harfi çift okutur. Dinlemek için üzerine dokunun.',
      de: 'Sukun stoppt den Buchstaben; Schadda verdoppelt ihn. Zum Anhören antippen.',
      ar: 'أمثلة على السكون والشدة.',
    },
    items: [
      { ar: 'اَبْ', read: 'eb' },
      { ar: 'مِنْ', read: 'min' },
      { ar: 'قُلْ', read: 'kul' },
      { ar: 'رَبَّ', read: 'rab-be' },
      { ar: 'اِنَّ', read: 'in-ne' },
      { ar: 'مَدَّ', read: 'med-de' },
    ],
  },
  {
    id: 'tenvin',
    title: { tr: 'Ders 3 · Tenvin (İki Üstün · İki Esre · İki Ötre)', de: 'Übung 3 · Tanwin (Doppelvokalzeichen)', ar: 'الدرس 3 · التنوين' },
    desc: {
      tr: 'İki üstün (en/an), iki esre (in/ın), iki ötre (ün/un) olarak sonuna “n” sesi ekler.',
      de: 'Doppelte Vokalzeichen fügen ein „n“ an das Wortende an.',
      ar: 'أمثلة على التنوين.',
    },
    items: [
      { ar: 'كِتَابًا', read: 'ki-tâ-ben' },
      { ar: 'بَابًا', read: 'bâ-ben' },
      { ar: 'قَلَمٍ', read: 'ka-le-min' },
      { ar: 'رَحِيمٍ', read: 'ra-hî-min' },
      { ar: 'عَلِيمٌ', read: 'a-lî-mün' },
      { ar: 'غَفُورٌ', read: 'ga-fû-run' },
    ],
  },
  {
    id: 'med',
    title: { tr: 'Ders 4 · Med (Uzatma) Harfleri', de: 'Übung 4 · Dehnung (Madd: ا · و · ي)', ar: 'الدرس 4 · حروف المد' },
    desc: {
      tr: 'ا (Elif), و (Vav) ve ي (Ye) harfleri kendinden önceki harekeyi bir elif miktarı uzatır.',
      de: 'Alif, Waw und Ya dehnen den vorherigen Vokal lang aus.',
      ar: 'أمثلة على حروف المد.',
    },
    items: [
      { ar: 'بَابٌ', read: 'bâ-bün' },
      { ar: 'نُورٌ', read: 'nû-run' },
      { ar: 'دِينٌ', read: 'dî-nün' },
      { ar: 'قَالَ', read: 'kâ-le' },
      { ar: 'يَقُولُ', read: 'ye-kû-lü' },
      { ar: 'كَرِيمٌ', read: 'ke-rî-mün' },
    ],
  },
  {
    id: 'ihlas',
    title: { tr: 'Ders 5 · İhlâs Sûresi (Sesli Alıştırma)', de: 'Übung 5 · Sure Al-Ichlas (mit Ton)', ar: 'الدرس 5 · سورة الإخلاص' },
    desc: {
      tr: 'Kur’an-ı Kerim okuyuşuyla ayet ayet dinlemek için üzerine dokunun.',
      de: 'Tippen Sie auf einen Vers, um ihn mit echter Koran-Rezitation zu hören.',
      ar: 'سورة الإخلاص بتلاوة صوتية.',
    },
    isSurah: true,
    items: [
      { ar: 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيمِ', read: 'Bismillâhirrahmânirrahîm', globalAyahNo: 1 },
      { ar: 'قُلْ هُوَ اللّٰهُ اَحَدٌ', read: 'Kul hüvallâhü ehad', globalAyahNo: 6222 },
      { ar: 'اَللّٰهُ الصَّمَدُ', read: 'Allâhüssamed', globalAyahNo: 6223 },
      { ar: 'لَمْ يَلِدْ وَلَمْ يُولَدْ', read: 'Lem yelid ve lem yûled', globalAyahNo: 6224 },
      { ar: 'وَلَمْ يَكُنْ لَهُ كُفُوًا اَحَدٌ', read: 'Ve lem yekün lehû küfüven ehad', globalAyahNo: 6225 },
    ],
  },
  {
    id: 'fatiha',
    title: { tr: 'Ders 6 · Fâtiha Sûresi (Sesli Alıştırma)', de: 'Übung 6 · Sure Al-Fatiha (mit Ton)', ar: 'الدرس 6 · سورة الفاتحة' },
    desc: {
      tr: 'Her ayetin üzerine tıklayarak gerçek tilavetten dinleyebilirsiniz.',
      de: 'Tippen Sie auf jeden Vers für die authentische Rezitation.',
      ar: 'سورة الفاتحة بتلاوة صوتية.',
    },
    isSurah: true,
    items: [
      { ar: 'بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيمِ', read: 'Bismillâhirrahmânirrahîm', globalAyahNo: 1 },
      { ar: 'اَلْحَمْدُ لِلّٰهِ رَبِّ الْعَالَمِينَ', read: 'Elhamdü lillâhi rabbil âlemîn', globalAyahNo: 2 },
      { ar: 'اَلرَّحْمٰنِ الرَّحِيمِ', read: 'Errahmânirrahîm', globalAyahNo: 3 },
      { ar: 'مَالِكِ يَوْمِ الدِّينِ', read: 'Mâliki yevmiddîn', globalAyahNo: 4 },
      { ar: 'اِيَّاكَ نَعْبُدُ وَاِيَّاكَ نَسْتَعِينُ', read: 'İyyâke na’büdü ve iyyâke nesta’în', globalAyahNo: 5 },
      { ar: 'اِهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ', read: 'İhdinessırâtal müstakîm', globalAyahNo: 6 },
      { ar: 'صِرَاطَ الَّذِينَ اَنْعَمْتَ عَلَيْهِمْ غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ', read: 'Sırâtallezîne en’amte aleyhim gayril mağdûbi aleyhim ve leddâllîn', globalAyahNo: 7 },
    ],
  },
];

function speakArabicViaBrowser(text: string, onDone?: () => void) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    onDone?.();
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'ar-SA';
    utter.rate = 0.78;
    const voices = window.speechSynthesis.getVoices();
    const arVoice = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
    if (arVoice) utter.voice = arVoice;
    utter.onend = () => onDone?.();
    utter.onerror = () => onDone?.();
    window.speechSynthesis.speak(utter);
  } catch {
    onDone?.();
  }
}

function formatAudioTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function QuranElifbaPage({ lang }: QuranElifbaPageProps) {
  const [innerTab, setInnerTab] = useState<'quran' | 'elifba'>('quran');
  const [quranMode, setQuranMode] = useState<'read' | 'audio'>('read');

  const [surahs, setSurahs] = useState<SurahMeta[]>([]);
  const [selectedSurah, setSelectedSurah] = useState<number>(1);
  const [translationEdition, setTranslationEdition] = useState<'tr.diyanet' | 'de.bubenheim' | 'none'>(
    lang === 'de' ? 'de.bubenheim' : lang === 'ar' ? 'none' : 'tr.diyanet',
  );
  const [arabicFontSize, setArabicFontSize] = useState<number>(28);
  const [ayahs, setAyahs] = useState<AyahItem[]>([]);
  const [loadingSurah, setLoadingSurah] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Audio player state
  const [reciter, setReciter] = useState<string>(RECITERS[0].id);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [playingAyahNo, setPlayingAyahNo] = useState<number | null>(null);
  const surahAudioRef = useRef<HTMLAudioElement | null>(null);
  const ayahAudioRef = useRef<HTMLAudioElement | null>(null);

  // Elifba state
  const [elifbaView, setElifbaView] = useState<'letters' | 'lessons'>('letters');
  const [activeLetter, setActiveLetter] = useState<ElifbaLetter>(ELIFBA_LETTERS[0]);
  const [activeLessonIdx, setActiveLessonIdx] = useState<number>(0);
  const [activeAudioKey, setActiveAudioKey] = useState<string | null>(null);
  const [isPlayingLessonSeq, setIsPlayingLessonSeq] = useState<boolean>(false);
  const elifbaAudioRef = useRef<HTMLAudioElement | null>(null);
  const seqCancelRef = useRef<boolean>(false);

  const stopElifbaAudio = () => {
    seqCancelRef.current = true;
    setIsPlayingLessonSeq(false);
    setActiveAudioKey(null);
    if (elifbaAudioRef.current) {
      elifbaAudioRef.current.pause();
      elifbaAudioRef.current.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  };

  const playElifbaAudio = (
    key: string,
    arabicText: string,
    globalAyahNo?: number,
  ): Promise<void> => {
    return new Promise((resolve) => {
      // Stop any surah/ayah audio from Quran tab
      if (surahAudioRef.current && !surahAudioRef.current.paused) {
        surahAudioRef.current.pause();
        setIsPlaying(false);
      }
      if (ayahAudioRef.current && !ayahAudioRef.current.paused) {
        ayahAudioRef.current.pause();
        setPlayingAyahNo(null);
      }
      if (elifbaAudioRef.current) {
        elifbaAudioRef.current.pause();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }

      setActiveAudioKey(key);

      const finish = () => {
        setActiveAudioKey((prev) => (prev === key ? null : prev));
        resolve();
      };

      const audioUrl = globalAyahNo
        ? `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${globalAyahNo}.mp3`
        : `https://translate.googleapis.com/translate_tts?ie=UTF-8&tl=ar&client=tw-ob&q=${encodeURIComponent(arabicText)}`;

      const audio = elifbaAudioRef.current || new Audio();
      elifbaAudioRef.current = audio;

      let settled = false;
      const doneOnce = () => {
        if (settled) return;
        settled = true;
        finish();
      };

      const fallbackToTts = () => {
        if (settled) return;
        speakArabicViaBrowser(arabicText, doneOnce);
      };

      audio.onended = doneOnce;
      audio.onerror = fallbackToTts;
      audio.src = audioUrl;
      audio.load();
      audio.play().catch(fallbackToTts);
    });
  };

  const handlePlayLessonSequence = async (lesson: ElifbaPracticeLesson) => {
    if (isPlayingLessonSeq) {
      stopElifbaAudio();
      return;
    }
    seqCancelRef.current = false;
    setIsPlayingLessonSeq(true);
    for (let i = 0; i < lesson.items.length; i += 1) {
      if (seqCancelRef.current) break;
      const item = lesson.items[i];
      await playElifbaAudio(`lesson-${lesson.id}-${i}`, item.ar, item.globalAyahNo);
      if (seqCancelRef.current) break;
      await new Promise((r) => window.setTimeout(r, 260));
    }
    setIsPlayingLessonSeq(false);
    setActiveAudioKey(null);
  };

  useEffect(() => {
    setTranslationEdition(lang === 'de' ? 'de.bubenheim' : lang === 'ar' ? 'none' : 'tr.diyanet');
  }, [lang]);

  // Fetch Surah list once
  useEffect(() => {
    let active = true;
    fetch('https://api.alquran.cloud/v1/surah')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('HTTP'))))
      .then((json: { data?: SurahMeta[] }) => {
        if (active && Array.isArray(json.data) && json.data.length > 0) {
          setSurahs(json.data);
        }
      })
      .catch(() => {
        if (!active) return;
        // Fallback minimal list (all 114 surah names in Turkish)
        const fallback: SurahMeta[] = Object.entries(TURKISH_SURAH_NAMES).map(([num, name]) => ({
          number: Number(num),
          name,
          englishName: name,
          numberOfAyahs: 0,
          revelationType: '',
        }));
        setSurahs(fallback);
      });
    return () => {
      active = false;
    };
  }, []);

  // Fetch selected Surah Arabic + optional translation
  useEffect(() => {
    let active = true;
    setLoadingSurah(true);
    setLoadError(null);
    const editions =
      translationEdition === 'none'
        ? 'quran-uthmani'
        : `quran-uthmani,${translationEdition}`;

    fetch(`https://api.alquran.cloud/v1/surah/${selectedSurah}/editions/${editions}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('HTTP'))))
      .then(
        (json: {
          data?:
            | { ayahs?: Array<{ number: number; numberInSurah: number; text: string }> }
            | Array<{ ayahs?: Array<{ number: number; numberInSurah: number; text: string }> }>;
        }) => {
          if (!active) return;
          const payload = Array.isArray(json.data) ? json.data : json.data ? [json.data] : [];
          const arList = payload[0]?.ayahs || [];
          const trList = payload[1]?.ayahs || [];
          const merged: AyahItem[] = arList.map((item, idx) => ({
            number: item.number,
            numberInSurah: item.numberInSurah,
            arabic: item.text,
            translation: trList[idx]?.text || '',
          }));
          setAyahs(merged);
        },
      )
      .catch(() => {
        if (!active) return;
        setLoadError(
          lang === 'de'
            ? 'Sure konnte nicht geladen werden. Bitte prüfen Sie die Internetverbindung.'
            : lang === 'ar'
            ? 'تعذر تحميل السورة. يرجى التحقق من الاتصال بالإنترنت.'
            : 'Sure yüklenemedi. Lütfen internet bağlantınızı kontrol edip tekrar deneyin.',
        );
        setAyahs([]);
      })
      .finally(() => {
        if (active) setLoadingSurah(false);
      });

    return () => {
      active = false;
    };
  }, [lang, selectedSurah, translationEdition]);

  // Reset surah audio when changing surah/reciter
  const surahAudioUrl = `https://cdn.islamic.network/quran/audio-surah/128/${reciter}/${selectedSurah}.mp3`;
  useEffect(() => {
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    if (surahAudioRef.current) {
      surahAudioRef.current.pause();
      surahAudioRef.current.currentTime = 0;
    }
  }, [reciter, selectedSurah]);

  const currentSurahMeta = useMemo(
    () => surahs.find((s) => s.number === selectedSurah),
    [selectedSurah, surahs],
  );

  const toggleSurahAudio = () => {
    const audio = surahAudioRef.current;
    if (!audio) return;
    if (ayahAudioRef.current) {
      ayahAudioRef.current.pause();
      setPlayingAyahNo(null);
    }
    if (audio.paused) {
      audio.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const playSingleAyah = (globalNo: number) => {
    if (surahAudioRef.current && !surahAudioRef.current.paused) {
      surahAudioRef.current.pause();
      setIsPlaying(false);
    }
    if (playingAyahNo === globalNo && ayahAudioRef.current && !ayahAudioRef.current.paused) {
      ayahAudioRef.current.pause();
      setPlayingAyahNo(null);
      return;
    }
    if (!ayahAudioRef.current) {
      ayahAudioRef.current = new Audio();
      ayahAudioRef.current.onended = () => setPlayingAyahNo(null);
      ayahAudioRef.current.onerror = () => setPlayingAyahNo(null);
    }
    ayahAudioRef.current.src = `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${globalNo}.mp3`;
    setPlayingAyahNo(globalNo);
    ayahAudioRef.current.play().catch(() => setPlayingAyahNo(null));
  };

  useEffect(() => {
    return () => {
      seqCancelRef.current = true;
      surahAudioRef.current?.pause();
      ayahAudioRef.current?.pause();
      elifbaAudioRef.current?.pause();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const formatSurahTitle = (num: number, fallback?: string) =>
    `${num}. ${TURKISH_SURAH_NAMES[num] || fallback || ''}`;

  return (
    <div
      data-color-id="quran-section"
      data-color-label="Kuran & Elifba Bölümü"
      className="space-y-5"
    >
      {/* Hidden Surah audio element */}
      <audio
        ref={surahAudioRef}
        src={surahAudioUrl}
        preload="none"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          if (selectedSurah < 114) setSelectedSurah((n) => n + 1);
        }}
      />

      {/* Inner Two Sub-Tabs: Kuran | Elifba */}
      <div
        data-color-id="quran-subtab-bar"
        data-color-label="Kuran & Elifba Alt Sekme Çubuğu"
        className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#E2E5E9] rounded-2xl p-3 sm:p-4"
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              stopElifbaAudio();
              setInnerTab('quran');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-xl border transition-colors cursor-pointer ${
              innerTab === 'quran'
                ? 'bg-[#15803D] text-white border-[#15803D]'
                : 'bg-[#F8F9FA] text-[#14181F] border-[#E2E5E9] hover:border-[#15803D]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>{lang === 'de' ? 'Koran' : lang === 'ar' ? 'القرآن الكريم' : 'Kuran'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              surahAudioRef.current?.pause();
              setIsPlaying(false);
              ayahAudioRef.current?.pause();
              setPlayingAyahNo(null);
              setInnerTab('elifba');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-bold rounded-xl border transition-colors cursor-pointer ${
              innerTab === 'elifba'
                ? 'bg-[#0B2D59] text-white border-[#0B2D59]'
                : 'bg-[#F8F9FA] text-[#14181F] border-[#E2E5E9] hover:border-[#0B2D59]'
            }`}
          >
            <GraduationCap className="w-4 h-4" />
            <span>{lang === 'de' ? 'Elifba (Lesen lernen)' : lang === 'ar' ? 'الألفباء' : 'Elifba (Elmalılı)'}</span>
          </button>
        </div>

        {innerTab === 'quran' && (
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F1F3F6] border border-[#E2E5E9]">
            <button
              type="button"
              onClick={() => setQuranMode('read')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                quranMode === 'read' ? 'bg-white text-[#14181F] shadow-xs' : 'text-[#525B68]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              {lang === 'de' ? 'Koran lesen' : lang === 'ar' ? 'قراءة' : 'Kuran Oku'}
            </button>
            <button
              type="button"
              onClick={() => setQuranMode('audio')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                quranMode === 'audio' ? 'bg-white text-[#15803D] shadow-xs' : 'text-[#525B68]'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              {lang === 'de' ? 'Audio-Koran' : lang === 'ar' ? 'القرآن الصوتي' : 'Sesli Kuran'}
            </button>
          </div>
        )}
      </div>

      {/* ================= KURAN TAB ================= */}
      {innerTab === 'quran' && (
        <div className="space-y-4">
          {/* Surah Selector & Controls */}
          <section
            data-color-id="quran-controls-card"
            data-color-label="Kuran Sure Seçim Kutusu"
            className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  disabled={selectedSurah <= 1}
                  onClick={() => setSelectedSurah((n) => Math.max(1, n - 1))}
                  className="p-2 rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] hover:bg-[#F1F3F6] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  aria-label="Previous Surah"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <select
                  value={selectedSurah}
                  onChange={(e) => setSelectedSurah(Number(e.target.value))}
                  className="px-3 py-2 text-sm font-bold text-[#14181F] bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl min-w-[180px] sm:min-w-[230px] cursor-pointer"
                >
                  {Array.from({ length: 114 }, (_, i) => i + 1).map((num) => {
                    const meta = surahs.find((s) => s.number === num);
                    return (
                      <option key={num} value={num}>
                        {formatSurahTitle(num, meta?.englishName)}
                        {meta?.name ? ` · ${meta.name}` : ''}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  disabled={selectedSurah >= 114}
                  onClick={() => setSelectedSurah((n) => Math.min(114, n + 1))}
                  className="p-2 rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] hover:bg-[#F1F3F6] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  aria-label="Next Surah"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={translationEdition}
                  onChange={(e) =>
                    setTranslationEdition(e.target.value as 'tr.diyanet' | 'de.bubenheim' | 'none')
                  }
                  className="px-2.5 py-2 text-xs font-semibold text-[#14181F] bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl cursor-pointer"
                >
                  <option value="tr.diyanet">Türkçe Meal (Diyanet)</option>
                  <option value="de.bubenheim">Deutsch (Bubenheim)</option>
                  <option value="none">{lang === 'de' ? 'Nur Arabisch' : lang === 'ar' ? 'العربية فقط' : 'Sadece Arapça'}</option>
                </select>

                <div className="inline-flex items-center border border-[#E2E5E9] rounded-xl overflow-hidden bg-[#F8F9FA]">
                  <button
                    type="button"
                    onClick={() => setArabicFontSize((s) => Math.max(20, s - 4))}
                    className="px-2.5 py-1.5 text-xs font-bold hover:bg-[#E2E5E9] cursor-pointer"
                  >
                    A-
                  </button>
                  <button
                    type="button"
                    onClick={() => setArabicFontSize((s) => Math.min(48, s + 4))}
                    className="px-2.5 py-1.5 text-xs font-bold border-s border-[#E2E5E9] hover:bg-[#E2E5E9] cursor-pointer"
                  >
                    A+
                  </button>
                </div>
              </div>
            </div>

            {/* Audio Recitation Bar (prominent in Sesli Kuran mode, compact option always available) */}
            {(quranMode === 'audio' || isPlaying) && (
              <div
                data-color-id="quran-audio-bar"
                data-color-label="Sesli Kuran Oynatıcı"
                className="rounded-2xl bg-[#F0FDF4] border border-[#15803D]/30 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={toggleSurahAudio}
                      className="w-11 h-11 rounded-full bg-[#15803D] hover:bg-[#166534] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                    >
                      {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ms-0.5" />}
                    </button>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#14181F] truncate">
                        {formatSurahTitle(selectedSurah, currentSurahMeta?.englishName)}
                      </p>
                      <p className="text-xs text-[#15803D] truncate">
                        {lang === 'de' ? 'Audio-Rezitation' : lang === 'ar' ? 'تلاوة صوتية' : 'Sesli Kuran Tilaveti'}
                      </p>
                    </div>
                  </div>

                  <select
                    value={reciter}
                    onChange={(e) => setReciter(e.target.value)}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#15803D]/30 rounded-xl text-[#14181F] cursor-pointer"
                  >
                    {RECITERS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-mono text-[#525B68] tabular-nums w-11" dir="ltr">
                    {formatAudioTime(currentTime)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={duration || 100}
                    value={Math.min(currentTime, duration || 100)}
                    onChange={(e) => {
                      const nextT = Number(e.target.value);
                      if (surahAudioRef.current) {
                        surahAudioRef.current.currentTime = nextT;
                        setCurrentTime(nextT);
                      }
                    }}
                    className="flex-1 accent-[#15803D] cursor-pointer"
                  />
                  <span className="text-[11px] font-mono text-[#525B68] tabular-nums w-11 text-end" dir="ltr">
                    {formatAudioTime(duration)}
                  </span>
                </div>
              </div>
            )}

            {quranMode === 'read' && !isPlaying && (
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setQuranMode('audio');
                    setTimeout(() => toggleSurahAudio(), 60);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-[#F0FDF4] text-[#15803D] border border-[#15803D]/30 hover:bg-[#DCFCE7] cursor-pointer"
                >
                  <Headphones className="w-3.5 h-3.5" />
                  {lang === 'de' ? 'Diese Sure anhören' : lang === 'ar' ? 'استمع إلى السورة' : 'Bu Sureyi Sesli Dinle'}
                </button>
              </div>
            )}
          </section>

          {/* Ayahs Display */}
          <section
            data-color-id="quran-reader-card"
            data-color-label="Kuran Okuma Alanı"
            className="bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-6 space-y-5"
          >
            <div className="text-center border-b border-[#E2E5E9] pb-4 space-y-1">
              <h2
                className="text-2xl sm:text-3xl font-bold text-[#14181F]"
                style={{ fontFamily: "'Amiri', 'IBM Plex Sans Arabic', serif" }}
                dir="rtl"
              >
                {currentSurahMeta?.name || ''}
              </h2>
              <p className="text-sm font-semibold text-[#15803D]">
                {formatSurahTitle(selectedSurah, currentSurahMeta?.englishName)}
                {ayahs.length > 0 ? ` · ${ayahs.length} ${lang === 'de' ? 'Verse' : lang === 'ar' ? 'آية' : 'Ayet'}` : ''}
              </p>
              {selectedSurah !== 9 && selectedSurah !== 1 && (
                <p
                  className="text-xl sm:text-2xl text-[#14181F] pt-3"
                  style={{ fontFamily: "'Amiri', 'IBM Plex Sans Arabic', serif" }}
                  dir="rtl"
                >
                  بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيمِ
                </p>
              )}
            </div>

            {loadingSurah ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-sm text-[#525B68]">
                <Loader2 className="w-6 h-6 animate-spin text-[#15803D]" />
                <span>{lang === 'de' ? 'Wird geladen...' : lang === 'ar' ? 'جارٍ التحميل...' : 'Sure yükleniyor...'}</span>
              </div>
            ) : loadError ? (
              <div className="py-10 text-center text-sm text-[#B91C1C]">{loadError}</div>
            ) : (
              <div className="divide-y divide-[#E2E5E9]">
                {ayahs.map((ayah) => {
                  const isAyahPlaying = playingAyahNo === ayah.number;
                  return (
                    <div key={ayah.number} className="py-4 sm:py-5 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-1.5 shrink-0 pt-1">
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#F0FDF4] border border-[#15803D]/30 text-[11px] font-bold text-[#15803D] tabular-nums">
                            {ayah.numberInSurah}
                          </span>
                          <button
                            type="button"
                            onClick={() => playSingleAyah(ayah.number)}
                            title={lang === 'de' ? 'Vers anhören' : lang === 'ar' ? 'استماع للآية' : 'Ayeti Dinle'}
                            className={`p-1.5 rounded-full border cursor-pointer transition-colors ${
                              isAyahPlaying
                                ? 'bg-[#15803D] text-white border-[#15803D]'
                                : 'bg-[#F8F9FA] text-[#525B68] border-[#E2E5E9] hover:border-[#15803D] hover:text-[#15803D]'
                            }`}
                          >
                            {isAyahPlaying ? <Pause className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                          </button>
                        </div>

                        <p
                          className="flex-1 text-end text-[#14181F] leading-[2.1]"
                          style={{
                            fontFamily: "'Amiri', 'IBM Plex Sans Arabic', serif",
                            fontSize: `${arabicFontSize}px`,
                          }}
                          dir="rtl"
                        >
                          {ayah.arabic}
                        </p>
                      </div>

                      {ayah.translation && (
                        <p className="text-sm text-[#374151] leading-relaxed ps-9">
                          {ayah.translation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================= ELIFBA TAB ================= */}
      {innerTab === 'elifba' && (
        <div className="space-y-5">
          <section
            data-color-id="elifba-header-card"
            data-color-label="Elifba Başlık Kartı"
            className="bg-white border border-[#E2E5E9] rounded-2xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-[#14181F]">
                {lang === 'de'
                  ? 'Elifba — Koran lesen lernen (Elmalılı-Methode)'
                  : lang === 'ar'
                  ? 'تعليم قراءة القرآن (الألفباء)'
                  : 'Elmalılı Usulü Elifba · Kur’an Öğreniyorum'}
              </h2>
              <p className="text-xs sm:text-sm text-[#525B68]">
                {lang === 'de'
                  ? 'Alle 28 Buchstaben mit ihren Formen, Vokalzeichen und Leseübungen.'
                  : lang === 'ar'
                  ? 'الحروف الهجائية وأشكالها والحركات وتدريبات القراءة.'
                  : '28 harfin başta, ortada ve sonda yazılışları, harekeler, cezm, şedde ve kısa sure alıştırmaları.'}
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F1F3F6] border border-[#E2E5E9]">
              <button
                type="button"
                onClick={() => {
                  stopElifbaAudio();
                  setElifbaView('letters');
                }}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                  elifbaView === 'letters' ? 'bg-white text-[#0B2D59] shadow-xs' : 'text-[#525B68]'
                }`}
              >
                {lang === 'de' ? '28 Buchstaben' : lang === 'ar' ? 'الحروف' : 'Harfler (28)'}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopElifbaAudio();
                  setElifbaView('lessons');
                }}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                  elifbaView === 'lessons' ? 'bg-white text-[#0B2D59] shadow-xs' : 'text-[#525B68]'
                }`}
              >
                {lang === 'de' ? 'Übungen' : lang === 'ar' ? 'التدريبات' : 'Hareke & Alıştırmalar'}
              </button>
            </div>
          </section>

          {elifbaView === 'letters' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Interactive 28-letter grid (RTL layout like traditional Elifba book) */}
              <div
                data-color-id="elifba-letters-grid"
                data-color-label="Elifba Harf Tablosu"
                className="lg:col-span-8 bg-white border border-[#E2E5E9] rounded-2xl p-4 sm:p-5"
              >
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2.5" dir="rtl">
                  {ELIFBA_LETTERS.map((letter) => {
                    const selected = activeLetter.name === letter.name;
                    const speaking = activeAudioKey === `letter-${letter.name}`;
                    return (
                      <button
                        key={letter.name}
                        type="button"
                        onClick={() => {
                          setActiveLetter(letter);
                          void playElifbaAudio(`letter-${letter.name}`, letter.ttsName);
                        }}
                        className={`relative flex flex-col items-center justify-center rounded-2xl border p-3 transition-all cursor-pointer ${
                          selected
                            ? 'bg-[#0B2D59] text-white border-[#0B2D59] shadow-sm scale-[1.03]'
                            : letter.type === 'kalin'
                            ? 'bg-[#FEF2F2]/60 text-[#14181F] border-[#E3010B]/25 hover:border-[#E3010B]'
                            : 'bg-[#F8F9FA] text-[#14181F] border-[#E2E5E9] hover:border-[#0B2D59]'
                        } ${speaking ? 'ring-2 ring-[#15803D] ring-offset-1' : ''}`}
                      >
                        {speaking && (
                          <Volume2 className="w-3 h-3 absolute top-1.5 start-1.5 text-[#86EFAC] animate-pulse" />
                        )}
                        <span
                          className="text-3xl leading-none"
                          style={{ fontFamily: "'Amiri', 'IBM Plex Sans Arabic', serif" }}
                        >
                          {letter.isolated}
                        </span>
                        <span
                          className={`text-[11px] font-semibold mt-1.5 ${
                            selected ? 'text-white/90' : 'text-[#525B68]'
                          }`}
                          dir="ltr"
                        >
                          {letter.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#525B68] mt-4">
                  {lang === 'de'
                    ? 'Rot markierte Kästchen = kräftige (kalın) Buchstaben · Tippen Sie auf jeden Buchstaben oder jede Form zum Anhören.'
                    : lang === 'ar'
                    ? 'المربعات الحمراء تشير إلى الحروف المفخمة. اضغط على أي حرف للاستماع.'
                    : 'Açık kırmızı kutular kalın (mufahham) harfleri gösterir · Sesli dinlemek için herhangi bir harfe, şekle veya harekeye dokunun.'}
                </p>
              </div>

              {/* Letter Detail Card */}
              <div
                data-color-id="elifba-letter-detail"
                data-color-label="Elifba Harf Detay Kartı"
                className="lg:col-span-4 bg-white border border-[#E2E5E9] rounded-2xl p-5 space-y-4 lg:sticky lg:top-24"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-[#14181F]">{activeLetter.name}</h3>
                    <p className="text-xs text-[#525B68]">
                      {lang === 'de' ? 'Laut' : lang === 'ar' ? 'الصوت' : 'Okunuşu'}:{' '}
                      <span className="font-semibold text-[#14181F]">{activeLetter.sound}</span> ·{' '}
                      <span
                        className={
                          activeLetter.type === 'kalin'
                            ? 'font-bold text-[#B91C1C]'
                            : 'font-bold text-[#15803D]'
                        }
                      >
                        {activeLetter.type === 'kalin'
                          ? lang === 'de' ? 'Kräftig (Kalın)' : 'Kalın Harf'
                          : lang === 'de' ? 'Fein (İnce)' : 'İnce Harf'}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void playElifbaAudio(`detail-${activeLetter.name}`, activeLetter.ttsName)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl text-white cursor-pointer shrink-0 transition-colors ${
                      activeAudioKey === `detail-${activeLetter.name}`
                        ? 'bg-[#15803D]'
                        : 'bg-[#0B2D59] hover:bg-[#E3010B]'
                    }`}
                  >
                    <Volume2 className={`w-4 h-4 ${activeAudioKey === `detail-${activeLetter.name}` ? 'animate-pulse' : ''}`} />
                    {lang === 'de' ? 'Hören' : lang === 'ar' ? 'استمع' : 'Dinle'}
                  </button>
                </div>

                <p className="text-xs text-[#525B68] leading-relaxed bg-[#F8F9FA] border border-[#E2E5E9] rounded-xl p-3">
                  {activeLetter.tip[lang]}
                </p>

                {/* 4 Clickable Vocal Letter Forms */}
                <div>
                  <p className="text-xs font-bold text-[#14181F] mb-2">
                    {lang === 'de' ? 'Schreibformen (antippen zum Hören)' : lang === 'ar' ? 'أشكال الحرف (اضغط للاستماع)' : 'Harfin Yazılış Şekilleri (sesli)'}
                  </p>
                  <div className="grid grid-cols-4 gap-2 text-center" dir="rtl">
                    {[
                      { id: 'iso', lbl: lang === 'de' ? 'Einzeln' : lang === 'ar' ? 'منفرد' : 'Tek', val: activeLetter.isolated },
                      { id: 'ini', lbl: lang === 'de' ? 'Anfang' : lang === 'ar' ? 'بداية' : 'Başta', val: activeLetter.initial },
                      { id: 'med', lbl: lang === 'de' ? 'Mitte' : lang === 'ar' ? 'وسط' : 'Ortada', val: activeLetter.medial },
                      { id: 'fin', lbl: lang === 'de' ? 'Ende' : lang === 'ar' ? 'نهاية' : 'Sonda', val: activeLetter.final },
                    ].map((f) => {
                      const formKey = `form-${activeLetter.name}-${f.id}`;
                      const isFormPlaying = activeAudioKey === formKey;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => void playElifbaAudio(formKey, activeLetter.ttsName)}
                          className={`rounded-xl border p-2.5 cursor-pointer transition-colors ${
                            isFormPlaying
                              ? 'border-[#15803D] bg-[#F0FDF4] ring-2 ring-[#15803D]/30'
                              : 'border-[#E2E5E9] bg-[#F8F9FA] hover:border-[#0B2D59] hover:bg-[#EFF6FF]/60'
                          }`}
                        >
                          <p
                            className="text-3xl text-[#14181F]"
                            style={{ fontFamily: "'Amiri', 'IBM Plex Sans Arabic', serif" }}
                          >
                            {f.val}
                          </p>
                          <p className="text-[10px] font-semibold text-[#525B68] mt-1 inline-flex items-center justify-center gap-0.5" dir="ltr">
                            <Volume2 className={`w-2.5 h-2.5 ${isFormPlaying ? 'text-[#15803D] animate-pulse' : 'opacity-60'}`} />
                            {f.lbl}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Haraka examples */}
                <div>
                  <p className="text-xs font-bold text-[#14181F] mb-2">
                    {lang === 'de' ? 'Mit Vokalzeichen (antippen zum Hören)' : lang === 'ar' ? 'مع الحركات (اضغط للاستماع)' : 'Hareke ile Okunuşu (sesli)'}
                  </p>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[
                      { id: 'ustun', label: lang === 'de' ? 'Fatha (Üstün)' : 'Üstün', val: activeLetter.haraka.ustun },
                      { id: 'esre', label: lang === 'de' ? 'Kasra (Esre)' : 'Esre', val: activeLetter.haraka.esre },
                      { id: 'otre', label: lang === 'de' ? 'Damma (Ötre)' : 'Ötre', val: activeLetter.haraka.otre },
                    ].map((h) => {
                      const arToken = h.val.split(' ')[0];
                      const hKey = `haraka-${activeLetter.name}-${h.id}`;
                      const isHPlaying = activeAudioKey === hKey;
                      return (
                        <button
                          key={h.id}
                          type="button"
                          onClick={() => void playElifbaAudio(hKey, arToken)}
                          className={`rounded-xl border p-2.5 cursor-pointer transition-colors ${
                            isHPlaying
                              ? 'border-[#15803D] bg-[#DCFCE7] ring-2 ring-[#15803D]/30'
                              : 'border-[#E2E5E9] bg-[#F0FDF4]/60 hover:border-[#15803D]'
                          }`}
                        >
                          <p
                            className="text-2xl text-[#14181F]"
                            style={{ fontFamily: "'Amiri', 'IBM Plex Sans Arabic', serif" }}
                            dir="rtl"
                          >
                            {arToken}
                          </p>
                          <p className="text-[11px] font-semibold text-[#15803D] mt-0.5 inline-flex items-center justify-center gap-0.5">
                            <Volume2 className={`w-2.5 h-2.5 ${isHPlaying ? 'animate-pulse' : 'opacity-70'}`} />
                            {h.val.split(' ')[1]}
                          </p>
                          <p className="text-[10px] text-[#525B68]">{h.label}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          ) : (() => {
            const totalLessons = ELIFBA_PRACTICE_LESSONS.length;
            const safeIdx = Math.min(Math.max(0, activeLessonIdx), totalLessons - 1);
            const lesson = ELIFBA_PRACTICE_LESSONS[safeIdx];
            const goToLesson = (idx: number) => {
              stopElifbaAudio();
              setActiveLessonIdx(Math.min(Math.max(0, idx), totalLessons - 1));
            };

            return (
              <div className="space-y-4">
                {/* Top Prev / Next Pagination Bar */}
                <div
                  data-theme-card="true"
                  data-color-id="elifba-lessons-nav"
                  data-color-label="Elifba Übung Sayfa Geçişi"
                  className="bg-white border border-[#E2E5E9] rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    disabled={safeIdx <= 0}
                    onClick={() => goToLesson(safeIdx - 1)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-[#E2E5E9] bg-[#F8F9FA] text-[#14181F] hover:border-[#0B2D59] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>{lang === 'de' ? 'Zurück' : lang === 'ar' ? 'السابق' : 'Geri'}</span>
                  </button>

                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {ELIFBA_PRACTICE_LESSONS.map((l, idx) => (
                      <button
                        key={l.id}
                        type="button"
                        onClick={() => goToLesson(idx)}
                        className={`w-8 h-8 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                          idx === safeIdx
                            ? 'bg-[#0B2D59] text-white border-[#0B2D59]'
                            : 'bg-[#F8F9FA] text-[#525B68] border-[#E2E5E9] hover:border-[#0B2D59]'
                        }`}
                        title={l.title[lang]}
                      >
                        {idx + 1}
                      </button>
                    ))}
                    <span className="text-xs font-mono font-semibold text-[#525B68] ms-1 tabular-nums">
                      {safeIdx + 1} / {totalLessons}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={safeIdx >= totalLessons - 1}
                    onClick={() => goToLesson(safeIdx + 1)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-[#0B2D59] bg-[#0B2D59] text-white hover:bg-[#E3010B] hover:border-[#E3010B] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>{lang === 'de' ? 'Weiter' : lang === 'ar' ? 'التالي' : 'İleri'}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Single Active Lesson Card */}
                <section
                  key={lesson.id}
                  data-color-id={`elifba-lesson-${lesson.id}`}
                  data-color-label={`Elifba Ders: ${lesson.title.tr}`}
                  className="bg-white border border-[#E2E5E9] rounded-2xl p-5 sm:p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <h3 className="text-base sm:text-lg font-bold text-[#14181F]">{lesson.title[lang]}</h3>
                      <p className="text-xs sm:text-sm text-[#525B68]">{lesson.desc[lang]}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handlePlayLessonSequence(lesson)}
                      className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-xl border transition-colors cursor-pointer shrink-0 ${
                        isPlayingLessonSeq
                          ? 'bg-[#E3010B] text-white border-[#E3010B]'
                          : 'bg-[#F0FDF4] text-[#15803D] border-[#15803D]/30 hover:bg-[#DCFCE7]'
                      }`}
                    >
                      {isPlayingLessonSeq ? <Pause className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                      <span>
                        {isPlayingLessonSeq
                          ? lang === 'de' ? 'Stoppen' : lang === 'ar' ? 'إيقاف' : 'Durdur'
                          : lang === 'de' ? 'Alle anhören' : lang === 'ar' ? 'استماع للكل' : 'Sırayla Dinle'}
                      </span>
                    </button>
                  </div>

                  <div
                    className={`grid gap-3 ${
                      lesson.isSurah
                        ? 'grid-cols-1'
                        : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
                    }`}
                    dir="rtl"
                  >
                    {lesson.items.map((item, idx) => {
                      const itemKey = `lesson-${lesson.id}-${idx}`;
                      const isItemPlaying = activeAudioKey === itemKey;
                      return (
                        <button
                          key={`${lesson.id}-${idx}`}
                          type="button"
                          onClick={() => void playElifbaAudio(itemKey, item.ar, item.globalAyahNo)}
                          className={`relative rounded-xl border p-4 text-center space-y-1.5 cursor-pointer transition-all ${
                            isItemPlaying
                              ? 'border-[#15803D] bg-[#F0FDF4] ring-2 ring-[#15803D]/35 shadow-sm'
                              : 'border-[#E2E5E9] bg-[#F8F9FA] hover:border-[#0B2D59] hover:bg-[#EFF6FF]/60'
                          }`}
                        >
                          <Volume2
                            className={`w-3.5 h-3.5 absolute top-2.5 start-2.5 ${
                              isItemPlaying ? 'text-[#15803D] animate-pulse' : 'text-[#525B68]/60'
                            }`}
                          />
                          <p
                            className={`text-[#14181F] ${
                              lesson.isSurah ? 'text-2xl sm:text-3xl leading-[2.0] px-4' : 'text-3xl pt-1'
                            }`}
                            style={{ fontFamily: "'Amiri', 'IBM Plex Sans Arabic', serif" }}
                          >
                            {item.ar}
                          </p>
                          <p className="text-xs font-semibold text-[#0B2D59]" dir="ltr">
                            {item.read}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Bottom Prev / Next Buttons */}
                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    disabled={safeIdx <= 0}
                    onClick={() => goToLesson(safeIdx - 1)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl border border-[#E2E5E9] bg-white text-[#14181F] hover:border-[#0B2D59] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>
                      {lang === 'de' ? 'Vorherige Übung (Zurück)' : lang === 'ar' ? 'التدريب السابق' : 'Önceki Sayfa (Geri)'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={safeIdx >= totalLessons - 1}
                    onClick={() => goToLesson(safeIdx + 1)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-xl bg-[#0B2D59] text-white hover:bg-[#E3010B] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>
                      {lang === 'de' ? 'Nächste Übung (Weiter)' : lang === 'ar' ? 'التدريب التالي' : 'Sonraki Sayfa (İleri)'}
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
