import { ResourceType } from '../types';

export interface ResourceTypeMeta {
  key: ResourceType;
  label: string;
  shortLabel: string;
  sectionTitle: string;
  emptyMsg: string;
  badgeClass: string;
  dotClass: string;
  accentBorderClass: string;
}

export const RESOURCE_TYPES: ResourceTypeMeta[] = [
  {
    key: 'SYLLABUS',
    label: 'Syllabus',
    shortLabel: 'Syllabus',
    sectionTitle: 'Course Syllabus',
    emptyMsg: 'No syllabus uploaded yet.',
    badgeClass: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/25',
    dotClass: 'bg-emerald-400',
    accentBorderClass: 'hover:border-emerald-500/40',
  },
  {
    key: 'NOTES',
    label: 'Lecture Notes',
    shortLabel: 'Notes',
    sectionTitle: 'Lecture Notes',
    emptyMsg: 'No lecture notes uploaded yet.',
    badgeClass: 'bg-indigo-500/12 text-indigo-300 border-indigo-500/25',
    dotClass: 'bg-indigo-400',
    accentBorderClass: 'hover:border-indigo-500/40',
  },
  {
    key: 'LAB',
    label: 'Lab Manuals',
    shortLabel: 'Labs',
    sectionTitle: 'Lab Manuals & Guides',
    emptyMsg: 'No lab manuals uploaded yet.',
    badgeClass: 'bg-violet-500/12 text-violet-300 border-violet-500/25',
    dotClass: 'bg-violet-400',
    accentBorderClass: 'hover:border-violet-500/40',
  },
  {
    key: 'QUESTION_PAPER',
    label: 'Exam Papers',
    shortLabel: 'Papers',
    sectionTitle: 'Previous Exam Papers',
    emptyMsg: 'No question papers uploaded yet.',
    badgeClass: 'bg-amber-500/12 text-amber-300 border-amber-500/25',
    dotClass: 'bg-amber-400',
    accentBorderClass: 'hover:border-amber-500/40',
  },
  {
    key: 'REFERENCE',
    label: 'References',
    shortLabel: 'Books',
    sectionTitle: 'Reference Materials',
    emptyMsg: 'No reference materials uploaded yet.',
    badgeClass: 'bg-rose-500/12 text-rose-300 border-rose-500/25',
    dotClass: 'bg-rose-400',
    accentBorderClass: 'hover:border-rose-500/40',
  },
];

export const RESOURCE_TYPE_MAP: Record<ResourceType, ResourceTypeMeta> =
  RESOURCE_TYPES.reduce((acc, item) => {
    acc[item.key] = item;
    return acc;
  }, {} as Record<ResourceType, ResourceTypeMeta>);

export function getResourceMeta(type: string): ResourceTypeMeta {
  return RESOURCE_TYPE_MAP[type as ResourceType] || RESOURCE_TYPE_MAP.NOTES;
}

export function isSafeExternalUrl(url?: string | null): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getDirectDriveLink(url?: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.hostname === 'drive.google.com') {
      const match = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
      if (match && match[1]) {
        return `https://drive.google.com/uc?export=view&id=${match[1]}`;
      }
      const id = parsed.searchParams.get('id');
      if (id) {
        return `https://drive.google.com/uc?export=view&id=${id}`;
      }
    }
    return url;
  } catch {
    return null;
  }
}

export function getUserInitials(name?: string | null): string {
  if (!name || !name.trim()) return 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return parts[0][0].toUpperCase();
}
