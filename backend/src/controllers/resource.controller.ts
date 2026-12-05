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
  isValidCuid,
  isValidGoogleDriveUrl,
} from '../utils/validation.helper';

export enum ResourceType {
  NOTES = 'NOTES',
  SYLLABUS = 'SYLLABUS',
  LAB = 'LAB',
  QUESTION_PAPER = 'QUESTION_PAPER',
  REFERENCE = 'REFERENCE',
}

const ALLOWED_RESOURCE_SORTS: Record<string, any> = {
  newest: [{ createdAt: 'desc' }, { id: 'desc' }],
  oldest: [{ createdAt: 'asc' }, { id: 'asc' }],
  title_asc: [{ title: 'asc' }, { id: 'asc' }],
  title_desc: [{ title: 'desc' }, { id: 'desc' }],
};

export const getResources = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { type, subjectId, semester, search, sort } = req.query;
    const pagination = parsePaginationParams(req.query);

    const whereClause: any = {};
    let parsedSemester: number | undefined;

    if (type !== undefined && String(type).trim() !== '') {
      const normalizedType = String(type).trim();
      if (!Object.values(ResourceType).includes(normalizedType as ResourceType)) {
        res.status(400);
        return next(new AppError(`Invalid resource type: ${normalizedType}`, 400));
      }
      whereClause.type = normalizedType as ResourceType;
    }

    if (subjectId !== undefined && String(subjectId).trim() !== '') {
      const sid = String(subjectId).trim();
      if (!isValidCuid(sid)) {
        res.status(400);
        return next(new AppError('Invalid subjectId format', 400));
      }
      whereClause.subjectId = sid;
    }

    if (semester !== undefined && String(semester).trim() !== '') {
      parsedSemester = parseInt(String(semester), 10);
      if (isNaN(parsedSemester) || parsedSemester < 1 || parsedSemester > 8) {
        res.status(400);
        return next(new AppError('Semester filter must be an integer between 1 and 8', 400));
      }
      whereClause.subject = {
        semester: parsedSemester,
      };
    }

    const searchStr = typeof search === 'string' ? search.trim() : '';
    if (searchStr.length > INPUT_LIMITS.SEARCH_MAX) {
      res.status(400);
      return next(new AppError(`Search query must be at most ${INPUT_LIMITS.SEARCH_MAX} characters.`, 400));
    }
    if (searchStr !== '') {
      whereClause.OR = [
        { title: { contains: searchStr, mode: 'insensitive' } },
        { description: { contains: searchStr, mode: 'insensitive' } },
      ];
    }

    const sortParam = typeof sort === 'string' ? sort.trim() : 'newest';
    const orderBy = ALLOWED_RESOURCE_SORTS[sortParam] || ALLOWED_RESOURCE_SORTS.newest;

    const queryParams = {
      type: whereClause.type,
      subjectId: whereClause.subjectId,
      semester: parsedSemester,
      search: searchStr,
      page: pagination.page,
      limit: pagination.limit,
      cursor: pagination.cursor,
      sort: sortParam,
    };

    const { data: payload, cacheStatus } = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.resourcesList(sv, rv, queryParams),
      CACHE_TTL.RESOURCES_LIST,
      async () => {
        const [rawResources, total] = await Promise.all([
          prisma.resource.findMany({
            where: whereClause,
            select: {
              id: true,
              title: true,
              description: true,
              type: true,
              fileUrl: true,
              subjectId: true,
              createdAt: true,
              updatedAt: true,
              subject: {
                select: {
                  name: true,
                  code: true,
                  semester: true,
                },
              },
            },
            orderBy,
            ...(pagination.cursor ? { cursor: { id: pagination.cursor } } : {}),
            skip: pagination.skip,
            take: pagination.take,
          }),
          prisma.resource.count({ where: whereClause }),
        ]);

        const { items, meta } = buildPaginatedResult(rawResources, total, pagination);
        return { data: items, pagination: meta };
      },
      `resources:list:${JSON.stringify(queryParams)}`
    );

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=180');
    res.status(200).json({
      success: true,
      data: payload.data,
      pagination: payload.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getResourceById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;

    const { data: resource, cacheStatus } = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.resourceDetail(sv, rv, id),
      CACHE_TTL.RESOURCE_DETAIL,
      async () => {
        return prisma.resource.findUnique({
          where: { id },
          select: {
            id: true,
            title: true,
            description: true,
            type: true,
            fileUrl: true,
            subjectId: true,
            createdAt: true,
            updatedAt: true,
            subject: {
              select: {
                id: true,
                name: true,
                code: true,
                semester: true,
              },
            },
          },
        });
      },
      `resources:item:${id}`
    );

    if (!resource) {
      res.status(404);
      return next(new AppError('Resource not found', 404));
    }

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.status(200).json({
      success: true,
      data: resource,
    });
  } catch (error) {
    next(error);
  }
};

export const createResource = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { title, description, type, fileUrl, subjectId } = req.body;

    if (!title || typeof title !== 'string' || title.trim() === '') {
      res.status(400);
      return next(new AppError('Title is required and must be a non-empty string', 400));
    }
    if (exceedsMaxLength(title, INPUT_LIMITS.RESOURCE_TITLE_MAX)) {
      res.status(400);
      return next(new AppError(`Title must be at most ${INPUT_LIMITS.RESOURCE_TITLE_MAX} characters`, 400));
    }

    if (description !== undefined && description !== null) {
      if (typeof description !== 'string') {
        res.status(400);
        return next(new AppError('Description must be a string', 400));
      }
      if (exceedsMaxLength(description, INPUT_LIMITS.RESOURCE_DESC_MAX)) {
        res.status(400);
        return next(new AppError(`Description must be at most ${INPUT_LIMITS.RESOURCE_DESC_MAX} characters`, 400));
      }
    }

    if (!type || !Object.values(ResourceType).includes(type as ResourceType)) {
      res.status(400);
      return next(
        new AppError(
          `Type is required and must be one of: ${Object.values(ResourceType).join(', ')}`,
          400
        )
      );
    }

    if (!fileUrl || typeof fileUrl !== 'string' || !isValidGoogleDriveUrl(fileUrl.trim())) {
      res.status(400);
      return next(
        new AppError(
          'Invalid Google Drive URL. Please provide a valid https://drive.google.com or https://docs.google.com link.',
          400
        )
      );
    }

    if (!subjectId || typeof subjectId !== 'string' || !isValidCuid(subjectId)) {
      res.status(400);
      return next(new AppError('A valid Subject ID is required', 400));
    }

    const subject = await prisma.subject.findUnique({
      where: { id: subjectId },
      select: { id: true },
    });
    if (!subject) {
      res.status(400);
      return next(new AppError('The specified subject does not exist', 400));
    }

    const resource = await prisma.resource.create({
      data: {
        title: title.trim(),
        description: description && description.trim() !== '' ? description.trim() : null,
        type: type as any,
        fileUrl: fileUrl.trim(),
        subjectId,
      },
    });

    await invalidateCatalogCache('resource');

    res.status(201).json({
      success: true,
      data: resource,
    });
  } catch (error) {
    next(error);
  }
};

export const updateResource = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;
    const { title, description, type, fileUrl, subjectId } = req.body;

    const dataToUpdate: any = {};

    if (title !== undefined) {
      if (typeof title !== 'string' || title.trim() === '') {
        res.status(400);
        return next(new AppError('Title must be a non-empty string', 400));
      }
      if (exceedsMaxLength(title, INPUT_LIMITS.RESOURCE_TITLE_MAX)) {
        res.status(400);
        return next(new AppError(`Title must be at most ${INPUT_LIMITS.RESOURCE_TITLE_MAX} characters`, 400));
      }
      dataToUpdate.title = title.trim();
    }

    if (description !== undefined) {
      if (description !== null && typeof description !== 'string') {
        res.status(400);
        return next(new AppError('Description must be a string', 400));
      }
      if (description && exceedsMaxLength(description, INPUT_LIMITS.RESOURCE_DESC_MAX)) {
        res.status(400);
        return next(new AppError(`Description must be at most ${INPUT_LIMITS.RESOURCE_DESC_MAX} characters`, 400));
      }
      dataToUpdate.description = description && description.trim() !== '' ? description.trim() : null;
    }

    if (type !== undefined) {
      if (!Object.values(ResourceType).includes(type as ResourceType)) {
        res.status(400);
        return next(
          new AppError(
            `Type must be one of: ${Object.values(ResourceType).join(', ')}`,
            400
          )
        );
      }
      dataToUpdate.type = type as any;
    }

    if (fileUrl !== undefined) {
      if (typeof fileUrl !== 'string' || !isValidGoogleDriveUrl(fileUrl.trim())) {
        res.status(400);
        return next(
          new AppError(
            'Invalid Google Drive URL. Please provide a valid https://drive.google.com or https://docs.google.com link.',
            400
          )
        );
      }
      dataToUpdate.fileUrl = fileUrl.trim();
    }

    if (subjectId !== undefined) {
      if (typeof subjectId !== 'string' || !isValidCuid(subjectId)) {
        res.status(400);
        return next(new AppError('Subject ID must be a valid ID', 400));
      }
      const subject = await prisma.subject.findUnique({
        where: { id: subjectId },
        select: { id: true },
      });
      if (!subject) {
        res.status(400);
        return next(new AppError('The specified subject does not exist', 400));
      }
      dataToUpdate.subjectId = subjectId;
    }

    // Single update query: Prisma P2025 maps to 404 cleanly
    const updatedResource = await prisma.resource.update({
      where: { id },
      data: dataToUpdate,
    });

    await invalidateCatalogCache('resource');

    res.status(200).json({
      success: true,
      data: updatedResource,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteResource = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;

    // Single delete query: Prisma P2025 maps to 404 cleanly
    await prisma.resource.delete({
      where: { id },
    });

    await invalidateCatalogCache('resource');

    res.status(200).json({
      success: true,
      message: 'Resource deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const getResourcesBySubjectId = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id: subjectId } = req.params;
    const typeFilter = typeof req.query.type === 'string' ? req.query.type.trim() : undefined;

    if (typeFilter && !Object.values(ResourceType).includes(typeFilter as ResourceType)) {
      res.status(400);
      return next(new AppError(`Invalid resource type: ${typeFilter}`, 400));
    }

    const pagination = parsePaginationParams(req.query);
    const queryParams = {
      type: typeFilter,
      page: pagination.page,
      limit: pagination.limit,
      cursor: pagination.cursor,
    };

    const { data: payload, cacheStatus } = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.subjectResources(sv, rv, subjectId, queryParams),
      CACHE_TTL.RESOURCES_LIST,
      async () => {
        const whereClause: any = { subjectId };
        if (typeFilter) whereClause.type = typeFilter as ResourceType;

        // Parallelize existence check + paginated fetch + count (eliminates sequential round trips)
        const [subject, rawResources, total] = await Promise.all([
          prisma.subject.findUnique({
            where: { id: subjectId },
            select: { id: true },
          }),
          prisma.resource.findMany({
            where: whereClause,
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
          prisma.resource.count({ where: whereClause }),
        ]);

        if (!subject) {
          return null;
        }

        const { items, meta } = buildPaginatedResult(rawResources, total, pagination);
        return { data: items, pagination: meta };
      },
      `resources:subject:${subjectId}:${JSON.stringify(queryParams)}`
    );

    if (!payload) {
      res.status(404);
      return next(new AppError('Subject not found', 404));
    }

    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=180');
    res.status(200).json({
      success: true,
      data: payload.data,
      pagination: payload.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const getResourceStats = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // Route is strictly protected by requireAuth + requireAdmin before reaching this controller.
    const { data: stats, cacheStatus } = await getOrSetCache(
      ({ sv, rv }) => CacheKeys.adminStats(sv, rv),
      CACHE_TTL.ADMIN_STATS,
      async () => {
        // Parallelize independent queries & derive resourcesCount from typeGroup sum (2 queries instead of 3 sequential)
        const [subjectsCount, typeGroup] = await Promise.all([
          prisma.subject.count(),
          prisma.resource.groupBy({
            by: ['type'],
            _count: {
              _all: true,
            },
          }),
        ]);

        const typeCounts: Record<string, number> = {
          NOTES: 0,
          SYLLABUS: 0,
          LAB: 0,
          QUESTION_PAPER: 0,
          REFERENCE: 0,
        };

        let resourcesCount = 0;
        typeGroup.forEach((group) => {
          if (group.type) {
            typeCounts[group.type] = group._count._all;
            resourcesCount += group._count._all;
          }
        });

        return {
          subjectsCount,
          resourcesCount,
          typeCounts,
        };
      },
      'admin:stats'
    );

    // Admin stats must NEVER be cached by shared CDNs/browsers
    res.setHeader('X-Cache', cacheStatus);
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};
