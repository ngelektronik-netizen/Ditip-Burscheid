import type {
  Announcement,
  CommunityEvent,
  PrivateConfig,
  PublicConfig,
} from '../types';

export const DEFAULT_PUBLIC_CONFIG: PublicConfig = {
  clubName: 'Ditib-Burscheid',
  legalName: 'DITIB-Burscheid Türkisch Islamischer Kultur Verein e. V.',
  street: 'Massiefen 1',
  postalCity: '51399 Burscheid',
  phone: '02174 63646',
  publicEmail: 'info@ditib-burscheid.de',
  openingHours: 'Her gün / Täglich: 05:30 – 22:00 · Cuma / Freitag: 12:00 – 15:00',
  iban: 'DE70 3705 0299 1381 1004 79',
  bic: 'COKSDE33XXX',
  bankName: 'Kreissparkasse Köln/Bonn',
  funeralFundNote:
    'DITIB Cenaze Yardımlaşma Fonu (ZSU) başvuruları ve danışmanlık hizmetleri için dernek yönetimiyle doğrudan iletişime geçebilirsiniz.',
  prayerCity: 'Burscheid (NRW)',
  prayerTimes: {
    fajr: '06:34',
    sunrise: '08:27',
    dhuhr: '12:41',
    asr: '14:25',
    maghrib: '16:33',
    isha: '18:16',
    jumuah1: '12:30',
    jumuah2: '13:30',
  },
};

export const DEFAULT_PRIVATE_CONFIG: PrivateConfig = {
  steuernummer: '230 – 5724/2226',
  finanzamt: 'Finanzamts AG Leverkusen',
  vereinsregister: 'Reg Nr. 1231',
  amtsgericht: 'Amtsgericht Leverkusen',
  freistellungDatum: '30.04.2026',
  freistellungZeitraum: '2022-2024',
  beguenstigterZweck: 'Förderung Religiöser Zwecke',
  satzungDatum: '',
  vorsitzenderName: 'Yasar Akbas',
  kassiererName: 'Murat Türksoy',
  imamName: '',
};

export const SAMPLE_PUBLIC_ANNOUNCEMENTS: Announcement[] = [
  {
    id: 'sample_ann_friday',
    title: 'Cuma Namazı ve Hutbe / Freitagsgebet',
    body: 'Cuma namazımız cemaat yoğunluğuna göre iki vakitte kılınmaktadır: 1. Cemaat 12:30, 2. Cemaat 13:30. Tüm cemaatimizi bekleriz.\n\nDas Freitagsgebet findet um 12:30 Uhr und 13:30 Uhr in der Moschee statt.',
    category: 'prayer',
    date: '2026-12-23',
    pinned: true,
    authorName: 'Yönetim Kurulu',
    createdBy: 'system',
  },
  {
    id: 'sample_ann_kermes',
    title: 'Kış Kermesi ve Çay Ocağı Buluşması',
    body: 'Hafta sonu derneğimizin bahçe ve çay ocağı salonunda geleneksel gözleme, ev yapımı börek ve sıcak çay ikramlarıyla kermesimiz düzenlenecektir. Gelir derneğimizin eğitim ve bakım giderlerine aktarılacaktır.',
    category: 'kermes',
    date: '2026-12-20',
    pinned: false,
    authorName: 'Kadın Kolları & Yönetim',
    createdBy: 'system',
  },
  {
    id: 'sample_ann_youth',
    title: 'Hafta Sonu Kur’an ve Değerler Eğitimi',
    body: 'Çocuk ve gençlerimiz için Cumartesi – Pazar günleri 10:00 – 13:00 saatleri arasında Kur’an-ı Kerim, temel dini bilgiler ve Türkçe sohbet derslerimiz devam etmektedir.',
    category: 'youth',
    date: '2026-12-18',
    pinned: false,
    authorName: 'Din Görevlisi',
    createdBy: 'system',
  },
];

export const SAMPLE_PUBLIC_EVENTS: CommunityEvent[] = [
  {
    id: 'sample_evt_1',
    title: 'Haftalık Hadis ve Tefsir Sohbeti',
    category: 'religious',
    date: '2026-12-26',
    time: '19:00',
    location: 'Ana Mescid · Massiefen 1',
    description: 'Yatsı namazı sonrası çay ikramı eşliğinde haftalık sohbet programı.',
    createdBy: 'system',
  },
  {
    id: 'sample_evt_2',
    title: 'Kış Kermesi / Winter-Basar',
    category: 'kermes',
    date: '2026-12-27',
    time: '11:00',
    location: 'Çay Ocağı & Avlu',
    description: 'Ailece katılım için ev yapımı yiyecekler ve sıcak içecekler.',
    createdBy: 'system',
  },
  {
    id: 'sample_evt_3',
    title: 'Gençlik Kolu Buluşması / Jugendtreffen',
    category: 'youth',
    date: '2027-01-03',
    time: '15:30',
    location: 'Gençlik Odası',
    description: 'Kültürel etkinlik planlaması ve tanışma programı.',
    createdBy: 'system',
  },
];
