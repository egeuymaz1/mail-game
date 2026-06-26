export type Lang = 'tr' | 'en';
export type CaseId = 'mirror' | 'ash' | 'nocturne';
export type CaseMeta = { id: CaseId; theme: 'light' | 'dark'; account: Record<Lang, string>; title: Record<Lang, string>; teaser: Record<Lang, string> };
export const CASES: CaseMeta[] = [
  { id: 'mirror', theme: 'light', account: { tr: 'Mahir Saye', en: 'Mahir Saye' }, title: { tr: 'Mirror Garden', en: 'Mirror Garden' }, teaser: { tr: 'Sisli iskele, kayıp arşiv, şehir hafızası.', en: 'Fogged pier, missing archive, city memory.' } },
  { id: 'ash', theme: 'dark', account: { tr: 'Kuzey Alaz', en: 'Kuzey Alaz' }, title: { tr: 'Kül Apartmanı', en: 'Ash Apartment' }, teaser: { tr: 'Dark mail teması kullanan bir ses tasarımcısının gece kayıtları.', en: 'Night recordings from a sound designer who lived in dark mail.' } },
  { id: 'nocturne', theme: 'light', account: { tr: 'Leyla Nadir', en: 'Leyla Nadir' }, title: { tr: 'Nocturne Atlası', en: 'Nocturne Atlas' }, teaser: { tr: 'Kaybolan astronom, yanlış yıldız haritası, üç sahte tanık.', en: 'A missing astronomer, a false star map, three unreliable witnesses.' } },
];
export function caseMeta(id: CaseId): CaseMeta { return CASES.find((c) => c.id === id) ?? CASES[0]; }


export function makeRng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 1000000) / 1000000;
  };
}

let idc = 0;
export function nid() {
  idc += 1;
  return 'm' + idc;
}

export type Folder = 'start' | 'settings' | 'inbox' | 'starred' | 'sent' | 'drafts' | 'trash' | 'spam';
export type FolderDef = { key: Folder; label: string; icon: string };

const FOLDER_LABELS: Record<Lang, Record<Folder, string>> = {
  tr: { start: 'Oyuna Başla', settings: 'Ayarlar', inbox: 'Gelen Kutusu', starred: 'Yıldızlı', sent: 'Gönderilmiş', drafts: 'Taslaklar', trash: 'Çöp Kutusu', spam: 'Spam' },
  en: { start: 'Start', settings: 'Settings', inbox: 'Inbox', starred: 'Starred', sent: 'Sent', drafts: 'Drafts', trash: 'Trash', spam: 'Spam' },
};

export function getFolders(lang: Lang): FolderDef[] {
  return [
    { key: 'start', label: FOLDER_LABELS[lang].start, icon: 'send' },
    { key: 'settings', label: FOLDER_LABELS[lang].settings, icon: 'gear' },
    { key: 'inbox', label: FOLDER_LABELS[lang].inbox, icon: 'inbox' },
    { key: 'starred', label: FOLDER_LABELS[lang].starred, icon: 'star' },
    { key: 'sent', label: FOLDER_LABELS[lang].sent, icon: 'send' },
    { key: 'drafts', label: FOLDER_LABELS[lang].drafts, icon: 'draft' },
    { key: 'spam', label: FOLDER_LABELS[lang].spam, icon: 'spam' },
    { key: 'trash', label: FOLDER_LABELS[lang].trash, icon: 'trash' },
  ];
}

export type NpcKey = 'duru' | 'koray' | 'vera' | 'ruya';
export type Contact = { key: NpcKey; name: string; email: string };
export const CONTACTS: Record<NpcKey, Contact> = {
  duru: { key: 'duru', name: 'Duru Saye', email: 'duru.saye@posteo.net' },
  koray: { key: 'koray', name: 'Koray Venn', email: 'koray.venn@nebula.city' },
  vera: { key: 'vera', name: 'Vera Koral', email: 'vera.koral@mirrorgarden.ai' },
  ruya: { key: 'ruya', name: 'Rüya Arman', email: 'ruya@gecearsivi.org' },
};

export const PROOF_CODE = 'ORCHID-17-MIRROR';
export const MUG_TEXT = 'no ghosts in daylight';
export const DOOR_CODE = '0317';

export type EvidenceKind = 'document' | 'image' | 'audio' | 'map' | 'chat' | 'log';
export type EvidenceDef = { kind: EvidenceKind; title: string; caption: string };
export type MenuAction = 'start' | 'language' | 'settings';

export type EmailDef = {
  id: string;
  folder: Folder;
  from: string;
  fromEmail: string;
  to?: string;
  subject: string;
  preview: string;
  body: string;
  time: string;
  starred?: boolean;
  attachment?: string;
  evidence?: EvidenceDef;
  keys?: string;
  hidden?: boolean;
  npc?: NpcKey;
  outgoing?: boolean;
  menuAction?: MenuAction;
  caseId?: CaseId;
};

function E(e: Omit<EmailDef, 'id'>): EmailDef { return { id: nid(), ...e }; }

export function searchIndex(e: EmailDef): string {
  return [e.from, e.fromEmail, e.to || '', e.subject, e.preview, e.body, e.attachment || '', e.evidence?.title || '', e.evidence?.caption || '', e.keys || ''].join(' ').toLowerCase();
}

const SYS = {
  tr: {
    product: 'Mektup', account: 'Mahir Saye',
    startSubject: "Soruşturmayı başlat", startPreview: "Bu hesap bir oyun menüsü değil. Mahir'in posta kutusu.",
    startBody: "Bu posta kutusu Mahir Saye'ye ait. Mahir, sisle kaplı Kuzguncuk iskelesinde kaybolmadan önce Mirror Garden adlı bir arşivi kopyaladı.\n\nBaşlat'a bastığında gelen kutusu canlı hale gelir: yeni mailler gelir, cevaplar zaman alır, aramalar gizli iletileri ortaya çıkarır. Oyunu kazanmak için doğru kanıtı Rüya'ya ulaştır.",
    settingsSubject: "Dil ve posta ayarları", settingsPreview: "Türkçe veya English seç. Oyun tamamen mail akışı içinde kalır.",
    settingsBody: "Dil seçimi bu mailin içindedir. Seçimden sonra tüm posta kutusu o dilde yeniden yüklenir.\n\nNot: Bu oyunda ayrı görev paneli, harita paneli veya oyun HUD'u yok. Bütün olaylar mail, taslak, spam, ek ve cevap olarak gelir.",
    welcomeSubject: "Bu kutuda ne arıyorum?", welcomePreview: "Başlamak için soldaki Oyuna Başla etiketindeki maili aç.",
    welcomeBody: "Bu bir posta kutusu. Başlamak için soldaki Oyuna Başla etiketindeki maili aç. Dil değiştirmek için Ayarlar etiketindeki maili aç.",
  },
  en: {
    product: 'Mail', account: 'Mahir Saye',
    startSubject: 'Start the investigation', startPreview: 'This is not a game menu. It is Mahir\'s mailbox.',
    startBody: 'This mailbox belongs to Mahir Saye. Before vanishing on a fogged Kuzguncuk pier, Mahir copied an archive called Mirror Garden.\n\nWhen you press Start, the inbox becomes live: new mail arrives, replies cost time, and searches uncover hidden messages. To win, get the right proof to Ruya.',
    settingsSubject: 'Language and mail settings', settingsPreview: 'Choose Turkish or English. The whole game stays inside mail.',
    settingsBody: 'Language selection lives inside this mail. After choosing, the mailbox reloads in that language.\n\nNote: there is no quest panel, map panel, or game HUD. Every event arrives as mail, drafts, spam, attachments, and replies.',
    welcomeSubject: 'What am I looking at?', welcomePreview: 'Open the Start label on the left, then open the start mail.',
    welcomeBody: 'This is a mailbox. To begin, open the Start label on the left and read the start mail. To change language, open Settings.',
  },
} as const;

export function ui(lang: Lang) {
  return {
    product: SYS[lang].product, account: SYS[lang].account,
    search: lang === 'tr' ? 'Postalarda ara' : 'Search mail',
    primary: lang === 'tr' ? 'Birincil' : 'Primary', social: lang === 'tr' ? 'Sosyal' : 'Social', promotions: lang === 'tr' ? 'Tanıtımlar' : 'Promotions',
    compose: lang === 'tr' ? 'Oluştur' : 'Compose', reply: lang === 'tr' ? 'Yanıtla' : 'Reply', forward: lang === 'tr' ? 'İlet' : 'Forward', send: lang === 'tr' ? 'Gönder' : 'Send',
    recipient: lang === 'tr' ? 'Alıcı' : 'Recipient', subject: lang === 'tr' ? 'Konu' : 'Subject', message: lang === 'tr' ? 'Mesaj' : 'Message', write: lang === 'tr' ? 'Mesajınızı yazın' : 'Write your message',
    start: lang === 'tr' ? 'Başlat' : 'Start', chooseTr: 'Türkçe', chooseEn: 'English', now: lang === 'tr' ? 'şimdi' : 'now', toMe: lang === 'tr' ? 'bana' : 'to me', to: lang === 'tr' ? 'alıcı' : 'to',
    noResults: lang === 'tr' ? 'Eşleşen posta yok.' : 'No matching mail.', empty: lang === 'tr' ? 'Bu klasör boş.' : 'This folder is empty.', results: lang === 'tr' ? 'sonuç bulundu' : 'results found',
    typing: lang === 'tr' ? 'yazıyor' : 'is typing', sent: lang === 'tr' ? 'İleti gönderildi' : 'Message sent', movedTrash: lang === 'tr' ? 'Çöp kutusuna taşındı' : 'Moved to trash', recipientRequired: lang === 'tr' ? 'Alıcı gerekli.' : 'Recipient required.',
    attachmentIndexed: lang === 'tr' ? 'Ek içeriği aramaya dahil.' : 'Attachment contents are indexed by search.', liveHint: lang === 'tr' ? 'Bu kişi cevap verir. Bulduğun gerçekleri yaz.' : 'This person replies. Use facts you found in mail.',
    wonTitle: lang === 'tr' ? 'Yayınlandı' : 'Published', lostTitle: lang === 'tr' ? 'Erişim kapandı' : 'Access revoked', restart: lang === 'tr' ? 'Yeniden başlat' : 'Restart',
    lockout: lang === 'tr' ? "Saat 18:00 oldu. Mirror Garden güvenlik anahtarı Mahir'in oturumunu kapattı." : 'It is 18:00. Mirror Garden security revoked Mahir\'s session.',
    wonBody: lang === 'tr' ? "Rüya ORCHID-17-MIRROR kodunu aldı. Gece Arşivi sabaha karşı yayın yaptı; Mahir'in kayboluşu artık silinebilecek bir olay değil." : 'Ruya received ORCHID-17-MIRROR. Gece Arsivi published before dawn; Mahir\'s disappearance can no longer be erased.',
  };
}

export function buildMenuDatabase(lang: Lang): EmailDef[] {
  idc = 0;
  return [
    E({ folder: 'start', from: SYS[lang].product, fromEmail: 'system@mail.local', subject: SYS[lang].startSubject, preview: SYS[lang].startPreview, body: SYS[lang].startBody, time: ui(lang).now, menuAction: 'start', keys: 'start basla begin investigation sorusturma' }),
    E({ folder: 'settings', from: SYS[lang].product, fromEmail: 'settings@mail.local', subject: SYS[lang].settingsSubject, preview: SYS[lang].settingsPreview, body: SYS[lang].settingsBody, time: ui(lang).now, menuAction: 'language', keys: 'language dil settings ayarlar turkce english' }),
    E({ folder: 'inbox', from: SYS[lang].product, fromEmail: 'help@mail.local', subject: SYS[lang].welcomeSubject, preview: SYS[lang].welcomePreview, body: SYS[lang].welcomeBody, time: ui(lang).now, keys: 'help start settings' }),
  ];
}

const FILLER: Record<Lang, Array<[string, string, string, string]>> = {
  tr: [['Getir', 'info@getir.com', 'Siparişin yolda', 'Kurye paketi teslim aldı.'], ['Nebula HR', 'ik@nebula.city', 'Bordro yüklendi', 'Aylık bordro portalda.'], ['Spotify', 'no-reply@spotify.com', 'Haftalık keşif hazır', 'Yeni parçalar seni bekliyor.'], ['Banka Güvenlik', 'alerts@bank.com', 'Yeni cihaz girişi', 'Bu giriş sana ait değilse incele.'], ['Takvim', 'calendar@nebula.city', 'Hatırlatıcı: demo', 'Mirror Garden demosu 15 dakika sonra.']],
  en: [['Getir', 'info@getir.com', 'Your order is moving', 'The courier has your package.'], ['Nebula HR', 'hr@nebula.city', 'Payroll uploaded', 'Your salary slip is in the portal.'], ['Spotify', 'no-reply@spotify.com', 'Weekly discovery ready', 'New tracks are waiting.'], ['Bank Security', 'alerts@bank.com', 'New device sign-in', 'Review this login if it was not you.'], ['Calendar', 'calendar@nebula.city', 'Reminder: demo', 'Mirror Garden demo starts in 15 minutes.']],
};

function filler(folder: Folder, n: number, rng: () => number, lang: Lang): EmailDef[] {
  const out: EmailDef[] = [];
  for (let i = 0; i < n; i++) {
    const t = FILLER[lang][Math.floor(rng() * FILLER[lang].length)];
    out.push(E({ folder, from: t[0], fromEmail: t[1], subject: t[2], preview: t[3], body: t[3] + '\n\n' + (lang === 'tr' ? 'Otomatik bildirim.' : 'Automated notification.'), time: String(1 + Math.floor(rng() * 27)) + ' Sep', keys: 'routine noise' }));
  }
  return out;
}

const story = {
  tr: {
    duruAsk: 'Mahir nerede? Hesabina kim girdi?', duruPrev: 'Telefonu kapali. Bana aileden oldugunu kanitla.', duruBody: 'Mahir, uc gundur yoksun. Kuzguncuk iskelesindeki kamera kaydi tam sen gecince karariyor.\n\nBu hesaba kim girdiyse: aileden oldugunu kanitla. Annemin dolabinda sakladigi eski plakta hangi kus resmi vardi?',
    veraSubject: 'Mirror Garden arsivi - son rica', veraPrev: 'Kopyaladigin sey bir dosya degil, bir sehir hafizasi.', veraBody: 'Mahir, Mirror Garden arsivini geri birak. Bu arsiv insanlarin yuzlerini degil, sehrin ritmini sakliyor. Sen bunu basinla paylasirsan binlerce kisinin hayati bozulur.\n\nBana kahramanlik yapma. Dosyayi sil. Vera',
    koraySubject: 'Oturum izlerin dogru degil', korayPrev: 'Senin anahtarinla gece 02:13te baska biri girmis.', korayBody: 'Mahir, Nebula sunucusunda adina acilmis ikinci bir oturum var. Cihazin degil. Sana log veririm ama once sen oldugunu kanitla. Masandaki siyah defterin kapağında ne yazıyordu?',
    ruyaSubject: 'Hikaye degil, capa lazim', ruyaPrev: 'Gece Arşivi yayin yapar ama bana dogrulanabilir kod ver.', ruyaBody: 'Mahir, anlattiklarin guclu ama yayin icin tek bir dogrulanabilir capa lazim. Mirror Garden arsiv kodunu ya da sozlesme ekini gonder. Kaynagini korurum.',
    recordSubject: 'iskelenin yedi dakikasi', recordPrev: '02:07 sis, 02:11 siyah tekne, 02:14 kayip kare.', recordBody: 'Kuzguncuk iskelesi kamera notlari:\n02:07 - Sis yogunlasiyor.\n02:11 - Siyah tekne yanasiyor.\n02:14 - Kayit 7 dakika yok.\n02:22 - Mahirin telefonu Cengelkoy su deposuna yakin gorunuyor.\n\nArama: siyah tekne, su deposu, orkide.',
    notebookSubject: 'Defter kapagi siparisi', notebookPrev: 'Kapak yazisi: no ghosts in daylight.', notebookBody: 'Siyah bez kapakli defter siparisi hazir. Kapak yazisi: no ghosts in daylight. Teslimat: Nebula City, 12. kat, masa M-17.',
    codeSubject: 'kendime: orkide aynasi', codePrev: 'Arsiv capasi ORCHID-17-MIRROR.', codeBody: 'Kendime not: Mirror Garden arsiv capasi ORCHID-17-MIRROR. Rüya bu kodu isteyecek. Kod olmadan yayin yapamaz.',
    draftSubject: '(gonderilmedi) Ruyaya paket', draftPrev: 'ORCHID-17-MIRROR ve cam sera sozlesmesi.', draftBody: 'Rüya,\n\nCapa: ORCHID-17-MIRROR.\nEk: glasshouse_contract_v7.pdf.\nMirror Garden, deprem toplanma kameralarini yuz eslestirme arsivine cevirmis. Vera Koral bunu sehir ritmi diye pazarladi.\n\nKaybolursam yayinla.',
    trashSubject: 'sen bir hayalet degilsin', trashPrev: 'Iskeleye geri donme. Duruyu da karistirma.', trashBody: 'Mahir, iskeleye geri donme. Sende sadece arsiv kodu yok, cam seranin giris anahtari da var. Duruyu karistirma.',
    spamSubject: 'CAM SERA kiralik depo!!!', spamPrev: 'Cengelkoy su deposu yani, orkide serasi, gece teslim.', spamBody: '(reklam) Cengelkoy su deposu yaninda cam sera. Orkide raflari, soguk oda, gece teslim.\n\nGomulu not: Mahir yasiyor. Kapinin kodu Durunun plak cevabinda.',
  },
  en: {
    duruAsk: 'Where is Mahir? Who opened his account?', duruPrev: 'His phone is off. Prove you are family.', duruBody: 'Mahir, you have been gone for three days. The Kuzguncuk pier camera goes dark exactly when you pass it.\n\nWhoever opened this account: prove you are family. What bird was printed on the old record hidden in our mother\'s wardrobe?',
    veraSubject: 'Mirror Garden archive - final request', veraPrev: 'What you copied is not a file. It is a city\'s memory.', veraBody: 'Mahir, return the Mirror Garden archive. The archive does not store faces; it stores the rhythm of a city. If you give this to the press, thousands of lives will break.\n\nDo not perform heroism at me. Delete the file. Vera',
    koraySubject: 'Your session trail is wrong', korayPrev: 'Someone used your key at 02:13 from another device.', korayBody: 'Mahir, Nebula shows a second session under your key. It is not your device. I will send logs, but prove it is you first. What phrase was printed on the black notebook on your desk?',
    ruyaSubject: 'Not a story. I need an anchor.', ruyaPrev: 'Gece Arşivi can publish, but I need a verifiable code.', ruyaBody: 'Mahir, the story is strong, but I need one verifiable anchor. Send the Mirror Garden archive code or the contract attachment. I will protect my source.',
    recordSubject: 'the pier\'s seven missing minutes', recordPrev: '02:07 fog, 02:11 black boat, 02:14 missing frame.', recordBody: 'Kuzguncuk pier camera notes:\n02:07 - Fog thickens.\n02:11 - Black boat docks.\n02:14 - Seven minutes of footage vanish.\n02:22 - Mahir\'s phone appears near the Cengelkoy water tower.\n\nSearch: black boat, water tower, orchid.',
    notebookSubject: 'Notebook cover order', notebookPrev: 'Cover phrase: no ghosts in daylight.', notebookBody: 'Your black cloth notebook is ready. Cover phrase: no ghosts in daylight. Delivery: Nebula City, 12th floor, desk M-17.',
    codeSubject: 'note to self: orchid mirror', codePrev: 'Archive anchor is ORCHID-17-MIRROR.', codeBody: 'Note to self: Mirror Garden archive anchor is ORCHID-17-MIRROR. Rüya will ask for this code. She cannot publish without it.',
    draftSubject: '(unsent) package for Rüya', draftPrev: 'ORCHID-17-MIRROR and the glasshouse contract.', draftBody: 'Rüya,\n\nAnchor: ORCHID-17-MIRROR.\nAttachment: glasshouse_contract_v7.pdf.\nMirror Garden turned earthquake assembly cameras into a face-matching archive. Vera Koral sold it as city rhythm.\n\nIf I vanish, publish.',
    trashSubject: 'you are not a ghost', trashPrev: 'Do not return to the pier. Do not involve Duru.', trashBody: 'Mahir, do not return to the pier. You have more than the archive code; you have the glasshouse entry key. Do not involve Duru.',
    spamSubject: 'GLASSHOUSE storage deal!!!', spamPrev: 'Near Cengelkoy water tower, orchid racks, night delivery.', spamBody: '(ad) Glasshouse beside the Cengelkoy water tower. Orchid racks, cold room, night delivery.\n\nBuried note: Mahir is alive. Door code is in Duru\'s record answer.',
  },
} as const;

function buildMirrorDatabase(lang: Lang): EmailDef[] {
  idc = 0;
  const rng = makeRng(170317);
  const s = story[lang];
  const db: EmailDef[] = [];
  db.push(
    E({ folder: 'settings', from: SYS[lang].product, fromEmail: 'settings@mail.local', subject: SYS[lang].settingsSubject, preview: SYS[lang].settingsPreview, body: SYS[lang].settingsBody, time: ui(lang).now, menuAction: 'language', keys: 'language dil settings ayarlar' }),
    E({ folder: 'inbox', npc: 'duru', from: CONTACTS.duru.name, fromEmail: CONTACTS.duru.email, subject: s.duruAsk, preview: s.duruPrev, body: s.duruBody, time: lang === 'tr' ? '2 gün önce' : '2 days ago', keys: 'duru family record bird nightingale bulbul plak kus' }),
    E({ folder: 'inbox', npc: 'vera', from: CONTACTS.vera.name, fromEmail: CONTACTS.vera.email, subject: s.veraSubject, preview: s.veraPrev, body: s.veraBody, time: lang === 'tr' ? '4 gün önce' : '4 days ago', keys: 'vera mirror garden archive city memory threat' }),
    E({ folder: 'inbox', npc: 'koray', from: CONTACTS.koray.name, fromEmail: CONTACTS.koray.email, subject: s.koraySubject, preview: s.korayPrev, body: s.korayBody, time: lang === 'tr' ? '1 gün önce' : '1 day ago', keys: 'koray session key notebook no ghosts daylight' }),
    E({ folder: 'starred', npc: 'ruya', from: CONTACTS.ruya.name, fromEmail: CONTACTS.ruya.email, subject: s.ruyaSubject, preview: s.ruyaPrev, body: s.ruyaBody, time: lang === 'tr' ? '6 gün önce' : '6 days ago', starred: true, keys: 'ruya reporter proof anchor orchid mirror gece arsivi' }),
    E({ folder: 'starred', from: 'Mahir Saye', fromEmail: 'mahir.saye@nebula.city', subject: s.recordSubject, preview: s.recordPrev, body: s.recordBody, time: lang === 'tr' ? '3 gün önce' : '3 days ago', starred: true, attachment: 'pier_0214_gap.png', keys: 'pier black boat water tower orchid iskelesi siyah tekne su deposu orkide', evidence: { kind: 'map', title: lang === 'tr' ? 'Iskele zaman cizgisi' : 'Pier timeline', caption: s.recordPrev } }),
    E({ folder: 'starred', from: 'Atolye Nokta', fromEmail: 'orders@atolyenokta.co', subject: s.notebookSubject, preview: s.notebookPrev, body: s.notebookBody, time: lang === 'tr' ? '20 gün önce' : '20 days ago', starred: true, attachment: 'notebook_m17.jpg', keys: 'notebook no ghosts in daylight defter koray identity' }),
    E({ folder: 'sent', from: lang === 'tr' ? 'Ben' : 'Me', fromEmail: 'mahir.saye@nebula.city', to: 'myself', subject: s.codeSubject, preview: s.codePrev, body: s.codeBody, time: lang === 'tr' ? '7 gün önce' : '7 days ago', hidden: true, keys: 'orchid 17 mirror proof anchor ruya ORCHID-17-MIRROR' }),
    E({ folder: 'drafts', npc: 'ruya', from: lang === 'tr' ? 'Ben (taslak)' : 'Me (draft)', fromEmail: 'mahir.saye@nebula.city', subject: s.draftSubject, preview: s.draftPrev, body: s.draftBody, time: lang === 'tr' ? '5 gün önce' : '5 days ago', attachment: 'glasshouse_contract_v7.pdf', keys: 'glasshouse contract orchid mirror archive proof ruya' }),
    E({ folder: 'trash', from: 'unknown', fromEmail: 'no-reply@protonmail.com', subject: s.trashSubject, preview: s.trashPrev, body: s.trashBody, time: lang === 'tr' ? '2 gün önce' : '2 days ago', keys: 'threat glasshouse pier duru orchid' }),
    E({ folder: 'spam', from: lang === 'tr' ? 'Kiralik Depo' : 'Storage Deals', fromEmail: 'promo@camsera.win', subject: s.spamSubject, preview: s.spamPrev, body: s.spamBody, time: lang === 'tr' ? '1 gün önce' : '1 day ago', hidden: true, attachment: 'glasshouse_listing.zip', keys: 'glasshouse cam sera water tower su deposu orchid orkide door code' }),
  );
  db.push(...filler('inbox', 38, rng, lang), ...filler('sent', 12, rng, lang), ...filler('drafts', 7, rng, lang), ...filler('trash', 10, rng, lang), ...filler('spam', 9, rng, lang));
  return db;
}


function caseStartMail(lang: Lang, next: CaseMeta): EmailDef {
  const tr = lang === 'tr';
  return E({
    folder: 'inbox',
    from: SYS[lang].product,
    fromEmail: 'cases@mail.local',
    subject: tr ? 'Yeni vaka açıldı: ' + next.title.tr : 'New case unlocked: ' + next.title.en,
    preview: next.teaser[lang],
    body: (tr ? 'Bir sonraki posta kutusu hazır. Bu vaka farklı bir hesaba, farklı bir tona ve farklı bir çözüm zincirine sahip.\n\n' : 'The next mailbox is ready. This case has a different account, tone, and solution chain.\n\n') + next.teaser[lang],
    time: ui(lang).now,
    menuAction: 'start',
    caseId: next.id,
    keys: 'next case unlock vaka yeni',
  });
}

function buildAshDatabase(lang: Lang): EmailDef[] {
  idc = 0;
  const tr = lang === 'tr';
  const db: EmailDef[] = [];
  db.push(
    E({ folder: 'settings', from: SYS[lang].product, fromEmail: 'settings@mail.local', subject: SYS[lang].settingsSubject, preview: SYS[lang].settingsPreview, body: SYS[lang].settingsBody, time: ui(lang).now, menuAction: 'language', keys: 'language dil settings' }),
    E({ folder: 'inbox', npc: 'duru', from: 'Mina Ravel', fromEmail: 'mina.ravel@ashapt.net', subject: tr ? 'Kuzey yukarı çıkmadı' : 'Kuzey never came upstairs', preview: tr ? 'Asansör kaydı var ama kapıda yok.' : 'Elevator log exists, but he never reached the door.', body: tr ? 'Kuzey gece 03:12’de -2 otoparktan asansöre binmiş görünüyor. Ama 8. kat kamerası onu hiç görmüyor. Bana cevap veren kişi gerçekten onun arkadaşıysa ses masasındaki son kasetin adını söylesin.' : 'Kuzey appears to enter the elevator from B2 at 03:12, but the 8th floor camera never sees him. If you are really his friend, tell me the name of the last tape on his sound desk.', time: tr ? '1 gün önce' : '1 day ago', keys: 'mina elevator tape cassette kaset asansor', }),
    E({ folder: 'inbox', npc: 'koray', from: 'Efe Lodos', fromEmail: 'efe@lodos.audio', subject: tr ? 'Spektrogramda bir isim var' : 'There is a name in the spectrogram', preview: tr ? 'Kuş sesi değil. İnsan sesi katlanmış.' : 'Not birdsong. A human voice folded into noise.', body: tr ? 'Dosyayı açtım. Kuzey kuş sesi diye kaydetmemiş. Spektrogramda TERAS-14 yazıyor. Sana ham wav veririm ama önce onun kulaklığının üstündeki çıkartmayı söyle.' : 'I opened the file. Kuzey did not record birdsong. The spectrogram spells TERRACE-14. I can send the raw wav, but first tell me the sticker on his headphones.', time: tr ? '12 saat önce' : '12 hours ago', keys: 'spectrogram terrace 14 kulaklik sticker headphones', }),
    E({ folder: 'inbox', npc: 'vera', from: 'Bina Yönetimi', fromEmail: 'yonetim@ashapt.net', subject: tr ? 'Gürültü şikayeti / gece kaydı' : 'Noise complaint / night recording', preview: tr ? 'Kayıtları paylaşmanız yasaktır.' : 'Sharing recordings is prohibited.', body: tr ? 'Kuzey Alaz tarafından alınan bina içi kayıtlar özel mülktür. Yönetim kurulunun izni olmadan paylaşılamaz. Ses dosyalarını silin.' : 'Interior building recordings captured by Kuzey Alaz are private property. They cannot be shared without board approval. Delete the audio files.', time: tr ? '2 gün önce' : '2 days ago', keys: 'building management threat delete audio', }),
    E({ folder: 'starred', npc: 'ruya', from: 'Ada Soren', fromEmail: 'ada@radyoesik.org', subject: tr ? 'Kanıtsız yayın yok' : 'No broadcast without proof', preview: tr ? 'Bana ham dosya adı ya da teras kodu lazım.' : 'I need the raw filename or terrace code.', body: tr ? 'Kuzey bana bir şey olursa radyo arşivine ver dedi. Ama kanıtsız hiçbir şey yayınlayamam. Ham dosya adı, teras kodu veya yönetimle bağ kuran bir ek lazım.' : 'Kuzey told me to give it to the radio archive if something happened. I cannot broadcast without proof. I need the raw filename, terrace code, or an attachment tying management to it.', time: tr ? '3 gün önce' : '3 days ago', starred: true, keys: 'ada radio proof terrace wav broadcast', }),
    E({ folder: 'starred', from: 'Kuzey Alaz', fromEmail: 'kuzey@ashapt.net', subject: tr ? 'gece kaydı: kuş değil' : 'night recording: not birds', preview: tr ? '03:14, asansör boş, ses dolu.' : '03:14, elevator empty, audio full.', body: tr ? '03:14 - Asansör boş geliyor.\n03:15 - Teras kapısı açılıyor.\n03:17 - Bir kadın sesi: "Kuzey, mikrofonu kapat."\n\nArama kelimeleri: teras, 0317, kulaklık, spektrogram.' : '03:14 - Elevator arrives empty.\n03:15 - Terrace door opens.\n03:17 - A woman says: "Kuzey, turn off the microphone."\n\nSearch terms: terrace, 0317, headphones, spectrogram.', time: tr ? '4 gün önce' : '4 days ago', attachment: 'night_birds_0317.wav', keys: 'terrace 0317 headphones spectrogram night birds', }),
    E({ folder: 'drafts', npc: 'ruya', from: tr ? 'Ben (taslak)' : 'Me (draft)', fromEmail: 'kuzey@ashapt.net', subject: tr ? '(gönderilmedi) Ada için ham kayıt' : '(unsent) raw recording for Ada', preview: tr ? 'RAW-TERRACE-14 / night_birds_0317.wav' : 'RAW-TERRACE-14 / night_birds_0317.wav', body: tr ? 'Ada,\n\nÇapa: RAW-TERRACE-14.\nEk: night_birds_0317.wav.\nBu kayıt yönetimin yangın merdivenini kilitlediğini ve kaybolan kiracıyı susturduğunu kanıtlıyor.' : 'Ada,\n\nAnchor: RAW-TERRACE-14.\nAttachment: night_birds_0317.wav.\nThis recording proves management locked the fire stairs and silenced the missing tenant.', time: tr ? '2 gün önce' : '2 days ago', attachment: 'night_birds_0317.wav', keys: 'RAW-TERRACE-14 terrace proof ada broadcast', }),
    E({ folder: 'trash', from: 'unknown', fromEmail: 'no-reply@nullmail.cc', subject: tr ? 'mikrofonunu bulduk' : 'we found your microphone', preview: tr ? 'Bir daha teras demeyeceksin.' : 'You will not say terrace again.', body: tr ? 'Mikrofonunu bulduk. Kulaklığındaki sarı çıkartma da güzelmiş: LISTEN LOWER. Bir daha teras demeyeceksin.' : 'We found your microphone. Nice yellow sticker on your headphones: LISTEN LOWER. You will not say terrace again.', time: tr ? '2 gün önce' : '2 days ago', keys: 'listen lower headphones sticker terrace threat', }),
    E({ folder: 'spam', from: 'Roof Market', fromEmail: 'promo@roofmarket.win', subject: tr ? 'TERAS-14 için izolasyon fırsatı' : 'Insulation deal for TERRACE-14', preview: tr ? 'Gece teslim, yangın merdiveni girişi.' : 'Night delivery, fire stair entry.', body: tr ? 'Teras 14 izolasyon. Gece teslim. Yangın merdiveni girişi. Not: 0317 kodunu unutma.' : 'Terrace 14 insulation. Night delivery. Fire stair entry. Note: do not forget code 0317.', time: tr ? '1 gün önce' : '1 day ago', hidden: true, keys: 'terrace 14 fire stairs 0317 spam', })
  );
  return db;
}

function buildNocturneDatabase(lang: Lang): EmailDef[] {
  idc = 0;
  const tr = lang === 'tr';
  return [
    E({ folder: 'settings', from: SYS[lang].product, fromEmail: 'settings@mail.local', subject: SYS[lang].settingsSubject, preview: SYS[lang].settingsPreview, body: SYS[lang].settingsBody, time: ui(lang).now, menuAction: 'language', keys: 'language dil settings' }),
    E({ folder: 'inbox', npc: 'duru', from: 'Sera Nadir', fromEmail: 'sera@nadir.house', subject: tr ? 'Leyla teleskobu açık bıraktı' : 'Leyla left the telescope open', preview: tr ? 'Gözlemevi boş ama motor hala dönüyor.' : 'The observatory is empty, but the motor is still moving.', body: tr ? 'Leyla gece yarısı kayboldu. Teleskop 47 dereceye kilitli. Aileden olduğunu kanıtla: Leyla’nın çocukken uydurduğu takımyıldızın adı neydi?' : 'Leyla vanished at midnight. The telescope is locked at 47 degrees. Prove you are family: what was the constellation Leyla invented as a child?', time: tr ? 'şimdi' : 'now', keys: 'sera constellation child family atlas', }),
    E({ folder: 'inbox', npc: 'koray', from: 'Dr. Onur Kadeh', fromEmail: 'onur@nocturne.observatory', subject: tr ? 'Yıldız haritası sahte' : 'The star map is false', preview: tr ? 'Üçlü tanık anlatımı aynı cümleyi kullanıyor.' : 'Three witness statements use the same sentence.', body: tr ? 'Harita doğru değil. Üç tanık da "kuzeyde mavi bir ışık" demiş; kelimesi kelimesine aynı. Logları açarım ama Leyla’nın kasa şifresini doğrulamam gerek.' : 'The map is not real. Three witnesses all said "a blue light in the north" word for word. I can open the logs, but I need to verify Leyla\'s vault phrase.', time: tr ? '1 saat önce' : '1 hour ago', keys: 'false map witnesses blue light north vault phrase', }),
    E({ folder: 'starred', npc: 'ruya', from: 'Nehir Sol', fromEmail: 'nehir@smallpress.org', subject: tr ? 'Atlas kanıtı lazım' : 'I need atlas proof', preview: tr ? '47 derece yetmez, katalog kodu lazım.' : '47 degrees is not enough; I need the catalog code.', body: tr ? 'Leyla’nın kayboluşu güzel bir efsane değil. Katalog kodu, kasa cümlesi ya da sahte tanıkları bağlayan bir kayıt lazım.' : 'Leyla\'s disappearance is not a pretty myth. I need the catalog code, vault phrase, or a record linking the false witnesses.', time: tr ? '2 gün önce' : '2 days ago', starred: true, keys: 'atlas proof catalog code press', }),
    E({ folder: 'sent', from: tr ? 'Ben' : 'Me', fromEmail: 'leyla@nadir.observatory', to: 'myself', subject: tr ? 'katalog: ters kutup' : 'catalog: reverse pole', preview: 'NOC-47-BLUE', body: tr ? 'Kendime: Nocturne Atlas katalog kodu NOC-47-BLUE. Çocukluk takımyıldızı: Cam Tilki. Kasa cümlesi budur.' : 'Note: Nocturne Atlas catalog code is NOC-47-BLUE. Childhood constellation: Glass Fox. That is the vault phrase.', time: tr ? '4 gün önce' : '4 days ago', hidden: true, keys: 'NOC-47-BLUE glass fox cam tilki vault phrase', }),
    E({ folder: 'drafts', npc: 'ruya', from: tr ? 'Ben (taslak)' : 'Me (draft)', fromEmail: 'leyla@nadir.observatory', subject: tr ? '(gönderilmedi) sahte tanıklar' : '(unsent) false witnesses', preview: 'NOC-47-BLUE / witness_sync.csv', body: tr ? 'Nehir,\n\nKod: NOC-47-BLUE.\nEk: witness_sync.csv.\nÜç tanığın ifadeleri aynı zaman damgasından üretilmiş. Leyla kendi kaçmadı; harita değiştirildi.' : 'Nehir,\n\nCode: NOC-47-BLUE.\nAttachment: witness_sync.csv.\nThe three witness statements were generated from the same timestamp. Leyla did not run; the map was altered.', time: tr ? '3 gün önce' : '3 days ago', attachment: 'witness_sync.csv', keys: 'NOC-47-BLUE witness sync proof atlas', }),
    E({ folder: 'trash', from: 'observatory-daemon', fromEmail: 'daemon@nocturne.observatory', subject: tr ? 'silinen koordinat' : 'deleted coordinate', preview: '47.000 / blue north / glass fox', body: tr ? 'Silinen kayıt: 47.000 derece, kuzey mavi, Cam Tilki. Üç tanık aynı IP’den yüklendi.' : 'Deleted record: 47.000 degrees, blue north, Glass Fox. Three witnesses uploaded from same IP.', time: tr ? '2 gün önce' : '2 days ago', keys: '47 blue north glass fox same ip', }),
  ];
}

export function buildDatabase(lang: Lang, caseId: CaseId = 'mirror'): EmailDef[] {
  if (caseId === 'ash') return buildAshDatabase(lang);
  if (caseId === 'nocturne') return buildNocturneDatabase(lang);
  return buildMirrorDatabase(lang);
}

export function nextCaseId(id: CaseId): CaseId | null {
  const i = CASES.findIndex((c) => c.id === id);
  return i >= 0 && i < CASES.length - 1 ? CASES[i + 1].id : null;
}

export function makeNextCaseMail(lang: Lang, id: CaseId): EmailDef | null {
  const next = nextCaseId(id);
  if (!next) return null;
  return caseStartMail(lang, caseMeta(next));
}

export type ConvoState = { familyTrust: boolean; doorCodeKnown: boolean; korayTrust: boolean; vaultFound: boolean; veraThreatened: boolean; reporterHasProof: boolean };
export const FRESH_CONVO: ConvoState = { familyTrust: false, doorCodeKnown: false, korayTrust: false, vaultFound: false, veraThreatened: false, reporterHasProof: false };
export type ResponderResult = { reply: string; subject: string; patch: Partial<ConvoState>; win?: boolean; alpAccelerate?: boolean; delayMs: number };

function has(text: string, ...words: string[]): boolean { const t = text.toLocaleLowerCase('tr'); return words.some((w) => t.includes(w.toLocaleLowerCase('tr'))); }

export function handleIncomingEmail(npc: NpcKey, subject: string, body: string, convo: ConvoState, lang: Lang, caseId: CaseId = 'mirror'): ResponderResult {
  const msg = subject + ' ' + body;
  const delayMs = 4200 + Math.floor(Math.random() * 4200);
  const tr = lang === 'tr';

  if (caseId === 'ash') {
    switch (npc) {
      case 'duru': // Mina Ravel
        if (!convo.familyTrust) {
          if (has(msg, 'night_birds_0317.wav', 'night_birds', 'night birds', 'kaset', 'tape', '0317')) {
            return {
              subject: tr ? 'RE: tamam, doğru' : 'RE: okay, correct',
              reply: tr 
                ? 'night_birds_0317.wav. Doğru, o ses masasındaki son kayıttı. Kuzey asansörden çıkıp yangın merdivenine yönelmiş olmalı.\n\nYangın merdiveni giriş kodu annemin doğum günüyle aynı: 0317. Oraya bak.'
                : 'night_birds_0317.wav. Correct, that was the last tape on the sound desk. Kuzey must have gone to the fire stairs.\n\nThe fire stair door code is Mom\'s birthday: 0317. Check there.',
              patch: { familyTrust: true, doorCodeKnown: true },
              delayMs
            };
          }
          return {
            subject: tr ? 'RE: kanıtla' : 'RE: prove it',
            reply: tr
              ? 'Arkadaşı olduğunu kanıtla. Ses masasındaki son kasetin adını söyle.'
              : 'Prove you are his friend. What is the name of the last tape on the sound desk?',
            patch: {},
            delayMs
          };
        }
        return {
          subject: 'RE:',
          reply: tr ? 'Kod 0317. Yangın merdiveninden terasa bak.' : 'Code is 0317. Check the terrace from the fire stairs.',
          patch: {},
          delayMs
        };

      case 'koray': // Efe Lodos
        if (!convo.korayTrust) {
          if (has(msg, 'listen lower', 'sarı çıkartma', 'sticker')) {
            return {
              subject: tr ? 'RE: spectrogram şifresi' : 'RE: spectrogram password',
              reply: tr
                ? 'LISTEN LOWER. Evet, onun kulaklığı. Kuzey spektrogramda TERAS-14 (TERRACE-14) kodunu gizlemiş. Bu kod yönetimin yangın merdivenini kilitlediğini kanıtlayan ham kaydın şifresi. Ada Soren\'e bu kodu ulaştır.'
                : 'LISTEN LOWER. Yes, his headphones. Kuzey hid the code TERRACE-14 in the spectrogram. This is the code for the raw recording proving management locked the fire stairs. Send this code to Ada Soren.',
              patch: { korayTrust: true, vaultFound: true },
              delayMs
            };
          }
          return {
            subject: tr ? 'RE: kulaklık çıkartması?' : 'RE: headphones sticker?',
            reply: tr
              ? 'Güvenli tarafta kalalım. Kulaklığının üzerindeki sarı çıkartmada ne yazıyordu?'
              : 'Let\'s stay safe. What was written on the yellow sticker on his headphones?',
            patch: {},
            delayMs
          };
        }
        return {
          subject: 'RE:',
          reply: tr ? 'Kod RAW-TERRACE-14. Ada Soren\'e gönder. Yönetim maillerine cevap verme.' : 'Code is RAW-TERRACE-14. Send it to Ada Soren. Do not answer management.',
          patch: {},
          delayMs
        };

      case 'vera': // Bina Yönetimi
        if (has(msg, 'police', 'polis', 'press', 'basın', 'ada', 'proof', 'kanıt', 'terrace', 'teras', 'stair')) {
          return {
            subject: tr ? 'RE: hesabınızı kapatıyoruz' : 'RE: closing your account',
            reply: tr
              ? 'Yönetimi tehdit edemezsiniz. Güvenlik anahtarı hızlandırılıyor; bu posta kutusu birazdan kapanacak.'
              : 'You cannot threaten management. Security key acceleration triggered; this mailbox will close soon.',
            patch: { veraThreatened: true },
            alpAccelerate: true,
            delayMs: 3000
          };
        }
        return {
          subject: 'RE:',
          reply: tr ? 'Gürültü şikayetleri devam ediyor. Kayıtları silin.' : 'Noise complaints continue. Delete the recordings.',
          patch: {},
          delayMs
        };

      case 'ruya': // Ada Soren
        if (has(msg, 'RAW-TERRACE-14', 'TERRACE-14', 'TERAS-14', 'night_birds_0317.wav', 'night_birds')) {
          return {
            subject: tr ? 'RE: yayınlıyoruz' : 'RE: broadcasting',
            reply: tr
              ? 'RAW-TERRACE-14 doğrulandı. Ham ses kaydı da ulaştı. Radyo Eşik bunu şimdi yayına veriyor. Kuzey artık kayıp değil, ses kaydıyla konuşan bir tanık.'
              : 'RAW-TERRACE-14 verified. The raw audio has arrived. Radio Esik is broadcasting now. Kuzey is no longer missing; he is a witness speaking through audio.',
            patch: { reporterHasProof: true },
            win: true,
            delayMs
          };
        }
        return {
          subject: tr ? 'RE: kanıt lazım' : 'RE: need proof',
          reply: tr
            ? 'Bana hikaye değil, kod lazım. Ham kaset adı, teras kodu ya da doğrulanabilir ek gönder.'
            : 'I don\'t need stories, I need the code. Send the raw tape name, terrace code, or a verifiable attachment.',
          patch: {},
          delayMs
        };
      default:
        return { subject: 'RE:', reply: tr ? 'Beni rahat bırakın.' : 'Leave me alone.', patch: {}, delayMs };
    }
  }

  if (caseId === 'nocturne') {
    switch (npc) {
      case 'duru': // Sera Nadir
        if (!convo.familyTrust) {
          if (has(msg, 'cam tilki', 'glass fox', 'tilki', 'fox')) {
            return {
              subject: tr ? 'RE: tamam, o isim' : 'RE: okay, that name',
              reply: tr
                ? 'Cam Tilki! Leyla çocukken uydurduğu bu takımyıldızı hep gökyüzünde arardı. Doğru, aileden birisin.\n\nGözlemevindeki kasa şifresi bu olmalı. Kasa şifresiyle kilitli logları Dr. Onur\'dan iste.'
                : 'Glass Fox! Leyla always searched for this constellation she invented as a child. Fine, you are family.\n\nThat must be the observatory vault phrase. Ask Dr. Onur for the locked logs using this phrase.',
              patch: { familyTrust: true, doorCodeKnown: true },
              delayMs
            };
          }
          return {
            subject: tr ? 'RE: takımyıldız?' : 'RE: constellation?',
            reply: tr
              ? 'Leyla\'yı gerçekten tanıyorsan çocukken uydurduğu takımyıldızın adını söyle.'
              : 'If you really know Leyla, tell me the name of the constellation she invented as a child.',
            patch: {},
            delayMs
          };
        }
        return {
          subject: 'RE:',
          reply: tr ? 'Şifre Cam Tilki. Kasa şifresiyle Dr. Onur\'dan logları iste.' : 'The phrase is Glass Fox. Request the logs from Dr. Onur.',
          patch: {},
          delayMs
        };

      case 'koray': // Dr. Onur Kadeh
        if (!convo.korayTrust) {
          if (has(msg, 'cam tilki', 'glass fox', 'tilki', 'fox')) {
            return {
              subject: tr ? 'RE: logları açıyorum' : 'RE: opening logs',
              reply: tr
                ? 'Cam Tilki (Glass Fox) kasa cümlesi doğrulandı. Loglarda üç tanığın ifadesinin de aynı IP\'den yüklendiği görünüyor. Yıldız kataloğundaki kod NOC-47-BLUE. Nehir Sol\'a bu kodu ilet.'
                : 'Glass Fox vault phrase confirmed. The logs show all three witness statements were uploaded from the same IP. The catalog code is NOC-47-BLUE. Forward this code to Nehir Sol.',
              patch: { korayTrust: true, vaultFound: true },
              delayMs
            };
          }
          return {
            subject: tr ? 'RE: kasa şifresi?' : 'RE: vault phrase?',
            reply: tr
              ? 'Leyla\'nın kasa cümlesini söylemeden gözlemevi loglarını açamam.'
              : 'I cannot open the observatory logs without Leyla\'s vault phrase.',
            patch: {},
            delayMs
          };
        }
        return {
          subject: 'RE:',
          reply: tr ? 'Kod NOC-47-BLUE. Nehir\'e ulaştır. Haritanın değiştirildiğini kanıtlayacak.' : 'Code is NOC-47-BLUE. Forward to Nehir. It will prove the map was altered.',
          patch: {},
          delayMs
        };

      case 'vera': // None / Daemon
        return {
          subject: 'RE: system daemon',
          reply: tr ? 'Bu otomatik sistem hesabıdır. Cevap vermez.' : 'This is an automated system account. It does not reply.',
          patch: {},
          delayMs
        };

      case 'ruya': // Nehir Sol
        if (has(msg, 'NOC-47-BLUE', 'witness_sync.csv', 'witness', 'tanık')) {
          return {
            subject: tr ? 'RE: yayın hazır' : 'RE: publication ready',
            reply: tr
              ? 'NOC-47-BLUE kataloğu doğrulandı. Sahte tanıkların CSV logunu da aldım. Bu haritanın değiştirildiğini kesinleştiriyor. Leyla\'nın kayboluşunu bu akşam basıyoruz.'
              : 'NOC-47-BLUE catalog code verified. I have the CSV logs for the witnesses. This confirms the map was altered. Publishing Leyla\'s story tonight.',
            patch: { reporterHasProof: true },
            win: true,
            delayMs
          };
        }
        return {
          subject: tr ? 'RE: kod lazım' : 'RE: need code',
          reply: tr
            ? 'Leyla Nadir\'in dosyası için bana katalog kodu, kasa şifresi ya da sahte tanıkları bağlayan kayıt lazım.'
            : 'For Leyla Nadir\'s file, I need the catalog code, vault phrase, or the record linking the false witnesses.',
          patch: {},
          delayMs
        };
      default:
        return { subject: 'RE:', reply: tr ? 'Beni rahat bırakın.' : 'Leave me alone.', patch: {}, delayMs };
    }
  }

  // default caseId === 'mirror'
  switch (npc) {
    case 'duru':
      if (!convo.familyTrust) {
        if (has(msg, 'bulbul', 'bülbül', 'nightingale', 'kus', 'bird')) return { subject: tr ? 'RE: tamam, sensin' : 'RE: okay, it is you', reply: tr ? 'Bulbul. Annem o plagi hep dolabin arkasina saklardi. Tamam, aileden birisin.\n\nMahir cam seradan bahsetmisti. Kapi kodu annemin dogum gunu: 0317. Cengelkoy su deposu yakinina bak.' : 'The nightingale. Mom always hid that record behind the wardrobe. Fine, you are family.\n\nMahir mentioned the glasshouse. Door code is Mom\'s birthday: 0317. Look near the Cengelkoy water tower.', patch: { familyTrust: true, doorCodeKnown: true }, delayMs };
        return { subject: tr ? 'RE: kanitla' : 'RE: prove it', reply: tr ? 'Bana aileden oldugunu kanitla. Annemin sakladigi plakta hangi kus vardi?' : 'Prove you are family. What bird was on the record Mom hid?', patch: {}, delayMs };
      }
      return { subject: 'RE:', reply: tr ? 'Kod 0317. Su deposu, cam sera, orkide. Lutfen hizlan.' : 'Code is 0317. Water tower, glasshouse, orchid. Please hurry.', patch: {}, delayMs };
    case 'koray':
      if (!convo.korayTrust) {
        if (has(msg, 'no ghosts', 'daylight', 'defter', 'notebook')) return { subject: tr ? 'RE: loglari aciyorum' : 'RE: opening logs', reply: tr ? 'no ghosts in daylight. Evet, Mahirin defteri.\n\nLoglarda ikinci oturum Cengelkoy su deposu yakinindaki gecici nodedan acilmis. Arsiv capasi ORCHID-17-MIRROR. Bu kod Ruyaya giderse Vera silemez.' : 'no ghosts in daylight. Yes, Mahir\'s notebook.\n\nThe second session came from a temporary node near the Cengelkoy water tower. Archive anchor is ORCHID-17-MIRROR. If Rüya gets that code, Vera cannot erase it.', patch: { korayTrust: true, vaultFound: true }, delayMs };
        return { subject: tr ? 'RE: once kimlik' : 'RE: identity first', reply: tr ? 'Mahir olduğunu kanıtla. Siyah defterin kapağında ne yazıyordu?' : 'Prove you are Mahir. What phrase was on the black notebook?', patch: {}, delayMs };
      }
      return { subject: 'RE:', reply: tr ? 'Kod ORCHID-17-MIRROR. Ruyaya gonder. Veraya cevap verme.' : 'Code is ORCHID-17-MIRROR. Send it to Rüya. Do not answer Vera.', patch: {}, delayMs };
    case 'vera':
      if (has(msg, 'police', 'polis', 'press', 'basin', 'ruya', 'proof', 'kanit', 'orchid', 'mirror')) return { subject: tr ? 'RE: hesabini kapattiriyorum' : 'RE: I am closing the account', reply: tr ? 'Yanlis kisiyi korkutmaya calisiyorsun. Guvenlik anahtari hizlaniyor; bu posta kutusu birazdan kapanacak.' : 'You are trying to scare the wrong person. Security is accelerating the key; this mailbox will close soon.', patch: { veraThreatened: true }, alpAccelerate: true, delayMs: 3000 };
      return { subject: 'RE:', reply: tr ? 'Mahirin nerede oldugu seni ilgilendirmez. Arşivi sil.' : 'Mahir\'s location is not your concern. Delete the archive.', patch: {}, delayMs };
    case 'ruya':
      if (has(msg, 'ORCHID-17-MIRROR', 'orchid', '17', 'mirror', 'contract', 'sozlesme', 'glasshouse', 'cam sera')) return { subject: tr ? 'RE: aldim. yayinliyorum.' : 'RE: received. publishing.', reply: tr ? 'ORCHID-17-MIRROR dogrulandi. Sozlesme de yeterli. Gece Arşivi bunu simdi yayinlayacak. Mahir artik kaybolmus biri degil, tanik.' : 'ORCHID-17-MIRROR verified. The contract is enough too. Gece Arşivi publishes now. Mahir is no longer missing; he is a witness.', patch: { reporterHasProof: true }, win: true, delayMs };
      return { subject: tr ? 'RE: capa lazim' : 'RE: need the anchor', reply: tr ? 'Hikaye degil, kod lazim. Arsiv capasi, sozlesme ya da dogrulanabilir ek gonder.' : 'Not a story. I need the code, contract, or a verifiable attachment.', patch: {}, delayMs };
  }
}

export function npcByEmail(addr: string): NpcKey | null {
  const a = addr.trim().toLowerCase();
  for (const k of Object.keys(CONTACTS) as NpcKey[]) {
    if (CONTACTS[k].email.toLowerCase() === a) return k;
    if (a && CONTACTS[k].name.toLowerCase().includes(a.replace(/@.*/, ''))) return k;
  }
  return null;
}

export const DAY_START_MIN = 9 * 60;
export const DAY_END_MIN = 18 * 60;
export const SEND_COST = 18;
export const SEARCH_COST = 10;
export const ALP_PENALTY = 90;

export function fmtClock(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

export function makeOutgoing(toName: string, toEmail: string, subject: string, body: string, lang: Lang): EmailDef {
  return E({ folder: 'sent', from: lang === 'tr' ? 'Ben' : 'Me', fromEmail: 'mahir.saye@nebula.city', to: toEmail, subject: subject || (lang === 'tr' ? '(konu yok)' : '(no subject)'), preview: (body || '').slice(0, 58), body: body || '', time: ui(lang).now, outgoing: true, keys: (toName + ' ' + subject + ' ' + body).toLowerCase() });
}

export function makeReplyEmail(npc: NpcKey, subject: string, body: string, lang: Lang): EmailDef {
  const c = CONTACTS[npc];
  return E({ folder: 'inbox', npc, from: c.name, fromEmail: c.email, subject, preview: body.slice(0, 58), body, time: ui(lang).now, keys: (c.name + ' ' + subject + ' ' + body).toLowerCase() });
}
