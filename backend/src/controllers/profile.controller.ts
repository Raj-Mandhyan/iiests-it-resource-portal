import { Response, NextFunction } from 'express';
import { prisma } from '../config/db';
import { AppError } from '../middleware/error.middleware';
import { isValidEmail, isValidGoogleDriveUrl } from '../utils/validation.helper';

export const getProfile = async (
  req: any,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401);
      return next(new AppError('Not authenticated.', 401));
    }

    // Fetch user and profile
    const profile = await prisma.juniorProfile.findUnique({
      where: { userId: req.user.id },
      include: {
        user: {
          select: {
            id: true,
            gsuiteEmail: true,
            role: true,
            createdAt: true,
          },
        },
      },
    });

    if (!profile) {
      res.status(404);
      return next(new AppError('Junior profile not found.', 404));
    }

    const responseData = {
      ...profile,
      user: {
        ...profile.user,
        email: profile.user.gsuiteEmail,
      },
    };

    res.status(200).json({
      success: true,
      data: responseData,
    });
  } catch (error) {
    next(error);
  }
};

export const updateProfile = async (
  req: any,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401);
      return next(new AppError('Not authenticated.', 401));
    }

    const {
      fullName,
      phone,
      city,
      state,
      hostel,
      room,
      hobbies,
      bio,
      interests,
      github,
      linkedin,
      dateOfBirth,
      personalEmail,
      photoDriveLink,
    } = req.body;

    // Check if JuniorProfile exists
    const existingProfile = await prisma.juniorProfile.findUnique({
      where: { userId: req.user.id },
    });

    if (!existingProfile) {
      res.status(404);
      return next(new AppError('Junior profile not found.', 404));
    }

    // Validate inputs
    if (fullName !== undefined) {
      if (typeof fullName !== 'string' || fullName.trim().length < 2) {
        res.status(400);
        return next(new AppError('Full Name must be at least 2 characters.', 400));
      }
    }

    if (phone !== undefined) {
      const phoneRegex = /^\+?[0-9\s\-()]{10,20}$/;
      if (typeof phone !== 'string' || !phoneRegex.test(phone.trim())) {
        res.status(400);
        return next(new AppError('Invalid phone number. Must contain 10-20 digits.', 400));
      }
    }

    if (city !== undefined && (typeof city !== 'string' || city.trim() === '')) {
      res.status(400);
      return next(new AppError('City cannot be empty.', 400));
    }

    if (state !== undefined && (typeof state !== 'string' || state.trim() === '')) {
      res.status(400);
      return next(new AppError('State cannot be empty.', 400));
    }

    if (hostel !== undefined) {
      const allowedHostels = ['H-7', 'H-8', 'H-9', 'H-10', 'H-11', 'Nivedita Hall of Residence', 'Day Scholar'];
      if (typeof hostel !== 'string' || !allowedHostels.includes(hostel.trim())) {
        res.status(400);
        return next(new AppError('Hostel must be one of: H-7, H-8, H-9, H-10, H-11, Nivedita Hall of Residence, Day Scholar.', 400));
      }
    }

    const finalHostel = hostel !== undefined ? hostel.trim() : existingProfile.hostel;
    const finalRoom = room !== undefined ? (room ? room.trim() : null) : existingProfile.room;

    if (finalHostel !== 'Day Scholar') {
      if (!finalRoom || finalRoom.trim() === '') {
        res.status(400);
        return next(new AppError('Room Number is required for hostel residents.', 400));
      }
    }

    let parsedDob: Date | undefined = undefined;
    if (dateOfBirth !== undefined) {
      if (dateOfBirth === null || dateOfBirth === '') {
        parsedDob = null as any;
      } else {
        const dobDate = new Date(dateOfBirth);
        if (isNaN(dobDate.getTime())) {
          res.status(400);
          return next(new AppError('Invalid Date of Birth format.', 400));
        }
        if (dobDate > new Date()) {
          res.status(400);
          return next(new AppError('Date of Birth cannot be in the future.', 400));
        }
        parsedDob = dobDate;
      }
    }

    if (hobbies !== undefined && (typeof hobbies !== 'string' || hobbies.trim() === '')) {
      res.status(400);
      return next(new AppError('Hobbies description is required.', 400));
    }

    if (personalEmail !== undefined) {
      if (typeof personalEmail !== 'string' || !isValidEmail(personalEmail)) {
        res.status(400);
        return next(new AppError('Invalid personal email format.', 400));
      }
    }

    if (photoDriveLink !== undefined) {
      if (typeof photoDriveLink !== 'string' || !isValidGoogleDriveUrl(photoDriveLink)) {
        res.status(400);
        return next(new AppError('Invalid photo Google Drive link. Must be a valid Google Drive URL.', 400));
      }
    }

    // URL validations
    const validateUrl = (urlStr: string, fieldName: string) => {
      if (urlStr && urlStr.trim() !== '') {
        try {
          new URL(urlStr.trim());
        } catch {
          throw new AppError(`Invalid URL format for ${fieldName}.`, 400);
        }
      }
    };

    try {
      if (github !== undefined) validateUrl(github, 'GitHub URL');
      if (linkedin !== undefined) validateUrl(linkedin, 'LinkedIn URL');
    } catch (err: any) {
      res.status(400);
      return next(err);
    }

    // Update in transaction to keep User name in sync with JuniorProfile fullName
    const updatedProfile = await prisma.$transaction(async (tx) => {
      if (fullName !== undefined) {
        await tx.user.update({
          where: { id: req.user.id },
          data: { name: fullName.trim() },
        });
      }

      return await tx.juniorProfile.update({
        where: { userId: req.user.id },
        data: {
          fullName: fullName !== undefined ? fullName.trim() : undefined,
          phone: phone !== undefined ? phone.trim() : undefined,
          city: city !== undefined ? city.trim() : undefined,
          state: state !== undefined ? state.trim() : undefined,
          hostel: hostel !== undefined ? hostel.trim() : undefined,
          room: hostel !== undefined && hostel.trim() === 'Day Scholar'
            ? null
            : (room !== undefined ? (room ? room.trim() : null) : undefined),
          hobbies: hobbies !== undefined ? hobbies.trim() : undefined,
          dateOfBirth: parsedDob !== undefined ? parsedDob : undefined,
          bio: bio !== undefined ? (bio ? bio.trim() : null) : undefined,
          interests: interests !== undefined ? (interests ? interests.trim() : null) : undefined,
          github: github !== undefined ? (github ? github.trim() : null) : undefined,
          linkedin: linkedin !== undefined ? (linkedin ? linkedin.trim() : null) : undefined,
          personalEmail: personalEmail !== undefined ? personalEmail.toLowerCase().trim() : undefined,
          photoDriveLink: photoDriveLink !== undefined ? photoDriveLink.trim() : undefined,
        },
        include: {
          user: {
            select: {
              id: true,
              gsuiteEmail: true,
              role: true,
              createdAt: true,
            },
          },
        },
      });
    });

    const responseData = {
      ...updatedProfile,
      user: {
        ...updatedProfile.user,
        email: updatedProfile.user.gsuiteEmail,
      },
    };

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      data: responseData,
    });
  } catch (error) {
    next(error);
  }
};
