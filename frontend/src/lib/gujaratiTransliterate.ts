/**
 * Phonetic English / Roman -> Gujarati transliterator tailored for Indian & Gujarati patient names.
 * Preserves text that already contains Gujarati Unicode characters (\u0A80-\u0AFF).
 */

const GUJARATI_REGEX = /[\u0A80-\u0AFF]/;

const COMMON_NAMES_GU: Record<string, string> = {
  // Common First Names
  karan: 'કરણ',
  harsh: 'હર્ષ',
  raj: 'રાજ',
  rajesh: 'રાજેશ',
  ramesh: 'રમેશ',
  mahesh: 'મહેશ',
  suresh: 'સુરેશ',
  naresh: 'નરેશ',
  paresh: 'પરેશ',
  dinesh: 'દિનેશ',
  mukesh: 'મુકેશ',
  hitesh: 'હિતેશ',
  jignesh: 'જીગ્નેશ',
  kalpesh: 'કલ્પેશ',
  bhavesh: 'ભાવેશ',
  yogesh: 'યોગેશ',
  umesh: 'ઉમેશ',
  prakash: 'પ્રકાશ',
  amit: 'અમિત',
  anil: 'અનિલ',
  sunil: 'સુનીલ',
  ashok: 'અશોક',
  arvind: 'અરવિંદ',
  ajay: 'અજય',
  vijay: 'વિજય',
  sanjay: 'સંજય',
  jay: 'જય',
  dev: 'દેવ',
  dhruv: 'ધ્રુવ',
  yash: 'યશ',
  ravi: 'રવિ',
  parth: 'પાર્થ',
  nirav: 'નીરવ',
  chirag: 'ચિરાગ',
  hardik: 'હાર્દિક',
  rohit: 'રોહિત',
  rahul: 'રાહુલ',
  vivek: 'વિવેક',
  vishal: 'વિશાલ',
  kiran: 'કિરણ',
  deepak: 'દીપક',
  manish: 'મનીષ',
  bharat: 'ભારત',
  chetan: 'ચેતન',
  darshan: 'દર્શન',
  gaurav: 'ગૌરવ',
  hemant: 'હેમંત',
  ketan: 'કેતન',
  mayur: 'મયૂર',
  mihir: 'મિહિર',
  nikhil: 'નિખિલ',
  pankaj: 'પંકજ',
  pratik: 'પ્રતીક',
  sachin: 'સચિન',
  sagar: 'સાગર',
  sameer: 'સમીર',
  samir: 'સમીર',
  siddharth: 'સિદ્ધાર્થ',
  tarun: 'તરુણ',
  varun: 'વરુણ',
  nayan: 'નયન',
  kumar: 'કુમાર',
  priya: 'પ્રિયા',
  pooja: 'પૂજા',
  puja: 'પૂજા',
  neha: 'નેહા',
  nisha: 'નિશા',
  kajal: 'કાજલ',
  aarti: 'આરતી',
  arti: 'આરતી',
  anjali: 'અંજલિ',
  bhavna: 'ભાવના',
  divya: 'દિવ્યા',
  ekta: 'એકતા',
  foram: 'ફોરમ',
  geeta: 'ગીતા',
  gita: 'ગીતા',
  heena: 'હીના',
  hina: 'હીના',
  isha: 'ઈશા',
  janki: 'જાનકી',
  kavita: 'કવિતા',
  kinjal: 'કિંજલ',
  komal: 'કોમલ',
  krishna: 'કૃષ્ણા',
  meera: 'મીરા',
  mira: 'મીરા',
  mona: 'મોના',
  nidhi: 'નિધિ',
  payal: 'પાયલ',
  pinky: 'પિંકી',
  radha: 'રાધા',
  rekha: 'રેખા',
  ritu: 'ઋતુ',
  rinku: 'રિંકુ',
  sapna: 'સપના',
  sejal: 'સેજલ',
  shilpa: 'શિલ્પા',
  sneha: 'સ્નેહા',
  sonal: 'સોનલ',
  suman: 'સુમન',
  swati: 'સ્વાતિ',
  trupti: 'તૃપ્તિ',
  urvi: 'ઉર્વી',
  varsha: 'વર્ષા',
  vidhi: 'વિધિ',
  anita: 'અનિતા',
  sunita: 'સુનિતા',
  meena: 'મીના',
  mina: 'મીના',
  rinkal: 'રિંકલ',
  hetal: 'હેતલ',
  sheetal: 'શીતલ',
  shital: 'શીતલ',
  dimple: 'ડિમ્પલ',
  khushi: 'ખુશી',
  diya: 'દિયા',
  jiya: 'જિયા',
  riya: 'રિયા',
  // Common Surnames
  patel: 'પટેલ',
  shah: 'શાહ',
  mehta: 'મેહતા',
  desai: 'દેસાઈ',
  joshi: 'જોશી',
  modi: 'મોદી',
  gandhi: 'ગાંધી',
  dave: 'દવે',
  vyas: 'વ્યાસ',
  trivedi: 'ત્રિવેદી',
  bhatt: 'ભટ્ટ',
  pandya: 'પંડ્યા',
  parmar: 'પરમાર',
  solanki: 'સોલંકી',
  chauhan: 'ચૌહાણ',
  rathod: 'રાઠોડ',
  jadeja: 'જાડેજા',
  gohil: 'ગોહિલ',
  thakor: 'ઠાકોર',
  prajapati: 'પ્રજાપતિ',
  mistry: 'મિસ્ત્રી',
  soni: 'સોની',
  khatri: 'ખત્રી',
  sharma: 'શર્મા',
  verma: 'વર્મા',
  gupta: 'ગુપ્તા',
  singh: 'સિંહ',
  yadav: 'યાદવ',
  patil: 'પાટીલ',
  valaki: 'વાલકી',
  khan: 'ખાન',
  shaikh: 'શેખ',
  pathan: 'પઠાણ',
  ansari: 'અન્સારી',
  shetty: 'શેટ્ટી',
  nair: 'નાયર',
  bhai: 'ભાઈ',
  ben: 'બેન',
  patient: 'દર્દી',
};

const INDEPENDENT_VOWELS: Array<[string, string]> = [
  ['aa', 'આ'],
  ['ai', 'ઐ'],
  ['au', 'ઔ'],
  ['ee', 'ઈ'],
  ['ii', 'ઈ'],
  ['oo', 'ઊ'],
  ['uu', 'ઊ'],
  ['a', 'અ'],
  ['i', 'ઇ'],
  ['u', 'ઉ'],
  ['e', 'એ'],
  ['o', 'ઓ'],
];

const VOWEL_MATRAS: Array<[string, string]> = [
  ['aa', 'ા'],
  ['ai', 'ૈ'],
  ['au', 'ૌ'],
  ['ee', 'ી'],
  ['ii', 'ી'],
  ['oo', 'ૂ'],
  ['uu', 'ૂ'],
  ['a', ''],
  ['i', 'િ'],
  ['u', 'ુ'],
  ['e', 'ે'],
  ['o', 'ો'],
];

const CONSONANTS: Array<[string, string]> = [
  ['ksh', 'ક્ષ'],
  ['chh', 'છ'],
  ['shr', 'શ્ર'],
  ['kh', 'ખ'],
  ['gh', 'ઘ'],
  ['ch', 'ચ'],
  ['jh', 'ઝ'],
  ['th', 'થ'],
  ['dh', 'ધ'],
  ['ph', 'ફ'],
  ['bh', 'ભ'],
  ['sh', 'શ'],
  ['gn', 'જ્ઞ'],
  ['gy', 'જ્ઞ'],
  ['tr', 'ત્ર'],
  ['k', 'ક'],
  ['q', 'ક'],
  ['g', 'ગ'],
  ['c', 'ક'],
  ['j', 'જ'],
  ['z', 'ઝ'],
  ['t', 'ત'],
  ['d', 'દ'],
  ['n', 'ન'],
  ['p', 'પ'],
  ['f', 'ફ'],
  ['b', 'બ'],
  ['m', 'મ'],
  ['y', 'ય'],
  ['r', 'ર'],
  ['l', 'લ'],
  ['v', 'વ'],
  ['w', 'વ'],
  ['s', 'સ'],
  ['h', 'હ'],
  ['x', 'ક્સ'],
];

const HALANT = '્';
const ANUSVARA = 'ં';

function matchPrefix(str: string, index: number, table: Array<[string, string]>): [string, string] | null {
  for (const [latin, guj] of table) {
    if (str.startsWith(latin, index)) return [latin, guj];
  }
  return null;
}

function transliterateWord(rawWord: string): string {
  if (!rawWord) return '';
  if (GUJARATI_REGEX.test(rawWord)) return rawWord;

  // Keep digits/punctuation intact
  if (/^[^a-zA-Z]+$/.test(rawWord)) return rawWord;

  const clean = rawWord.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return rawWord;

  // 1. Direct lookup for common Gujarati/Indian names
  if (COMMON_NAMES_GU[clean]) return COMMON_NAMES_GU[clean];

  // Handle common suffixes like -bhai / -ben (e.g. rameshbhai -> રમેશભાઈ)
  for (const suffix of ['bhai', 'ben', 'kumar', 'benji']) {
    if (clean.length > suffix.length + 2 && clean.endsWith(suffix)) {
      const root = clean.slice(0, -suffix.length);
      const rootGu = COMMON_NAMES_GU[root] || transliterateWord(root);
      const sufGu = COMMON_NAMES_GU[suffix] || transliterateWord(suffix);
      return `${rootGu}${sufGu}`;
    }
  }

  // 2. Phonetic transliteration fallback
  let out = '';
  let i = 0;

  while (i < clean.length) {
    const cons = matchPrefix(clean, i, CONSONANTS);
    if (cons) {
      const [cLatin, cGuj] = cons;
      i += cLatin.length;

      // Check for following vowel
      const vowel = matchPrefix(clean, i, VOWEL_MATRAS);
      if (vowel) {
        const [vLatin, vMatra] = vowel;
        // Trailing 'a' in Indian names (e.g., "priya", "neha") usually sounds like 'ા'
        if (vLatin === 'a' && i + vLatin.length === clean.length && clean.length >= 3) {
          out += cGuj + 'ા';
        } else {
          out += cGuj + vMatra;
        }
        i += vLatin.length;
      } else {
        // Consonant followed by another consonant (mid-word)
        const nextCons = matchPrefix(clean, i, CONSONANTS);
        if (nextCons) {
          // Nasal 'n' or 'm' before a stop consonant becomes anusvara (ં) when preceded by a vowel/consonant
          if ((cLatin === 'n' || cLatin === 'm') && out.length > 0 && !out.endsWith(HALANT)) {
            out += ANUSVARA;
          } else if (cLatin === 'r' && nextCons[0] !== 'r') {
            out += cGuj + HALANT;
          } else {
            // In casual Romanized Indian names (e.g. "krm", "abc"), avoid unreadable stacked halants if >2 chars
            out += cGuj;
          }
        } else {
          // Word-final consonant: inherent schwa silent in Gujarati, no halant needed
          out += cGuj;
        }
      }
      continue;
    }

    const indVowel = matchPrefix(clean, i, INDEPENDENT_VOWELS);
    if (indVowel) {
      out += indVowel[1];
      i += indVowel[0].length;
      continue;
    }

    out += clean[i];
    i += 1;
  }

  return out || rawWord;
}

export function toGujaratiName(input?: string | null): string {
  if (!input) return 'દર્દી';
  const trimmed = String(input).trim();
  if (!trimmed) return 'દર્દી';
  if (GUJARATI_REGEX.test(trimmed)) return trimmed;

  return trimmed
    .split(/\s+/)
    .map(part => transliterateWord(part))
    .join(' ');
}
