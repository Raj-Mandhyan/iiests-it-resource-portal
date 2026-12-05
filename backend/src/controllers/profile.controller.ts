import { Response, NextFunction } from 'express';
import { prisma, DB_TX_OPTIONS } from '../config/db';
import { AppError } from '../middleware/error.middleware';
import {
  INPUT_LIMITS,
  exceedsMaxLength,
  isValidEmail,
  isValidGoogleDriveUrl,
  isValidHttpUrl,
} from '../utils/validation.helper';
import { invalidateUserAuthCache } from '../services/session.service';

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

    res.setHeader('Cache-Control', 'private, no-store');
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

    // Validate inputs BEFORE querying DB so invalid requests fail fast without DB load
    if (fullName !== undefined) {
      if (typeof fullName !== 'string' || fullName.trim().length < 2) {
        res.status(400);
        return next(new AppError('Full Name must be at least 2 characters.', 400));
      }
      if (exceedsMaxLength(fullName, INPUT_LIMITS.FULL_NAME_MAX)) {
        res.status(400);
        return next(new AppError(`Full Name must be at most ${INPUT_LIMITS.FULL_NAME_MAX} characters.`, 400));
      }
    }

    if (phone !== undefined) {
      const phoneRegex = /^\+?[0-9\s\-()]{10,20}$/;
      if (typeof phone !== 'string' || !phoneRegex.test(phone.trim())) {
        res.status(400);
        return next(new AppError('Invalid phone number. Must contain 10-20 digits.', 400));
      }
    }

    if (city !== undefined && (typeof city !== 'string' || city.trim() === '' || exceedsMaxLength(city, INPUT_LIMITS.CITY_MAX))) {
      res.status(400);
      return next(new AppError(`City cannot be empty and must be at most ${INPUT_LIMITS.CITY_MAX} characters.`, 400));
    }

    if (state !== undefined && (typeof state !== 'string' || state.trim() === '' || exceedsMaxLength(state, INPUT_LIMITS.STATE_MAX))) {
      res.status(400);
      return next(new AppError(`State cannot be empty and must be at most ${INPUT_LIMITS.STATE_MAX} characters.`, 400));
    }

    if (hostel !== undefined) {
      const allowedHostels = ['H-7', 'H-8', 'H-9', 'H-10', 'H-11', 'Nivedita Hall of Residence', 'Day Scholar'];
      if (typeof hostel !== 'string' || !allowedHostels.includes(hostel.trim())) {
        res.status(400);
        return next(
          new AppError(
            'Hostel must be one of: H-7, H-8, H-9, H-10, H-11, Nivedita Hall of Residence, Day Scholar.',
            400
          )
        );
      }
    }

    if (room !== undefined && room !== null) {
      if (typeof room !== 'string' || exceedsMaxLength(room, INPUT_LIMITS.ROOM_MAX)) {
        res.status(400);
        return next(new AppError(`Room Number must be at most ${INPUT_LIMITS.ROOM_MAX} characters.`, 400));
      }
    }

    let parsedDob: Date | null | undefined = undefined;
    if (dateOfBirth !== undefined) {
      if (dateOfBirth === null || dateOfBirth === '') {
        parsedDob = null;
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

    if (hobbies !== undefined && (typeof hobbies !== 'string' || hobbies.trim() === '' || exceedsMaxLength(hobbies, INPUT_LIMITS.HOBBIES_MAX))) {
      res.status(400);
      return next(new AppError(`Hobbies description is required (max ${INPUT_LIMITS.HOBBIES_MAX} characters).`, 400));
    }

    if (bio !== undefined && bio !== null && (typeof bio !== 'string' || exceedsMaxLength(bio, INPUT_LIMITS.BIO_MAX))) {
      res.status(400);
      return next(new AppError(`Bio must be at most ${INPUT_LIMITS.BIO_MAX} characters.`, 400));
    }

    if (interests !== undefined && interests !== null && (typeof interests !== 'string' || exceedsMaxLength(interests, INPUT_LIMITS.INTERESTS_MAX))) {
      res.status(400);
      return next(new AppError(`Interests must be at most ${INPUT_LIMITS.INTERESTS_MAX} characters.`, 400));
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
        return next(
          new AppError('Invalid photo Google Drive link. Must be a valid HTTPS Google Drive URL.', 400)
        );
      }
    }

    // SEC-02: Enforce http:// or https:// protocols only (rejects javascript:, data:, etc.)
    if (github !== undefined && github !== null && typeof github === 'string' && github.trim() !== '' && !isValidHttpUrl(github)) {
      res.status(400);
      return next(new AppError('Invalid URL format for GitHub URL. Must start with http:// or https://.', 400));
    }
    if (linkedin !== undefined && linkedin !== null && typeof linkedin === 'string' && linkedin.trim() !== '' && !isValidHttpUrl(linkedin)) {
      res.status(400);
      return next(new AppError('Invalid URL format for LinkedIn URL. Must start with http:// or https://.', 400));
    }

    // Atomic read-verify-update transaction with minimal select
    const updatedProfile = await prisma.$transaction(async (tx) => {
      const existingProfile = await tx.juniorProfile.findUnique({
        where: { userId: req.user.id },
        select: { hostel: true, room: true, fullName: true },
      });

      if (!existingProfile) {
        throw new AppError('Junior profile not found.', 404);
      }

      const finalHostel = hostel !== undefined ? hostel.trim() : existingProfile.hostel;
      const finalRoom = room !== undefined ? (room ? room.trim() : null) : existingProfile.room;

      if (finalHostel !== 'Day Scholar' && (!finalRoom || finalRoom.trim() === '')) {
        throw new AppError('Room Number is required for hostel residents.', 400);
      }

      const shouldUpdateUserName =
        fullName !== undefined && fullName.trim() !== existingProfile.fullName;

      if (shouldUpdateUserName) {
        await tx.user.update({
          where: { id: req.user.id },
          data: { name: fullName.trim() },
        });
      }

      return tx.juniorProfile.update({
        where: { userId: req.user.id },
        data: {
          fullName: fullName !== undefined ? fullName.trim() : undefined,
          phone: phone !== undefined ? phone.trim() : undefined,
          city: city !== undefined ? city.trim() : undefined,
          state: state !== undefined ? state.trim() : undefined,
          hostel: hostel !== undefined ? hostel.trim() : undefined,
          room:
            hostel !== undefined && hostel.trim() === 'Day Scholar'
              ? null
              : room !== undefined
                ? room
                  ? room.trim()
                  : null
                : undefined,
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
    }, DB_TX_OPTIONS);

    // Keep cached session display name in sync if fullName changed
    if (fullName !== undefined) {
      await invalidateUserAuthCache(req.user.id);
    }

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
