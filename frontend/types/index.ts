export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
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
