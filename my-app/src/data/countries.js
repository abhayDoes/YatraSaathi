/**
 * Country data for international support.
 * emergency: main emergency dispatch number
 * ambulance: dedicated ambulance number (falls back to emergency if same)
 * plateHint: example plate format for the input placeholder
 */
export const COUNTRIES = [
  { code: 'IN', name: 'India',          flag: '🇮🇳', emergency: '112', ambulance: '108', plateHint: 'MH 12 AB 1234', strictIndia: true },
  { code: 'US', name: 'United States',  flag: '🇺🇸', emergency: '911', ambulance: '911', plateHint: 'ABC-1234' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', emergency: '999', ambulance: '999', plateHint: 'AB12 CDE' },
  { code: 'AU', name: 'Australia',      flag: '🇦🇺', emergency: '000', ambulance: '000', plateHint: 'ABC-123' },
  { code: 'CA', name: 'Canada',         flag: '🇨🇦', emergency: '911', ambulance: '911', plateHint: 'ABCD-123' },
  { code: 'DE', name: 'Germany',        flag: '🇩🇪', emergency: '112', ambulance: '112', plateHint: 'B AB 1234' },
  { code: 'FR', name: 'France',         flag: '🇫🇷', emergency: '112', ambulance: '15',  plateHint: 'AB-123-CD' },
  { code: 'IT', name: 'Italy',          flag: '🇮🇹', emergency: '112', ambulance: '118', plateHint: 'AB 123 CD' },
  { code: 'ES', name: 'Spain',          flag: '🇪🇸', emergency: '112', ambulance: '112', plateHint: '1234 ABC' },
  { code: 'NL', name: 'Netherlands',    flag: '🇳🇱', emergency: '112', ambulance: '112', plateHint: 'AB-123-CD' },
  { code: 'AE', name: 'UAE',            flag: '🇦🇪', emergency: '999', ambulance: '998', plateHint: 'A 12345' },
  { code: 'SG', name: 'Singapore',      flag: '🇸🇬', emergency: '999', ambulance: '995', plateHint: 'SBA 1234A' },
  { code: 'MY', name: 'Malaysia',       flag: '🇲🇾', emergency: '999', ambulance: '999', plateHint: 'WA 1234' },
  { code: 'TH', name: 'Thailand',       flag: '🇹🇭', emergency: '191', ambulance: '1669',plateHint: 'กข 1234' },
  { code: 'ID', name: 'Indonesia',      flag: '🇮🇩', emergency: '112', ambulance: '118', plateHint: 'B 1234 CD' },
  { code: 'PK', name: 'Pakistan',       flag: '🇵🇰', emergency: '15',  ambulance: '115', plateHint: 'LEA 1234' },
  { code: 'BD', name: 'Bangladesh',     flag: '🇧🇩', emergency: '999', ambulance: '199', plateHint: 'DHA-12-1234' },
  { code: 'NP', name: 'Nepal',          flag: '🇳🇵', emergency: '100', ambulance: '102', plateHint: 'BA 1 JA 1234' },
  { code: 'LK', name: 'Sri Lanka',      flag: '🇱🇰', emergency: '119', ambulance: '110', plateHint: 'ABC-1234' },
  { code: 'JP', name: 'Japan',          flag: '🇯🇵', emergency: '110', ambulance: '119', plateHint: '品川 500 1234' },
  { code: 'CN', name: 'China',          flag: '🇨🇳', emergency: '110', ambulance: '120', plateHint: '京A 12345' },
  { code: 'ZA', name: 'South Africa',   flag: '🇿🇦', emergency: '10111',ambulance: '10177',plateHint: 'ABC 123 GP' },
  { code: 'NG', name: 'Nigeria',        flag: '🇳🇬', emergency: '112', ambulance: '112', plateHint: 'ABC-123-DE' },
  { code: 'BR', name: 'Brazil',         flag: '🇧🇷', emergency: '190', ambulance: '192', plateHint: 'ABC-1234' },
  { code: 'MX', name: 'Mexico',         flag: '🇲🇽', emergency: '911', ambulance: '911', plateHint: 'ABC-123-D' },
];

export const COUNTRY_KEY = 'saarthi:country_code';
export const ONBOARDING_DONE_KEY = 'saarthi:onboarding_complete';
export const VEHICLE_ID_KEY = 'saarthi:vehicle_id_registered';

export function getCountryByCode(code) {
  return COUNTRIES.find(c => c.code === code) ?? COUNTRIES[0];
}
