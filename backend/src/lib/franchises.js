/** The 10 franchises a participant can manage. Colors are original UI accents. */
export const FRANCHISES = [
  { id: 'CSK', name: 'Chennai Super Kings', short: 'CSK', color: '#eab308' },
  { id: 'MI', name: 'Mumbai Indians', short: 'MI', color: '#2563eb' },
  { id: 'RCB', name: 'Royal Challengers Bengaluru', short: 'RCB', color: '#dc2626' },
  { id: 'KKR', name: 'Kolkata Knight Riders', short: 'KKR', color: '#7c3aed' },
  { id: 'SRH', name: 'Sunrisers Hyderabad', short: 'SRH', color: '#ea580c' },
  { id: 'DC', name: 'Delhi Capitals', short: 'DC', color: '#0ea5e9' },
  { id: 'RR', name: 'Rajasthan Royals', short: 'RR', color: '#ec4899' },
  { id: 'PBKS', name: 'Punjab Kings', short: 'PBKS', color: '#e11d48' },
  { id: 'GT', name: 'Gujarat Titans', short: 'GT', color: '#0d9488' },
  { id: 'LSG', name: 'Lucknow Super Giants', short: 'LSG', color: '#06b6d4' },
];

export function getFranchise(id) {
  return FRANCHISES.find((f) => f.id === id) || null;
}
