import { z } from 'zod';

/** Categories on the GenZ form, grouped as the page shows them. Codes are what the API stores. */
export const GENZ_CATEGORY_GROUPS = [
  {
    code: 'COMPETE',
    label: 'Compete',
    categories: [
      { code: 'DEBATE', label: 'Debate (team of 2)' },
      { code: 'POETRY_SLAM', label: 'Poetry Slam' },
      { code: 'RAP_CYPHER', label: 'Rap Cypher' },
      { code: 'BATTLE_OF_THE_BANDS', label: 'Battle of the Bands' },
      { code: 'COSPLAY', label: 'Cosplay' },
      { code: 'REEL_CHALLENGE', label: 'Reel Challenge' },
      { code: 'MOBILE_PHOTOGRAPHY', label: 'Mobile Photography' },
    ],
  },
  {
    code: 'TALENT_HUNT',
    label: 'Talent Hunt',
    categories: [
      { code: 'TALENT_WRITING', label: 'Writing' },
      { code: 'TALENT_THINKERS_SPEAKERS', label: 'Thinkers & speakers' },
      { code: 'TALENT_PERFORMANCE', label: 'Performance' },
      { code: 'TALENT_VISUAL_ARTS', label: 'Visual arts' },
      { code: 'TALENT_REEL_90', label: 'Reel (90 sec)' },
    ],
  },
  {
    code: 'ACADEMIC',
    label: 'Academic',
    categories: [
      { code: 'PAPER_PRESENTATION', label: 'Paper presentation' },
      { code: 'YOUNG_SCHOLARS_COLLOQUIUM', label: "Young Scholars' Colloquium" },
      { code: 'ESSAY', label: 'Essay' },
      { code: 'TRANSLATION', label: 'Translation' },
      { code: 'BOOK_REVIEW', label: 'Book review' },
    ],
  },
  {
    code: 'LEARN',
    label: 'Learn',
    categories: [
      { code: 'AI_WORKSHOPS', label: 'AI workshops' },
      { code: 'SPOKEN_WORD', label: 'Spoken word' },
      { code: 'REELS_PODCASTING', label: 'Reels & podcasting' },
      { code: 'ZINE_MAKING', label: 'Zine making' },
      { code: 'ILLUSTRATION_LIVE_ART', label: 'Illustration & live art' },
      { code: 'PHOTO_WALK', label: 'Photo walk' },
      { code: 'CREATOR_SESSIONS', label: 'Creator sessions' },
    ],
  },
  {
    code: 'TEAM',
    label: 'Be on the team',
    categories: [
      { code: 'VOLUNTEER', label: 'Volunteer' },
      { code: 'CAMPUS_AMBASSADOR', label: 'Campus ambassador' },
      { code: 'CREATOR_CREW', label: 'Creator Crew' },
    ],
  },
  {
    code: 'VISIT',
    label: 'Just visiting',
    categories: [{ code: 'ATTEND_FESTIVAL', label: 'Attend the festival' }],
  },
] as const;

export const GENZ_CATEGORIES = GENZ_CATEGORY_GROUPS.flatMap((g) => g.categories.map((c) => c.code)) as [
  string,
  ...string[],
];

/** code -> label, for CSV export. */
export const GENZ_CATEGORY_LABELS: Record<string, string> = Object.fromEntries(
  GENZ_CATEGORY_GROUPS.flatMap((g) => g.categories.map((c) => [c.code, c.label]))
);

// Indian mobile number; accepts "98765 43210", "+91 98765 43210", "09876543210".
const whatsappNumber = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, '').replace(/^(\+?91|0)(?=\d{10}$)/, ''))
  .refine((v) => /^[6-9]\d{9}$/.test(v), 'Enter a valid 10-digit WhatsApp number');

export const registerGenzSchema = z.object({
  body: z.object({
    /** The GenZ registration type (a ticket with isGenz) from GET /api/genz/passes. */
    ticketId: z.string().uuid(),
    fullName: z.string().trim().min(2).max(100),
    phone: whatsappNumber,
    email: z.string().trim().toLowerCase().email().max(254),
    course: z.string().trim().min(2).max(100),
    college: z.string().trim().min(2).max(200),
    categories: z
      .array(z.enum(GENZ_CATEGORIES))
      .min(1, 'Choose at least one category')
      .max(GENZ_CATEGORIES.length)
      .transform((v) => [...new Set(v)]),
    consent: z.literal(true, {
      errorMap: () => ({ message: 'Please agree to receive updates and to the event rules' }),
    }),
  }),
});

const filters = {
  search: z.string().trim().max(100).optional(),
  ticketId: z.string().uuid().optional(),
  category: z.enum(GENZ_CATEGORIES).optional(),
  college: z.string().trim().max(200).optional(),
  status: z.enum(['PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'REFUNDED', 'EXPIRED', 'PAYMENT_REVIEW']).optional(),
};

export const listGenzSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    ...filters,
  }),
});

export const exportGenzSchema = z.object({ query: z.object(filters) });

export const genzIdParamSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
});
