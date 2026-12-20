import { defaultHall } from './hall';
import { rng } from './rng';
import type { AgeGroup, Guest, Problem, Side } from './types';

const FEMALE = ['Priya', 'Ananya', 'Riya', 'Neha', 'Pooja', 'Kavya', 'Isha', 'Simran', 'Meera', 'Divya', 'Sneha', 'Nisha', 'Aarti', 'Shalini', 'Swati', 'Ritu', 'Komal', 'Payal', 'Tanvi', 'Aditi', 'Lakshmi', 'Kavitha', 'Deepa', 'Revathi', 'Gayathri', 'Janani', 'Harini', 'Shruti', 'Anjali', 'Sunita', 'Rekha', 'Geeta', 'Seema', 'Manju', 'Usha', 'Vidya', 'Radha', 'Bhavna', 'Jyoti', 'Mansi'];
const MALE = ['Arjun', 'Rohan', 'Karan', 'Vikram', 'Rahul', 'Aditya', 'Siddharth', 'Kabir', 'Varun', 'Nikhil', 'Amit', 'Sanjay', 'Rajiv', 'Anil', 'Vivek', 'Manish', 'Deepak', 'Gaurav', 'Harsh', 'Yash', 'Karthik', 'Venkat', 'Srinivas', 'Ravi', 'Ganesh', 'Prakash', 'Ashwin', 'Hari', 'Mohan', 'Sunil', 'Ajay', 'Vijay', 'Naveen', 'Pranav', 'Dev', 'Ishaan', 'Kunal', 'Mohit', 'Tarun', 'Abhishek'];
const ELDER_F = ['Kamla Devi', 'Savitri', 'Shanti', 'Pushpa', 'Sushila', 'Vimla', 'Kaushalya', 'Meenakshi', 'Saraswathi', 'Kamakshi', 'Janaki', 'Parvati'];
const ELDER_M = ['Om Prakash', 'Ram Lal', 'Krishan Lal', 'Hari Om', 'Bhagwan Das', 'Jagdish', 'Raghunathan', 'Subramaniam', 'Natarajan', 'Venkataraman', 'Gopal', 'Shankar'];
const KIDS = ['Aarav', 'Vihaan', 'Myra', 'Kiara', 'Advik', 'Saanvi', 'Reyansh', 'Anika', 'Ved', 'Zara', 'Ayaan', 'Ira', 'Shaurya', 'Navya', 'Kian', 'Pihu', 'Dhruv', 'Aadhya'];
const INFANTS = ['Baby Chiku', 'Baby Golu', 'Baby Pari', 'Baby Munna', 'Baby Gudiya', 'Baby Tara'];

const BRIDE_SURNAMES = ['Sharma', 'Malhotra', 'Kapoor', 'Khanna', 'Bhatia', 'Chopra', 'Arora', 'Sethi', 'Ahuja', 'Grover', 'Tandon', 'Gupta', 'Agarwal', 'Saxena', 'Mehra', 'Bajaj', 'Verma', 'Mishra', 'Sachdeva', 'Luthra'];
const GROOM_SURNAMES = ['Iyer', 'Iyengar', 'Subramanian', 'Krishnan', 'Raghavan', 'Venkatesh', 'Natarajan', 'Ramaswamy', 'Balasubramanian', 'Sundaram', 'Narayanan', 'Srinivasan', 'Chandrasekhar', 'Gopalan', 'Rajan', 'Menon', 'Pillai', 'Nair'];

interface FamilySpec {
  name: string;
  side: Side;
  language: string;
  members: { name: string; age: AgeGroup; wheelchair?: boolean; vip?: boolean; relation?: string }[];
}

/**
 * A realistic 400-guest Punjabi–Tamil winter wedding:
 * "Priya Sharma weds Arjun Iyer". Contains the scenarios from the brief:
 * grandparents who need warm seats, wheelchair users, and feuding uncles.
 */
export function demoProblem(seed = 2026, totalGuests = 400): Problem {
  const r = rng(seed);
  const fams: FamilySpec[] = [];

  // --- Hand-written families: the stars of the story -------------------
  fams.push({
    name: 'Sharma (bride\u2019s family)', side: 'bride', language: 'Punjabi',
    members: [
      { name: 'Kamla Devi Sharma', age: 'elder', vip: true, relation: 'Dadi \u2014 bride\u2019s grandmother' },
      { name: 'Om Prakash Sharma', age: 'elder', vip: true, wheelchair: true, relation: 'Dadaji \u2014 bride\u2019s grandfather' },
      { name: 'Sunita Sharma', age: 'adult', vip: true, relation: 'Bride\u2019s mother' },
      { name: 'Rajiv Sharma', age: 'adult', vip: true, relation: 'Bride\u2019s father' },
      { name: 'Ishaan Sharma', age: 'adult', relation: 'Bride\u2019s brother' },
    ],
  });
  fams.push({
    name: 'Iyer (groom\u2019s family)', side: 'groom', language: 'Tamil',
    members: [
      { name: 'Meenakshi Iyer', age: 'elder', vip: true, relation: 'Paati \u2014 groom\u2019s grandmother' },
      { name: 'Lakshmi Iyer', age: 'adult', vip: true, relation: 'Groom\u2019s mother' },
      { name: 'Venkat Iyer', age: 'adult', vip: true, relation: 'Groom\u2019s father' },
      { name: 'Janani Iyer', age: 'adult', relation: 'Groom\u2019s sister' },
      { name: 'Baby Tara', age: 'infant', relation: 'Groom\u2019s niece' },
    ],
  });
  fams.push({
    name: 'Sharma (Rakesh Chacha)', side: 'bride', language: 'Hindi',
    members: [
      { name: 'Rakesh Sharma', age: 'adult', relation: 'Rakesh Chacha \u2014 bride\u2019s uncle' },
      { name: 'Manju Sharma', age: 'adult', relation: 'Chachi' },
      { name: 'Yash Sharma', age: 'adult', relation: 'Cousin' },
      { name: 'Pihu Sharma', age: 'child', relation: 'Cousin' },
    ],
  });
  fams.push({
    name: 'Malhotra (Mukesh Mama)', side: 'bride', language: 'Punjabi',
    members: [
      { name: 'Mukesh Malhotra', age: 'adult', relation: 'Mukesh Mama \u2014 bride\u2019s uncle' },
      { name: 'Seema Malhotra', age: 'adult', relation: 'Mami' },
      { name: 'Savitri Malhotra', age: 'elder', wheelchair: true, relation: 'Nani \u2014 bride\u2019s grandmother' },
      { name: 'Kunal Malhotra', age: 'adult', relation: 'Cousin' },
    ],
  });
  fams.push({
    name: 'Iyer (Ramesh Periyappa)', side: 'groom', language: 'Tamil',
    members: [
      { name: 'Ramesh Iyer', age: 'adult', relation: 'Periyappa \u2014 groom\u2019s uncle' },
      { name: 'Revathi Iyer', age: 'adult', relation: 'Periyamma' },
      { name: 'Raghunathan Iyer', age: 'elder', relation: 'Thatha \u2014 groom\u2019s grandfather' },
    ],
  });
  fams.push({
    name: 'Iyer (Suresh Chithappa)', side: 'groom', language: 'Tamil',
    members: [
      { name: 'Suresh Iyer', age: 'adult', relation: 'Chithappa \u2014 groom\u2019s uncle' },
      { name: 'Gayathri Iyer', age: 'adult', relation: 'Chithi' },
      { name: 'Advik Iyer', age: 'child', relation: 'Cousin' },
    ],
  });
  fams.push({
    name: 'Bride\u2019s college gang', side: 'both', language: 'English',
    members: [
      { name: 'Ananya Rao', age: 'adult', relation: 'Bride\u2019s best friend' },
      { name: 'Riya Desai', age: 'adult', relation: 'Bride\u2019s friend' },
      { name: 'Kabir Sethi', age: 'adult', relation: 'Bride\u2019s friend' },
    ],
  });
  fams.push({
    name: 'Groom\u2019s office team', side: 'groom', language: 'English',
    members: [
      { name: 'Neha Kulkarni', age: 'adult', relation: 'Groom\u2019s colleague' },
      { name: 'Rohan Das', age: 'adult', relation: 'Groom\u2019s colleague' },
      { name: 'Karthik Menon', age: 'adult', relation: 'Groom\u2019s manager' },
    ],
  });

  // --- Procedurally generated extended families -------------------------
  const sizes = [2, 2, 3, 3, 4, 4, 4, 5, 5, 6, 6, 7, 8];
  let count = fams.reduce((s, f) => s + f.members.length, 0);
  let wheelchairs = 2;
  let fi = 0;
  while (count < totalGuests) {
    fi++;
    const side: Side = r.chance(0.06) ? 'both' : fi % 2 === 0 ? 'bride' : 'groom';
    const surname = side === 'groom' ? r.pick(GROOM_SURNAMES) : r.pick(BRIDE_SURNAMES);
    const language =
      side === 'groom' ? (r.chance(0.75) ? 'Tamil' : r.chance(0.5) ? 'English' : 'Malayalam')
      : side === 'bride' ? (r.chance(0.55) ? 'Punjabi' : 'Hindi')
      : r.chance(0.7) ? 'English' : 'Hindi';
    let size = Math.min(r.pick(sizes), totalGuests - count);
    const members: FamilySpec['members'] = [];
    // Elders: about a third of families bring a grandparent or two.
    const elders = r.chance(0.36) ? (r.chance(0.3) ? 2 : 1) : 0;
    for (let i = 0; i < elders && members.length < size; i++) {
      const female = r.chance(0.6);
      const wc = wheelchairs < 9 && r.chance(0.28);
      if (wc) wheelchairs++;
      members.push({
        name: `${r.pick(female ? ELDER_F : ELDER_M)} ${surname}`,
        age: 'elder',
        wheelchair: wc,
        relation: side === 'groom' ? (female ? 'Paati' : 'Thatha') : female ? 'Dadi / Nani' : 'Dadaji / Nanaji',
      });
    }
    // Infants and children.
    if (members.length < size && r.chance(0.16)) members.push({ name: `${r.pick(INFANTS)} ${surname}`, age: 'infant', relation: 'Little one' });
    while (members.length < size && r.chance(0.3)) members.push({ name: `${r.pick(KIDS)} ${surname}`, age: 'child', relation: 'Child' });
    while (members.length < size) {
      const female = r.chance(0.5);
      members.push({ name: `${r.pick(female ? FEMALE : MALE)} ${surname}`, age: 'adult' });
    }
    // Rare adult wheelchair user.
    if (wheelchairs < 9 && r.chance(0.02)) {
      const adult = members.find((m) => m.age === 'adult');
      if (adult) {
        adult.wheelchair = true;
        wheelchairs++;
      }
    }
    size = members.length;
    const label = side === 'both' ? `${surname} (family friends)` : `${surname} family`;
    fams.push({ name: label, side, language, members });
    count += size;
  }

  // --- Flatten -------------------------------------------------------------
  const guests: Guest[] = [];
  const seen = new Map<string, number>();
  fams.forEach((f, idx) => {
    const familyId = `F${String(idx + 1).padStart(3, '0')}`;
    for (const m of f.members) {
      // de-duplicate identical names so search is unambiguous
      let name = m.name;
      const n = (seen.get(name) ?? 0) + 1;
      seen.set(name, n);
      if (n > 1) name = `${name} (${n})`;
      guests.push({
        id: `G${String(guests.length + 1).padStart(3, '0')}`,
        name,
        familyId,
        familyName: f.name,
        side: f.side,
        age: m.age,
        wheelchair: m.wheelchair || undefined,
        vip: m.vip || undefined,
        language: f.language,
        relation: m.relation,
      });
    }
  });

  const byName = (n: string) => guests.find((g) => g.name === n)!.id;
  return {
    eventId: 'priya-weds-arjun',
    hall: defaultHall(),
    guests,
    constraints: {
      apart: [
        [byName('Rakesh Sharma'), byName('Mukesh Malhotra')],
        [byName('Ramesh Iyer'), byName('Suresh Iyer')],
      ],
      together: [[byName('Ananya Rao'), byName('Ishaan Sharma')]],
    },
  };
}

/** A family that RSVPs at the very last minute (for the repair demo). */
export function lateFamily(existing: Guest[], opts?: { surname?: string; size?: number; elders?: number; wheelchair?: boolean; infant?: boolean; side?: Side }): Guest[] {
  const surname = opts?.surname ?? 'Kohli';
  const size = Math.max(1, Math.min(opts?.size ?? 5, 8));
  const side = opts?.side ?? 'bride';
  const familyId = `LATE-${surname.toUpperCase()}-${Date.now().toString(36)}`;
  const start = existing.length;
  const members: Omit<Guest, 'id'>[] = [];
  const elders = Math.min(opts?.elders ?? 1, size);
  for (let i = 0; i < elders; i++)
    members.push({ name: `${i === 0 ? 'Pushpa' : 'Jagdish'} ${surname}`, age: 'elder', wheelchair: i === 0 && (opts?.wheelchair ?? true) ? true : undefined, relation: 'Late RSVP \u2014 grandparent', familyId, familyName: `${surname} family (late RSVP)`, side, language: 'Punjabi' });
  if (members.length < size && (opts?.infant ?? true)) members.push({ name: `Baby Gudiya ${surname}`, age: 'infant', relation: 'Late RSVP', familyId, familyName: `${surname} family (late RSVP)`, side, language: 'Punjabi' });
  const adults = ['Vikram', 'Simran', 'Karan', 'Payal', 'Dev', 'Ritu', 'Tarun'];
  let a = 0;
  while (members.length < size) members.push({ name: `${adults[a++ % adults.length]} ${surname}`, age: 'adult', relation: 'Late RSVP', familyId, familyName: `${surname} family (late RSVP)`, side, language: 'Punjabi' });
  return members.map((m, i) => ({ ...m, id: `G${String(start + i + 1).padStart(3, '0')}L` }));
}
