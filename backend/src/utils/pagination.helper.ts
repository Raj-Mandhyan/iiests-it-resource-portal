import { Request } from 'express';
import { AppError } from '../middleware/error.middleware';
import { isValidCuid } from './validation.helper';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface ParsedPagination {
  page: number | null;
  limit: number;
  cursor: string | null;
  skip: number | undefined;
  take: number;
  mode: 'cursor' | 'offset';
}

export interface PaginationMeta {
  page: number | null;
  limit: number;
  total: number;
  totalPages: number;
  hasMore: boolean;
  nextCursor: string | null;
}

/**
 * Parse and validate `page`, `limit`, and `cursor` query parameters safely.
 * - Default limit: 20
 * - Max limit: 100
 * - Supports both cursor-based (`?cursor=<cuid>&limit=20`) and offset-based (`?page=1&limit=20`) pagination.
 */
export function parsePaginationParams(
  query: Request['query'],
  options?: { defaultLimit?: number; maxLimit?: number }
): ParsedPagination {
  const defaultLimit = options?.defaultLimit ?? DEFAULT_PAGE_SIZE;
  const maxLimit = options?.maxLimit ?? MAX_PAGE_SIZE;

  let limit = defaultLimit;
  if (query.limit !== undefined && String(query.limit).trim() !== '') {
    const parsedLimit = parseInt(String(query.limit), 10);
    if (isNaN(parsedLimit) || parsedLimit < 1 || parsedLimit > maxLimit) {
      throw new AppError(`Limit must be an integer between 1 and ${maxLimit}.`, 400);
    }
    limit = parsedLimit;
  }

  const rawCursor = query.cursor !== undefined ? String(query.cursor).trim() : '';
  if (rawCursor !== '') {
    if (!isValidCuid(rawCursor)) {
      throw new AppError('Invalid pagination cursor format.', 400);
    }
    return {
      page: null,
      limit,
      cursor: rawCursor,
      skip: 1, // Skip the cursor record itself
      take: limit + 1, // Fetch +1 to detect hasMore accurately
      mode: 'cursor',
    };
  }

  let page = 1;
  if (query.page !== undefined && String(query.page).trim() !== '') {
    const parsedPage = parseInt(String(query.page), 10);
    if (isNaN(parsedPage) || parsedPage < 1 || parsedPage > 10000) {
      throw new AppError('Page must be a positive integer.', 400);
    }
    page = parsedPage;
  }

  return {
    page,
    limit,
    cursor: null,
    skip: (page - 1) * limit,
    take: limit + 1,
    mode: 'offset',
  };
}

/**
 * Build consistent pagination metadata and trim the extra lookahead record (+1).
 */
export function buildPaginatedResult<T extends { id: string }>(
  rawItems: T[],
  total: number,
  pagination: ParsedPagination
): { items: T[]; meta: PaginationMeta } {
  const hasMore = rawItems.length > pagination.limit;
  const items = hasMore ? rawItems.slice(0, pagination.limit) : rawItems;
  const nextCursor = hasMore && items.length > 0 ? items[items.length - 1].id : null;
  const totalPages = Math.max(1, Math.ceil(total / pagination.limit));

  return {
    items,
    meta: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages,
      hasMore,
      nextCursor,
    },
  };
}
