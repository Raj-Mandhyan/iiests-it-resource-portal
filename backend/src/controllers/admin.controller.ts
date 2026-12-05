import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { prisma, DB_TX_OPTIONS } from '../config/db';
import { AppError } from '../middleware/error.middleware';
import {
  INPUT_LIMITS,
  exceedsMaxLength,
  isValidEmail,
} from '../utils/validation.helper';
import {
  buildPaginatedResult,
  parsePaginationParams,
} from '../utils/pagination.helper';
import { revokeAllUserSessions } from '../services/session.service';

export const getAdmins = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const pagination = parsePaginationParams(req.query);

    // SEC-01: Strictly filter by role: 'ADMIN' so junior accounts never leak into admin listing
    const whereClause = { role: 'ADMIN' as const };

    const [rawAdmins, total] = await Promise.all([
      prisma.user.findMany({
        where: whereClause,
        select: {
          id: true,
          name: true,
          gsuiteEmail: true,
          role: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        ...(pagination.cursor ? { cursor: { id: pagination.cursor } } : {}),
        skip: pagination.skip,
        take: pagination.take,
      }),
      prisma.user.count({ where: whereClause }),
    ]);

    const { items, meta } = buildPaginatedResult(rawAdmins, total, pagination);

    const adminsWithEmail = items.map((admin) => ({
      ...admin,
      email: admin.gsuiteEmail,
    }));

    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({
      success: true,
      data: adminsWithEmail,
      pagination: meta,
    });
  } catch (error) {
    next(error);
  }
};

export const createAdmin = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { name, email, password } = req.body;

    if (!name || typeof name !== 'string' || name.trim() === '') {
      res.status(400);
      return next(new AppError('Full name is required.', 400));
    }
    if (exceedsMaxLength(name, INPUT_LIMITS.FULL_NAME_MAX)) {
      res.status(400);
      return next(new AppError(`Full name must be at most ${INPUT_LIMITS.FULL_NAME_MAX} characters.`, 400));
    }

    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      res.status(400);
      return next(new AppError('A valid email address is required.', 400));
    }

    if (
      !password ||
      typeof password !== 'string' ||
      password.length < INPUT_LIMITS.PASSWORD_MIN_ADMIN ||
      password.length > INPUT_LIMITS.PASSWORD_MAX
    ) {
      res.status(400);
      return next(
        new AppError(
          `Password must be between ${INPUT_LIMITS.PASSWORD_MIN_ADMIN} and ${INPUT_LIMITS.PASSWORD_MAX} characters long.`,
          400
        )
      );
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await prisma.user.findUnique({
      where: { gsuiteEmail: normalizedEmail },
      select: { id: true },
    });
    if (existingUser) {
      res.status(409);
      return next(new AppError('Email is already registered.', 409));
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await prisma.user.create({
      data: {
        name: name.trim(),
        gsuiteEmail: normalizedEmail,
        passwordHash,
        role: 'ADMIN',
      },
      select: {
        id: true,
        name: true,
        gsuiteEmail: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    res.status(201).json({
      success: true,
      data: {
        ...user,
        email: user.gsuiteEmail,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteAdmin = async (
  req: any,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;

    // 1. Prevent self-deletion immediately before hitting DB
    if (id === req.user.id) {
      res.status(400);
      return next(new AppError('You cannot delete your own administrator account.', 400));
    }

    // SEC-01: Verify target is ADMIN + protect last administrator atomically inside a Serializable transaction
    await prisma.$transaction(
      async (tx) => {
        const targetUser = await tx.user.findFirst({
          where: { id, role: 'ADMIN' },
          select: { id: true, role: true },
        });

        if (!targetUser) {
          throw new AppError('Administrator not found.', 404);
        }

        const adminCount = await tx.user.count({
          where: { role: 'ADMIN' },
        });

        if (adminCount <= 1) {
          throw new AppError(
            'Cannot delete the last remaining administrator account. There must always be at least one administrator.',
            400
          );
        }

        await tx.user.delete({
          where: { id },
        });
      },
      {
        ...DB_TX_OPTIONS,
        isolationLevel: 'Serializable',
      }
    );

    // Immediately revoke sessions & purge auth cache so deleted admin cannot retain stale access
    await revokeAllUserSessions(id);

    res.status(200).json({
      success: true,
      message: 'Administrator deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};

export const getJuniors = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { search } = req.query;
    const pagination = parsePaginationParams(req.query);

    const whereClause: any = {
      role: 'JUNIOR',
    };

    if (search && typeof search === 'string' && search.trim() !== '') {
      const searchStr = search.trim();
      if (searchStr.length > INPUT_LIMITS.SEARCH_MAX) {
        res.status(400);
        return next(new AppError(`Search query must be at most ${INPUT_LIMITS.SEARCH_MAX} characters.`, 400));
      }
      whereClause.OR = [
        { gsuiteEmail: { contains: searchStr, mode: 'insensitive' } },
        { name: { contains: searchStr, mode: 'insensitive' } },
        {
          juniorProfile: {
            OR: [
              { fullName: { contains: searchStr, mode: 'insensitive' } },
              { city: { contains: searchStr, mode: 'insensitive' } },
              { state: { contains: searchStr, mode: 'insensitive' } },
              { hostel: { contains: searchStr, mode: 'insensitive' } },
            ],
          },
        },
      ];
    }

    const [rawJuniors, total] = await Promise.all([
      prisma.user.findMany({
        where: whereClause,
        select: {
          id: true,
          gsuiteEmail: true,
          role: true,
          name: true,
          createdAt: true,
          juniorProfile: {
            select: {
              fullName: true,
              phone: true,
              city: true,
              state: true,
              hostel: true,
              room: true,
              hobbies: true,
              bio: true,
              interests: true,
              github: true,
              linkedin: true,
              dateOfBirth: true,
              personalEmail: true,
              photoDriveLink: true,
              createdAt: true,
              updatedAt: true,
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        ...(pagination.cursor ? { cursor: { id: pagination.cursor } } : {}),
        skip: pagination.skip,
        take: pagination.take,
      }),
      prisma.user.count({ where: whereClause }),
    ]);

    const { items, meta } = buildPaginatedResult(rawJuniors, total, pagination);

    const juniorsWithEmail = items.map((j) => ({
      ...j,
      email: j.gsuiteEmail,
    }));

    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({
      success: true,
      data: juniorsWithEmail,
      pagination: meta,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteJunior = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { id } = req.params;

    const result = await prisma.user.deleteMany({
      where: { id, role: 'JUNIOR' },
    });

    if (result.count === 0) {
      res.status(404);
      return next(new AppError('Junior user not found.', 404));
    }

    // Immediately revoke sessions & purge auth cache for deleted junior
    await revokeAllUserSessions(id);

    res.status(200).json({
      success: true,
      message: 'Junior account and profile deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
