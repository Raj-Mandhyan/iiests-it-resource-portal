import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/db';
import { AppError } from '../middleware/error.middleware';
import {
  CACHE_TTL,
  CacheKeys,
  getOrSetCache,
  invalidateCatalogCache,
} from '../config/cache';
import {
  buildPaginatedResult,
  parsePaginationParams,
} from '../utils/pagination.helper';
import {
  INPUT_LIMITS,
  exceedsMaxLength,
} from '../utils/validation.helper';
import { ResourceType } from './resource.controller';

const ALLOWED_SUBJECT_SORTS: Record<string, any> = {
  name_asc: [{ name: 'asc' }, { id: 'asc' }],
  name_desc: [{ name: 'desc' }, { id: 'desc' }],
  semester_asc: [{ semester: 'asc' }, { name: 'asc' }, { id: 'asc' }],
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
};

export const getSubjects = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const semesterQuery = req.query.semester;
    const searchQuery = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const sortParam = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'name_asc';

    const pagination = parsePaginationParams(req.query);

    if (searchQuery.length > INPUT_LIMITS.SEARCH_MAX) {
      res.status(400);
      return next(new AppError(`Search query must be at most ${INPUT_LIMITS.SEARCH_MAX} characters.`, 400));
    }

    const orderBy = ALLOWED_SUBJECT_SORTS[sortParam] || ALLOWED_SUBJECT_SORTS.name_asc;
    const whereClause: any = {};
    let parsedSemester: number | undefined;

    if (semesterQuery !== undefined && String(semesterQuery).trim() !== '') {
      parsedSemester = parseInt(String(semesterQuery), 10);
      if (isNaN(parsedSemester) || parsedSemester < 1 || parsedSemester > 8) {
        res.status(400);
        return next(new AppError('Semester query parameter must be an integer between 1 and 8', 400));
      }
      whereClause.semester = parsedSemester;
    }

    if (searchQuery !== '') {
      whereClause.OR = [
        { name: { contains: searchQuery, mode: 'insensitive' } },
        { code: { contains: searchQuery, mode: 'insensitive' } },
      ];
    }

    const queryParams = {
      semester: parsedSemester,
      search: searchQuery,
      page: pagination.page,
      limit: pagination.limit,
      cursor: pagination.cursor,
      sort: sortParam,
    };

    const { data: payload, cacheStatus } = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.subjectsList(sv, rv, queryParams),
      CACHE_TTL.SUBJECTS_LIST,
      async () => {
        const [rawSubjects, total] = await Promise.all([
          prisma.subject.findMany({
            where: whereClause,
            select: {
              id: true,
              name: true,
              code: true,
              semester: true,
              createdAt: true,
              updatedAt: true,
              _count: {
                select: { resources: true },
              },
            },
            orderBy,
            ...(pagination.cursor ? { cursor: { id: pagination.cursor } } : {}),
            skip: pagination.skip,
            take: pagination.take,
          }),
          prisma.subject.count({ where: whereClause }),
        ]);

        const { items, meta } = buildPaginatedResult(rawSubjects, total, pagination);
        return { data: items, pagination: meta };
      },
      `subjects:list:${JSON.stringify(queryParams)}`
    );

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.status(200).json({
      success: true,
      data: payload.data,
      pagination: payload.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getSubjectById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const typeFilter = typeof req.query.type === 'string' ? req.query.type.trim() : undefined;

    if (typeFilter && !Object.values(ResourceType).includes(typeFilter as ResourceType)) {
      res.status(400);
      return next(new AppError(`Invalid resource type: ${typeFilter}`, 400));
    }

    // Default subject detail resources limit to 20 (max 100) to prevent unbounded payloads
    const pagination = parsePaginationParams(req.query);

    const queryParams = {
      type: typeFilter,
      page: pagination.page,
      limit: pagination.limit,
      cursor: pagination.cursor,
    };

    const { data: payload, cacheStatus } = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.subjectDetail(sv, rv, id, queryParams),
      CACHE_TTL.SUBJECT_DETAIL,
      async () => {
        const resourceWhere: any = { subjectId: id };
        if (typeFilter) {
          resourceWhere.type = typeFilter as ResourceType;
        }

        const [subject, rawResources, totalResources] = await Promise.all([
          prisma.subject.findUnique({
            where: { id },
            select: {
              id: true,
              name: true,
              code: true,
              semester: true,
              createdAt: true,
              updatedAt: true,
            },
          }),
          prisma.resource.findMany({
            where: resourceWhere,
            select: {
              id: true,
              title: true,
              description: true,
              type: true,
              fileUrl: true,
              subjectId: true,
              createdAt: true,
              updatedAt: true,
            },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            ...(pagination.cursor ? { cursor: { id: pagination.cursor } } : {}),
            skip: pagination.skip,
            take: pagination.take,
          }),
          prisma.resource.count({ where: resourceWhere }),
        ]);

        if (!subject) {
          return null;
        }

        const { items, meta } = buildPaginatedResult(rawResources, totalResources, pagination);
        return {
          subject: {
            ...subject,
            resources: items,
          },
          pagination: meta,
        };
      },
      `subjects:detail:${id}:${JSON.stringify(queryParams)}`
    );

    if (!payload) {
      res.status(404);
      return next(new AppError('Subject not found', 404));
    }

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.status(200).json({
      success: true,
      data: payload.subject,
      pagination: payload.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const createSubject = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { name, code, semester } = req.body;

    if (!name || typeof name !== 'string' || name.trim() === '') {
      res.status(400);
      return next(new AppError('Subject name is required and must be a non-empty string', 400));
    }
    if (exceedsMaxLength(name, INPUT_LIMITS.SUBJECT_NAME_MAX)) {
      res.status(400);
      return next(new AppError(`Subject name must be at most ${INPUT_LIMITS.SUBJECT_NAME_MAX} characters`, 400));
    }

    if (code !== undefined && code !== null) {
      if (typeof code !== 'string') {
        res.status(400);
        return next(new AppError('Subject code must be a string', 400));
      }
      if (exceedsMaxLength(code, INPUT_LIMITS.SUBJECT_CODE_MAX)) {
        res.status(400);
        return next(new AppError(`Subject code must be at most ${INPUT_LIMITS.SUBJECT_CODE_MAX} characters`, 400));
      }
    }

    if (semester === undefined || semester === null) {
      res.status(400);
      return next(new AppError('Semester is required', 400));
    }

    const parsedSemester = parseInt(String(semester), 10);
    if (isNaN(parsedSemester) || parsedSemester < 1 || parsedSemester > 8) {
      res.status(400);
      return next(new AppError('Semester must be an integer representing semester (1 to 8)', 400));
    }

    const subject = await prisma.subject.create({
      data: {
        name: name.trim(),
        code: code && code.trim() !== '' ? code.trim() : null,
        semester: parsedSemester,
      },
    });

    await invalidateCatalogCache('subject');

    res.status(201).json({
      success: true,
      data: subject,
    });
  } catch (error) {
    next(error);
  }
};

export const updateSubject = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, code, semester } = req.body;

    const dataToUpdate: any = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim() === '') {
        res.status(400);
        return next(new AppError('Subject name must be a non-empty string', 400));
      }
      if (exceedsMaxLength(name, INPUT_LIMITS.SUBJECT_NAME_MAX)) {
        res.status(400);
        return next(new AppError(`Subject name must be at most ${INPUT_LIMITS.SUBJECT_NAME_MAX} characters`, 400));
      }
      dataToUpdate.name = name.trim();
    }

    if (code !== undefined) {
      if (code !== null && typeof code !== 'string') {
        res.status(400);
        return next(new AppError('Subject code must be a string', 400));
      }
      if (code && exceedsMaxLength(code, INPUT_LIMITS.SUBJECT_CODE_MAX)) {
        res.status(400);
        return next(new AppError(`Subject code must be at most ${INPUT_LIMITS.SUBJECT_CODE_MAX} characters`, 400));
      }
      dataToUpdate.code = code && code.trim() !== '' ? code.trim() : null;
    }

    if (semester !== undefined) {
      const parsedSemester = parseInt(String(semester), 10);
      if (isNaN(parsedSemester) || parsedSemester < 1 || parsedSemester > 8) {
        res.status(400);
        return next(new AppError('Semester must be an integer representing semester (1 to 8)', 400));
      }
      dataToUpdate.semester = parsedSemester;
    }

    // Single DB round trip: Prisma P2025 is cleanly mapped to 404 by errorHandler
    const updatedSubject = await prisma.subject.update({
      where: { id },
      data: dataToUpdate,
    });

    await invalidateCatalogCache('subject');

    res.status(200).json({
      success: true,
      data: updatedSubject,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteSubject = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;

    // Single DB round trip: Prisma P2025 is cleanly mapped to 404 by errorHandler
    await prisma.subject.delete({
      where: { id },
    });

    await invalidateCatalogCache('subject');

    res.status(200).json({
      success: true,
      message: 'Subject and all its associated resources deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};
