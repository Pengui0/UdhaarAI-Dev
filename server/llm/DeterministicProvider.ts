import { categorize, extractCounterparty } from '../../statementParser';
import { logLlmCall } from './logger';
import { normalizeLanguageKey } from './schemas';
import {
  ExplanationOutput,
  ExplainUnderwritingResult,
  LlmProvider,
  MemoInput,
  ParseContext,
  ParsedMemoClassification,
  ParseTransactionsResult,
  UnderwritingMetricsInput,
  UnderwritingOfferInput,
} from './types';

export class DeterministicProvider implements LlmProvider {
  readonly name = 'deterministic' as const;

  async parseTransactions(
    rawMemos: MemoInput[],
    _context?: ParseContext
  ): Promise<ParseTransactionsResult> {
    const start = Date.now();
    const items: ParsedMemoClassification[] = rawMemos.map((m) => ({
      index: m.index,
      counterparty: extractCounterparty(m.memo, m.direction),
      category: categorize(m.memo, m.direction),
    }));

    logLlmCall({
      provider: this.name,
      operation: 'parseTransactions',
      latencyMs: Date.now() - start,
    });

    return { items, providerUsed: this.name };
  }

  async explainUnderwriting(
    metrics: UnderwritingMetricsInput,
    offer: UnderwritingOfferInput,
    language: string
  ): Promise<ExplainUnderwritingResult> {
    const start = Date.now();
    const data = buildDeterministicExplanation(metrics, offer, language);

    logLlmCall({
      provider: this.name,
      operation: 'explainUnderwriting',
      latencyMs: Date.now() - start,
    });

    return {
      data,
      engine: 'rules-engine-vernacular',
      providerUsed: this.name,
    };
  }
}

export function buildDeterministicExplanation(
  metrics: UnderwritingMetricsInput,
  offer: UnderwritingOfferInput,
  language: string
): ExplanationOutput {
  const langKey = normalizeLanguageKey(language);
  const merchantName = offer.merchantName?.trim();
  const avgIncome = (metrics.avgMonthlyIncome || 85000).toLocaleString('en-IN');
  const eligible = (offer.eligibleAmount || 150000).toLocaleString('en-IN');
  const rawSkim = offer.skimRate ?? '6%';
  const skimLabel = String(rawSkim).includes('%') ? String(rawSkim) : `${rawSkim}%`;

  if (langKey === 'hi') {
    return {
      summary: `नमस्ते ${merchantName || 'व्यापारी'} जी! आपके UPI QR कोड पर हर महीने औसतन ₹${avgIncome} की नियमित कमाई दर्ज हुई है। आपकी रोज़मर्रा की बिक्री में स्थिरता और ग्राहकों का लगातार भरोसा देखकर आपको ₹${eligible} का वर्किंग कैपिटल लोन तुरंत स्वीकृत किया गया है।`,
      keyHighlights: [
        'सुबह और शाम की नियमित QR बिक्री से मजबूत दैनिक कैशफ्लो',
        'किसी एक ग्राहक पर निर्भरता नहीं (<10% निर्भरता दर)',
        `हर आने वाले QR भुगतान से ${skimLabel} का स्वतः आसान भुगतान — कोई बउंस चार्ज या फिक्स्ड EMI का तनाव नहीं`,
      ],
      audioTranscript: `नमस्ते ${merchantName || 'जी'}! आपकी दुकान पर रोज़ाना लगातार UPI पेमेंट आ रहे हैं। आपको ₹${eligible} का लोन ${skimLabel} आसान ऑटो-कटौती के साथ स्वीकृत किया गया है।`,
    };
  }

  if (langKey === 'ta') {
    return {
      summary: `வணக்கம் ${merchantName || 'வணிகர்'} அவர்களே! உங்கள் UPI QR மூலம் மாதம் சராசரியாக ₹${avgIncome} சீரான வருமானம் வருகிறது. உங்கள் நிலையான பணப்புழக்கத்தை அடிப்படையாகக் கொண்டு ₹${eligible} உடனடி கடன் அங்கீகரிக்கப்பட்டுள்ளது.`,
      keyHighlights: [
        'தினசரி நிலையான QR பரிவர்த்தனைகள்',
        'வாடிக்கையாளர் பன்முகத்தன்மை மற்றும் குறைந்த ஆபத்து',
        `வரும் ஒவ்வொரு QR தொகையிலிருந்தும் ${skimLabel} எளிய தானியங்கி பிடித்தம்`,
      ],
      audioTranscript: `வணக்கம் ${merchantName || 'அவர்களே'}! உங்கள் வணிகத்திற்கு ₹${eligible} கடன் எளிய தானியங்கி தவணையுடன் ஒப்புதல் அளிக்கப்பட்டுள்ளது.`,
    };
  }

  if (langKey === 'bn') {
    return {
      summary: `নমস্কার ${merchantName || 'ব্যবসায়ী'} মহাশয়! আপনার UPI QR মাধ্যমে প্রতি মাসে প্রায় ₹${avgIncome} স্থিতিশীল আয় হয়। আপনার দৈনিক বিক্রির ওপর ভিত্তি করে ₹${eligible} সহজ ঋণ অনুমোদন করা হয়েছে।`,
      keyHighlights: [
        'নিয়মিত দৈনিক গ্রাহক লেনদেন ও স্বাস্থ্যকর ক্যাশফ্লো',
        'ঝুঁকিমুক্ত বৈচিত্র্যময় গ্রাহক সংখ্যা',
        `প্রতিটি QR পেমেন্ট থেকে মাত্র ${skimLabel} সহজ অটো-স্কিম পরিশোধ`,
      ],
      audioTranscript: `নমস্কার ${merchantName || 'মহাশয়'}! আপনার ব্যবসার জন্য ₹${eligible} এর দ্রুত ঋণ অনুমোদন করা হয়েছে।`,
    };
  }

  if (langKey === 'mr') {
    return {
      summary: `नमस्कार ${merchantName || 'व्यापारी'} मित्र! आपल्या UPI QR कोडवर दरमहा सरासरी ₹${avgIncome} ची नियमित आवक होत आहे. आपल्या विश्वासार्ह रोजच्या विक्रीवर आपल्याला ₹${eligible} चे खेळते भांडवल कर्ज मंजूर झाले आहे.`,
      keyHighlights: [
        'सकाळ-संध्याकाळ नियमित QR ग्राहकांची गर्दी व स्थिर कॅशफ्लो',
        'कमी जोखीम आणि विविध ग्राहकांचा विश्वास',
        `येणाऱ्या प्रत्येक QR पेमेंटमधून ${skimLabel} ऑटो-कपात — कोणतीही फिक्स EMI नाही`,
      ],
      audioTranscript: `नमस्कार! आपल्या दुकानाच्या सततच्या UPI व्यवहारांमुळे ₹${eligible} चे कर्ज मंजूर झाले आहे.`,
    };
  }

  return {
    summary: `Your recorded monthly cashflow of ₹${avgIncome} indicates steady daily retail footfall with low volatility. Based on monthly inflow and cashflow volatility, you have an indicative working capital limit of ₹${eligible}.`,
    keyHighlights: [
      'Predictable morning & evening UPI payment inflows',
      'Diversified customer footfall (<10% top customer dependency)',
      `Automatic ${skimLabel} micro-repayment per QR transaction with zero fixed monthly EMI pressure`,
    ],
    audioTranscript: `Hello ${merchantName || 'partner'}! Your shop shows steady daily UPI QR collections. We approved ₹${eligible} with flexible daily micro-repayments.`,
  };
}
