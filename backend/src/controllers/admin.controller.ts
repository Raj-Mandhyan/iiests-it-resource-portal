import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../config/db';
import { AppError } from '../middleware/error.middleware';
import { isValidEmail } from '../utils/validation.helper';

export const getAdmins = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const admins = await prisma.user.findMany({
      select: {
        id: true,
        name: true,
        gsuiteEmail: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });

    const adminsWithEmail = admins.map(admin => ({
      ...admin,
      email: admin.gsuiteEmail,
    }));

    res.status(200).json({
      success: true,
      data: adminsWithEmail,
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

    // Validate name
    if (!name || typeof name !== 'string' || name.trim() === '') {
      res.status(400);
      return next(new AppError('Full name is required.', 400));
    }

    // Validate email
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      res.status(400);
      return next(new AppError('A valid email address is required.', 400));
    }

    // Validate password
    if (!password || typeof password !== 'string' || password.length < 8) {
      res.status(400);
      return next(new AppError('Password must be at least 8 characters long.', 400));
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Check if email already exists
    const existingUser = await prisma.user.findUnique({
      where: { gsuiteEmail: normalizedEmail },
    });
    if (existingUser) {
      res.status(400);
      return next(new AppError('Email is already registered.', 400));
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // Create user forcing Role = ADMIN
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

    const userWithEmail = {
      ...user,
      email: user.gsuiteEmail,
    };

    res.status(201).json({
      success: true,
      data: userWithEmail,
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

    // Validate target user exists
    const targetUser = await prisma.user.findUnique({
      where: { id },
    });
    if (!targetUser) {
      res.status(404);
      return next(new AppError('Administrator not found.', 404));
    }

    // 1. Prevent self-deletion
    if (id === req.user.id) {
      res.status(400);
      return next(new AppError('You cannot delete your own administrator account.', 400));
    }

    // 2. Prevent deleting the last administrator
    const adminCount = await prisma.user.count({
      where: { role: 'ADMIN' },
    });
    if (adminCount <= 1) {
      res.status(400);
      return next(new AppError('Cannot delete the last remaining administrator account. There must always be at least one administrator.', 400));
    }

    // Perform deletion
    await prisma.user.delete({
      where: { id },
    });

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

    const whereClause: any = {
      role: 'JUNIOR',
    };

    if (search && typeof search === 'string' && search.trim() !== '') {
      const searchStr = search.trim();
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

    const juniors = await prisma.user.findMany({
      where: whereClause,
      select: {
        id: true,
        gsuiteEmail: true,
        role: true,
        name: true,
        createdAt: true,
        juniorProfile: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    const juniorsWithEmail = juniors.map(j => ({
      ...j,
      email: j.gsuiteEmail,
    }));

    res.status(200).json({
      success: true,
      data: juniorsWithEmail,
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

    const targetUser = await prisma.user.findFirst({
      where: { id, role: 'JUNIOR' },
    });

    if (!targetUser) {
      res.status(404);
      return next(new AppError('Junior user not found.', 404));
    }

    await prisma.user.delete({
      where: { id },
    });

    res.status(200).json({
      success: true,
      message: 'Junior account and profile deleted successfully.',
    });
  } catch (error) {
    next(error);
  }
};
