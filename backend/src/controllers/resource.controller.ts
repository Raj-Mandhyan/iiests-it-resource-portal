import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/db';
import { AppError } from '../middleware/error.middleware';
import { isValidGoogleDriveUrl } from '../utils/validation.helper';

// Re-define ResourceType internally or cast to ensure clean compilation even if Prisma Client isn't fully generated yet.
// Prisma's generated client will match these exact string values.
export enum ResourceType {
  NOTES = 'NOTES',
  SYLLABUS = 'SYLLABUS',
  LAB = 'LAB',
  QUESTION_PAPER = 'QUESTION_PAPER',
  REFERENCE = 'REFERENCE',
}

export const getResources = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { type, subjectId, semester, search } = req.query;
    const whereClause: any = {};

    if (type) {
      if (!Object.values(ResourceType).includes(type as ResourceType)) {
        res.status(400);
        return next(new AppError(`Invalid resource type: ${type}`, 400));
      }
      whereClause.type = type as ResourceType;
    }

    if (subjectId) {
      whereClause.subjectId = subjectId as string;
    }

    if (semester) {
      const parsedSemester = parseInt(semester as string, 10);
      if (isNaN(parsedSemester)) {
        res.status(400);
        return next(new AppError('Semester filter must be an integer', 400));
      }
      whereClause.subject = {
        semester: parsedSemester,
      };
    }

    if (search && (search as string).trim() !== '') {
      whereClause.OR = [
        { title: { contains: (search as string).trim(), mode: 'insensitive' } },
        { description: { contains: (search as string).trim(), mode: 'insensitive' } },
      ];
    }

    const resources = await prisma.resource.findMany({
      where: whereClause,
      include: {
        subject: {
          select: {
            name: true,
            code: true,
            semester: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: resources,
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
    const resource = await prisma.resource.findUnique({
      where: { id },
      include: {
        subject: true,
      },
    });

    if (!resource) {
      res.status(404);
      return next(new AppError('Resource not found', 404));
    }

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

    if (!type || !Object.values(ResourceType).includes(type as ResourceType)) {
      res.status(400);
      return next(
        new AppError(
          `Type is required and must be one of: ${Object.values(ResourceType).join(', ')}`,
          400
        )
      );
    }

    if (!fileUrl || typeof fileUrl !== 'string' || fileUrl.trim() === '' || !isValidGoogleDriveUrl(fileUrl.trim())) {
      res.status(400);
      return next(new AppError('Invalid Google Drive URL. Please provide a valid drive.google.com or docs.google.com link.', 400));
    }

    if (!subjectId || typeof subjectId !== 'string') {
      res.status(400);
      return next(new AppError('Subject ID is required', 400));
    }

    // Verify subject exists
    const subject = await prisma.subject.findUnique({
      where: { id: subjectId },
    });
    if (!subject) {
      res.status(400);
      return next(new AppError('The specified subject does not exist', 400));
    }

    const resource = await prisma.resource.create({
      data: {
        title: title.trim(),
        description: description ? description.trim() : null,
        type: type as any, // Cast to any to align with database-generated client enum
        fileUrl: fileUrl.trim(),
        subjectId,
      },
    });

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

    const existingResource = await prisma.resource.findUnique({ where: { id } });
    if (!existingResource) {
      res.status(404);
      return next(new AppError('Resource not found', 404));
    }

    const dataToUpdate: any = {};

    if (title !== undefined) {
      if (typeof title !== 'string' || title.trim() === '') {
        res.status(400);
        return next(new AppError('Title must be a non-empty string', 400));
      }
      dataToUpdate.title = title.trim();
    }

    if (description !== undefined) {
      dataToUpdate.description = description ? description.trim() : null;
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
      if (typeof fileUrl !== 'string' || fileUrl.trim() === '' || !isValidGoogleDriveUrl(fileUrl.trim())) {
        res.status(400);
        return next(new AppError('Invalid Google Drive URL. Please provide a valid drive.google.com or docs.google.com link.', 400));
      }
      dataToUpdate.fileUrl = fileUrl.trim();
    }

    if (subjectId !== undefined) {
      if (typeof subjectId !== 'string') {
        res.status(400);
        return next(new AppError('Subject ID must be a string', 400));
      }
      // Verify subject exists
      const subject = await prisma.subject.findUnique({
        where: { id: subjectId },
      });
      if (!subject) {
        res.status(400);
        return next(new AppError('The specified subject does not exist', 400));
      }
      dataToUpdate.subjectId = subjectId;
    }

    const updatedResource = await prisma.resource.update({
      where: { id },
      data: dataToUpdate,
    });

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

    const existingResource = await prisma.resource.findUnique({ where: { id } });
    if (!existingResource) {
      res.status(404);
      return next(new AppError('Resource not found', 404));
    }

    await prisma.resource.delete({
      where: { id },
    });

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

    // Verify subject exists first
    const subject = await prisma.subject.findUnique({
      where: { id: subjectId },
    });
    if (!subject) {
      res.status(404);
      return next(new AppError('Subject not found', 404));
    }

    const resources = await prisma.resource.findMany({
      where: { subjectId },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: resources,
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
    const subjectsCount = await prisma.subject.count();
    const resourcesCount = await prisma.resource.count();

    const typeGroup = await prisma.resource.groupBy({
      by: ['type'],
      _count: {
        _all: true,
      },
    });

    const typeCounts: Record<string, number> = {
      NOTES: 0,
      SYLLABUS: 0,
      LAB: 0,
      QUESTION_PAPER: 0,
      REFERENCE: 0,
    };

    typeGroup.forEach((group) => {
      if (group.type) {
        typeCounts[group.type] = group._count._all;
      }
    });

    res.status(200).json({
      success: true,
      data: {
        subjectsCount,
        resourcesCount,
        typeCounts,
      },
    });
  } catch (error) {
    next(error);
  }
};
