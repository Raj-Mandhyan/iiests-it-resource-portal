export interface PaginationMeta {
  page: number | null;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
  nextCursor: string | null;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  pagination?: PaginationMeta;
  message?: string;
  status?: number;
}

export interface UserSession {
  id: string;
  gsuiteEmail: string;
  email: string;
  role: string;
  name?: string | null;
}

export type ResourceType = 'NOTES' | 'SYLLABUS' | 'LAB' | 'QUESTION_PAPER' | 'REFERENCE';

export interface Subject {
  id: string;
  name: string;
  code: string | null;
  semester: number;
  resources?: Resource[];
  _count?: {
    resources: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface Resource {
  id: string;
  title: string;
  description: string | null;
  type: ResourceType;
  fileUrl: string;
  subjectId: string;
  subject?: Subject;
  createdAt: string;
  updatedAt: string;
}
