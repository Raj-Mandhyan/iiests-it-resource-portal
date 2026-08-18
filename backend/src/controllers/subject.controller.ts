import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/db';
import { AppError } from '../middleware/error.middleware';

export const getSubjects = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const semesterQuery = req.query.semester;
    const searchQuery = req.query.search as string;
    let whereClause: any = {};

    if (semesterQuery) {
      const semester = parseInt(semesterQuery as string, 10);
      if (isNaN(semester)) {
        res.status(400);
        return next(new AppError('Semester query parameter must be a valid integer', 400));
      }
      whereClause.semester = semester;
    }

    if (searchQuery && searchQuery.trim() !== '') {
      whereClause.OR = [
        { name: { contains: searchQuery.trim(), mode: 'insensitive' } },
        { code: { contains: searchQuery.trim(), mode: 'insensitive' } },
      ];
    }

    const subjects = await prisma.subject.findMany({
      where: whereClause,
      include: {
        _count: {
          select: { resources: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    res.status(200).json({
      success: true,
      data: subjects,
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
    const subject = await prisma.subject.findUnique({
      where: { id },
      include: { resources: true },
    });

    if (!subject) {
      res.status(404);
      return next(new AppError('Subject not found', 404));
    }

    res.status(200).json({
      success: true,
      data: subject,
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

    if (semester === undefined || semester === null) {
      res.status(400);
      return next(new AppError('Semester is required', 400));
    }

    const parsedSemester = parseInt(semester, 10);
    if (isNaN(parsedSemester) || parsedSemester < 1 || parsedSemester > 8) {
      res.status(400);
      return next(new AppError('Semester must be an integer representing semester (1 to 8)', 400));
    }

    const subject = await prisma.subject.create({
      data: {
        name: name.trim(),
        code: code ? code.trim() : null,
        semester: parsedSemester,
      },
    });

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

    const existingSubject = await prisma.subject.findUnique({ where: { id } });
    if (!existingSubject) {
      res.status(404);
      return next(new AppError('Subject not found', 404));
    }

    const dataToUpdate: any = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || name.trim() === '') {
        res.status(400);
        return next(new AppError('Subject name must be a non-empty string', 400));
      }
      dataToUpdate.name = name.trim();
    }

    if (code !== undefined) {
      dataToUpdate.code = code ? code.trim() : null;
    }

    if (semester !== undefined) {
      const parsedSemester = parseInt(semester, 10);
      if (isNaN(parsedSemester) || parsedSemester < 1 || parsedSemester > 8) {
        res.status(400);
        return next(new AppError('Semester must be an integer representing semester (1 to 8)', 400));
      }
      dataToUpdate.semester = parsedSemester;
    }

    const updatedSubject = await prisma.subject.update({
      where: { id },
      data: dataToUpdate,
    });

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

    const existingSubject = await prisma.subject.findUnique({ where: { id } });
    if (!existingSubject) {
      res.status(404);
      return next(new AppError('Subject not found', 404));
    }

    await prisma.subject.delete({
      where: { id },
    });

    res.status(200).json({
      success: true,
      message: 'Subject and all its associated resources deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};
