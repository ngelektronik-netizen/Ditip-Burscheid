import type {
  AnnouncementCategory,
  EventCategory,
  Language,
  MonthKey,
  TransactionCategory,
} from './types';

export interface Translations {
  // Brand & global actions
  saveBtn: string;
  savingBtn: string;
  refreshBtn: string;
  refreshingBtn: string;
  githubSyncLabel: string;
  githubConnected: string;
  githubNotConfigured: string;
  githubSyncedAt: string;
  downloadBackup: string;
  signInBtn: string;
  signOutBtn: string;
  boardLoginTitle: string;
  boardLoginBody: string;
  adminOnlyHint: string;

  // Nav
  navHome: string;
  navBoard: string;
  navMembers: string;
  navKasse: string;
  navReports: string;
  navAssociation: string;

  // Home
  homeWelcomeKicker: string;
  contactTitle: string;
  phoneLabel: string;
  addressLabel: string;
  emailLabel: string;
  openingHoursLabel: string;
  ibanLabel: string;
  bicLabel: string;
  bankLabel: string;
  prayerTimesTitle: string;
  nextPrayerLabel: string;
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
  jumuah: string;
  upcomingEventsTitle: string;
  latestBoardTitle: string;
  viewAll: string;
  teaRoomCardTitle: string;
  teaRoomCardBody: string;
  funeralFundTitle: string;

  // Digital Noticeboard
  boardTitle: string;
  boardSubtitle: string;
  addAnnouncementBtn: string;
  newAnnouncementTitle: string;
  editAnnouncementTitle: string;
  pinnedLabel: string;
  pinAction: string;
  unpinAction: string;
  titleLabel: string;
  bodyLabel: string;
  categoryLabel: string;
  dateLabel: string;
  authorLabel: string;
  emptyBoard: string;

  // Members
  membersTitle: string;
  membersSubtitle: string;
  addMemberBtn: string;
  searchMembersPlaceholder: string;
  memberNoLabel: string;
  fullNameLabel: string;
  birthDateLabel: string;
  joinDateLabel: string;
  joinYearLabel: string;
  statusLabel: string;
  statusActive: string;
  statusFamily: string;
  statusHonorary: string;
  statusInactive: string;
  monthlyFeeLabel: string;
  yearlyPaidLabel: string;
  paymentMethodLabel: string;
  payCash: string;
  payBank: string;
  biographyLabel: string;
  photoLabel: string;
  uploadPhotoBtn: string;
  removePhotoBtn: string;
  janDecMatrixTitle: string;
  paidYes: string;
  openNo: string;
  yesLabel: string;
  noLabel: string;
  memberProfileTitle: string;
  editMemberBtn: string;
  memberDonationsTitle: string;
  noDonationsForMember: string;
  totalMembersCount: string;
  expectedYearlyLabel: string;
  collectedYearlyLabel: string;
  cashMembersLabel: string;
  bankMembersLabel: string;
  emptyMembers: string;
  alphabeticalHint: string;

  // Kasse
  kasseTitle: string;
  kasseSubtitle: string;
  incomeTitle: string;
  expenseTitle: string;
  addIncomeBtn: string;
  addExpenseBtn: string;
  totalIncomeLabel: string;
  totalExpenseLabel: string;
  netBalanceLabel: string;
  teaHouseNetLabel: string;
  teaHouseInLabel: string;
  teaHouseOutLabel: string;
  amountLabel: string;
  descriptionLabel: string;
  personNameLabel: string;
  donorPlaceholder: string;
  memberOptionalLabel: string;
  notesLabel: string;
  receiptNoLabel: string;
  receiptColLabel: string;
  receiptCameraBtn: string;
  receiptCameraShort: string;
  receiptViewPdfBtn: string;
  receiptAttachedLabel: string;
  receiptMissingLabel: string;
  allCategoriesLabel: string;
  allMonthsLabel: string;
  fiscalYearLabel: string;
  emptyIncome: string;
  emptyExpense: string;
  captureTitle: string;
  captureTakePhoto: string;
  captureRetake: string;
  captureSavePdf: string;
  captureUploadFallback: string;
  captureHint: string;
  cameraUnavailable: string;
  cashTotalLabel: string;
  bankTotalLabel: string;

  // Reports & Finanzamt
  reportsTitle: string;
  reportsSubtitle: string;
  memberCertTab: string;
  accountantTab: string;
  receiptBundleTab: string;
  selectMemberLabel: string;
  selectMemberPlaceholder: string;
  memberContribTotal: string;
  memberDonationTotal: string;
  memberGrandTotal: string;
  generateMemberPdfBtn: string;
  generateSteuerPdfBtn: string;
  exportCsvBtn: string;
  generateBundlePdfBtn: string;
  finanzamtPreviewNote: string;
  ideellerBereichLabel: string;
  zweckbetriebLabel: string;
  ausgabenBereichLabel: string;
  receiptCountLabel: string;
  noReceiptsYet: string;
  contribBreakdownNote: string;
  taxDataMissingWarn: string;

  // Association / Gemeinde Settings
  assocTitle: string;
  assocSubtitle: string;
  publicDataTitle: string;
  taxDataTitle: string;
  eventsManageTitle: string;
  addEventBtn: string;
  boardMembersTitle: string;
  steuernummerLabel: string;
  finanzamtLabel: string;
  vereinsregisterLabel: string;
  amtsgerichtLabel: string;
  freistellungDatumLabel: string;
  freistellungZeitraumLabel: string;
  beguenstigterZweckLabel: string;
  satzungDatumLabel: string;
  vorsitzenderLabel: string;
  kassiererLabel: string;
  imamLabel: string;
  prayerCityLabel: string;
  funeralFundNoteLabel: string;
  timeLabel: string;
  locationLabel: string;
  syncHistoryTitle: string;
  noSyncLogs: string;
  seedSampleBtn: string;
  seedSampleHint: string;

  // Generic
  cancelBtn: string;
  confirmDelete: string;
  deleteBtn: string;
  editBtn: string;
  closeBtn: string;
  allLabel: string;
  savedToast: string;
  refreshedToast: string;
  deletedToast: string;
  errorPrefix: string;
  loadingLabel: string;
  noRecordsLabel: string;

  monthsShort: Record<MonthKey, string>;
  monthsLong: Record<MonthKey, string>;
  txCategories: Record<TransactionCategory, string>;
  annCategories: Record<AnnouncementCategory, string>;
  evtCategories: Record<EventCategory, string>;
}

const TR: Translations = {
  saveBtn: 'Kaydet',
  savingBtn: 'Kaydediliyor…',
  refreshBtn: 'Güncelle',
  refreshingBtn: 'Güncelleniyor…',
  githubSyncLabel: 'GitHub Eşitleme',
  githubConnected: 'GitHub bağlı',
  githubNotConfigured: 'GitHub anahtarı tanımlı değil (yedek dosya indirilebilir)',
  githubSyncedAt: 'Son eşitleme',
  downloadBackup: 'Yedek İndir',
  signInBtn: 'Giriş Yap',
  signOutBtn: 'Çıkış',
  boardLoginTitle: 'Yönetim Kurulu Girişi',
  boardLoginBody: 'Üye profilleri, kasa defteri, makbuzlar ve vergi belgeleri kişisel veri içerir. Görüntülemek ve düzenlemek için yetkili hesabınızla giriş yapın.',
  adminOnlyHint: 'Sadece yetkili dernek yönetimi erişebilir.',

  navHome: 'Anasayfa',
  navBoard: 'Dijital Pano',
  navMembers: 'Üyeler',
  navKasse: 'Kasa',
  navReports: 'Vergi / PDF',
  navAssociation: 'Dernek',

  homeWelcomeKicker: 'Hoş Geldiniz',
  contactTitle: 'İletişim Bilgileri',
  phoneLabel: 'Telefon',
  addressLabel: 'Adres',
  emailLabel: 'E-Posta',
  openingHoursLabel: 'Açık Saatler',
  ibanLabel: 'IBAN',
  bicLabel: 'BIC',
  bankLabel: 'Banka',
  prayerTimesTitle: 'Namaz Vakitleri',
  nextPrayerLabel: 'Sıradaki vakit',
  fajr: 'İmsak',
  sunrise: 'Güneş',
  dhuhr: 'Öğle',
  asr: 'İkindi',
  maghrib: 'Akşam',
  isha: 'Yatsı',
  jumuah: 'Cuma Namazı',
  upcomingEventsTitle: 'Yaklaşan Etkinlikler',
  latestBoardTitle: 'Dijital Pano',
  viewAll: 'Tümünü gör',
  teaRoomCardTitle: 'Çay Ocağı',
  teaRoomCardBody: 'Derneğimizin çay ocağı cemaatimizin sohbet ve dayanışma mekânıdır.',
  funeralFundTitle: 'Cenaze Fonu ve Danışmanlık',

  boardTitle: 'Dijital Pano',
  boardSubtitle: 'Dernek duyuruları, hutbe ve etkinlik bilgilendirmeleri.',
  addAnnouncementBtn: 'Yeni Duyuru',
  newAnnouncementTitle: 'Yeni Duyuru Ekle',
  editAnnouncementTitle: 'Duyuruyu Düzenle',
  pinnedLabel: 'Sabitlenmiş',
  pinAction: 'Sabitle',
  unpinAction: 'Sabitlemeyi kaldır',
  titleLabel: 'Başlık',
  bodyLabel: 'İçerik',
  categoryLabel: 'Kategori',
  dateLabel: 'Tarih',
  authorLabel: 'Yayınlayan',
  emptyBoard: 'Henüz duyuru eklenmemiş.',

  membersTitle: 'Üye Profilleri ve Aidat Takibi',
  membersSubtitle: 'Alfabetik üye listesi, profil bilgileri ve aylık aidat çizelgesi.',
  addMemberBtn: 'Üye Ekle',
  searchMembersPlaceholder: 'İsim, telefon veya üye no ara…',
  memberNoLabel: 'Üye No',
  fullNameLabel: 'Adı Soyadı',
  birthDateLabel: 'Doğum Tarihi',
  joinDateLabel: 'Üyelik Tarihi',
  joinYearLabel: 'Üyelik Yılı',
  statusLabel: 'Üyelik Durumu',
  statusActive: 'Aktif',
  statusFamily: 'Aile',
  statusHonorary: 'Fahri',
  statusInactive: 'Pasif',
  monthlyFeeLabel: 'Aylık Aidat',
  yearlyPaidLabel: 'Yıllık Toplam Aidat',
  paymentMethodLabel: 'Ödeme Şekli',
  payCash: 'Elden',
  payBank: 'Banka',
  biographyLabel: 'Biyografi / Notlar',
  photoLabel: 'Profil Resmi',
  uploadPhotoBtn: 'Fotoğraf Seç',
  removePhotoBtn: 'Kaldır',
  janDecMatrixTitle: 'Aylık Aidat Çizelgesi',
  paidYes: 'Evet · Ödendi',
  openNo: 'Hayır · Açık',
  yesLabel: 'Evet',
  noLabel: 'Hayır',
  memberProfileTitle: 'Üye Profili',
  editMemberBtn: 'Profili Düzenle',
  memberDonationsTitle: 'Bu Yılki Bağışları',
  noDonationsForMember: 'Bu yıl için kayıtlı bağış bulunamadı.',
  totalMembersCount: 'Toplam Üye',
  expectedYearlyLabel: 'Beklenen Yıllık Aidat',
  collectedYearlyLabel: 'Tahsil Edilen',
  cashMembersLabel: 'Elden Ödeyen',
  bankMembersLabel: 'Banka Ödeyen',
  emptyMembers: 'Henüz kayıtlı üye yok. İlk üyeyi eklemek için “Üye Ekle” veya Excel yükleme butonunu kullanın.',
  alphabeticalHint: 'Alfabetik sıralama',

  kasseTitle: 'Kasa Defteri',
  kasseSubtitle: 'Çay ocağı, aidat, bağış, kermes girişleri ve gider makbuzları.',
  incomeTitle: 'Girişler',
  expenseTitle: 'Çıkışlar',
  addIncomeBtn: 'Yeni Giriş',
  addExpenseBtn: 'Yeni Çıkış',
  totalIncomeLabel: 'Toplam Giriş',
  totalExpenseLabel: 'Toplam Çıkış',
  netBalanceLabel: 'Net Kasa Farkı',
  teaHouseNetLabel: 'Çay Ocağı Net',
  teaHouseInLabel: 'Çay Ocağı Giriş',
  teaHouseOutLabel: 'Kantin Gider',
  amountLabel: 'Tutar (€)',
  descriptionLabel: 'Açıklama',
  personNameLabel: 'Kişi / Bağışçı',
  donorPlaceholder: 'Adı Soyadı veya Kurum',
  memberOptionalLabel: 'Kayıtlı Üye (isteğe bağlı)',
  notesLabel: 'Notlar',
  receiptNoLabel: 'Makbuz No',
  receiptColLabel: 'Makbuz',
  receiptCameraBtn: 'Makbuz Çek (PDF)',
  receiptCameraShort: 'Makbuz',
  receiptViewPdfBtn: 'PDF Makbuz',
  receiptAttachedLabel: 'PDF Makbuz mevcut',
  receiptMissingLabel: 'Makbuz yok',
  allCategoriesLabel: 'Tüm Kategoriler',
  allMonthsLabel: 'Tüm Aylar',
  fiscalYearLabel: 'Mali Yıl',
  emptyIncome: 'Bu filtrede giriş kaydı yok.',
  emptyExpense: 'Bu filtrede çıkış kaydı yok.',
  captureTitle: 'Makbuz / Fiş Tara ve PDF Kaydet',
  captureTakePhoto: 'Fotoğraf Çek',
  captureRetake: 'Tekrar Çek',
  captureSavePdf: 'PDF Olarak Kaydet ve İndir',
  captureUploadFallback: 'Dosyadan / Galeriden Seç',
  captureHint: 'Fişi veya faturayı aydınlık bir zemine yerleştirip kamerayla net şekilde çekin. Kayıt anında A4 PDF olarak indirilir.',
  cameraUnavailable: 'Kameraya erişilemedi. Lütfen aşağıdaki dosyadan/galeriden yükleme butonunu kullanın.',
  cashTotalLabel: 'Nakit',
  bankTotalLabel: 'Banka',

  reportsTitle: 'Vergi Defteri ve Mali Raporlar',
  reportsSubtitle: 'Üye bazlı resmi bağış belgesi ve yıllık mali rapor.',
  memberCertTab: 'Üye Vergi Belgesi',
  accountantTab: 'Mali Müşavir Raporu',
  receiptBundleTab: 'Makbuz Arşivi',
  selectMemberLabel: 'Üye Seçin',
  selectMemberPlaceholder: '— Üye seçiniz —',
  memberContribTotal: 'Toplam Aidat',
  memberDonationTotal: 'Toplam Bağış',
  memberGrandTotal: 'Genel Toplam',
  generateMemberPdfBtn: 'Vergi PDF Yazdır / İndir',
  generateSteuerPdfBtn: 'Mali Rapor PDF İndir',
  exportCsvBtn: 'Excel / CSV İndir',
  generateBundlePdfBtn: 'Toplu Makbuz PDF İndir',
  finanzamtPreviewNote: 'Bu belge resmi vergi dairesi formatında DITIB Burscheid logosu ve vergi bilgileriyle oluşturulur.',
  ideellerBereichLabel: 'Aidat ve Bağışlar',
  zweckbetriebLabel: 'Çay Ocağı ve Kermes',
  ausgabenBereichLabel: 'Toplam Giderler',
  receiptCountLabel: 'Kayıtlı Makbuz',
  noReceiptsYet: 'Bu yıl için henüz taranmış makbuz bulunmuyor.',
  contribBreakdownNote: 'Aidat toplamı; üyenin aylık çizelgesi ile kasa kayıtlarından yüksek olanı esas alınarak çift sayım önlenir.',
  taxDataMissingWarn: 'Not: Vergi numarası ve muafiyet bilgileri Dernek sekmesinden girildiğinde PDF belgesinde otomatik görünür.',

  assocTitle: 'Dernek Bilgileri ve Yönetim',
  assocSubtitle: 'İletişim, namaz vakitleri, etkinlik takvimi, vergi bilgileri ve yedek geçmişi.',
  publicDataTitle: 'Genel İletişim ve Namaz Vakitleri',
  taxDataTitle: 'Vergi Dairesi Bilgileri',
  eventsManageTitle: 'Etkinlik Takvimi',
  addEventBtn: 'Etkinlik Ekle',
  boardMembersTitle: 'Yönetim Kurulu Bilgileri',
  steuernummerLabel: 'Vergi Numarası',
  finanzamtLabel: 'Vergi Dairesi',
  vereinsregisterLabel: 'Dernek Sicil No',
  amtsgerichtLabel: 'Mahkeme',
  freistellungDatumLabel: 'Muafiyet Belgesi Tarihi',
  freistellungZeitraumLabel: 'Son Vergi Dönemi',
  beguenstigterZweckLabel: 'Dernek Amacı',
  satzungDatumLabel: 'Tüzük Tarihi',
  vorsitzenderLabel: 'Başkan',
  kassiererLabel: 'Muhasip',
  imamLabel: 'Din Görevlisi',
  prayerCityLabel: 'Vakit Bölgesi / Şehir',
  funeralFundNoteLabel: 'Cenaze Fonu Notu',
  timeLabel: 'Saat',
  locationLabel: 'Konum',
  syncHistoryTitle: 'Kaydetme ve Eşitleme Geçmişi',
  noSyncLogs: 'Henüz kayıtlı eşitleme yok.',
  seedSampleBtn: 'Örnek Veri Yükle',
  seedSampleHint: 'Sistemi denemek için örnek duyuru ve etkinlikleri veritabanına ekler.',

  cancelBtn: 'İptal',
  confirmDelete: 'Bu kaydı silmek istediğinizden emin misiniz?',
  deleteBtn: 'Sil',
  editBtn: 'Düzenle',
  closeBtn: 'Kapat',
  allLabel: 'Tümü',
  savedToast: 'Tüm veriler kaydedildi.',
  refreshedToast: 'Veriler güncellendi.',
  deletedToast: 'Kayıt silindi.',
  errorPrefix: 'Hata',
  loadingLabel: 'Yükleniyor…',
  noRecordsLabel: 'Kayıt bulunamadı.',

  monthsShort: {
    '01': 'Oca', '02': 'Şub', '03': 'Mar', '04': 'Nis', '05': 'May', '06': 'Haz',
    '07': 'Tem', '08': 'Ağu', '09': 'Eyl', '10': 'Eki', '11': 'Kas', '12': 'Ara',
  },
  monthsLong: {
    '01': 'Ocak', '02': 'Şubat', '03': 'Mart', '04': 'Nisan',
    '05': 'Mayıs', '06': 'Haziran', '07': 'Temmuz', '08': 'Ağustos',
    '09': 'Eylül', '10': 'Ekim', '11': 'Kasım', '12': 'Aralık',
  },
  txCategories: {
    tea_house: 'Çay Ocağı',
    contribution_cash: 'Aidat – Elden',
    contribution_bank: 'Aidat – Banka',
    donation: 'Bağış',
    kermes_sales: 'Satış ve Kermes',
    other_income: 'Diğer Girişler',
    canteen_expense: 'Kantin Gideri',
    building_expense: 'Bina Harcamaları',
    staff_expense: 'Görevli Gideri',
    admin_expense: 'Büro ve Muhasebe',
    education_expense: 'Eğitim ve Etkinlik',
    other_expense: 'Diğer Çıkışlar',
  },
  annCategories: {
    news: 'Haber',
    event: 'Etkinlik',
    prayer: 'Namaz / Hutbe',
    kermes: 'Kermes',
    youth: 'Gençlik / Eğitim',
    urgent: 'Önemli',
  },
  evtCategories: {
    religious: 'Sohbet / Dini',
    kermes: 'Kermes',
    youth: 'Gençlik',
    women: 'Kadın Kolları',
    meeting: 'Toplantı',
    education: 'Eğitim',
  },
};

const DE: Translations = {
  saveBtn: 'Speichern',
  savingBtn: 'Speichert…',
  refreshBtn: 'Aktualisieren',
  refreshingBtn: 'Aktualisiert…',
  githubSyncLabel: 'GitHub-Synchronisierung',
  githubConnected: 'GitHub verbunden',
  githubNotConfigured: 'GitHub-Token nicht konfiguriert (JSON-Backup verfügbar)',
  githubSyncedAt: 'Letzte Synchronisierung',
  downloadBackup: 'JSON-Backup herunterladen',
  signInBtn: 'Anmelden',
  signOutBtn: 'Abmelden',
  boardLoginTitle: 'Vorstands-Anmeldung',
  boardLoginBody: 'Mitgliederdaten, Kasse, Belege und Finanzamt-Bescheinigungen enthalten personenbezogene Daten (DSGVO). Bitte melden Sie sich an.',
  adminOnlyHint: 'Nur für autorisierte Vorstandsmitglieder.',

  navHome: 'Startseite',
  navBoard: 'Pinnwand',
  navMembers: 'Mitglieder',
  navKasse: 'Kasse',
  navReports: 'Finanzamt',
  navAssociation: 'Verein',

  homeWelcomeKicker: 'Willkommen',
  contactTitle: 'Kontaktdaten',
  phoneLabel: 'Telefonnummer',
  addressLabel: 'Adresse',
  emailLabel: 'E-Mail',
  openingHoursLabel: 'Öffnungszeiten',
  ibanLabel: 'IBAN',
  bicLabel: 'BIC',
  bankLabel: 'Bank',
  prayerTimesTitle: 'Gebetszeiten',
  nextPrayerLabel: 'Nächstes Gebet',
  fajr: 'Fajr',
  sunrise: 'Sonnenaufgang',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
  jumuah: 'Freitagsgebet',
  upcomingEventsTitle: 'Kommende Veranstaltungen',
  latestBoardTitle: 'Digitale Pinnwand',
  viewAll: 'Alle anzeigen',
  teaRoomCardTitle: 'Teestube',
  teaRoomCardBody: 'Unsere Teestube ist ein offener Ort der Begegnung und des Gesprächs.',
  funeralFundTitle: 'Bestattungshilfe & Beratung',

  boardTitle: 'Digitale Pinnwand',
  boardSubtitle: 'Aktuelle Mitteilungen, Predigthinweise und Termine unserer Gemeinde.',
  addAnnouncementBtn: 'Neue Mitteilung',
  newAnnouncementTitle: 'Mitteilung erstellen',
  editAnnouncementTitle: 'Mitteilung bearbeiten',
  pinnedLabel: 'Angeheftet',
  pinAction: 'Anheften',
  unpinAction: 'Lösen',
  titleLabel: 'Titel',
  bodyLabel: 'Text',
  categoryLabel: 'Kategorie',
  dateLabel: 'Datum',
  authorLabel: 'Verfasser',
  emptyBoard: 'Noch keine Mitteilungen vorhanden.',

  membersTitle: 'Mitglieder & Beiträge',
  membersSubtitle: 'Alphabetisches Mitgliederverzeichnis mit Monatsmatrix.',
  addMemberBtn: 'Mitglied anlegen',
  searchMembersPlaceholder: 'Name, Telefon oder Nr. suchen…',
  memberNoLabel: 'Mitglieds-Nr.',
  fullNameLabel: 'Vor- und Nachname',
  birthDateLabel: 'Geburtsdatum',
  joinDateLabel: 'Eintrittsdatum',
  joinYearLabel: 'Eintrittsjahr',
  statusLabel: 'Status',
  statusActive: 'Aktiv',
  statusFamily: 'Familie',
  statusHonorary: 'Ehrenmitglied',
  statusInactive: 'Inaktiv',
  monthlyFeeLabel: 'Monatsbeitrag',
  yearlyPaidLabel: 'Beitrag gesamt',
  paymentMethodLabel: 'Zahlungsart',
  payCash: 'Bar',
  payBank: 'Überweisung',
  biographyLabel: 'Biografie / Notizen',
  photoLabel: 'Profilfoto',
  uploadPhotoBtn: 'Foto auswählen',
  removePhotoBtn: 'Entfernen',
  janDecMatrixTitle: 'Beitragsübersicht',
  paidYes: 'Ja · Bezahlt',
  openNo: 'Nein · Offen',
  yesLabel: 'Ja',
  noLabel: 'Nein',
  memberProfileTitle: 'Mitgliederprofil',
  editMemberBtn: 'Bearbeiten',
  memberDonationsTitle: 'Spenden im gewählten Jahr',
  noDonationsForMember: 'Keine Spenden für dieses Jahr eingetragen.',
  totalMembersCount: 'Mitglieder gesamt',
  expectedYearlyLabel: 'Soll-Beiträge',
  collectedYearlyLabel: 'Bezahlt',
  cashMembersLabel: 'Barzahler',
  bankMembersLabel: 'Überweisung',
  emptyMembers: 'Noch keine Mitglieder vorhanden. Nutzen Sie „Mitglied anlegen“ oder den Excel-Import.',
  alphabeticalHint: 'Alphabetisch sortiert',

  kasseTitle: 'Kassenbuch',
  kasseSubtitle: 'Teestube, Beiträge, Spenden, Verkauf und Ausgaben mit Beleg-PDF.',
  incomeTitle: 'Einnahmen',
  expenseTitle: 'Ausgaben',
  addIncomeBtn: 'Neue Einnahme',
  addExpenseBtn: 'Neue Ausgabe',
  totalIncomeLabel: 'Summe Einnahmen',
  totalExpenseLabel: 'Summe Ausgaben',
  netBalanceLabel: 'Saldo',
  teaHouseNetLabel: 'Teestube Saldo',
  teaHouseInLabel: 'Teestube Einnahme',
  teaHouseOutLabel: 'Kantine Ausgabe',
  amountLabel: 'Betrag (€)',
  descriptionLabel: 'Beschreibung',
  personNameLabel: 'Name / Spender',
  donorPlaceholder: 'Vor- und Nachname oder Firma',
  memberOptionalLabel: 'Mitglied (optional)',
  notesLabel: 'Notiz',
  receiptNoLabel: 'Beleg-Nr.',
  receiptColLabel: 'Beleg',
  receiptCameraBtn: 'Beleg scannen (PDF)',
  receiptCameraShort: 'Beleg',
  receiptViewPdfBtn: 'PDF-Beleg',
  receiptAttachedLabel: 'PDF-Beleg vorhanden',
  receiptMissingLabel: 'Kein Beleg',
  allCategoriesLabel: 'Alle Kategorien',
  allMonthsLabel: 'Alle Monate',
  fiscalYearLabel: 'Geschäftsjahr',
  emptyIncome: 'Keine Einnahmen für diesen Filter.',
  emptyExpense: 'Keine Ausgaben für diesen Filter.',
  captureTitle: 'Quittung / Kassenbon scannen',
  captureTakePhoto: 'Foto aufnehmen',
  captureRetake: 'Neu aufnehmen',
  captureSavePdf: 'Als PDF speichern & laden',
  captureUploadFallback: 'Datei / Galerie wählen',
  captureHint: 'Legen Sie den Kassenbon gut beleuchtet hin. Die Aufnahme wird direkt als A4-PDF gespeichert.',
  cameraUnavailable: 'Kamera nicht verfügbar. Bitte wählen Sie eine Datei aus.',
  cashTotalLabel: 'Bar',
  bankTotalLabel: 'Bank',

  reportsTitle: 'Finanzamt & Steuerberater',
  reportsSubtitle: 'Zuwendungsbestätigungen und EÜR-Kassenbericht als PDF.',
  memberCertTab: 'Bescheinigung',
  accountantTab: 'Steuerberater',
  receiptBundleTab: 'Belege',
  selectMemberLabel: 'Mitglied auswählen',
  selectMemberPlaceholder: '— Mitglied wählen —',
  memberContribTotal: 'Beitrag gesamt',
  memberDonationTotal: 'Spende gesamt',
  memberGrandTotal: 'Gesamtbetrag',
  generateMemberPdfBtn: 'Finanzamt-PDF laden',
  generateSteuerPdfBtn: 'Steuerberater-PDF laden',
  exportCsvBtn: 'CSV / Excel exportieren',
  generateBundlePdfBtn: 'Alle Belege als PDF',
  finanzamtPreviewNote: 'Erstellt eine Zuwendungsbestätigung im deutschen Vereinsformat inkl. Logo und Steuernummer.',
  ideellerBereichLabel: 'Beiträge & Spenden',
  zweckbetriebLabel: 'Teestube & Verkauf',
  ausgabenBereichLabel: 'Ausgaben gesamt',
  receiptCountLabel: 'Gespeicherte Belege',
  noReceiptsYet: 'Noch keine gescannten Belege für dieses Jahr.',
  contribBreakdownNote: 'Zur Vermeidung von Doppelzählungen wird der höhere Wert aus Monatsmatrix und Kassenbuch verwendet.',
  taxDataMissingWarn: 'Hinweis: Tragen Sie Steuernummer und Freistellungsbescheid im Tab „Verein“ ein.',

  assocTitle: 'Vereinsdaten & Verwaltung',
  assocSubtitle: 'Kontakt, Gebetszeiten, Termine, Finanzamtdaten und Synchronisierung.',
  publicDataTitle: 'Kontaktdaten & Gebetszeiten',
  taxDataTitle: 'Finanzamt- & Registerdaten',
  eventsManageTitle: 'Veranstaltungskalender',
  addEventBtn: 'Termin anlegen',
  boardMembersTitle: 'Vorstandsangaben',
  steuernummerLabel: 'Steuernummer',
  finanzamtLabel: 'Finanzamt',
  vereinsregisterLabel: 'Vereinsregister-Nr.',
  amtsgerichtLabel: 'Amtsgericht',
  freistellungDatumLabel: 'Freistellungsbescheid Datum',
  freistellungZeitraumLabel: 'Veranlagungszeitraum',
  beguenstigterZweckLabel: 'Begünstigter Zweck',
  satzungDatumLabel: 'Satzungsdatum',
  vorsitzenderLabel: '1. Vorsitzender',
  kassiererLabel: 'Kassierer',
  imamLabel: 'Imam',
  prayerCityLabel: 'Stadt / Region',
  funeralFundNoteLabel: 'Bestattungshilfe Hinweis',
  timeLabel: 'Uhrzeit',
  locationLabel: 'Ort',
  syncHistoryTitle: 'Speicher- & GitHub-Protokoll',
  noSyncLogs: 'Noch keine Synchronisierungseinträge.',
  seedSampleBtn: 'Beispiel-Termine laden',
  seedSampleHint: 'Legt Beispiel-Mitteilungen und Termine an.',

  cancelBtn: 'Abbrechen',
  confirmDelete: 'Möchten Sie diesen Eintrag wirklich löschen?',
  deleteBtn: 'Löschen',
  editBtn: 'Bearbeiten',
  closeBtn: 'Schließen',
  allLabel: 'Alle',
  savedToast: 'Alle Daten wurden gespeichert.',
  refreshedToast: 'Daten aktualisiert.',
  deletedToast: 'Eintrag gelöscht.',
  errorPrefix: 'Fehler',
  loadingLabel: 'Lädt…',
  noRecordsLabel: 'Keine Einträge gefunden.',

  monthsShort: {
    '01': 'Jan', '02': 'Feb', '03': 'Mär', '04': 'Apr', '05': 'Mai', '06': 'Jun',
    '07': 'Jul', '08': 'Aug', '09': 'Sep', '10': 'Okt', '11': 'Nov', '12': 'Dez',
  },
  monthsLong: {
    '01': 'Januar', '02': 'Februar', '03': 'März', '04': 'April',
    '05': 'Mai', '06': 'Juni', '07': 'Juli', '08': 'August',
    '09': 'September', '10': 'Oktober', '11': 'November', '12': 'Dezember',
  },
  txCategories: {
    tea_house: 'Teestube',
    contribution_cash: 'Beiträge Bar',
    contribution_bank: 'Beiträge Überweisung',
    donation: 'Spende',
    kermes_sales: 'Verkauf & Basar',
    other_income: 'Sonstige Einnahmen',
    canteen_expense: 'Kantine / Teestube',
    building_expense: 'Gebäude & Instandhaltung',
    staff_expense: 'Personal',
    admin_expense: 'Büro & Steuerberater',
    education_expense: 'Bildung & Veranstaltungen',
    other_expense: 'Sonstige Ausgaben',
  },
  annCategories: {
    news: 'Aktuelles',
    event: 'Veranstaltung',
    prayer: 'Gebet',
    kermes: 'Basar',
    youth: 'Jugend & Bildung',
    urgent: 'Wichtig',
  },
  evtCategories: {
    religious: 'Religiös',
    kermes: 'Basar',
    youth: 'Jugend',
    women: 'Frauengruppe',
    meeting: 'Sitzung',
    education: 'Bildung',
  },
};

const AR: Translations = {
  saveBtn: 'حفظ',
  savingBtn: 'جارٍ الحفظ…',
  refreshBtn: 'تحديث',
  refreshingBtn: 'جارٍ التحديث…',
  githubSyncLabel: 'مزامنة GitHub',
  githubConnected: 'GitHub متصل',
  githubNotConfigured: 'مفتاح GitHub غير مفعّل',
  githubSyncedAt: 'آخر مزامنة',
  downloadBackup: 'تنزيل نسخة احتياطية',
  signInBtn: 'تسجيل الدخول',
  signOutBtn: 'خروج',
  boardLoginTitle: 'دخول مجلس الإدارة',
  boardLoginBody: 'تتضمن بيانات الأعضاء والصندوق والإيصالات معلومات شخصية. يرجى تسجيل الدخول بحسابك المصرّح له.',
  adminOnlyHint: 'مخصص لأعضاء الإدارة المصرّح لهم فقط.',

  navHome: 'الرئيسية',
  navBoard: 'لوحة الإعلانات',
  navMembers: 'الأعضاء',
  navKasse: 'الصندوق',
  navReports: 'الضرائب',
  navAssociation: 'الجمعية',

  homeWelcomeKicker: 'أهلاً بكم',
  contactTitle: 'بيانات التواصل',
  phoneLabel: 'الهاتف',
  addressLabel: 'العنوان',
  emailLabel: 'البريد الإلكتروني',
  openingHoursLabel: 'أوقات العمل',
  ibanLabel: 'IBAN',
  bicLabel: 'BIC',
  bankLabel: 'البنك',
  prayerTimesTitle: 'مواقيت الصلاة',
  nextPrayerLabel: 'الصلاة القادمة',
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
  jumuah: 'صلاة الجمعة',
  upcomingEventsTitle: 'الفعاليات القادمة',
  latestBoardTitle: 'لوحة الإعلانات',
  viewAll: 'عرض الكل',
  teaRoomCardTitle: 'المقهى',
  teaRoomCardBody: 'مقهى الجمعية مكان للتلاقي والتآخي.',
  funeralFundTitle: 'صندوق الجنائز والإرشاد',

  boardTitle: 'لوحة الإعلانات الرقمية',
  boardSubtitle: 'أحدث الأخبار والإعلانات ومواعيد الدروس والفعاليات.',
  addAnnouncementBtn: 'إعلان جديد',
  newAnnouncementTitle: 'إضافة إعلان',
  editAnnouncementTitle: 'تعديل الإعلان',
  pinnedLabel: 'مثبّت',
  pinAction: 'تثبيت',
  unpinAction: 'إلغاء التثبيت',
  titleLabel: 'العنوان',
  bodyLabel: 'النص',
  categoryLabel: 'الفئة',
  dateLabel: 'التاريخ',
  authorLabel: 'الناشر',
  emptyBoard: 'لا توجد إعلانات حالياً.',

  membersTitle: 'ملفات الأعضاء والاشتراكات',
  membersSubtitle: 'قائمة أبجدية للأعضاء مع جدول الاشتراكات الشهرية.',
  addMemberBtn: 'إضافة عضو',
  searchMembersPlaceholder: 'ابحث بالاسم أو الهاتف أو الرقم…',
  memberNoLabel: 'رقم العضوية',
  fullNameLabel: 'الاسم الكامل',
  birthDateLabel: 'تاريخ الميلاد',
  joinDateLabel: 'تاريخ الانضمام',
  joinYearLabel: 'سنة الانضمام',
  statusLabel: 'الحالة',
  statusActive: 'نشط',
  statusFamily: 'عائلة',
  statusHonorary: 'فخري',
  statusInactive: 'غير نشط',
  monthlyFeeLabel: 'الاشتراك الشهري',
  yearlyPaidLabel: 'إجمالي المدفوع',
  paymentMethodLabel: 'طريقة الدفع',
  payCash: 'نقداً',
  payBank: 'تحويل بنكي',
  biographyLabel: 'السيرة / ملاحظات',
  photoLabel: 'الصورة الشخصية',
  uploadPhotoBtn: 'اختيار صورة',
  removePhotoBtn: 'إزالة',
  janDecMatrixTitle: 'جدول الاشتراكات الشهري',
  paidYes: 'نعم · مدفوع',
  openNo: 'لا · مفتوح',
  yesLabel: 'نعم',
  noLabel: 'لا',
  memberProfileTitle: 'ملف العضو',
  editMemberBtn: 'تعديل الملف',
  memberDonationsTitle: 'التبرعات لهذا العام',
  noDonationsForMember: 'لا توجد تبرعات مسجلة لهذا العام.',
  totalMembersCount: 'إجمالي الأعضاء',
  expectedYearlyLabel: 'الاشتراكات المتوقعة',
  collectedYearlyLabel: 'المحصّل',
  cashMembersLabel: 'دفع نقدي',
  bankMembersLabel: 'تحويل بنكي',
  emptyMembers: 'لا يوجد أعضاء بعد. استخدم زر إضافة عضو أو الاستيراد من Excel.',
  alphabeticalHint: 'مرتب أبجدياً',

  kasseTitle: 'دفتر الصندوق',
  kasseSubtitle: 'إيرادات المقهى والاشتراكات والتبرعات والمصروفات مع إيصالات PDF.',
  incomeTitle: 'الواردات',
  expenseTitle: 'المصروفات',
  addIncomeBtn: 'وارد جديد',
  addExpenseBtn: 'مصروف جديد',
  totalIncomeLabel: 'إجمالي الواردات',
  totalExpenseLabel: 'إجمالي المصروفات',
  netBalanceLabel: 'صافي الرصيد',
  teaHouseNetLabel: 'صافي المقهى',
  teaHouseInLabel: 'إيرادات المقهى',
  teaHouseOutLabel: 'مصروفات المقصف',
  amountLabel: 'المبلغ (€)',
  descriptionLabel: 'الوصف',
  personNameLabel: 'الاسم / المتبرع',
  donorPlaceholder: 'الاسم أو الجهة',
  memberOptionalLabel: 'عضو مسجّل (اختياري)',
  notesLabel: 'ملاحظات',
  receiptNoLabel: 'رقم الإيصال',
  receiptColLabel: 'الإيصال',
  receiptCameraBtn: 'تصوير الإيصال (PDF)',
  receiptCameraShort: 'إيصال',
  receiptViewPdfBtn: 'إيصال PDF',
  receiptAttachedLabel: 'إيصال PDF مرفق',
  receiptMissingLabel: 'بدون إيصال',
  allCategoriesLabel: 'كل الفئات',
  allMonthsLabel: 'كل الأشهر',
  fiscalYearLabel: 'السنة المالية',
  emptyIncome: 'لا توجد واردات لهذا الفلتر.',
  emptyExpense: 'لا توجد مصروفات لهذا الفلتر.',
  captureTitle: 'تصوير الإيصال وحفظه كـ PDF',
  captureTakePhoto: 'التقاط صورة',
  captureRetake: 'إعادة التصوير',
  captureSavePdf: 'حفظ وتنزيل كـ PDF',
  captureUploadFallback: 'اختيار ملف / صورة',
  captureHint: 'ضع الإيصال في مكان مضاء جيداً وسيتم حفظه مباشرة كملف PDF.',
  cameraUnavailable: 'تعذّر الوصول إلى الكاميرا. يرجى اختيار ملف صورة.',
  cashTotalLabel: 'نقداً',
  bankTotalLabel: 'بنك',

  reportsTitle: 'تقارير الضرائب والمحاسب',
  reportsSubtitle: 'شهادات التبرع والاشتراك والتقرير المالي السنوي.',
  memberCertTab: 'شهادة العضو',
  accountantTab: 'تقرير المحاسب',
  receiptBundleTab: 'أرشيف الإيصالات',
  selectMemberLabel: 'اختر العضو',
  selectMemberPlaceholder: '— اختر عضواً —',
  memberContribTotal: 'إجمالي الاشتراكات',
  memberDonationTotal: 'إجمالي التبرعات',
  memberGrandTotal: 'المجموع الكلي',
  generateMemberPdfBtn: 'تنزيل شهادة PDF',
  generateSteuerPdfBtn: 'تنزيل تقرير المحاسب PDF',
  exportCsvBtn: 'تصدير CSV / Excel',
  generateBundlePdfBtn: 'تنزيل جميع الإيصالات PDF',
  finanzamtPreviewNote: 'يتم إنشاء الشهادة بالصيغة الرسمية مع شعار الجمعية.',
  ideellerBereichLabel: 'الاشتراكات والتبرعات',
  zweckbetriebLabel: 'المقهى والبازار',
  ausgabenBereichLabel: 'إجمالي المصروفات',
  receiptCountLabel: 'الإيصالات المحفوظة',
  noReceiptsYet: 'لا توجد إيصالات ممسوحة لهذا العام.',
  contribBreakdownNote: 'لتجنب التكرار يُحتسب الرقم الأكبر بين جدول الأشهر وقيود الصندوق.',
  taxDataMissingWarn: 'ملاحظة: أدخل الرقم الضريبي في تبويب الجمعية ليظهر تلقائياً.',

  assocTitle: 'بيانات الجمعية والإدارة',
  assocSubtitle: 'التواصل، مواقيت الصلاة، الفعاليات، البيانات الضريبية وسجل المزامنة.',
  publicDataTitle: 'بيانات التواصل ومواقيت الصلاة',
  taxDataTitle: 'بيانات مكتب الضرائب والسجل',
  eventsManageTitle: 'تقويم الفعاليات',
  addEventBtn: 'إضافة فعالية',
  boardMembersTitle: 'أعضاء الإدارة',
  steuernummerLabel: 'الرقم الضريبي',
  finanzamtLabel: 'مكتب الضرائب',
  vereinsregisterLabel: 'رقم سجل الجمعية',
  amtsgerichtLabel: 'المحكمة',
  freistellungDatumLabel: 'تاريخ شهادة الإعفاء',
  freistellungZeitraumLabel: 'الفترة الضريبية',
  beguenstigterZweckLabel: 'الغرض المعفى',
  satzungDatumLabel: 'تاريخ النظام الأساسي',
  vorsitzenderLabel: 'الرئيس',
  kassiererLabel: 'أمين الصندوق',
  imamLabel: 'الإمام',
  prayerCityLabel: 'المدينة / المنطقة',
  funeralFundNoteLabel: 'ملاحظة صندوق الجنائز',
  timeLabel: 'الوقت',
  locationLabel: 'المكان',
  syncHistoryTitle: 'سجل الحفظ والمزامنة',
  noSyncLogs: 'لا توجد سجلات مزامنة بعد.',
  seedSampleBtn: 'تحميل بيانات تجريبية',
  seedSampleHint: 'يضيف إعلانات وفعاليات نموذجية للتجربة.',

  cancelBtn: 'إلغاء',
  confirmDelete: 'هل أنت متأكد من حذف هذا السجل؟',
  deleteBtn: 'حذف',
  editBtn: 'تعديل',
  closeBtn: 'إغلاق',
  allLabel: 'الكل',
  savedToast: 'تم حفظ جميع البيانات.',
  refreshedToast: 'تم تحديث البيانات.',
  deletedToast: 'تم حذف السجل.',
  errorPrefix: 'خطأ',
  loadingLabel: 'جارٍ التحميل…',
  noRecordsLabel: 'لا توجد سجلات.',

  monthsShort: {
    '01': 'ك2', '02': 'شبا', '03': 'آذا', '04': 'نيس', '05': 'أيا', '06': 'حزي',
    '07': 'تمو', '08': 'آب', '09': 'أيل', '10': 'ت1', '11': 'ت2', '12': 'ك1',
  },
  monthsLong: {
    '01': 'يناير', '02': 'فبراير', '03': 'مارس', '04': 'أبريل',
    '05': 'مايو', '06': 'يونيو', '07': 'يوليو', '08': 'أغسطس',
    '09': 'سبتمبر', '10': 'أكتوبر', '11': 'نوفمبر', '12': 'ديسمبر',
  },
  txCategories: {
    tea_house: 'المقهى',
    contribution_cash: 'اشتراك نقدي',
    contribution_bank: 'اشتراك بنكي',
    donation: 'تبرع',
    kermes_sales: 'مبيعات وبازار',
    other_income: 'واردات أخرى',
    canteen_expense: 'مصروفات المقصف',
    building_expense: 'المبنى والصيانة',
    staff_expense: 'الموظفون',
    admin_expense: 'الإدارة والمحاسب',
    education_expense: 'التعليم والفعاليات',
    other_expense: 'مصروفات أخرى',
  },
  annCategories: {
    news: 'أخبار',
    event: 'فعالية',
    prayer: 'صلاة / خطبة',
    kermes: 'بازار',
    youth: 'شباب / تعليم',
    urgent: 'مهم',
  },
  evtCategories: {
    religious: 'ديني',
    kermes: 'بازار',
    youth: 'شباب',
    women: 'قسم النساء',
    meeting: 'اجتماع',
    education: 'تعليم',
  },
};

export const TRANSLATIONS: Record<Language, Translations> = {
  tr: TR,
  de: DE,
  ar: AR,
};
