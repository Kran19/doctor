// Consent form templates
export const CONSENT_TEMPLATES = {
  laser: {
    title: 'Diode Laser Hair Removal',
    gujarati: 'હું, આથી ક્લિનિક અને ડૉક્ટરને પ્રક્રિયા કરવા માટે અધિકૃત કરું છું. મને સંભવિત જોખમો, અપેક્ષિત પરિણામો અને પ્રક્રિયા પછીની સંભાળ વિશે સંપૂર્ણ માહિતી આપવામાં આવી છે. હું સ્વેચ્છાએ આ સારવાર માટે સંમતિ આપું છું.',
    hindi: 'मैं, एतद्द्वारा क्लिनिक और डॉक्टर को इस प्रक्रिया को करने हेतु अधिकृत करता/करती हूँ। मुझे संभावित जोखिमों, अपेक्षित परिणामों और उपचार के बाद की देखभाल के बारे में पूरी जानकारी दी गई है।',
    english: 'I hereby authorize MedFlow Clinic and the attending physician to perform the Diode Laser Hair Removal procedure. I have been fully informed regarding the potential risks, post-treatment care, and expected outcomes, and provide my voluntary consent.'
  },
  prp: {
    title: 'PRP (Platelet-Rich Plasma) Therapy',
    gujarati: 'હું, આથી પ્લેટલેટ-રીચ પ્લાઝ્મા (PRP) થેરાપી માટે મારી સંમતિ આપું છું. મારા લોહીમાંથી પ્લાઝ્મા અલગ કરી સારવાર માટે ઉપયોગ કરવામાં આવશે તે બાબત મને સમજાવવામાં આવી છે.',
    hindi: 'मैं, एतद्द्वारा पीआरपी (प्लेटलेट-रिच प्लाज्मा) थेरेपी कराने हेतु अपनी सहमति प्रदान करता/करती हूँ। प्रक्रिया और आवश्यक सावधानियों को मैंने समझ लिया है।',
    english: 'I hereby grant informed consent for the Platelet-Rich Plasma (PRP) procedure. The process of autologous blood collection, centrifugation, and reinjection has been clearly explained to me.'
  },
  peel: {
    title: 'Chemical Peel & Facial Resurfacing',
    gujarati: 'હું, કેમિકલ પીલ પ્રક્રિયા માટે સંમતિ આપું છું. સારવાર બાદ હળવી લાલાશ અથવા ચામડીનું છોલાવું સામાન્ય છે તેની મને જાણ કરવામાં આવી છે.',
    hindi: 'मैं, केमिकल पील प्रक्रिया कराने की सहमति देता/देती हूँ। उपचार उपरांत हल्की लालिमा और त्वचा की देखभाल के निर्देशों से मैं अवगत हूँ।',
    english: 'I consent to undergo clinical chemical peeling and skin resurfacing. Expected temporary erythema, flaking, and strict sun-protection guidelines have been reviewed with me.'
  },
  minorSurg: {
    title: 'Minor OPD Surgical Procedure & Biopsy',
    gujarati: 'હું, નાના સર્જિકલ પ્રક્રિયા અથવા બાયોપ્સી માટે સ્વેચ્છાએ મંજૂરી આપું છું. સ્થાનિક એનેસ્થેસિયાના ઉપયોગ વિશે મારી સંમતિ છે.',
    hindi: 'मैं, लघु ओपीडी शल्य प्रक्रिया अथवा बायोप्सी हेतु अपनी सहमति देता/देती हूँ। स्थानीय एनेस्थीसिया के प्रयोग से मैं सहमत हूँ।',
    english: 'I hereby consent to the planned minor OPD surgical procedure and specimen biopsy under local anesthesia as explained by the attending surgeon.'
  },
  routineExam: {
    title: 'Clinical Examination & Investigation Consent',
    gujarati: 'હું, ક્લિનિકલ પરીક્ષણ અને જરૂરી નિદાન તપાસ માટે સંમતિ આપું છું.',
    hindi: 'मैं, नैदानिक परीक्षण और आवश्यक जांच कराने हेतु अपनी सहमति देता/देती हूँ।',
    english: 'I hereby consent to comprehensive clinical outpatient physical examination, diagnostic photography, and investigation.'
  }
};

export const cleanMrd = (mrd?: string) => {
  if (!mrd) return 'MRD-2026-0001';
  return 'MRD-' + mrd.replace(/^(MRD-)+/i, '');
};

export const cleanDoctorName = (name?: string) => {
  if (!name) return 'Dr. Arvind Shah';
  return 'Dr. ' + name.replace(/^(Dr\.?\s*)+/i, '');
};

