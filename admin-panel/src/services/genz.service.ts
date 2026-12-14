import { api } from './api';
import { ApiListResponse, BookingStatus, Ticket } from '@/types';

/** Same codes and labels as the backend (genz.validator.ts). */
export const GENZ_CATEGORY_GROUPS: { label: string; categories: { value: string; label: string }[] }[] = [
  {
    label: 'Compete',
    categories: [
      { value: 'DEBATE', label: 'Debate (team of 2)' },
      { value: 'POETRY_SLAM', label: 'Poetry Slam' },
      { value: 'RAP_CYPHER', label: 'Rap Cypher' },
      { value: 'BATTLE_OF_THE_BANDS', label: 'Battle of the Bands' },
      { value: 'COSPLAY', label: 'Cosplay' },
      { value: 'REEL_CHALLENGE', label: 'Reel Challenge' },
      { value: 'MOBILE_PHOTOGRAPHY', label: 'Mobile Photography' },
    ],
  },
  {
    label: 'Talent Hunt',
    categories: [
      { value: 'TALENT_WRITING', label: 'Writing' },
      { value: 'TALENT_THINKERS_SPEAKERS', label: 'Thinkers & speakers' },
      { value: 'TALENT_PERFORMANCE', label: 'Performance' },
      { value: 'TALENT_VISUAL_ARTS', label: 'Visual arts' },
      { value: 'TALENT_REEL_90', label: 'Reel (90 sec)' },
    ],
  },
  {
    label: 'Academic',
    categories: [
      { value: 'PAPER_PRESENTATION', label: 'Paper presentation' },
      { value: 'YOUNG_SCHOLARS_COLLOQUIUM', label: "Young Scholars' Colloquium" },
      { value: 'ESSAY', label: 'Essay' },
      { value: 'TRANSLATION', label: 'Translation' },
      { value: 'BOOK_REVIEW', label: 'Book review' },
    ],
  },
  {
    label: 'Learn',
    categories: [
      { value: 'AI_WORKSHOPS', label: 'AI workshops' },
      { value: 'SPOKEN_WORD', label: 'Spoken word' },
      { value: 'REELS_PODCASTING', label: 'Reels & podcasting' },
      { value: 'ZINE_MAKING', label: 'Zine making' },
      { value: 'ILLUSTRATION_LIVE_ART', label: 'Illustration & live art' },
      { value: 'PHOTO_WALK', label: 'Photo walk' },
      { value: 'CREATOR_SESSIONS', label: 'Creator sessions' },
    ],
  },
  {
    label: 'Be on the team',
    categories: [
      { value: 'VOLUNTEER', label: 'Volunteer' },
      { value: 'CAMPUS_AMBASSADOR', label: 'Campus ambassador' },
      { value: 'CREATOR_CREW', label: 'Creator Crew' },
    ],
  },
  { label: 'Just visiting', categories: [{ value: 'ATTEND_FESTIVAL', label: 'Attend the festival' }] },
];

export const GENZ_CATEGORIES = GENZ_CATEGORY_GROUPS.flatMap((g) =>
  g.categories.map((c) => ({ value: c.value, label: `${g.label}: ${c.label}` }))
);

const LABELS: Record<string, string> = Object.fromEntries(
  GENZ_CATEGORY_GROUPS.flatMap((g) => g.categories.map((c) => [c.value, c.label]))
);

export function genzCategoryLabel(code: string): string {
  return LABELS[code] ?? code;
}

export interface GenzRegistration {
  id: string;
  bookingId: string;
  ticketId: string;
  fullName: string;
  phone: string;
  email: string;
  course: string;
  college: string;
  categories: string[];
  consentAt: string;
  createdAt: string;
  ticket: { id: string; name: string; price: string };
  booking: {
    id: string;
    bookingNumber: string;
    status: BookingStatus;
    totalAmount: string;
    ticketInstances: { ticketNumber: string; status: string }[];
  };
}

export interface GenzListParams {
  page?: number;
  limit?: number;
  search?: string;
  ticketId?: string;
  category?: string;
  college?: string;
  status?: BookingStatus;
}

export async function listGenz(params: GenzListParams): Promise<ApiListResponse<GenzRegistration>> {
  const res = await api.get('/api/admin/genz', { params });
  return res.data;
}

/** GenZ registration types (tickets flagged isGenz), for the filter. */
export async function listGenzPasses(): Promise<Ticket[]> {
  const res = await api.get('/api/admin/tickets', { params: { genz: 'true', limit: 100 } });
  return res.data.data;
}

export async function exportGenzCsv(params: Omit<GenzListParams, 'page' | 'limit'>): Promise<void> {
  const res = await api.get('/api/admin/genz/export', { params, responseType: 'blob' });
  const blobUrl = URL.createObjectURL(new Blob([res.data], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = `genz-registrations-${Date.now()}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blobUrl);
}
