export type AppTab = 'overview' | 'itinerary' | 'transit' | 'budget' | 'packing' | 'toolkit';
export type ToolkitSubTab = 'toolkit' | 'cohort';

export interface ProgramLocation {
  id: string;
  label: string;
  nameEn: string;
  nameJp: string;
  addressEn: string;
  addressJp: string;
  postalCode: string;
  phone?: string;
  email?: string;
  stationNote: string;
  stationJp: string;
  landmarks?: string;
  mapsUrl: string;
}

export interface DeadlineSeed {
  itemKey: string;
  title: string;
  category: 'Communication' | 'Documents' | 'Travel' | 'Academic' | 'Payment' | 'Digital' | 'Packing';
  dueLabel: string;
  dueDateIso: string;
  urgency: 'urgent' | 'high' | 'medium' | 'standard';
  summary: string;
  actionLabel?: string;
  actionUrl?: string;
  opensFlywire?: boolean;
  isExtended?: boolean;
}

export interface OfficialSession {
  time: string;
  title: string;
  instructor?: string;
  location: string;
  kind: 'academic' | 'culture' | 'trip' | 'event' | 'logistics';
}

export interface ItineraryDay {
  dayNumber: number;
  dateIso: string;
  weekday: string;
  shortDate: string;
  week: 1 | 2;
  title: string;
  dayType: 'arrival' | 'class' | 'field-trip' | 'culture' | 'free-day' | 'graduation' | 'departure';
  campusDay: boolean;
  leaveDormTime: string | null;
  commuteCostJpy: number;
  weatherTip?: string;
  officialSessions: OfficialSession[];
  freeTimePlan: {
    area: string;
    headline: string;
    summary: string;
    highlights: string[];
    transitShortcut: string;
    budgetTip?: string;
    mapQuery: string;
  };
  hasFreeDayPoll?: boolean;
}

export interface FreeDayPollOption {
  optionKey: 'usj' | 'nara' | 'west-kyoto';
  code: string;
  title: string;
  subtitle: string;
  transit: string;
  estimatedCostJpy: number;
  highlights: string[];
  bookingTip: string;
}

export interface TransitStep {
  stepNumber: number;
  operator: 'JR West' | 'Keihan Railway' | 'Keihan Bus' | 'Walk' | 'IC Card';
  lineName: string;
  lineCode?: string;
  lineTone: 'jr' | 'emerald' | 'amber' | 'neutral';
  from: string;
  to: string;
  durationMin: string;
  fareJpy?: string;
  instruction: string;
  alert?: string;
}

export interface FreeTimeRoute {
  id: string;
  destination: string;
  destinationJp: string;
  area: 'Osaka' | 'Kyoto' | 'Nara' | 'Kobe';
  durationMin: string;
  fareJpy: number;
  routeSummary: string;
  transfers: number;
  bestFor: string;
  linkedDay?: string;
  mapsUrl: string;
}

export interface BudgetBaselineItem {
  id: string;
  title: string;
  category: 'Program & Docs' | 'Flights & Insurance' | 'Transit' | 'Food & Meals' | 'Connectivity' | 'Sightseeing & Shopping';
  amountJpy: number | null;
  amountPhp: number | null;
  rangeLabel: string;
  notes: string;
  isOptionalUsj?: boolean;
}

export interface PackingSeedItem {
  id: string;
  title: string;
  category: 'Documents' | 'Winter Layering' | 'Tech & Power' | 'Toiletries & Meds' | 'Extras';
  weightG: number;
  bag: 'carry-on' | 'check-in' | 'worn';
  isEssential: boolean;
  note?: string;
}

export interface PhraseEntry {
  id: string;
  category: 'Arrival & Transit' | 'Keihan Bus & Campus' | 'Dining & Conbini' | 'Shopping & Tax-Free' | 'Osaka-ben Fun' | 'Emergency';
  english: string;
  japanese: string;
  kana: string;
  romaji: string;
  contextNote: string;
}

export interface EssentialApp {
  name: string;
  role: string;
  platformNote: string;
  required?: boolean;
  url?: string;
}

export interface ContactEntry {
  id: string;
  title: string;
  subtitle: string;
  phone?: string;
  email?: string;
  address?: string;
  note: string;
  priority: 'program' | 'dorm' | 'emergency';
}

export const PROGRAM_INFO = {
  brandShort: "Kansai '27",
  programName: 'Setsunan University Winter Program 2027',
  cohortLabel: 'CIT-U Delegation',
  cohortSummary: '28 participants from 4 universities (12 students from Cebu Institute of Technology – University)',
  cohortTotal: 28,
  universitiesCount: 4,
  cituCount: 12,
  datesLabel: 'Jan 17 – Jan 29, 2027',
  durationLabel: '13 Days / 12 Nights',
  departureIsoJst: '2027-01-17T00:00:00+09:00',
  endIsoJst: '2027-01-29T23:59:59+09:00',
  defaultFxRate: 0.39,
  climateNote: 'January Osaka averages 8–10°C daytime highs and 1–3°C at night. Heated indoors; windy in Uji & Awaji Island.',
  flywire: {
    url: 'https://www.flywire.com/pay/setsunan-university/',
    amountJpy: 85000,
    invoiceCode: 'WINTER2027',
    deadlineIso: '2027-01-09',
    deadlineLabel: 'Jan 9, 2027 (Extended)',
    steps: [
      'Open the official Setsunan University Flywire payment portal.',
      'In "Setsunan University receives", enter 85000 (JPY) exactly.',
      'Under "The payment will come from", choose Philippines (or United States if paying from a US card/bank to reduce FX fees).',
      'Select Debit/Credit Card, Apple Pay, or Bank Transfer.',
      'Fill in Payer Details, then under Student Information → Invoice Number, type WINTER2027 exactly.',
      'Complete email/SMS verification, review the summary, and authorize payment.',
      'Take a screenshot of the final payment confirmation and send it immediately to Ms. Jessa.',
    ],
    tip: 'Because the deadline was extended to Jan 9, 2027, check with Ms. Jessa if visa results arrive before Jan 9 — but never miss the cutoff (non-refundable past cancellation cutoff).',
  },
  preSurvey: {
    url: 'https://forms.cloud.microsoft/r/5YWTNrrPk9',
    deadlineIso: '2027-01-08',
    deadlineLabel: 'Jan 8, 2027',
  },
  lineContact: {
    name: 'Naoki Ito (Setsunan Global Center)',
    appUrl: 'https://www.line.me/en/',
    instruction: 'Scan Naoki Ito’s LINE QR code on Page 3 of Pre-Departure Guide 1.pdf for all official updates before and during the program.',
  },
};

export const KEY_LOCATIONS: Record<'dorm' | 'campus' | 'neyagawashi' | 'kix', ProgramLocation> = {
  dorm: {
    id: 'dorm',
    label: 'Dormitory',
    nameEn: 'International House of Josho Gakuen',
    nameJp: '学校法人常翔学園 国際学生宿舎',
    addressEn: '2-2-26 Chuo, Joto-ku, Osaka 536-0005, Japan',
    addressJp: '〒536-0005 大阪府大阪市城東区中央2-2-26',
    postalCode: '536-0005',
    phone: '+81-6-6935-8990',
    stationNote: 'Keihan Main Line — Noe Station (KH05), Exit 1 (400m / 5 min walk)',
    stationJp: '京阪本線 野江駅 1番出口（徒歩5分）',
    landmarks: 'Brown brick building with a green roof beside Gamou Park, straight along the elevated rail tracks past Lawson.',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=2-2-26+Chuo+Joto-ku+Osaka+536-0005+Japan',
  },
  campus: {
    id: 'campus',
    label: 'Host Campus',
    nameEn: 'Setsunan University (Neyagawa Campus)',
    nameJp: '摂南大学 寝屋川キャンパス',
    addressEn: '17-8 Ikedanakamachi, Neyagawa, Osaka 572-8508, Japan',
    addressJp: '〒572-8508 大阪府寝屋川市池田中町17-8',
    postalCode: '572-8508',
    phone: '+81-72-800-5500',
    email: 'SETSUNAN.Global@josho.ac.jp',
    stationNote: 'Keihan Neyagawashi Station West Exit → Bus Stop #3 → Setsunan University stop',
    stationJp: '京阪 寝屋川市駅 西口 3番のりば → 摂南大学下車',
    landmarks: 'Keihan Bus Routes 3, 5, 10, 11, 12 or Direct University Bus (~15 min).',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Setsunan+University+17-8+Ikedanakamachi+Neyagawa+Osaka',
  },
  neyagawashi: {
    id: 'neyagawashi',
    label: 'Campus Transfer Hub',
    nameEn: 'Keihan Neyagawashi Station (West Exit)',
    nameJp: '京阪 寝屋川市駅（西口・3番のりば）',
    addressEn: 'Hayakocho, Neyagawa, Osaka 572-0837, Japan',
    addressJp: '〒572-0837 大阪府寝屋川市早子町 京阪寝屋川市駅 西口',
    postalCode: '572-0837',
    stationNote: 'Keihan Main Line (KH17) — West Exit Bus Stop #3 for Setsunan University',
    stationJp: '西口 バス3番のりば（摂南大学行き：3・5・10・11・12系統／直通）',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Neyagawashi+Station+Osaka+Japan',
  },
  kix: {
    id: 'kix',
    label: 'Airport',
    nameEn: 'Kansai International Airport (KIX)',
    nameJp: '関西国際空港（KIX）第1ターミナル',
    addressEn: '1 Senshukukokita, Izumisano, Osaka 549-0001, Japan',
    addressJp: '〒549-0001 大阪府泉佐野市泉州空港北1 関西国際空港',
    postalCode: '549-0001',
    stationNote: 'JR Kansai Airport Rapid Service (Cars 1–4) to Tennoji / Osaka',
    stationJp: 'JR関空快速（1〜4号車）天王寺・京橋方面',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Kansai+International+Airport+Terminal+1',
  },
};

export const PRE_DEPARTURE_CHECKLIST: DeadlineSeed[] = [
  {
    itemKey: 'line_naoki',
    title: 'Install LINE & Add Naoki Ito',
    category: 'Communication',
    dueLabel: 'ASAP · Dec 28 – Jan 3',
    dueDateIso: '2027-01-03',
    urgency: 'urgent',
    summary: 'Setsunan sends all pre-arrival & on-site announcements on LINE. Scan Naoki Ito’s QR code on Page 3 of Pre-Departure Guide 1.pdf.',
    actionLabel: 'Get LINE',
    actionUrl: 'https://www.line.me/en/',
  },
  {
    itemKey: 'visa_fee',
    title: 'Prepare ₱5,700 Visa Application Fee',
    category: 'Documents',
    dueLabel: 'ASAP · Dec 28 – Jan 3',
    dueDateIso: '2027-01-03',
    urgency: 'urgent',
    summary: 'Payable to Destination Specialists — watch for Ms. Jessa’s bank/payment account details and send your receipt.',
  },
  {
    itemKey: 'flights_insurance',
    title: 'Book CEB ⇄ KIX Flights & Travel Insurance',
    category: 'Travel',
    dueLabel: 'ASAP · Dec 28 – Jan 5',
    dueDateIso: '2027-01-05',
    urgency: 'urgent',
    summary: 'Arrive Jan 17, depart Jan 29. Overseas Travel Insurance is mandatory (must cover medical care, trip costs, and lost/stolen property).',
  },
  {
    itemKey: 'pre_survey',
    title: 'Complete Japanese Proficiency Pre-Survey',
    category: 'Academic',
    dueLabel: 'By Jan 8, 2027',
    dueDateIso: '2027-01-08',
    urgency: 'high',
    summary: 'Setsunan University placement form used to group students for Kamada & Fujimoto classes.',
    actionLabel: 'Open Survey',
    actionUrl: 'https://forms.cloud.microsoft/r/5YWTNrrPk9',
  },
  {
    itemKey: 'flywire_fee',
    title: 'Pay Program Fee (¥85,000 via Flywire)',
    category: 'Payment',
    dueLabel: 'By Jan 9, 2027',
    dueDateIso: '2027-01-09',
    urgency: 'high',
    isExtended: true,
    summary: 'Enter 85000 JPY and invoice number WINTER2027. Screenshot the final confirmation and send to Ms. Jessa immediately.',
    actionLabel: 'Flywire Guide',
    actionUrl: 'https://www.flywire.com/pay/setsunan-university/',
    opensFlywire: true,
  },
  {
    itemKey: 'flight_itinerary',
    title: 'Submit Flight Itinerary to Ms. Jessa & Setsunan',
    category: 'Travel',
    dueLabel: 'By Jan 12, 2027',
    dueDateIso: '2027-01-12',
    urgency: 'medium',
    isExtended: true,
    summary: 'Share flight numbers plus Jan 17 arrival & Jan 29 departure timestamps for International House check-in and move-out.',
  },
  {
    itemKey: 'digital_entry',
    title: 'Visit Japan Web, PH eTravel & 15-Day Japan eSIM',
    category: 'Digital',
    dueLabel: 'Jan 13 – 15, 2027',
    dueDateIso: '2027-01-15',
    urgency: 'medium',
    summary: 'Save offline Immigration + Customs QR codes on Visit Japan Web, complete PH eTravel within 72h, install Welcome Suica / Google Translate JP pack.',
    actionLabel: 'Visit Japan Web',
    actionUrl: 'https://services.digital.go.jp/en/visit-japan-web/',
  },
  {
    itemKey: 'final_pack',
    title: 'Final Pack & Luggage Weigh-In',
    category: 'Packing',
    dueLabel: 'Jan 16, 2027',
    dueDateIso: '2027-01-16',
    urgency: 'standard',
    summary: 'Check-in ≤ 20 kg, carry-on ≤ 7 kg (power bank in carry-on!), passport + printed visa, itinerary, insurance, and dorm address in backpack.',
  },
];

export const ITINERARY_DAYS: ItineraryDay[] = [
  {
    dayNumber: 1,
    dateIso: '2027-01-17',
    weekday: 'Sun',
    shortDate: 'Jan 17',
    week: 1,
    title: 'Arrival & Dorm Check-In',
    dayType: 'arrival',
    campusDay: false,
    leaveDormTime: null,
    commuteCostJpy: 1400,
    weatherTip: 'Bring your winter coat in carry-on or wear it for arrival at KIX (evening temps drop near 2–4°C).',
    officialSessions: [
      { time: 'Afternoon / Eve', title: 'Arrive at KIX & Transfer to Noe', location: 'KIX → Tennoji → Kyobashi → Noe', kind: 'logistics' },
      { time: 'Check-In', title: 'Dorm Reception Check-In & Orientation', location: 'Josho Gakuen International House', kind: 'logistics' },
    ],
    freeTimePlan: {
      area: 'Noe / Joto-ku Neighborhood',
      headline: 'Settle in & stock breakfast essentials',
      summary: 'Get your ICOCA or activate Welcome Suica Mobile at KIX, ride JR Rapid + Keihan Local to Noe Exit 1, check in, and grab warm dinner staples nearby.',
      highlights: [
        'Hankyu Oasis supermarket (20%–50% off bento boxes after 7:30 PM)',
        'Lawson right at Keihan Noe Exit 1 for onigiri, hot drinks & IC card top-up',
        'Test dorm Wi-Fi, laundry room instructions (use Google Translate camera)',
      ],
      transitShortcut: 'KIX → JR Rapid (Cars 1–4) → Tennoji → JR Loop → Kyobashi → Keihan Local → Noe Exit 1 (~75 min, ¥1,400)',
      budgetTip: 'Withdraw extra Yen at 7-Eleven 7-Bank ATM on your walk if needed.',
      mapQuery: 'Hankyu Oasis Noe Osaka',
    },
  },
  {
    dayNumber: 2,
    dateIso: '2027-01-18',
    weekday: 'Mon',
    shortDate: 'Jan 18',
    week: 1,
    title: 'Orientation, Welcome Party & Campus Tour',
    dayType: 'culture',
    campusDay: true,
    leaveDormTime: '08:10',
    commuteCostJpy: 1060,
    weatherTip: 'Smart casual attire recommended for Orientation and Welcome Party photos.',
    officialSessions: [
      { time: '09:20 – 10:50', title: 'Program Orientation', location: 'Setsunan University (Neyagawa)', kind: 'event' },
      { time: '11:00 – 12:30', title: 'Welcome Party', location: 'Setsunan University', kind: 'culture' },
      { time: '12:30+', title: 'Guided Campus Tour', location: 'Setsunan University', kind: 'event' },
    ],
    freeTimePlan: {
      area: 'Kyobashi Station District',
      headline: 'First cohort group dinner one stop from dorm',
      summary: 'Meet your 27 fellow participants and Setsunan student buddies, then celebrate Day 1 campus life at affordable Kyobashi eateries right next to Noe.',
      highlights: [
        'Kyobashi arcade ramen, tonkatsu & casual izakayas',
        'Keihan Mall Kyobashi for quick winter essentials or Uniqlo Heattech refills',
        'Short 3-minute ride (1 stop) back to Noe Station',
      ],
      transitShortcut: 'Setsunan → Bus to Neyagawashi → Keihan Local to Kyobashi (~40 min)',
      budgetTip: 'Dinner sets in Kyobashi average ¥900–¥1,400.',
      mapQuery: 'Kyobashi Station Osaka',
    },
  },
  {
    dayNumber: 3,
    dateIso: '2027-01-19',
    weekday: 'Tue',
    shortDate: 'Jan 19',
    week: 1,
    title: 'Classes 1–2 & Osaka Castle',
    dayType: 'class',
    campusDay: true,
    leaveDormTime: '08:10',
    commuteCostJpy: 1060,
    officialSessions: [
      { time: '09:20 – 10:50', title: 'Japanese Class 1', instructor: 'Prof. Kamada', location: 'Setsunan University', kind: 'academic' },
      { time: '11:00 – 12:30', title: 'Japanese Class 2', instructor: 'Prof. Kamada', location: 'Setsunan University', kind: 'academic' },
      { time: '12:30+', title: 'Free Time', location: 'Osaka City', kind: 'logistics' },
    ],
    freeTimePlan: {
      area: 'Osaka Castle & Tenjinbashisuji',
      headline: 'Historic fortress park & Japan’s longest shotengai',
      summary: 'Return via Keihan to Kyobashi or Temmabashi, walk into Osaka Castle Park and the main keep museum, then stroll Tenjinbashisuji Shopping Street.',
      highlights: [
        'Osaka Castle Main Keep & panoramic 8th-floor observation deck',
        'Tenjinbashisuji Shopping Street (2.6 km covered arcade)',
        'Affordable conveyor sushi, croquettes & local ramen stalls',
      ],
      transitShortcut: 'Keihan Neyagawashi → Kyobashi / Temmabashi (~25 min) → 12 min walk to Castle Park',
      budgetTip: 'Osaka Castle Main Keep admission is ¥600 (keep student ID handy).',
      mapQuery: 'Osaka Castle Park',
    },
  },
  {
    dayNumber: 4,
    dateIso: '2027-01-20',
    weekday: 'Wed',
    shortDate: 'Jan 20',
    week: 1,
    title: 'Classes 3–4 & Minami (Dotonbori)',
    dayType: 'class',
    campusDay: true,
    leaveDormTime: '08:10',
    commuteCostJpy: 1060,
    officialSessions: [
      { time: '09:20 – 10:50', title: 'Japanese Class 3', instructor: 'Prof. Kamada', location: 'Setsunan University', kind: 'academic' },
      { time: '11:00 – 12:30', title: 'Japanese Class 4', instructor: 'Prof. Kamada', location: 'Setsunan University', kind: 'academic' },
      { time: '12:30+', title: 'Free Time', location: 'Minami / Namba', kind: 'logistics' },
    ],
    freeTimePlan: {
      area: 'Dotonbori, Shinsaibashi & Kuromon',
      headline: 'Neon canals, street food & Amerikamura',
      summary: 'Head straight to Kuromon Market before 4:00 PM stalls close, then experience Dotonbori’s Glico Running Man, Hozenji Yokocho, and Shinsaibashi-suji.',
      highlights: [
        'Kuromon Ichiba Market (visit before 4:00 PM!)',
        'Dotonbori canal walk, Glico sign & Hozenji Yokocho stone alley',
        'Authentic Osaka okonomiyaki or kushikatsu + Amerikamura thrift shops',
      ],
      transitShortcut: 'Keihan to Yodoyabashi → Osaka Metro Midosuji Line to Namba (~25 min from Noe, ¥370)',
      budgetTip: 'Carry ¥5,000+ cash for Kuromon street stalls and small okonomiyaki shops.',
      mapQuery: 'Dotonbori Osaka',
    },
  },
  {
    dayNumber: 5,
    dateIso: '2027-01-21',
    weekday: 'Thu',
    shortDate: 'Jan 21',
    week: 1,
    title: 'Official Field Trip: Uji, Kyoto',
    dayType: 'field-trip',
    campusDay: true,
    leaveDormTime: '08:10',
    commuteCostJpy: 0,
    weatherTip: 'Uji sits along the river in Kyoto Prefecture — pack gloves, scarf, and warm socks.',
    officialSessions: [
      { time: 'ALL DAY', title: 'Setsunan Official Field Trip — Uji, Kyoto', location: 'Uji (Byodoin Temple & Uji River)', kind: 'trip' },
    ],
    freeTimePlan: {
      area: 'Uji, Kyoto Prefecture',
      headline: 'World Heritage Byodoin & ceremonial Uji matcha',
      summary: 'Official Setsunan excursion included in your ¥85,000 fee. Explore Byodoin Temple (depicted on the ¥10 coin), Uji River bridges, and traditional tea houses.',
      highlights: [
        'Byodoin Temple Phoenix Hall (compare it with a real ¥10 coin!)',
        'Omotesando tea street for fresh matcha soft-serve & hojicha',
        'Authentic Uji matcha powder tins for family pasalubong',
      ],
      transitShortcut: 'Organized Setsunan Program excursion (check LINE for exact assembly time)',
      budgetTip: 'Bring extra ¥3,000–¥5,000 cash for matcha sweets and small heritage tea shops.',
      mapQuery: 'Byodoin Temple Uji Kyoto',
    },
  },
  {
    dayNumber: 6,
    dateIso: '2027-01-22',
    weekday: 'Fri',
    shortDate: 'Jan 22',
    week: 1,
    title: 'Class 5, Takoyaki Party & Umeda Night',
    dayType: 'culture',
    campusDay: true,
    leaveDormTime: '10:00',
    commuteCostJpy: 1060,
    officialSessions: [
      { time: '09:20 – 10:50', title: 'Morning Free Time (Late Start)', location: 'Dormitory / Noe', kind: 'logistics' },
      { time: '11:00+', title: 'Japanese Class 5 & Takoyaki Party', instructor: 'Prof. Kamada', location: 'Setsunan University', kind: 'culture' },
    ],
    freeTimePlan: {
      area: 'Umeda / Osaka Station',
      headline: 'Slow laundry morning + Yodobashi tech & night skyline',
      summary: 'Sleep in, run dorm laundry, and leave around 10:00 AM for Class 5 & Takoyaki Party. In the evening, explore Umeda’s megastores and skyline.',
      highlights: [
        'Yodobashi Camera Multimedia Umeda (massive electronics & IT gear paradise)',
        'Pokémon Center Osaka inside Daimaru Umeda (13F)',
        'Umeda Sky Building Floating Garden Observatory for night views',
      ],
      transitShortcut: 'Keihan to Kyobashi → JR Osaka Loop Line to Osaka Station (~20 min, ¥340)',
      budgetTip: 'Bring your passport to Yodobashi for instant Tax-Free pricing on purchases ≥ ¥5,500.',
      mapQuery: 'Yodobashi Camera Multimedia Umeda',
    },
  },
  {
    dayNumber: 7,
    dateIso: '2027-01-23',
    weekday: 'Sat',
    shortDate: 'Jan 23',
    week: 1,
    title: 'Wadaiko Drumming & Classic Kyoto',
    dayType: 'culture',
    campusDay: true,
    leaveDormTime: '08:10',
    commuteCostJpy: 1060,
    weatherTip: 'Wear comfortable layers you can move freely in for Wadaiko drumming!',
    officialSessions: [
      { time: '09:20 – 10:50', title: 'Traditional Culture Experience: Wadaiko Drumming', location: 'Setsunan University', kind: 'culture' },
      { time: '11:00+', title: 'Free Time (Direct Keihan Access to Kyoto!)', location: 'Kyoto', kind: 'logistics' },
    ],
    freeTimePlan: {
      area: 'Fushimi Inari, Higashiyama & Gion',
      headline: 'Direct Keihan rail straight into historic Kyoto',
      summary: 'Right after Wadaiko, board Keihan Main Line northbound from Neyagawashi directly to Fushimi Inari Taisha, then Gion-Shijo for Kiyomizu-dera and golden-hour alleys.',
      highlights: [
        'Fushimi Inari Taisha iconic vermilion Senbon Torii gates',
        'Kiyomizu-dera → walk down Sannenzaka & Ninenzaka at sunset',
        'Evening dinner in Pontocho Alley or Kawaramachi, then Keihan straight back to Noe',
      ],
      transitShortcut: 'Keihan Neyagawashi northbound → Fushimi-Inari → Gion-Shijo → direct back to Noe (~50 min, ¥420)',
      budgetTip: 'Using Keihan Main Line both ways avoids JR Kyoto Station bus congestion!',
      mapQuery: 'Fushimi Inari Taisha Kyoto',
    },
  },
  {
    dayNumber: 8,
    dateIso: '2027-01-24',
    weekday: 'Sun',
    shortDate: 'Jan 24',
    week: 1,
    title: 'Full Free Day — Cohort Excursion',
    dayType: 'free-day',
    campusDay: false,
    leaveDormTime: null,
    commuteCostJpy: 0,
    weatherTip: 'Full outdoor day — pack hand warmers (kairo from any conbini) and power bank.',
    officialSessions: [
      { time: 'ALL DAY', title: 'Full Free Day (No Classes)', location: 'Kansai Region — Cohort Choice', kind: 'logistics' },
    ],
    freeTimePlan: {
      area: 'USJ / Nara + Shinsekai / West Kyoto',
      headline: 'Vote below with your CIT-U cohort for Sunday’s big trip',
      summary: 'Pick one full-day flagship excursion together: Universal Studios Japan, Nara Park bowing deer + Shinsekai nightlife, or West Kyoto’s Arashiyama & Golden Pavilion.',
      highlights: [
        'Option A: Universal Studios Japan (~35 min via Kyobashi → Nishikujo → Universal City)',
        'Option B: Nara Park deer, Todai-ji Great Buddha & Shinsekai Tsutenkaku Tower',
        'Option C: Arashiyama Bamboo Grove, Kinkaku-ji & Nishiki Market',
      ],
      transitShortcut: 'Check Transit tab for exact fares & routes for all 3 Sunday options',
      budgetTip: 'If choosing USJ, book tickets on Klook or USJ Official Site well in advance!',
      mapQuery: 'Universal Studios Japan Osaka',
    },
    hasFreeDayPoll: true,
  },
  {
    dayNumber: 9,
    dateIso: '2027-01-25',
    weekday: 'Mon',
    shortDate: 'Jan 25',
    week: 2,
    title: 'Classes 6–7 & Den Den Town',
    dayType: 'class',
    campusDay: true,
    leaveDormTime: '08:10',
    commuteCostJpy: 1060,
    officialSessions: [
      { time: '09:20 – 10:50', title: 'Japanese Class 6', instructor: 'Prof. Kamada & Fujimoto', location: 'Setsunan University', kind: 'academic' },
      { time: '11:00 – 12:30', title: 'Japanese Class 7', instructor: 'Prof. Kamada & Fujimoto', location: 'Setsunan University', kind: 'academic' },
      { time: '12:30+', title: 'Free Time', location: 'Nipponbashi / Namba', kind: 'logistics' },
    ],
    freeTimePlan: {
      area: 'Nipponbashi (Den Den Town) & Namba Parks',
      headline: 'Osaka’s Akihabara: electronics, keyboards & retro games',
      summary: 'Explore Osaka’s premier tech and pop-culture district for mechanical keyboards, PC accessories, retro consoles, anime figures, and gachapon, followed by Namba Parks.',
      highlights: [
        'Den Den Town (Ota Road) electronics, retro games & figure shops',
        'Namba Parks terraced rooftop architecture & dining',
        'Optional evening walk to nearby Shinsekai for kushikatsu',
      ],
      transitShortcut: 'Keihan to Kitahama → Sakaisuji Line to Ebisucho / Nippombashi (~25 min, ¥370)',
      mapQuery: 'Nipponbashi Den Den Town Osaka',
    },
  },
  {
    dayNumber: 10,
    dateIso: '2027-01-26',
    weekday: 'Tue',
    shortDate: 'Jan 26',
    week: 2,
    title: 'Official Field Trip: Awaji Island',
    dayType: 'field-trip',
    campusDay: true,
    leaveDormTime: '08:10',
    commuteCostJpy: 0,
    weatherTip: 'CRITICAL COLD ALERT: Coastal wind on Awaji Island in January is freezing — wear Heattech base + mid-layer + windproof outer coat + beanie & gloves!',
    officialSessions: [
      { time: 'ALL DAY', title: 'Setsunan Official Field Trip — Awaji Island', location: 'Akashi Kaikyo Bridge & Awaji Island, Hyogo', kind: 'trip' },
    ],
    freeTimePlan: {
      area: 'Awaji Island, Hyogo Prefecture',
      headline: 'Cross the Akashi Kaikyo Bridge to Osaka Bay’s island',
      summary: 'Official Setsunan cultural & scenic excursion across one of the world’s longest suspension bridges. Enjoy panoramic Seto Inland Sea views and local Awaji specialties.',
      highlights: [
        'Akashi Kaikyo Bridge crossing & Seto Inland Sea views',
        'Local Awaji onion specialties & island souvenirs',
        'Rest early tonight to polish your Jan 28 presentation slides/script',
      ],
      transitShortcut: 'Organized Setsunan Program excursion (watch LINE for departure point & time)',
      mapQuery: 'Awaji Island Hyogo Japan',
    },
  },
  {
    dayNumber: 11,
    dateIso: '2027-01-27',
    weekday: 'Wed',
    shortDate: 'Jan 27',
    week: 2,
    title: 'Classes 8–9, Presentation Prep & Kobe',
    dayType: 'class',
    campusDay: true,
    leaveDormTime: '08:10',
    commuteCostJpy: 1060,
    officialSessions: [
      { time: '09:20 – 10:50', title: 'Japanese Class 8', instructor: 'Prof. Kamada & Fujimoto', location: 'Setsunan University', kind: 'academic' },
      { time: '11:00 – 12:30', title: 'Japanese Class 9', instructor: 'Prof. Kamada & Fujimoto', location: 'Setsunan University', kind: 'academic' },
      { time: '12:30+', title: 'Presentation Prep & Free Time', location: 'Kobe or Tennoji', kind: 'logistics' },
    ],
    freeTimePlan: {
      area: 'Kobe Harborland OR Tennoji / Abeno Harukas',
      headline: 'Rehearse final Japanese speech, then sunset harbor views',
      summary: 'Spend 1–2 focused hours rehearsing tomorrow’s Final Presentation, then reward yourself with either a quick ride to Kobe Chinatown & Harborland or Abeno Harukas 300 in Tennoji.',
      highlights: [
        '1–2 hours final rehearsal for Jan 28 Japanese presentation',
        'Option 1: Kobe Nankinmachi Chinatown & Harborland night waterfront (~50 min)',
        'Option 2: Abeno Harukas 300 observatory & Q’s Mall in Tennoji (~25 min)',
      ],
      transitShortcut: 'Kobe: Kyobashi → Osaka → JR Kobe Line to Motomachi (~50 min, ¥640)',
      mapQuery: 'Kobe Harborland Japan',
    },
  },
  {
    dayNumber: 12,
    dateIso: '2027-01-28',
    weekday: 'Thu',
    shortDate: 'Jan 28',
    week: 2,
    title: 'Final Presentation, Farewell Party & Tax-Free Haul',
    dayType: 'graduation',
    campusDay: true,
    leaveDormTime: '08:10',
    commuteCostJpy: 1060,
    weatherTip: 'Smart casual outfit for Presentation & Farewell Party. Bring your PHYSICAL PASSPORT for Tax-Free shopping afterwards!',
    officialSessions: [
      { time: '09:20 – 10:50', title: 'Final Japanese Presentation', location: 'Setsunan University', kind: 'academic' },
      { time: '11:00 – 12:30', title: 'Farewell Party & Certificates', location: 'Setsunan University', kind: 'event' },
      { time: '12:30+', title: 'Final Shopping & Packing Night', location: 'Dotonbori / Umeda', kind: 'logistics' },
    ],
    freeTimePlan: {
      area: 'Don Quijote, Uniqlo/GU & Drugstores',
      headline: 'Celebrate graduation & finish pasalubong Tax-Free',
      summary: 'Wrap up your final shopping haul at Don Quijote, Uniqlo/GU, Daiso/Seria, and Matsumoto Kiyoshi / Daikoku Drug, then pack and weigh bags tonight.',
      highlights: [
        'Tax-Free discount (10% off) on purchases ≥ ¥5,500 — physical passport required!',
        'Don Quijote (Dotonbori or Umeda) for KitKats, matcha snacks & gifts',
        'Weigh check-in bag (≤20 kg) & leave room for winter coat before sleeping',
      ],
      transitShortcut: 'Umeda (~20 min) or Dotonbori (~25 min) from Noe Station',
      budgetTip: 'Sealed Tax-Free consumable bags must stay unopened until you depart Japan!',
      mapQuery: 'Don Quijote Dotonbori Osaka',
    },
  },
  {
    dayNumber: 13,
    dateIso: '2027-01-29',
    weekday: 'Fri',
    shortDate: 'Jan 29',
    week: 2,
    title: 'Dorm Move-Out & KIX Departure',
    dayType: 'departure',
    campusDay: false,
    leaveDormTime: '4h before flight',
    commuteCostJpy: 1400,
    weatherTip: 'Wear bulky shoes & winter coat through the airport to keep checked baggage under 20 kg.',
    officialSessions: [
      { time: 'Morning', title: 'Dorm Move-Out Inspection & Key Return', location: 'Josho Gakuen International House', kind: 'logistics' },
      { time: 'Flight - 4h', title: 'Depart Noe → Kyobashi → KIX', location: 'Keihan Local + JR Kansai Airport Rapid', kind: 'logistics' },
    ],
    freeTimePlan: {
      area: 'Kansai International Airport (KIX)',
      headline: 'Smooth airport transfer & final duty-free treats',
      summary: 'Complete dorm move-out inspection, return room keys, and depart at least 4 hours before your KIX → CEB flight. Spend leftover coins at airport conbini or duty-free.',
      highlights: [
        'Double-check room outlets, closet, passport, power bank in carry-on',
        'Board JR Kansai Airport Rapid Cars 1–4 at Kyobashi/Tennoji for KIX (Cars 5–8 split to Wakayama!)',
        'KIX Duty-Free classics: Tokyo Banana, Royce’ Nama Chocolate, Shiroi Koibito',
      ],
      transitShortcut: 'Noe → Keihan Local (3 min) → Kyobashi → JR Loop → Tennoji → JR Kansai Airport Rapid (Cars 1–4) → KIX',
      budgetTip: 'Use remaining ICOCA balance at KIX convenience stores & vending machines.',
      mapQuery: 'Kansai International Airport',
    },
  },
];

export const FREE_DAY_POLL_OPTIONS: FreeDayPollOption[] = [
  {
    optionKey: 'usj',
    code: 'OPTION A',
    title: 'Universal Studios Japan (USJ)',
    subtitle: 'Full theme-park thrill day in Osaka Bay',
    transit: '~35 min via Kyobashi → Nishikujo → Universal City (¥370)',
    estimatedCostJpy: 9800,
    highlights: ['Super Nintendo World', 'Wizarding World of Harry Potter', 'Hollywood Dream & Flying Dinosaur'],
    bookingTip: 'Book Studio Pass on Klook or USJ site ASAP — January weekends sell out early.',
  },
  {
    optionKey: 'nara',
    code: 'OPTION B',
    title: 'Nara Park + Shinsekai Night',
    subtitle: 'Ancient temples by day, retro neon Osaka by night',
    transit: '~60 min via Tsuruhashi → Kintetsu-Nara (¥760)',
    estimatedCostJpy: 3500,
    highlights: ['Nara Park bowing deer & deer crackers', 'Todai-ji Great Buddha Hall & Nakatanidou mochi', 'Shinsekai & Tsutenkaku Tower kushikatsu dinner'],
    bookingTip: 'No advance booking needed; wear comfortable walking shoes and bring cash for deer senbei.',
  },
  {
    optionKey: 'west-kyoto',
    code: 'OPTION C',
    title: 'West Kyoto Heritage Loop',
    subtitle: 'Arashiyama Bamboo Grove, Golden Pavilion & Nishiki Market',
    transit: '~65 min via Kyobashi → Kyoto/Arashiyama (~¥850)',
    estimatedCostJpy: 4000,
    highlights: ['Arashiyama Bamboo Grove & Togetsukyo Bridge', 'Kinkaku-ji (Golden Pavilion)', 'Nishiki Market street food crawl'],
    bookingTip: 'Leave Noe around 7:30–8:00 AM to beat midday crowds at Arashiyama Bamboo Grove.',
  },
];

export const ARRIVAL_ROUTE_STEPS: TransitStep[] = [
  {
    stepNumber: 1,
    operator: 'IC Card',
    lineName: 'ICOCA / Welcome Suica Mobile',
    lineCode: 'IC',
    lineTone: 'emerald',
    from: 'KIX Arrivals Hall',
    to: 'JR Kansai Airport Station',
    durationMin: '10 min',
    fareJpy: 'Load ¥3,000+',
    instruction: 'Follow Railway Station signs across the skybridge. iPhone: activate Welcome Suica Mobile or digital ICOCA in Apple Wallet. Android: buy a physical ICOCA card at JR ticket machines.',
  },
  {
    stepNumber: 2,
    operator: 'JR West',
    lineName: 'JR Kansai Airport Rapid Service',
    lineCode: 'S / O',
    lineTone: 'jr',
    from: 'Kansai Airport Station (KIX)',
    to: 'Tennoji Station',
    durationMin: '45–55 min',
    fareJpy: 'Included in ~¥1,220 JR fare',
    instruction: 'Board the JR Kansai Airport Rapid Service bound for Tennoji / Osaka and get off at Tennoji Station.',
    alert: 'Sit in Cars 1–4! Cars 5–8 decouple at Hineno Station toward Wakayama.',
  },
  {
    stepNumber: 3,
    operator: 'JR West',
    lineName: 'JR Osaka Loop Line (Outer / Anti-Clockwise)',
    lineCode: 'O',
    lineTone: 'jr',
    from: 'Tennoji Station',
    to: 'Kyobashi Station',
    durationMin: '15 min',
    fareJpy: 'Total KIX→Kyobashi ~¥1,220',
    instruction: 'Stay inside JR gates and transfer to the JR Osaka Loop Line heading toward Tsuruhashi and Kyobashi. Exit JR gates at Kyobashi Station.',
  },
  {
    stepNumber: 4,
    operator: 'Keihan Railway',
    lineName: 'Keihan Main Line — LOCAL Only',
    lineCode: 'KH04 → KH05',
    lineTone: 'emerald',
    from: 'Keihan Kyobashi Station',
    to: 'Keihan Noe Station',
    durationMin: '3 min (1 stop)',
    fareJpy: '¥180',
    instruction: 'Follow signs to Keihan Railway, tap in, and board a LOCAL (普通) train heading toward Kyoto / Demachiyanagi. Get off at the very next stop: Noe Station.',
    alert: 'LOCAL trains ONLY — Express, Sub-Express, and Limited Express trains skip Noe!',
  },
  {
    stepNumber: 5,
    operator: 'Walk',
    lineName: 'Noe Exit 1 → Elevated Tracks Walk',
    lineCode: '400m',
    lineTone: 'neutral',
    from: 'Noe Station (Exit 1)',
    to: 'Josho Gakuen International House',
    durationMin: '5 min',
    fareJpy: 'Free',
    instruction: 'Turn LEFT at the ticket gate and exit via Exit 1 next to Lawson. Turn RIGHT and walk straight alongside the elevated tracks to the brown brick building with a green roof next to Gamou Park. Check in at reception.',
  },
];

export const COMMUTE_ROUTE_STEPS: TransitStep[] = [
  {
    stepNumber: 1,
    operator: 'Walk',
    lineName: 'Dormitory → Keihan Noe Station',
    lineCode: '400m',
    lineTone: 'neutral',
    from: 'International House',
    to: 'Noe Station (KH05)',
    durationMin: '5 min',
    fareJpy: 'Free',
    instruction: 'Walk back alongside the elevated rail tracks toward Lawson and enter Keihan Noe Station.',
  },
  {
    stepNumber: 2,
    operator: 'Keihan Railway',
    lineName: 'Keihan Main Line (Northbound toward Kyoto)',
    lineCode: 'KH05 → KH17',
    lineTone: 'emerald',
    from: 'Noe Station (KH05)',
    to: 'Neyagawashi Station (KH17)',
    durationMin: '20 min',
    fareJpy: '¥280',
    instruction: 'Board a Keihan Local train northbound toward Kyoto. Depending on timetable, you can cross-platform transfer at Moriguchishi Station to a faster train stopping at Neyagawashi.',
  },
  {
    stepNumber: 3,
    operator: 'Walk',
    lineName: 'Neyagawashi West Exit (西口 / Nishi-guchi)',
    lineCode: 'STOP #3',
    lineTone: 'amber',
    from: 'Neyagawashi Ticket Gate',
    to: 'Bus Stop No. 3',
    durationMin: '3 min',
    fareJpy: 'Queue buffer ~5 min',
    instruction: 'Follow signs for West Exit (西口) down to the bus rotary and line up at Bus Stop No. 3.',
  },
  {
    stepNumber: 4,
    operator: 'Keihan Bus',
    lineName: 'Routes 3, 5, 10, 11, 12 or Direct Uni Bus',
    lineCode: 'BUS #3',
    lineTone: 'emerald',
    from: 'Neyagawashi West Exit Stop #3',
    to: 'Setsunan University (摂南大学)',
    durationMin: '15 min',
    fareJpy: '~¥230–¥270',
    instruction: 'Board via rear/middle door (tap ICOCA if reader present) and tap ICOCA at the front beside the driver when alighting at Setsunan University (摂南大学).',
    alert: 'Commuting is NOT included in the ¥85,000 program fee. Budget ~¥1,020–¥1,100 roundtrip per campus day.',
  },
];

export const FREE_TIME_ROUTES: FreeTimeRoute[] = [
  {
    id: 'osaka-castle',
    destination: 'Osaka Castle & Tenjinbashisuji',
    destinationJp: '大阪城・天神橋筋商店街',
    area: 'Osaka',
    durationMin: '18–22 min',
    fareJpy: 180,
    routeSummary: 'Keihan Noe → Kyobashi or Temmabashi (1–2 stops) + 12 min walk',
    transfers: 0,
    bestFor: 'History, castle keep views, Japan’s longest shopping arcade',
    linkedDay: 'Tue, Jan 19',
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Osaka+Castle&travelmode=transit',
  },
  {
    id: 'dotonbori',
    destination: 'Dotonbori, Shinsaibashi & Kuromon',
    destinationJp: '道頓堀・心斎橋・黒門市場',
    area: 'Osaka',
    durationMin: '24–28 min',
    fareJpy: 370,
    routeSummary: 'Keihan Noe → Yodoyabashi → Osaka Metro Midosuji Line → Namba',
    transfers: 1,
    bestFor: 'Glico sign, street food, okonomiyaki, Don Quijote Tax-Free',
    linkedDay: 'Wed, Jan 20 & Thu, Jan 28',
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Dotonbori+Osaka&travelmode=transit',
  },
  {
    id: 'umeda',
    destination: 'Umeda, Yodobashi Camera & Sky Building',
    destinationJp: '梅田・ヨドバシカメラ・梅田スカイビル',
    area: 'Osaka',
    durationMin: '18–22 min',
    fareJpy: 340,
    routeSummary: 'Keihan Noe → Kyobashi → JR Osaka Loop Line → Osaka Station',
    transfers: 1,
    bestFor: 'Tech/electronics shopping, Pokémon Center, night observatory',
    linkedDay: 'Fri, Jan 22',
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Yodobashi+Camera+Multimedia+Umeda&travelmode=transit',
  },
  {
    id: 'kyoto-keihan',
    destination: 'Kyoto: Fushimi Inari & Gion-Shijo',
    destinationJp: '伏見稲荷大社・祇園四条',
    area: 'Kyoto',
    durationMin: '48–55 min',
    fareJpy: 420,
    routeSummary: 'Direct Keihan Main Line northbound (transfer Express at Kyobashi/Moriguchishi) → Fushimi-Inari / Gion-Shijo',
    transfers: 1,
    bestFor: 'Red torii gates, Kiyomizu-dera, Sannenzaka, Pontocho Alley',
    linkedDay: 'Sat, Jan 23',
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Fushimi+Inari+Taisha+Kyoto&travelmode=transit',
  },
  {
    id: 'usj',
    destination: 'Universal Studios Japan (USJ)',
    destinationJp: 'ユニバーサル・スタジオ・ジャパン',
    area: 'Osaka',
    durationMin: '35–40 min',
    fareJpy: 370,
    routeSummary: 'Keihan Noe → Kyobashi → JR Loop Line → Nishikujo → JR Yumesaki Line → Universal City',
    transfers: 2,
    bestFor: 'Super Nintendo World, Harry Potter, full-day theme park',
    linkedDay: 'Sun, Jan 24 (Option A)',
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Universal+Studios+Japan&travelmode=transit',
  },
  {
    id: 'nara',
    destination: 'Nara Park & Todai-ji Great Buddha',
    destinationJp: '奈良公園・東大寺',
    area: 'Nara',
    durationMin: '55–65 min',
    fareJpy: 760,
    routeSummary: 'Keihan Noe → Kyobashi → JR Loop → Tsuruhashi → Kintetsu-Nara Rapid Express',
    transfers: 2,
    bestFor: 'Bowing deer, Todai-ji Temple, Nakatanidou freshly pounded mochi',
    linkedDay: 'Sun, Jan 24 (Option B)',
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Nara+Park&travelmode=transit',
  },
  {
    id: 'kobe',
    destination: 'Kobe Chinatown & Harborland',
    destinationJp: '神戸南京町・ハーバーランド',
    area: 'Kobe',
    durationMin: '50–60 min',
    fareJpy: 640,
    routeSummary: 'Keihan Noe → Kyobashi → JR Loop → Osaka → JR Kobe Line Rapid → Motomachi',
    transfers: 2,
    bestFor: 'Nankinmachi street snacks, waterfront lights, Kobe Port Tower',
    linkedDay: 'Wed, Jan 27',
    mapsUrl: 'https://www.google.com/maps/dir/?api=1&origin=Noe+Station+Osaka&destination=Kobe+Harborland&travelmode=transit',
  },
];

export const DORM_NEIGHBORHOOD = [
  {
    name: 'Lawson (Keihan Noe Exit 1)',
    distance: '50m from exit · 4 min from dorm',
    tip: 'Right at Exit 1 — grab quick breakfast onigiri, hot coffee, umbrellas, or top up ICOCA.',
  },
  {
    name: '7-Eleven & 7-Bank ATM',
    distance: 'Along your walk to dorm',
    tip: 'Best spot to withdraw Yen using GCash/GoTyme/Maya/Wise cards with near-mid-market FX rates.',
  },
  {
    name: 'Hankyu Oasis Supermarket',
    distance: '3 min walk near dorm',
    tip: 'Budget goldmine! Look for 20%–50% markdown stickers on fresh bento boxes & sushi after 7:30 PM.',
  },
  {
    name: 'Gamou Park Landmark',
    distance: 'Adjacent to International House',
    tip: 'Your dorm is the brown brick building with a green roof right beside the public park.',
  },
];

export const BUDGET_BASELINE_ITEMS: BudgetBaselineItem[] = [
  {
    id: 'program_fee',
    title: 'Program Fee (Flywire)',
    category: 'Program & Docs',
    amountJpy: 85000,
    amountPhp: null,
    rangeLabel: '¥85,000 (~₱35,800–₱36,500)',
    notes: 'Includes dorm, classes, Uji & Awaji trips, Welcome/Takoyaki/Farewell parties.',
  },
  {
    id: 'visa_fee',
    title: 'Visa Application Fee',
    category: 'Program & Docs',
    amountJpy: null,
    amountPhp: 5700,
    rangeLabel: '₱5,700 fixed',
    notes: 'Payable to Destination Specialists per Ms. Jessa’s update.',
  },
  {
    id: 'flights',
    title: 'Roundtrip Flights (CEB ⇄ KIX)',
    category: 'Flights & Insurance',
    amountJpy: null,
    amountPhp: 25000,
    rangeLabel: '₱20,000 – ₱30,000',
    notes: 'Includes 20 kg check-in baggage allowance (varies by booking date).',
  },
  {
    id: 'travel_tax',
    title: 'PH Travel Tax (TIEZA)',
    category: 'Flights & Insurance',
    amountJpy: null,
    amountPhp: 1620,
    rangeLabel: '₱1,620 fixed',
    notes: 'Pay online via TIEZA or at Mactan-Cebu Airport before check-in.',
  },
  {
    id: 'insurance',
    title: 'Overseas Travel Insurance',
    category: 'Flights & Insurance',
    amountJpy: null,
    amountPhp: 2000,
    rangeLabel: '₱1,500 – ₱2,500',
    notes: 'Mandatory: medical care, trip costs, lost/stolen property (Standard, Malayan, AXA, Pacific Cross).',
  },
  {
    id: 'airport_transfers',
    title: 'Airport Transfers (KIX ⇄ Noe)',
    category: 'Transit',
    amountJpy: 2800,
    amountPhp: null,
    rangeLabel: '¥2,800 (~₱1,150)',
    notes: 'Roundtrip JR Kansai Airport Rapid + Keihan Main Line Local.',
  },
  {
    id: 'campus_commute',
    title: 'Mandatory Campus Commute',
    category: 'Transit',
    amountJpy: 10000,
    amountPhp: null,
    rangeLabel: '¥10,000 (~₱4,000)',
    notes: '~9–10 campus days on Keihan Train + Bus (~¥1,020–¥1,100/day). NOT included in ¥85k fee.',
  },
  {
    id: 'free_time_transit',
    title: 'Free-Time Local Transit',
    category: 'Transit',
    amountJpy: 10000,
    amountPhp: null,
    rangeLabel: '¥8,000 – ¥12,000',
    notes: 'Osaka Metro, Kyoto Keihan, Nara/Kobe trains loaded on ICOCA / Welcome Suica.',
  },
  {
    id: 'food_meals',
    title: 'Food & Meals (13 Days)',
    category: 'Food & Meals',
    amountJpy: 36000,
    amountPhp: null,
    rangeLabel: '¥30,000 – ¥42,000',
    notes: '~¥2,500–¥3,200/day combining Hankyu Oasis bentos, conbini, campus cafeteria & dinners.',
  },
  {
    id: 'esim',
    title: 'Japan eSIM (15 Days)',
    category: 'Connectivity',
    amountJpy: null,
    amountPhp: 1000,
    rangeLabel: '₱800 – ₱1,200',
    notes: '10GB–20GB via Klook, Airalo, or Ubigi (confirm phone is eSIM-unlocked).',
  },
  {
    id: 'sightseeing',
    title: 'Sightseeing & Souvenirs',
    category: 'Sightseeing & Shopping',
    amountJpy: 22000,
    amountPhp: null,
    rangeLabel: '¥15,000 – ¥30,000',
    notes: 'Shrines, Osaka Castle, Don Quijote / Uniqlo pasalubong.',
  },
  {
    id: 'usj_optional',
    title: 'Universal Studios Japan (Optional Sun Jan 24)',
    category: 'Sightseeing & Shopping',
    amountJpy: 9800,
    amountPhp: null,
    rangeLabel: '+¥9,400–¥10,400 (~₱3,850)',
    notes: 'Toggle on if joining Option A on Free Day Sunday.',
    isOptionalUsj: true,
  },
];

export const MONEY_STRATEGY_TIPS = [
  {
    title: 'Starter Cash Only at Airport',
    detail: 'Avoid converting all pesos at Cebu or KIX (poor rates). Bring ¥15,000–¥20,000 cash for Day 1 arrival.',
  },
  {
    title: '7-Bank ATMs Inside Every 7-Eleven',
    detail: 'Withdraw Yen smoothly with GCash Visa, GoTyme Visa, Maya Card, or Wise Card for near-mid-market FX rates. Enable international usage in your app beforehand!',
  },
  {
    title: 'Always Carry ¥5,000–¥10,000 Cash + Coin Pouch',
    detail: 'Shrines, small ramen ticket machines, and street stalls are cash-only. Conbini, Uniqlo, and Don Quijote accept Visa/Mastercard.',
  },
  {
    title: 'Tax-Free Shopping (10% Off ≥ ¥5,500)',
    detail: 'Carry your physical passport (not a photocopy) to claim Tax-Free at Don Quijote, Uniqlo, Yodobashi, and drugstores.',
  },
];

export const DEFAULT_PACKING_ITEMS: PackingSeedItem[] = [
  // Documents (Carry-On)
  { id: 'doc_passport', title: 'Passport (with Japan Visa sticker) + photocopies', category: 'Documents', weightG: 80, bag: 'carry-on', isEssential: true },
  { id: 'doc_flight_vjw', title: 'Printed Flight Itinerary & Visit Japan Web QR screenshots', category: 'Documents', weightG: 40, bag: 'carry-on', isEssential: true },
  { id: 'doc_insurance', title: 'Printed Overseas Travel Insurance Policy + hotline', category: 'Documents', weightG: 30, bag: 'carry-on', isEssential: true },
  { id: 'doc_dorm_map', title: 'Printed Dormitory Address & Exit 1 Map', category: 'Documents', weightG: 20, bag: 'carry-on', isEssential: true },
  { id: 'doc_citu_id', title: 'CIT-U Student ID & Setsunan acceptance letters', category: 'Documents', weightG: 50, bag: 'carry-on', isEssential: true },
  { id: 'doc_cards_cash', title: 'Debit/Credit Cards (GCash/GoTyme/Bank) + ¥15k–¥20k cash', category: 'Documents', weightG: 120, bag: 'carry-on', isEssential: true },

  // Winter Layering
  { id: 'wear_coat', title: '1 Windproof Outer Coat / Puffer Jacket (wear on flight!)', category: 'Winter Layering', weightG: 950, bag: 'worn', isEssential: true, note: 'Wearing on the plane saves ~1 kg from checked bag.' },
  { id: 'wear_heattech', title: '4 Thermal Base Layers (Heattech tops + 2 thermal leggings)', category: 'Winter Layering', weightG: 720, bag: 'check-in', isEssential: true },
  { id: 'wear_midlayers', title: '4–5 Mid-Layers (hoodies, knitwear, sweaters, or fleece)', category: 'Winter Layering', weightG: 2100, bag: 'check-in', isEssential: true },
  { id: 'wear_bottoms', title: '3–4 Bottoms (jeans or fleece-lined trousers)', category: 'Winter Layering', weightG: 1850, bag: 'check-in', isEssential: true },
  { id: 'wear_smart_casual', title: '1 Smart Casual Outfit (Orientation, Presentation, Parties)', category: 'Winter Layering', weightG: 680, bag: 'check-in', isEssential: true },
  { id: 'wear_accessories', title: 'Warm Beanie, Scarf/Neck Gaiter & Touchscreen Gloves', category: 'Winter Layering', weightG: 320, bag: 'carry-on', isEssential: true, note: 'Essential for windy Uji & Awaji Island!' },
  { id: 'wear_shoes', title: 'Broken-in Comfortable Walking Shoes (12k–20k steps/day)', category: 'Winter Layering', weightG: 850, bag: 'worn', isEssential: true },
  { id: 'wear_socks', title: '7 Pairs of Thick / Thermal Winter Socks + Underwear', category: 'Winter Layering', weightG: 560, bag: 'check-in', isEssential: true },
  { id: 'wear_sleepwear', title: 'Indoor Sleepwear & Light Dorm Slippers', category: 'Winter Layering', weightG: 480, bag: 'check-in', isEssential: false, note: 'Dorm rooms are heated.' },

  // Tech & Power
  { id: 'tech_powerbank', title: 'Power Bank (10,000–20,000 mAh) — CARRY-ON ONLY', category: 'Tech & Power', weightG: 380, bag: 'carry-on', isEssential: true, note: 'Never pack lithium power banks in checked luggage! Cold drains batteries faster.' },
  { id: 'tech_adapter', title: 'Japan Type-A Plug Adapter (2 flat ungrounded prongs, 100V)', category: 'Tech & Power', weightG: 140, bag: 'carry-on', isEssential: true, note: 'Needed if your laptop uses a 3-prong plug.' },
  { id: 'tech_cables', title: 'Phone / Laptop Chargers, USB-C Cables & Earbuds', category: 'Tech & Power', weightG: 450, bag: 'carry-on', isEssential: true },
  { id: 'tech_laptop', title: 'Laptop / Tablet (for Final Presentation slides)', category: 'Tech & Power', weightG: 1450, bag: 'carry-on', isEssential: false },

  // Toiletries & Meds
  { id: 'med_moisturizer', title: 'Rich Moisturizer & Lip Balm (dry winter air + heaters)', category: 'Toiletries & Meds', weightG: 220, bag: 'check-in', isEssential: true },
  { id: 'med_personal', title: 'Personal Medicines (Paracetamol, lozenges, antihistamine)', category: 'Toiletries & Meds', weightG: 180, bag: 'carry-on', isEssential: true, note: 'Check Japan prohibited meds — avoid pseudoephedrine/codeine cold meds!' },
  { id: 'med_toiletries', title: 'Toothbrush, Travel Skincare, Deodorant & Small Towel', category: 'Toiletries & Meds', weightG: 540, bag: 'check-in', isEssential: true },

  // Extras
  { id: 'ext_umbrella', title: 'Compact Folding Umbrella', category: 'Extras', weightG: 260, bag: 'check-in', isEssential: false },
  { id: 'ext_coin_ecobag', title: 'Small Coin Purse (¥100/¥500 coins) + Foldable Eco-Bag', category: 'Extras', weightG: 110, bag: 'carry-on', isEssential: true, note: 'Store plastic bags cost ¥3–¥10 across Japan.' },
  { id: 'ext_trash_pouch', title: 'Small Ziplock / Trash Pouch for Backpack', category: 'Extras', weightG: 30, bag: 'carry-on', isEssential: false, note: 'Public trash cans are rare in Osaka & Kyoto.' },
  { id: 'ext_suitcase_tare', title: 'Empty 24" Check-In Suitcase Base Weight', category: 'Extras', weightG: 3600, bag: 'check-in', isEssential: true, note: 'Baseline tare weight so your 20 kg estimate stays realistic.' },
];

export const PACKING_WARNINGS = [
  {
    id: 'powerbank',
    title: 'Power Banks in Carry-On ONLY',
    detail: 'Lithium batteries (10,000–20,000 mAh) are strictly prohibited in checked luggage. Keep them in your backpack.',
  },
  {
    id: 'plugs',
    title: 'Japan Type-A 100V Outlets',
    detail: 'Standard PH 2-flat-prong chargers fit directly, but 3-prong grounded laptop bricks require a 3-to-2 Type-A adapter.',
  },
  {
    id: 'meds',
    title: 'Prohibited Cold Medications Check',
    detail: 'Do NOT bring over-the-counter cold/sinus meds containing pseudoephedrine or codeine — strictly banned at Japan Customs.',
  },
  {
    id: 'awaji_cold',
    title: 'Osaka 1°C–9°C + Windy Awaji Island',
    detail: 'Layer Heattech + knit/hoodie + windproof coat so you can peel layers easily on heavily heated Osaka trains.',
  },
];

export const PHRASEBOOK_ENTRIES: PhraseEntry[] = [
  // Arrival & Transit
  {
    id: 'tr_1',
    category: 'Arrival & Transit',
    english: 'Does this train stop at Noe Station?',
    japanese: 'この電車は野江駅に止まりますか？',
    kana: 'この でんしゃ は のえ えき に とまりますか？',
    romaji: 'Kono densha wa Noe-eki ni tomarimasu ka?',
    contextNote: 'Essential at Kyobashi — Express Keihan trains skip Noe!',
  },
  {
    id: 'tr_2',
    category: 'Arrival & Transit',
    english: 'Where is Exit 1?',
    japanese: '1番出口はどこですか？',
    kana: 'いちばん でぐち は どこ ですか？',
    romaji: 'Ichiban deguchi wa doko desu ka?',
    contextNote: 'Use at Keihan Noe Station to reach Lawson & the International House.',
  },
  {
    id: 'tr_3',
    category: 'Arrival & Transit',
    english: 'I would like to charge (top up) my IC card.',
    japanese: 'ICカードにチャージしたいです。',
    kana: 'あいしーかーど に ちゃーじ したい です。',
    romaji: 'IC kaado ni chaaji shitai desu.',
    contextNote: 'Works at station ticket offices or Lawson / 7-Eleven counters.',
  },
  {
    id: 'tr_4',
    category: 'Arrival & Transit',
    english: 'Which car goes to Kansai Airport?',
    japanese: '関西空港行きは何号車ですか？',
    kana: 'かんさいくうこう ゆき は なんごうしゃ ですか？',
    romaji: 'Kansai Kuukou yuki wa nan-gousha desu ka?',
    contextNote: 'JR Kansai Airport Rapid splits at Hineno (always sit in Cars 1–4!).',
  },
  {
    id: 'tr_5',
    category: 'Arrival & Transit',
    english: 'Excuse me, getting off here!',
    japanese: 'すみません、降ります！',
    kana: 'すみません、おります！',
    romaji: 'Sumimasen, orimasu!',
    contextNote: 'Polite phrase to move through crowded morning commuter trains.',
  },

  // Keihan Bus & Campus
  {
    id: 'bus_1',
    category: 'Keihan Bus & Campus',
    english: 'Does this bus go to Setsunan University?',
    japanese: 'このバスは摂南大学に行きますか？',
    kana: 'この ばす は せつなんだいがく に いきますか？',
    romaji: 'Kono basu wa Setsunan Daigaku ni ikimasu ka?',
    contextNote: 'Confirm at Neyagawashi West Exit Bus Stop #3 (Routes 3, 5, 10, 11, 12 or Direct).',
  },
  {
    id: 'bus_2',
    category: 'Keihan Bus & Campus',
    english: 'Where is the West Exit bus rotary?',
    japanese: '西口のバス乗り場はどこですか？',
    kana: 'にしぐち の ばす のりば は どこ ですか？',
    romaji: 'Nishiguchi no basu noriba wa doko desu ka?',
    contextNote: 'Neyagawashi Station West Exit leads directly to Stop #3.',
  },
  {
    id: 'bus_3',
    category: 'Keihan Bus & Campus',
    english: 'Nice to meet you! I am a student from Cebu, Philippines.',
    japanese: 'はじめまして！フィリピンのセブから来た学生です。',
    kana: 'はじめまして！ふぃりぴん の せぶ から きた がくせい です。',
    romaji: 'Hajimemashite! Firipin no Sebu kara kita gakusei desu.',
    contextNote: 'Great icebreaker at Orientation, Welcome Party & with student buddies.',
  },
  {
    id: 'bus_4',
    category: 'Keihan Bus & Campus',
    english: 'Could you please say that one more time slowly?',
    japanese: 'もう少しゆっくり言ってください。',
    kana: 'もう すこし ゆっくり いって ください。',
    romaji: 'Mou sukoshi yukkuri itte kudasai.',
    contextNote: 'Super helpful in Prof. Kamada & Fujimoto classes.',
  },
  {
    id: 'bus_5',
    category: 'Keihan Bus & Campus',
    english: 'Thank you for your hard work today!',
    japanese: 'お疲れ様でした！',
    kana: 'おつかれさま でした！',
    romaji: 'Otsukaresama deshita!',
    contextNote: 'Classic Japanese expression after classes, Wadaiko, or field trips.',
  },

  // Dining & Conbini
  {
    id: 'food_1',
    category: 'Dining & Conbini',
    english: 'Please heat this up (bento / onigiri).',
    japanese: '温めてください。',
    kana: 'あたためて ください。',
    romaji: 'Atatamete kudasai.',
    contextNote: 'Say this at Lawson, 7-Eleven, or FamilyMart checkout.',
  },
  {
    id: 'food_2',
    category: 'Dining & Conbini',
    english: 'No shopping bag needed, thank you.',
    japanese: '袋はいりません、大丈夫です。',
    kana: 'ふくろ は いりません、だいじょうぶ です。',
    romaji: 'Fukuro wa irimasen, daijoubu desu.',
    contextNote: 'Cashiers always ask if you need a ¥3–¥10 plastic bag.',
  },
  {
    id: 'food_3',
    category: 'Dining & Conbini',
    english: 'Check / bill, please.',
    japanese: 'お会計お願いします。',
    kana: 'おかいけい おねがいします。',
    romaji: 'Okaikei onegaishimasu.',
    contextNote: 'At many casual restaurants, you pay at the register near the exit.',
  },
  {
    id: 'food_4',
    category: 'Dining & Conbini',
    english: 'Can I pay by credit card / ICOCA?',
    japanese: 'カード／ICOCAで払えますか？',
    kana: 'かーど／いこか で はらえますか？',
    romaji: 'Kaado / ICOCA de haraemasu ka?',
    contextNote: 'Good to check before ordering at small ramen or izakaya spots.',
  },
  {
    id: 'food_5',
    category: 'Dining & Conbini',
    english: 'It was delicious! Thank you for the meal.',
    japanese: 'ごちそうさまでした！美味しかったです。',
    kana: 'ごちそうさま でした！おいしかった です。',
    romaji: 'Gochisousama deshita! Oishikatta desu.',
    contextNote: 'Say to the chef or staff when leaving any restaurant.',
  },

  // Shopping & Tax-Free
  {
    id: 'shop_1',
    category: 'Shopping & Tax-Free',
    english: 'Is Tax-Free available here?',
    japanese: '免税（タックスフリー）はできますか？',
    kana: 'めんぜい（たっくすふりー）は できますか？',
    romaji: 'Menzei (takkusu furii) wa dekimasu ka?',
    contextNote: 'Applies on purchases ≥ ¥5,500 at participating stores — bring physical passport!',
  },
  {
    id: 'shop_2',
    category: 'Shopping & Tax-Free',
    english: 'How much is this?',
    japanese: 'これはいくらですか？',
    kana: 'これ は いくら ですか？',
    romaji: 'Kore wa ikura desu ka?',
    contextNote: 'Handy at Kuromon Market, Uji tea shops & street stalls.',
  },
  {
    id: 'shop_3',
    category: 'Shopping & Tax-Free',
    english: 'Do you have a larger / smaller size?',
    japanese: 'もっと大きい／小さいサイズはありますか？',
    kana: 'もっと おおきい／ちいさい さいず は ありますか？',
    romaji: 'Motto ookii / chiisai saizu wa arimasu ka?',
    contextNote: 'Useful at Uniqlo, GU, and Shinsaibashi clothing stores.',
  },
  {
    id: 'shop_4',
    category: 'Shopping & Tax-Free',
    english: 'I’ll take this one, please.',
    japanese: 'これをください。',
    kana: 'これ を ください。',
    romaji: 'Kore o kudasai.',
    contextNote: 'Universal pointing phrase for food stalls and souvenir shops.',
  },

  // Osaka-ben Fun
  {
    id: 'osa_1',
    category: 'Osaka-ben Fun',
    english: 'Thank you very much! (Osaka dialect)',
    japanese: 'おおきに！',
    kana: 'おおきに！',
    romaji: 'Ookini!',
    contextNote: 'Warm local Kansai "thank you" — Osakans love hearing students use it!',
  },
  {
    id: 'osa_2',
    category: 'Osaka-ben Fun',
    english: 'Really?! / Seriously?! (Osaka dialect)',
    japanese: 'ほんまに？',
    kana: 'ほんま に？',
    romaji: 'Honma ni?',
    contextNote: 'Kansai version of "hontou ni?" — you will hear it everywhere in Osaka.',
  },
  {
    id: 'osa_3',
    category: 'Osaka-ben Fun',
    english: 'Super delicious! (Osaka dialect)',
    japanese: 'めっちゃ美味しい！',
    kana: 'めっちゃ おいしい！',
    romaji: 'Meccha oishii!',
    contextNote: 'Perfect reaction during the Jan 22 Takoyaki Party!',
  },
  {
    id: 'osa_4',
    category: 'Osaka-ben Fun',
    english: 'Why is that?! / Come on! (Classic Kansai tsukkomi)',
    japanese: 'なんでやねん！',
    kana: 'なんでやねん！',
    romaji: 'Nande yanen!',
    contextNote: 'Playful Osaka comedy banter — great icebreaker with Setsunan buddies.',
  },

  // Emergency
  {
    id: 'em_1',
    category: 'Emergency',
    english: 'Please help me! I need assistance.',
    japanese: '助けてください！',
    kana: 'たすけて ください！',
    romaji: 'Tasukete kudasai!',
    contextNote: 'Immediate urgent help phrase.',
  },
  {
    id: 'em_2',
    category: 'Emergency',
    english: 'Please take me to this address.',
    japanese: 'この住所までお願いします。',
    kana: 'この じゅうしょ まで おねがいします。',
    romaji: 'Kono juusho made onegaishimasu.',
    contextNote: 'Pair with the full-screen Kanji Show-to-Staff Card in the Transit tab.',
  },
  {
    id: 'em_3',
    category: 'Emergency',
    english: 'I lost my IC card / wallet / phone.',
    japanese: 'ICカード／財布／携帯をなくしました。',
    kana: 'あいしーかーど／さいふ／けいたい を なくしました。',
    romaji: 'IC kaado / saifu / keitai o nakushimashita.',
    contextNote: 'Tell station staff or a neighborhood Koban (police box) right away.',
  },
  {
    id: 'em_4',
    category: 'Emergency',
    english: 'I am not feeling well. Is there a pharmacy/clinic nearby?',
    japanese: '体調が悪いです。近くに薬局や病院はありますか？',
    kana: 'たいちょう が わるい です。ちかく に やっきょく や びょういん は ありますか？',
    romaji: 'Taichou ga warui desu. Chikaku ni yakkyoku ya byouin wa arimasu ka?',
    contextNote: 'Also contact Setsunan Global Center (+81-72-800-5500) & your travel insurance hotline.',
  },
];

export const ESSENTIAL_APPS: EssentialApp[] = [
  {
    name: 'LINE',
    role: 'Official Setsunan program messaging',
    platformNote: 'REQUIRED — Scan Naoki Ito’s QR code on Page 3 of Pre-Departure Guide 1.pdf',
    required: true,
    url: 'https://www.line.me/en/',
  },
  {
    name: 'Welcome Suica Mobile / ICOCA',
    role: 'Tap-to-ride trains, buses & conbini',
    platformNote: 'iPhone: Apple Wallet Welcome Suica Mobile / ICOCA. Android: buy physical ICOCA at KIX.',
    required: true,
    url: 'https://www.jreast.co.jp/en/multi/wsmlp/',
  },
  {
    name: 'Google Maps',
    role: 'Platform numbers, exact car guidance & live fares',
    platformNote: 'Essential for Keihan Local vs Express checks and Noe Exit 1 walking directions.',
    required: true,
  },
  {
    name: 'Google Translate',
    role: 'Camera translation for menus, bus signs & laundry',
    platformNote: 'Download the Offline Japanese Language Pack before boarding!',
    required: true,
  },
  {
    name: 'Japan Travel by NAVITIME',
    role: 'Backup rail router & station exit guide',
    platformNote: 'Great secondary checker for Kyoto/Nara/Kobe transfers.',
  },
  {
    name: 'Visit Japan Web',
    role: 'Digital Immigration & Customs QR codes',
    platformNote: 'Complete Jan 13–15 and save offline screenshots of both QR codes.',
    required: true,
    url: 'https://services.digital.go.jp/en/visit-japan-web/',
  },
];

export const EMERGENCY_CONTACTS: ContactEntry[] = [
  {
    id: 'setsunan_global',
    title: 'Setsunan University Global Center',
    subtitle: 'Official Host University Support',
    phone: '+81-72-800-5500',
    email: 'SETSUNAN.Global@josho.ac.jp',
    address: '17-8 Ikedanakamachi, Neyagawa, Osaka 572-8508',
    note: 'Primary program contact alongside Naoki Ito on LINE.',
    priority: 'program',
  },
  {
    id: 'dorm_reception',
    title: 'Josho Gakuen International House',
    subtitle: 'Dormitory Reception (Noe, Osaka)',
    phone: '+81-6-6935-8990',
    address: '2-2-26 Chuo, Joto-ku, Osaka 536-0005',
    note: 'Room key, check-in, and late-night arrival coordination.',
    priority: 'dorm',
  },
  {
    id: 'police',
    title: 'Japan Police Emergency',
    subtitle: 'Crime, Lost Passport, Accidents',
    phone: '110',
    note: 'Toll-free 24/7 across Japan.',
    priority: 'emergency',
  },
  {
    id: 'ambulance',
    title: 'Fire & Ambulance',
    subtitle: 'Medical & Fire Emergency',
    phone: '119',
    note: 'Toll-free 24/7 across Japan.',
    priority: 'emergency',
  },
  {
    id: 'visitor_hotline',
    title: 'Japan Visitor Hotline (JNTO)',
    subtitle: '24/7 English Tourist & Emergency Support',
    phone: '050-3816-2787',
    note: '24-hour English assistance for medical, weather, or travel emergencies.',
    priority: 'emergency',
  },
];

export const JAPAN_ETIQUETTE_RULES = [
  {
    title: 'Osaka Escalator Rule: Stand RIGHT',
    detail: 'In Osaka, stand on the RIGHT and walk on the LEFT — the exact opposite of Tokyo!',
  },
  {
    title: 'Silent Commuter Trains',
    detail: 'Set phones to silent mode, skip voice calls, wear backpacks on your front when crowded, and avoid eating on local trains.',
  },
  {
    title: 'Carry a Small Trash Pouch',
    detail: 'Public trash cans are rare on streets — keep wrappers in your backpack until returning to the dorm or a conbini.',
  },
  {
    title: 'Keihan Bus Boarding Ritual',
    detail: 'At Neyagawashi Stop #3, board via the rear/middle door (tap ICOCA if reader present) and exit at the front (tap beside the driver).',
  },
  {
    title: 'Physical Passport for Tax-Free',
    detail: 'Purchases ≥ ¥5,500 qualify for 10% Tax-Free at participating stores, only when you show your actual passport.',
  },
];
