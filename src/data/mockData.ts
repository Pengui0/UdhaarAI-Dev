import { LanguageInfo, MerchantPersona } from '../types';
import { ActiveLoan } from '../types';
export const SUPPORTED_LANGUAGES: LanguageInfo[] = [
  { code: 'en', name: 'English', nativeName: 'English', flag: '🇮🇳', greeting: 'Welcome' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳', greeting: 'नमस्ते' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', flag: '🇮🇳', greeting: 'வணக்கம்' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', flag: '🇮🇳', greeting: 'নমস্কার' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', flag: '🇮🇳', greeting: 'नमस्कार' },
];

export const MERCHANT_PERSONAS: MerchantPersona[] = [
  {
    id: 'ramesh-tea',
    name: 'Ramesh Patel',
    shopName: 'Ramesh Chai & Bun Maska',
    category: 'Tea Stall & Quick Snacks',
    city: 'Ahmedabad',
    state: 'Gujarat',
    dailyFootfall: 140,
    qrProvider: 'Paytm Soundbox + PhonePe QR',
    vpa: 'rameshchai@paytm',
    establishedYear: 2019,
    avatar: '☕',
    accentColor: '#F2A72E',
    avgMonthlyIncome: 85000,
    avgMonthlyExpenses: 61200,
    volatilityScore: 18.2,
    volatilityLabel: 'Low Risk',
    lowBalanceDays: 4,
    topCustomerConcentration: 31.0,
    dailyTxnCount: 68,
    cashBufferDays: 28,
    eligibleAmount: 150000,
    interestRatePerMonth: 1.15,
    annualInterestRate: 13.8,
    recommendedTenureMonths: 9,
    recommendedSkimRate: 6.0,
    monthlyData: [
      { month: 'Nov', monthLabel: 'Nov 2025', inflow: 79500, outflow: 58200, netCashflow: 21300, transactionCount: 1820, qrSharePercent: 88 },
      { month: 'Dec', monthLabel: 'Dec 2025', inflow: 83200, outflow: 60100, netCashflow: 23100, transactionCount: 1940, qrSharePercent: 91 },
      { month: 'Jan', monthLabel: 'Jan 2026', inflow: 88400, outflow: 63500, netCashflow: 24900, transactionCount: 2180, qrSharePercent: 93 },
      { month: 'Feb', monthLabel: 'Feb 2026', inflow: 84000, outflow: 60800, netCashflow: 23200, transactionCount: 2050, qrSharePercent: 92 },
      { month: 'Mar', monthLabel: 'Mar 2026', inflow: 89900, outflow: 63400, netCashflow: 26500, transactionCount: 2290, qrSharePercent: 95 },
    ],
    transactions: [
      { id: 'TXN-901', timestamp: 'Today, 08:15 AM', counterparty: 'Rahul S.', counterpartyUPI: 'rahul98@okaxis', category: 'CUSTOMER_QR_INFLOW', direction: 'INFLOW', amount: 45, mode: 'UPI_QR', memo: '2x Special Cutting Chai' },
      { id: 'TXN-902', timestamp: 'Today, 08:42 AM', counterparty: 'Vikas K.', counterpartyUPI: 'vikas@ybl', category: 'CUSTOMER_QR_INFLOW', direction: 'INFLOW', amount: 90, mode: 'UPI_QR', memo: 'Bun Maska + Ginger Chai' },
      { id: 'TXN-903', timestamp: 'Today, 09:10 AM', counterparty: 'Amul Dairy Booth #14', counterpartyUPI: 'amuldist@icici', category: 'SUPPLIER_OUTFLOW', direction: 'OUTFLOW', amount: 1420, mode: 'UPI_P2P', memo: 'Daily 20L Milk Supply' },
      { id: 'TXN-904', timestamp: 'Today, 10:30 AM', counterparty: 'Sneha P.', counterpartyUPI: 'sneha@oksbi', category: 'CUSTOMER_QR_INFLOW', direction: 'INFLOW', amount: 60, mode: 'UPI_QR', memo: 'Masala Chai' },
      { id: 'TXN-905', timestamp: 'Today, 11:15 AM', counterparty: 'Wagh Bakri Depot', counterpartyUPI: 'waghbakridist@hdfc', category: 'SUPPLIER_OUTFLOW', direction: 'OUTFLOW', amount: 3200, mode: 'UPI_P2P', memo: 'Weekly Tea & Spice Stock' },
      { id: 'TXN-906', timestamp: 'Today, 01:20 PM', counterparty: 'Office Group Scan', counterpartyUPI: 'techpark@paytm', category: 'CUSTOMER_QR_INFLOW', direction: 'INFLOW', amount: 280, mode: 'UPI_QR', memo: 'Team Afternoon Snack' },
      { id: 'TXN-907', timestamp: 'Yesterday, 05:40 PM', counterparty: 'Gujarat Gas Commercial', counterpartyUPI: 'gujarargas@billdesk', category: 'UTILITY_EXPENSE', direction: 'OUTFLOW', amount: 1850, mode: 'IMPS', memo: 'Monthly Commercial LPG' },
      { id: 'TXN-908', timestamp: 'Yesterday, 07:15 PM', counterparty: 'Evening Commuters (18 scans)', counterpartyUPI: 'multiple@upi', category: 'CUSTOMER_QR_INFLOW', direction: 'INFLOW', amount: 810, mode: 'UPI_QR', memo: 'Evening Peak Hour Scans' },
    ],
    explanation: {
      en: {
        summary: 'Your verified monthly income averages ₹85,000 against ₹61,200 in business expenses, creating a healthy net operating cashflow of ₹23,800. You recorded 4 low-balance days and a 31% top-customer concentration, qualifying you for instant micro-credit.',
        highlights: [
          'Average monthly income: ₹85,000 with steady UPI QR inflow growth of 12%.',
          'Monthly expenses of ₹61,200 leaving consistent surplus working capital.',
          '4 low-balance days and 31% concentration well within acceptable safety thresholds.',
          'Eligible for ₹1,50,000 credit limit with 6% auto-skim: on days you earn ₹2,000, only ₹120 goes to loan repayment.',
        ],
        audioTranscript: 'Hello Ramesh bhai! Your verified cashflow shows ₹85,000 monthly income and ₹61,200 expenses, leaving a reliable surplus of ₹23,800. Even with 4 low-balance days and 31% customer concentration, your steady QR sales qualify you for an instant ₹1,50,000 loan with flexible 6% daily micro-skim repayment.',
      },
      hi: {
        summary: 'आपकी प्रमाणित औसत मासिक आय ₹85,000 और व्यापारिक खर्च ₹61,200 हैं, जिससे हर महीने ₹23,800 का शुद्ध मुनाफा बचता है। 4 लो-बैलेंस दिनों और 31% ग्राहक संकेंद्रण के बावजूद आपका दैनिक QR व्यापार बेहद मजबूत है।',
        highlights: [
          'औसत मासिक कमाई: ₹85,000 (पिछले 6 महीनों की तुलना में 12% की वृद्धि)।',
          'मासिक खर्च: ₹61,200, जो नियमित कच्चा माल व दूध आपूर्ति को दर्शाता है।',
          '4 लो-बैलेंस दिन व 31% ग्राहक संकेंद्रण सुरक्षित सीमा के भीतर।',
          '₹1,50,000 के बिज़नेस लोन के लिए पात्र — 6% दैनिक ऑटो-स्किम पर।',
        ],
        audioTranscript: 'नमस्ते रमेश भाई! आपके खाते में हर महीने औसतन ₹85,000 की आय और ₹61,200 का खर्च दर्ज हुआ है, जिससे ₹23,800 का शुद्ध मुनाफा रहता है। 4 लो-बैलेंस दिन होने के बावजूद आपके नियमित QR भुगतानों के आधार पर आपको ₹1,50,000 का बिज़नेस लोन स्वीकृत किया गया है।',
      },
      ta: {
        summary: 'உங்கள் சரிபார்க்கப்பட்ட சராசரி மாதாந்திர வருமானம் ₹85,000 மற்றும் வணிகச் செலவுகள் ₹61,200 ஆகும், இதனால் ₹23,800 நிகர சேமிப்பு உள்ளது. 4 குறைந்த இருப்பு நாட்கள் மற்றும் 31% வாடிக்கையாளர் சார்பு இருந்தபோதிலும் உங்கள் பணப்புழக்கம் சிறந்தது.',
        highlights: [
          'சராசரி மாத வருமானம்: ₹85,000 (12% வளர்ச்சி).',
          'மாத செலவுகள்: ₹61,200; நிகர உபரி ₹23,800.',
          '4 குறைந்த இருப்பு நாட்கள் மற்றும் 31% வாடிக்கையாளர் அடர்த்தி பாதுகாப்பான வரம்பில் உள்ளது.',
          '₹1,50,000 கடன் தொகைக்கு 6% தானியங்கி QR பிடித்தம் மூலம் அனுமதி.',
        ],
        audioTranscript: 'வணக்கம் ரமேஷ் அண்ணா! உங்கள் தேனீர் கடையின் மாதாந்திர வருமானம் ₹85,000 மற்றும் செலவு ₹61,200 ஆக உள்ளது. 4 குறைந்த இருப்பு நாட்கள் இருந்தாலும் உங்கள் தினசரி QR விற்பனை அடிப்படையில் ₹1,50,000 கடன் அங்கீகரிக்கப்பட்டுள்ளது.',
      },
      bn: {
        summary: 'আপনার যাচাইকৃত মাসিক গড় আয় ₹৮৫,০০০ এবং ব্যবসায়িক খরচ ₹৬১,২০০, ফলে প্রতি মাসে ₹২৩,৮০০ উদ্বৃত্ত থাকে। ৪টি লো-ব্যালেন্স দিন ও ৩১% গ্রাহক নির্ভরতা সত্ত্বেও আপনার নগদ প্রবাহ নিরাপদ।',
        highlights: [
          'গড় মাসিক আয়: ₹৮৫,০০০ (১২% প্রবৃদ্ধি)।',
          'মাসিক খরচ: ₹৬১,২০০; প্রতি মাসে লাভ ₹২৩,৮০০।',
          '৪টি লো-ব্যালেন্স দিন ও ৩১% শীর্ষ গ্রাহক শেয়ার।',
          '₹১,৫০,০০০ লোনের জন্য তাৎক্ষণিক অনুমোদন (৬% দৈনিক অটো-স্কিম)।',
        ],
        audioTranscript: 'নমস্কার রমেশ ভাই! আপনার যাচাইকৃত মাসিক আয় ₹৮৫,০০০ এবং খরচ ₹৬১,২০০। ৪টি লো-ব্যালেন্স দিন সত্ত্বেও আপনার ব্যবসায়িক ধারাবাহিকতার জন্য ₹১,৫০,০০০ টাকার লোন অনুমোদন দেওয়া হয়েছে।',
      },
      mr: {
        summary: 'तुमचे सत्यापित सरासरी मासिक उत्पन्न ₹85,000 असून ₹61,200 खर्च आहे, ज्यातून ₹23,800 चा निव्वळ नफा उरतो. 4 लो-बॅलन्स दिवस आणि 31% ग्राहक संकेंद्रण असूनही तुमचा दैनंदिन QR व्यवसाय सुरक्षित आहे.',
        highlights: [
          'सरासरी मासिक उत्पन्न: ₹85,000 (12% वाढ).',
          'मासिक खर्च: ₹61,200; निव्वळ शिल्लक ₹23,800.',
          '4 लो-बॅलन्स दिवस व 31% ग्राहक संकेंद्रण सुरक्षित मर्यादेत.',
          '₹1,50,000 च्या कर्जासाठी 6% ऑटो-स्किम सुविधेसह त्वरित मान्यता.',
        ],
        audioTranscript: 'नमस्कार रमेश भाऊ! तुमच्या चहाच्या दुकानाचे मासिक उत्पन्न ₹85,000 आणि खर्च ₹61,200 आहे. 4 लो-बॅलन्स दिवस असूनही तुमच्या नियमित QR व्यवसायामुळे तुम्हाला ₹1,50,000 चे कर्ज मंजूर झाले आहे.',
      },
    },
  },
  {
    id: 'priya-tailor',
    name: 'Priya Sundaram',
    shopName: 'Priya Designer Studio & Tailoring',
    category: 'Boutique, Embroidery & Alterations',
    city: 'Coimbatore',
    state: 'Tamil Nadu',
    dailyFootfall: 35,
    qrProvider: 'Google Pay for Business',
    vpa: 'priyaboutique@okaxis',
    establishedYear: 2021,
    avatar: '🧵',
    accentColor: '#2E6FF2',
    avgMonthlyIncome: 142000,
    avgMonthlyExpenses: 78500,
    volatilityScore: 16.8,
    volatilityLabel: 'Low Risk',
    lowBalanceDays: 2,
    topCustomerConcentration: 7.2,
    dailyTxnCount: 24,
    cashBufferDays: 34,
    eligibleAmount: 260000,
    interestRatePerMonth: 1.05,
    annualInterestRate: 12.6,
    recommendedTenureMonths: 12,
    recommendedSkimRate: 7.0,
    monthlyData: [
      { month: 'Oct', monthLabel: 'Oct 2025', inflow: 128000, outflow: 72000, netCashflow: 56000, transactionCount: 680, qrSharePercent: 92 },
      { month: 'Nov', monthLabel: 'Nov 2025', inflow: 156000, outflow: 84000, netCashflow: 72000, transactionCount: 820, qrSharePercent: 95 },
      { month: 'Dec', monthLabel: 'Dec 2025', inflow: 162000, outflow: 89000, netCashflow: 73000, transactionCount: 890, qrSharePercent: 96 },
      { month: 'Jan', monthLabel: 'Jan 2026', inflow: 134000, outflow: 74000, netCashflow: 60000, transactionCount: 710, qrSharePercent: 91 },
      { month: 'Feb', monthLabel: 'Feb 2026', inflow: 131000, outflow: 71000, netCashflow: 60000, transactionCount: 690, qrSharePercent: 93 },
      { month: 'Mar', monthLabel: 'Mar 2026', inflow: 141000, outflow: 81000, netCashflow: 60000, transactionCount: 760, qrSharePercent: 94 },
    ],
    transactions: [
      { id: 'TXN-801', timestamp: 'Today, 10:45 AM', counterparty: 'Anitha R.', counterpartyUPI: 'anitha.raj@okhdfcbank', category: 'CUSTOMER_QR_INFLOW', direction: 'INFLOW', amount: 2800, mode: 'UPI_QR', memo: 'Bridal Blouse Custom Stitching' },
      { id: 'TXN-802', timestamp: 'Today, 12:10 PM', counterparty: 'Sri Lakshmi Silk Mills', counterpartyUPI: 'lakshmisilk@icici', category: 'SUPPLIER_OUTFLOW', direction: 'OUTFLOW', amount: 8500, mode: 'IMPS', memo: 'Pure Raw Silk Fabric Roll' },
      { id: 'TXN-803', timestamp: 'Today, 03:30 PM', counterparty: 'Meenakshi K.', counterpartyUPI: 'meena@paytm', category: 'CUSTOMER_QR_INFLOW', direction: 'INFLOW', amount: 1450, mode: 'UPI_QR', memo: 'Salwar Suit Designing & Fitting' },
      { id: 'TXN-804', timestamp: 'Yesterday, 04:00 PM', counterparty: 'Zari & Thread Wholesalers', counterpartyUPI: 'zarithread@axis', category: 'SUPPLIER_OUTFLOW', direction: 'OUTFLOW', amount: 3200, mode: 'UPI_P2P', memo: 'Golden Zari Spools & Sequins' },
    ],
    explanation: {
      en: {
        summary: 'Your boutique generated an average monthly income of ₹1,42,000 with strong wedding season surges and high ticket transactions averaging ₹1,200 to ₹3,500. Cashflow health is exceptional.',
        highlights: [
          'High order value: Average ticket size of ₹1,850 with steady repeat customers.',
          'Strong net operating margin of 44.7% (₹63,500 monthly free cashflow).',
          'Pre-approved for ₹2,60,000 credit line at 1.05%/month with 7% daily skim for raw material stocking.',
        ],
        audioTranscript: 'Welcome Priya! Your designer boutique demonstrates strong margins and high-value customer transactions averaging ₹1,42,000 monthly. You have been approved for a ₹2,60,000 credit limit at 1.05% monthly interest with seamless 7% UPI auto-skim deductions.',
      },
      hi: {
        summary: 'आपके बुटीक ने औसतन ₹1,42,000 प्रति माह की कमाई की है। शादी के सीज़न में मजबूत मांग और ₹1,200 से ₹3,500 के बड़े ऑर्डर के साथ आपका बिज़नेस बहुत बढ़िया चल रहा है।',
        highlights: [
          'उच्च ऑर्डर मूल्य: औसतन ₹1,850 प्रति ग्राहक और 44.7% का शुद्ध मुनाफा।',
          'कपड़ा व ज़री सप्लायर्स के साथ साफ लेन-देन।',
          '₹2,60,000 का बिज़नेस लोन 1.05% प्रति माह की दर पर स्वीकृत, सिल्क और मशीनरी खरीदने के लिए।',
        ],
        audioTranscript: 'नमस्ते प्रिया जी! आपके बुटीक का टर्नओवर बहुत शानदार है। हर महीने ₹1,42,000 की कमाई और 44% से ज्यादा मार्जिन के साथ आपको ₹2,60,000 का लोन स्वीकृत किया गया है।',
      },
      ta: {
        summary: 'உங்கள் பூட்டிக் மாதம் சராசரியாக ₹1,42,000 வருவாய் ஈட்டுகிறது. திருமண சீசன் ஆர்டர்கள் மற்றும் உயர்தர வாடிக்கையாளர்கள் மூலம் உங்கள் லாப வரம்பு 44.7% ஆக உயர்ந்துள்ளது.',
        highlights: [
          'உயர் மதிப்புள்ள ஆர்டர்கள்: சராசரி பில் தொகை ₹1,850, நம்பகமான வாடிக்கையாளர் தளம்.',
          'மூலப்பொருள் கொள்முதலுக்கான சரியான பண இருப்பு (34 நாட்கள் கேஷ் பஃபர்).',
          'துணி மற்றும் புதிய தையல் இயந்திரங்கள் வாங்க ₹2,60,000 கடன் தொகை 1.05% வட்டியில் அனுமதிக்கப்பட்டுள்ளது.',
        ],
        audioTranscript: 'வணக்கம் பிரியா அவர்களே! உங்கள் டிசைனர் ஸ்டுடியோவின் மாதாந்திர வருமானம் ₹1,42,000 மற்றும் லாபம் மிகவும் சிறப்பாக உள்ளது. உங்களுக்கு ₹2,60,000 தொழில் கடன் 1.05% வட்டியில் அங்கீகரிக்கப்பட்டுள்ளது. 7% தானியங்கி QR பிடித்தம் மூலம் எளிய முறையில் திருப்பிச் செலுத்தலாம்.',
      },
      bn: {
        summary: 'আপনার বুটিক প্রতি মাসে গড়ে ₹১,৪২,০০০ আয় করেছে। বিয়ের মৌসুমে উচ্চমূল্যের অর্ডার ও চমৎকার মার্জিনের কারণে আপনার আর্থিক স্বাস্থ্য অত্যন্ত চমৎকার।',
        highlights: [
          'প্রতি গ্রাহকের গড় বিল ₹১,৮৫০ এবং ৪৪.৭% নেট প্রফিট মার্জিন।',
          'কাঁচামাল কেনা এবং স্টক বাড়ানোর জন্য ₹২,৬০,০০০ লোন অনুমোদিত।',
        ],
        audioTranscript: 'নমস্কার প্রিয়া দেবী! আপনার বুটিকের গড় মাসিক আয় ₹১,৪২,০০০ এবং আপনার লেনদেনের প্রোফাইল অত্যন্ত চমৎকার। আপনাকে ₹২,৬০,০০০ টাকার লোন অনুমোদন দেওয়া হয়েছে।',
      },
      mr: {
        summary: 'तुमच्या बुटीकचे सरासरी मासिक उत्पन्न ₹1,42,000 असून लग्नसराईच्या काळात मोठी मागणी दिसून येते. तुमचा निव्वळ नफा 44.7% इतका उच्च आहे.',
        highlights: [
          'सरासरी बिल ₹1,850 आणि ग्राहकांचा उत्तम प्रतिसाद.',
          'सिल्क व कच्चा माल खरेदीसाठी ₹2,60,000 चे बिझनेस कर्ज 1.05% दराने मंजूर.',
        ],
        audioTranscript: 'नमस्कार प्रिया ताई! तुमच्या डिझायनर बुटीकचा मासिक टर्नओव्हर ₹1,42,000 असून उत्तम नफा आहे. कच्चा माल व साठा वाढवण्यासाठी तुम्हाला ₹2,60,000 चे कर्ज मंजूर झाले आहे.',
      },
    },
  },
  {
    id: 'balaji-tyre',
    name: 'Balaji S.',
    shopName: 'Balaji Tyre Works & Puncture Service',
    category: 'Auto Repair, Puncture & New Tyres',
    city: 'Hyderabad',
    state: 'Telangana',
    dailyFootfall: 52,
    qrProvider: 'BharatPe QR + Soundbox',
    vpa: 'balajityres@bharatpe',
    establishedYear: 2018,
    avatar: '🛞',
    accentColor: '#1BB781',
    avgMonthlyIncome: 98600,
    avgMonthlyExpenses: 56400,
    volatilityScore: 14.9,
    volatilityLabel: 'Low Risk',
    lowBalanceDays: 1,
    topCustomerConcentration: 6.5,
    dailyTxnCount: 38,
    cashBufferDays: 26,
    eligibleAmount: 180000,
    interestRatePerMonth: 1.2,
    annualInterestRate: 14.4,
    recommendedTenureMonths: 9,
    recommendedSkimRate: 6.5,
    monthlyData: [
      { month: 'Oct', monthLabel: 'Oct 2025', inflow: 91000, outflow: 52000, netCashflow: 39000, transactionCount: 1100, qrSharePercent: 86 },
      { month: 'Nov', monthLabel: 'Nov 2025', inflow: 96000, outflow: 55000, netCashflow: 41000, transactionCount: 1180, qrSharePercent: 89 },
      { month: 'Dec', monthLabel: 'Dec 2025', inflow: 104000, outflow: 59000, netCashflow: 45000, transactionCount: 1250, qrSharePercent: 91 },
      { month: 'Jan', monthLabel: 'Jan 2026', inflow: 95000, outflow: 54000, netCashflow: 41000, transactionCount: 1120, qrSharePercent: 88 },
      { month: 'Feb', monthLabel: 'Feb 2026', inflow: 99000, outflow: 57000, netCashflow: 42000, transactionCount: 1190, qrSharePercent: 90 },
      { month: 'Mar', monthLabel: 'Mar 2026', inflow: 106600, outflow: 61400, netCashflow: 45200, transactionCount: 1290, qrSharePercent: 92 },
    ],
    transactions: [
      { id: 'TXN-701', timestamp: 'Today, 09:20 AM', counterparty: 'Auto Driver Raju', counterpartyUPI: 'rajuauto@ybl', category: 'CUSTOMER_QR_INFLOW', direction: 'INFLOW', amount: 150, mode: 'UPI_QR', memo: 'Tubeless Puncture Repair + Nitrogen Air' },
      { id: 'TXN-702', timestamp: 'Today, 11:30 AM', counterparty: 'MRF Tyre Depot Secunderabad', counterpartyUPI: 'mrftyres@sbi', category: 'SUPPLIER_OUTFLOW', direction: 'OUTFLOW', amount: 14200, mode: 'IMPS', memo: 'Batch of 6x Bike Tyres + Tubes' },
      { id: 'TXN-703', timestamp: 'Today, 02:45 PM', counterparty: 'Kiran Reddy (Swift Car)', counterpartyUPI: 'kiran.r@okicici', category: 'CUSTOMER_QR_INFLOW', direction: 'INFLOW', amount: 3600, mode: 'UPI_QR', memo: '1x New Apollo Tyre + Alignment' },
    ],
    explanation: {
      en: {
        summary: 'Your auto and tyre repair shop shows consistent daily inflow of ₹98,600/month supported by local commercial auto fleets and passenger vehicle servicing.',
        highlights: [
          'Reliable footfall: 38+ daily transactions with steady morning and late evening highway traffic.',
          'Predictable monthly operating surplus of ₹42,200.',
          'Approved for ₹1,80,000 at 1.2%/mo to purchase tyre inventory at bulk distributor discounts.',
        ],
        audioTranscript: 'Hello Balaji! Your tyre shop has steady daily cashflows of ₹98,600 with consistent auto and car traffic. You are approved for a ₹1,80,000 inventory loan with 6.5% auto-skim repayment directly from your BharatPe QR scans.',
      },
      hi: {
        summary: 'आपकी टायर व पंचर दुकान पर हर महीने औसतन ₹98,600 की कमाई हो रही है। ऑटो चालकों व कार मालिकों के नियमित आवागमन से आपका कैशफ़्लो मजबूत है।',
        highlights: [
          'रोज़ाना 38+ ट्रांज़ैक्शन और ₹42,200 का शुद्ध मासिक सरप्लस।',
          'एमआरएफ व अपोलो डिस्ट्रीब्यूटर से सीधे टायर खरीदने के लिए ₹1,80,000 का लोन स्वीकृत।',
        ],
        audioTranscript: 'नमस्ते बालाजी भाई! आपकी टायर दुकान का कैशफ़्लो बहुत भरोसेमंद है। आपको ₹1,80,000 का लोन मंजूर हुआ है। रोज़ के क्यूआर स्कैन से 6.5% ऑटो-स्किम होकर आसानी से चुकाया जाएगा।',
      },
      ta: {
        summary: 'உங்கள் டயர் மற்றும் பஞ்சர் கடையில் மாதம் ₹98,600 சராசரி வருமானம் உள்ளது. தினசரி ஆட்டோ மற்றும் கார் சர்வீஸ் வாடிக்கையாளர்களால் சீரான பணவரவு உள்ளது.',
        highlights: [
          'தினமும் 38+ பரிவர்த்தனைகள், மாத நிகர லாபம் ₹42,200.',
          'மொத்த விலையில் டயர்கள் வாங்க ₹1,80,000 கடன் அங்கீகரிக்கப்பட்டுள்ளது.',
        ],
        audioTranscript: 'வணக்கம் பாலாஜி! உங்கள் டயர் கடையின் தினசரி வருவாய் சீராக உள்ளது. மொத்தமாக டயர் கொள்முதல் செய்ய ₹1,80,000 கடன் அனுமதிக்கப்பட்டுள்ளது.',
      },
      bn: {
        summary: 'আপনার টায়ার ও পাংচার দোকানে প্রতি মাসে গড়ে ₹৯৮,৬০০ আয় হচ্ছে। অটো ও গাড়ির নিয়মিত সার্ভিসের ফলে ক্যাশফ্লো খুবই নির্ভরযোগ্য।',
        highlights: [
          'দৈনিক ৩৮+ ট্রানজ্যাকশন এবং নিয়মিত সারপ্লাস।',
          'স্টক বাড়ানোর জন্য ₹১,৮০,০০০ টাকার লোন অনুমোদিত।',
        ],
        audioTranscript: 'নমস্কার বালাজি! আপনার টায়ার ওয়ার্কসের নগদ প্রবাহ খুবই মজবুত। আপনাকে ₹১,৮০,০০০ টাকার ঋণ অনুমোদন দেওয়া হয়েছে।',
      },
      mr: {
        summary: 'तुमच्या टायर व पंक्चर दुकानाची मासिक कमाई सरासरी ₹98,600 आहे. स्थिर दैनंदिन वाहनांच्या वर्दळीमुळे व्यवसाय सुरक्षित आहे.',
        highlights: [
          'दररोज 38+ व्यवहार आणि ₹42,200 चा मासिक सरप्लस.',
          'थेट वितरकाकडून टायर खरेदीसाठी ₹1,80,000 चे कर्ज मंजूर.',
        ],
        audioTranscript: 'नमस्कार बालाजी! तुमच्या टायर दुकानाचा कॅशफ्लो अतिशय चांगला आहे. तुम्हाला ₹1,80,000 चे कर्ज 6.5% ऑटो-स्किम सुविधेसह मंजूर झाले आहे.',
      },
    },
  },
  {
    id: 'ananya-kirana',
    name: 'Ananya Gupta',
    shopName: 'Gupta Super Kirana & Provision Store',
    category: 'Grocery, FMCG & Daily Staples',
    city: 'Varanasi',
    state: 'Uttar Pradesh',
    dailyFootfall: 210,
    qrProvider: 'PhonePe Smart QR + Soundbox',
    vpa: 'guptakirana@ybl',
    establishedYear: 2016,
    avatar: '🛒',
    accentColor: '#8B5CF6',
    avgMonthlyIncome: 215000,
    avgMonthlyExpenses: 162000,
    volatilityScore: 11.2,
    volatilityLabel: 'Very Low Risk',
    lowBalanceDays: 0,
    topCustomerConcentration: 3.2,
    dailyTxnCount: 125,
    cashBufferDays: 42,
    eligibleAmount: 380000,
    interestRatePerMonth: 0.95,
    annualInterestRate: 11.4,
    recommendedTenureMonths: 12,
    recommendedSkimRate: 5.0,
    monthlyData: [
      { month: 'Oct', monthLabel: 'Oct 2025', inflow: 198000, outflow: 152000, netCashflow: 46000, transactionCount: 3200, qrSharePercent: 91 },
      { month: 'Nov', monthLabel: 'Nov 2025', inflow: 212000, outflow: 161000, netCashflow: 51000, transactionCount: 3450, qrSharePercent: 93 },
      { month: 'Dec', monthLabel: 'Dec 2025', inflow: 228000, outflow: 171000, netCashflow: 57000, transactionCount: 3720, qrSharePercent: 94 },
      { month: 'Jan', monthLabel: 'Jan 2026', inflow: 208000, outflow: 158000, netCashflow: 50000, transactionCount: 3380, qrSharePercent: 92 },
      { month: 'Feb', monthLabel: 'Feb 2026', inflow: 216000, outflow: 163000, netCashflow: 53000, transactionCount: 3510, qrSharePercent: 94 },
      { month: 'Mar', monthLabel: 'Mar 2026', inflow: 228000, outflow: 167000, netCashflow: 61000, transactionCount: 3750, qrSharePercent: 95 },
    ],
    transactions: [
      { id: 'TXN-601', timestamp: 'Today, 08:30 AM', counterparty: 'Sharma Ji', counterpartyUPI: 'sharma@oksbi', category: 'CUSTOMER_QR_INFLOW', direction: 'INFLOW', amount: 320, mode: 'UPI_QR', memo: 'Aashirvaad Atta 5kg + Sugar' },
      { id: 'TXN-602', timestamp: 'Today, 10:15 AM', counterparty: 'Hindustan Unilever Depot', counterpartyUPI: 'huldist@hdfc', category: 'SUPPLIER_OUTFLOW', direction: 'OUTFLOW', amount: 24500, mode: 'NEFT', memo: 'Weekly Soaps, Detergents & Oil Stock' },
      { id: 'TXN-603', timestamp: 'Today, 12:45 PM', counterparty: 'Neha Verma', counterpartyUPI: 'nehav@ybl', category: 'CUSTOMER_QR_INFLOW', direction: 'INFLOW', amount: 740, mode: 'UPI_QR', memo: 'Spices, Dal & Dry Fruits' },
    ],
    explanation: {
      en: {
        summary: 'Your grocery store generates impressive monthly inflows of ₹2,15,000 with 125+ daily QR transactions and zero low-balance days. Outstanding creditworthiness.',
        highlights: [
          'High retail density: Over 3,500 monthly transactions with extreme customer diversity (top customer < 3.2%).',
          'Fast working capital inventory turnover of 11.4 days.',
          'Prime tier rate: Approved for ₹3,80,000 at 0.95%/mo (11.4% p.a.) with only 5% auto-skim repayment.',
        ],
        audioTranscript: 'Namaste Ananya ji! Your grocery store shows phenomenal retail velocity with over 125 daily UPI transactions and ₹2,15,000 monthly turnover. You have unlocked our Prime merchant tier with a ₹3,80,000 credit limit at just 0.95% per month interest.',
      },
      hi: {
        summary: 'आपकी किराना दुकान का मासिक टर्नओवर ₹2,15,000 है और रोज़ाना 125 से अधिक QR भुगतान आते हैं। बिना किसी बाउंस या लो-बैलेंस दिन के आपकी साख सर्वोत्तम स्तर पर है।',
        highlights: [
          'महीने में 3,500+ ग्राहक और केवल 3.2% ग्राहक संकेंद्रण।',
          'एफएमसीजी और राशन का तेज़ स्टॉक रोटेशन।',
          'प्राइम मर्चेंट दर: केवल 0.95% प्रति माह पर ₹3,80,000 का बड़ा लोन स्वीकृत, मात्र 5% दैनिक ऑटो-स्किम पर।',
        ],
        audioTranscript: 'नमस्ते अनन्या जी! आपकी सुपर किराना दुकान का व्यापार बहुत मजबूत है। महीने का ₹2,15,000 टर्नओवर और रोज़ के 125 से ज्यादा ग्राहक हैं। आपको प्राइम मर्चेंट श्रेणी में ₹3,80,000 का लोन सिर्फ 0.95% प्रति माह पर स्वीकृत हुआ है।',
      },
      ta: {
        summary: 'உங்கள் மளிகைக் கடையின் மாதாந்திர வரவு ₹2,15,000 ஆக உள்ளது. தினசரி 125க்கும் மேற்பட்ட QR வாடிக்கையாளர்கள் வருகை தருகின்றனர்.',
        highlights: [
          'மாதம் 3,500+ பரிவர்த்தனைகள், சிறந்த பணப்புழக்க கட்டுப்பாடு.',
          'பிரைம் வட்டி விகிதம்: 0.95% வட்டியில் ₹3,80,000 கடன் அங்கீகரிக்கப்பட்டுள்ளது.',
        ],
        audioTranscript: 'வணக்கம் அனன்யா! உங்கள் மளிகை வியாபாரம் அபார வளர்ச்சி கண்டுள்ளது. உங்களுக்கு ₹3,80,000 கடன் தொகை மிகக் குறைந்த 0.95% வட்டியில் அங்கீகரிக்கப்பட்டுள்ளது.',
      },
      bn: {
        summary: 'আপনার মুদি দোকানের মাসিক টার্নওভার ₹২,১৫,০০০ এবং প্রতিদিন ১২৫টিরও বেশি QR পেমেন্ট হয়। আপনার ক্রেডিট প্রোফাইল সেরা ক্যাটাগরির।',
        highlights: [
          'মাসে ৩,৫০০+ লেনদেন এবং দ্রুত পণ্য বিক্রির চক্র।',
          'প্রাইম রেট: মাত্র ০.৯৫% সুদে ₹৩,৮০,০০০ ঋণ অনুমোদন।',
        ],
        audioTranscript: 'নমস্কার অনন্যা দেবী! আপনার দোকানের লেনদেন অত্যন্ত চমৎকার। আপনাকে ₹৩,৮০,০০০ টাকার বিশেষ ঋণ অনুমোদন দেওয়া হয়েছে।',
      },
      mr: {
        summary: 'तुमच्या किराणा दुकानाची मासिक उलाढाल ₹2,15,000 असून दररोज 125+ QR व्यवहार होतात. तुमचा पत दर्जा अव्वल आहे.',
        highlights: [
          'महिन्याला 3,500+ व्यवहार आणि जलद इन्व्हेंटरी रोटेशन.',
          'प्राइम मर्चंट दर: अवघ्या 0.95% दराने ₹3,80,000 चे मोठे कर्ज मंजूर.',
        ],
        audioTranscript: 'नमस्कार अनन्या ताई! तुमच्या किराणा दुकानाचा व्यवसाय अत्यंत उत्तम सुरू आहे. तुम्हाला प्राइम श्रेणीत ₹3,80,000 चे कर्ज फक्त 0.95% प्रति महिना दराने मंजूर झाले आहे.',
      },
    },
  },
];

export const LENDING_PARTNERS = [
  { name: 'Northern Arc Capital', rating: '4.9 ★', rbiReg: 'RBI Reg: N-07.00762', logo: '🏛️' },
  { name: 'Tata Capital Financial', rating: '4.8 ★', rbiReg: 'RBI Reg: B-13.00392', logo: '🏢' },
  { name: 'DMI Finance Private Ltd', rating: '4.8 ★', rbiReg: 'RBI Reg: N-14.03211', logo: '🏦' },
];

export const MOCK_ACTIVE_LOAN: ActiveLoan = {
  id: 'LN-DEMO-882',
  lenderName: 'Northern Arc Capital',
  lenderLogo: '🏛️',
  disbursedAmount: 150000,
  totalRepayable: 165000,
  amountRepaid: 62700,
  outstandingBalance: 108000,
  interestRateMonthly: 1.15,
  skimPercentage: 6.0,
  tenureMonths: 9,
  disbursedDate: '12 Feb 2026',
  status: 'ACTIVE',
  skimHistory: [
    { id: 'SKM-101', timestamp: 'Today, 08:30 AM', customerName: 'Rahul S.', customerVpa: 'rahul@okaxis', paymentAmount: 850, skimAmount: 51, netSettlement: 799, skimPercentage: 6, loanBalanceAfter: 92949 },
    { id: 'SKM-102', timestamp: 'Yesterday, 06:15 PM', customerName: 'Vikas K.', customerVpa: 'vikas@ybl', paymentAmount: 420, skimAmount: 25.2, netSettlement: 394.8, skimPercentage: 6, loanBalanceAfter: 93000 },
  ],
  creditScore: 785,
  creditScoreChange: 35,
  nextUnlockAmount: 250000,
};

export const BACKEND_ARCHITECTURE_SPEC = {
  title: 'UdhaarAI Backend System Architecture & API Pipeline',
  description: 'Underwriting pipeline transforming unstructured UPI strings & bank PDFs into explainable micro-credit limits.',
  services: [
    {
      id: 'ingest',
      name: '1. Ingestion Service',
      endpoint: 'POST /upload',
      tech: 'FastAPI / pdfplumber + Camelot OCR',
      description: 'Ingests raw statement PDFs, GPay/PhonePe CSVs, and SMS transaction dumps. Normalizes bank table structures into standard transaction stream.',
      payloadSample: `{
  "file": "bank_statement_6m.pdf",
  "bank": "auto_detect",
  "merchant_vpa": "rameshchai@paytm"
}`,
    },
    {
      id: 'parse',
      name: '2. Transaction Parsing & Entity Extraction',
      endpoint: 'POST /parse',
      tech: 'Structured transaction classification service',
      description: 'Parses transaction memos and UPI handles into structured {counterparty, category, frequency, amount, timestamp}. Flags round-tripping, fake self-transfers, and lottery outgo.',
      payloadSample: `Prompt: "Classify UPI memo 'UPI/482910/amuldist@icici/Daily milk 20L' into category, entity, genuine_business_flag."
Output: { "category": "SUPPLIER_OUTFLOW", "counterparty": "Amul Dairy", "is_genuine": true }`,
    },
    {
      id: 'analyze',
      name: '3. Cashflow & Risk Analytics Engine',
      endpoint: 'POST /analyze',
      tech: 'Python 3.12 / Pandas / NumPy Rules Engine',
      description: 'Calculates rolling average monthly cashflow, volatility index (std dev of daily balances), seasonality index, Herfindahl-Hirschman counterparty concentration (HHI), and low-balance day penalties.',
      payloadSample: `{
  "avg_monthly_income": 85400.00,
  "volatility_score": 12.4,
  "hhi_concentration": 0.048,
  "low_balance_days": 1,
  "underwriting_composite_score": 785
}`,
    },
    {
      id: 'explain',
      name: '4. Multilingual Explainability Service',
      endpoint: 'POST /explain',
      tech: 'Vernacular explanation engine + browser speech synthesis',
      description: 'Translates cold financial ratios into warm, respectful vernacular speech (Hindi, Tamil, Bengali, Marathi, English) so street vendors easily understand why they qualified and how repayment works.',
      payloadSample: `{
  "language": "hi",
  "text": "नमस्ते रमेश भाई! आपकी रोज़ की ₹2,800 की बिक्री देखकर आपको ₹1.5 लाख का लोन मिला है...",
  "audio_url": "s3://udhaar-audio/narration_hi_ramesh.mp3"
}`,
    },
    {
      id: 'recommend',
      name: '5. Rule-Based Loan Recommendation Engine',
      endpoint: 'POST /recommend',
      tech: 'FastAPI / Deterministic Credit Policy Engine',
      description: 'Calculates eligible credit limit: 2x average monthly net cashflow (discounted by volatility & low-balance penalties). Sets auto-skim percentage (5-8%) aligned to average ticket volume.',
      payloadSample: `{
  "eligible_amount": 150000,
  "interest_rate_monthly": 1.15,
  "annual_percentage_rate": 13.8,
  "recommended_tenure_months": 9,
  "auto_skim_rate_percent": 6.0
}`,
    },
    {
      id: 'skim',
      name: '6. Auto-Skim Webhook Recovery Layer',
      endpoint: 'POST /repayment/skim',
      tech: 'Payment Gateway Webhook (Razorpay / Cashfree / NPCI UPI)',
      description: 'On each customer QR payment, gateway webhook deducts configured 5-8% micro-skim and forwards remainder to merchant instantly. Automatically adjusts repayment on slow or rainy days without bounce fees.',
      payloadSample: `Webhook Event: "CUSTOMER_PAYMENT_CAPTURED"
Incoming: ₹500.00 -> Skim (6%): ₹30.00 -> Merchant Net: ₹470.00
Loan Balance: ₹1,50,000 -> ₹1,49,970`,
    },
  ],
  dbSchemaPostgres: `-- UdhaarAI Core PostgreSQL Schema
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(120) NOT NULL,
    phone_number VARCHAR(15) UNIQUE NOT NULL,
    shop_name VARCHAR(150) NOT NULL,
    business_category VARCHAR(80) NOT NULL,
    vpa_handle VARCHAR(100) NOT NULL,
    language_pref VARCHAR(10) DEFAULT 'en',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    raw_memo TEXT NOT NULL,
    counterparty VARCHAR(120),
    counterparty_vpa VARCHAR(100),
    category VARCHAR(50) NOT NULL, -- 'CUSTOMER_QR_INFLOW', 'SUPPLIER_OUTFLOW', etc.
    direction VARCHAR(10) NOT NULL, -- 'INFLOW' | 'OUTFLOW'
    amount NUMERIC(12, 2) NOT NULL,
    is_roundtrip_flag BOOLEAN DEFAULT FALSE,
    txn_timestamp TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE cashflow_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    avg_monthly_income NUMERIC(12, 2) NOT NULL,
    avg_monthly_expenses NUMERIC(12, 2) NOT NULL,
    volatility_score NUMERIC(5, 2) NOT NULL,
    hhi_concentration NUMERIC(5, 4) NOT NULL,
    low_balance_days INT DEFAULT 0,
    credit_score INT NOT NULL,
    generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE loans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
    nbfc_partner VARCHAR(100) NOT NULL,
    disbursed_amount NUMERIC(12, 2) NOT NULL,
    total_repayable NUMERIC(12, 2) NOT NULL,
    outstanding_balance NUMERIC(12, 2) NOT NULL,
    monthly_rate NUMERIC(4, 2) NOT NULL,
    skim_percentage NUMERIC(4, 2) NOT NULL,
    tenure_months INT NOT NULL,
    status VARCHAR(20) DEFAULT 'ACTIVE',
    disbursed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE repayment_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    loan_id UUID REFERENCES loans(id) ON DELETE RESTRICT,
    customer_payment_amount NUMERIC(12, 2) NOT NULL,
    skim_amount NUMERIC(12, 2) NOT NULL,
    merchant_settled_amount NUMERIC(12, 2) NOT NULL,
    loan_balance_after NUMERIC(12, 2) NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);`,
};
