import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db';
import { AppError } from '../middleware/error.middleware';
import {
  INPUT_LIMITS,
  exceedsMaxLength,
  isAllowedRegistrationDomain,
  isValidEmail,
  isValidGoogleDriveUrl,
  isValidHttpUrl,
} from '../utils/validation.helper';
import {
  SessionTokenPayload,
  getAuthCookieOptions,
  revokeAllUserSessions,
  revokeTokenByJti,
  signSessionToken,
} from '../services/session.service';

/**
 * Valid 60-character cost-10 bcrypt hash used for constant-time comparison when
 * a login email does not exist, preventing user-enumeration timing attacks (SEC-03).
 */
export const VALID_DUMMY_BCRYPT_HASH =
  '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

export const login = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { email, password } = req.body;

    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      res.status(400);
      return next(new AppError('Invalid email or password.', 400));
    }

    if (
      !password ||
      typeof password !== 'string' ||
      password.trim() === '' ||
      password.length > INPUT_LIMITS.PASSWORD_MAX
    ) {
      res.status(400);
      return next(new AppError('Invalid email or password.', 400));
    }

    const user = await prisma.user.findUnique({
      where: { gsuiteEmail: email.toLowerCase().trim() },
      select: {
        id: true,
        gsuiteEmail: true,
        passwordHash: true,
        role: true,
        name: true,
      },
    });

    // Always run a real 60-char bcrypt cost-10 comparison to prevent timing-based account enumeration
    if (!user) {
      await bcrypt.compare(password, VALID_DUMMY_BCRYPT_HASH);
      res.status(401);
      return next(new AppError('Invalid email or password.', 401));
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      res.status(401);
      return next(new AppError('Invalid email or password.', 401));
    }

    const secret = process.env.SESSION_SECRET;
    if (!secret) {
      console.error('CRITICAL: SESSION_SECRET is not configured on the server.');
      res.status(500);
      return next(new AppError('Internal Server Error', 500));
    }

    const { token } = signSessionToken(user, secret);
    res.cookie('token', token, getAuthCookieOptions());

    res.status(200).json({
      success: true,
      data: {
        id: user.id,
        gsuiteEmail: user.gsuiteEmail,
        email: user.gsuiteEmail,
        role: user.role,
        name: user.name,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const logout = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const token = req.cookies?.token;
    const secret = process.env.SESSION_SECRET;

    // Revoke the current JWT by its `jti` so a copied/stolen token cannot be reused after logout
    if (token && typeof token === 'string' && secret) {
      try {
        const decoded = jwt.verify(token, secret) as SessionTokenPayload;
        if (decoded?.jti) {
          await revokeTokenByJti(decoded.jti, decoded.exp);
        } else if (decoded?.id) {
          await revokeAllUserSessions(decoded.id);
        }
      } catch {
        // Token already expired or invalid; still clear cookie cleanly
      }
    }

    const cookieOpts = getAuthCookieOptions();
    res.clearCookie('token', {
      httpOnly: cookieOpts.httpOnly,
      secure: cookieOpts.secure,
      sameSite: cookieOpts.sameSite,
      path: cookieOpts.path,
    });

    res.status(200).json({
      success: true,
      message: 'Logged out successfully',
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (
  req: any,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401);
      return next(new AppError('Not authenticated.', 401));
    }

    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).json({
      success: true,
      data: req.user,
    });
  } catch (error) {
    next(error);
  }
};

export const register = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const {
      fullName,
      gsuiteEmail,
      personalEmail,
      photoDriveLink,
      phone,
      city,
      state,
      hostel,
      room,
      hobbies,
      password,
      confirmPassword,
      bio,
      interests,
      github,
      linkedin,
      dateOfBirth,
    } = req.body;

    // 1. Validation (types, required fields, length bounds, safe URL protocols)
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400);
      return next(new AppError('Full Name must be at least 2 characters.', 400));
    }
    if (exceedsMaxLength(fullName, INPUT_LIMITS.FULL_NAME_MAX)) {
      res.status(400);
      return next(new AppError(`Full Name must be at most ${INPUT_LIMITS.FULL_NAME_MAX} characters.`, 400));
    }

    if (!gsuiteEmail || typeof gsuiteEmail !== 'string' || !isValidEmail(gsuiteEmail)) {
      res.status(400);
      return next(new AppError('Invalid G-Suite email format.', 400));
    }
    if (!isAllowedRegistrationDomain(gsuiteEmail)) {
      res.status(400);
      return next(new AppError('Registration requires an authorized institutional G-Suite email domain.', 400));
    }

    if (!personalEmail || typeof personalEmail !== 'string' || !isValidEmail(personalEmail)) {
      res.status(400);
      return next(new AppError('Invalid personal email format.', 400));
    }

    if (!photoDriveLink || typeof photoDriveLink !== 'string' || !isValidGoogleDriveUrl(photoDriveLink)) {
      res.status(400);
      return next(
        new AppError('Invalid photo Google Drive link. Must be a valid HTTPS Google Drive URL.', 400)
      );
    }

    const phoneRegex = /^\+?[0-9\s\-()]{10,20}$/;
    if (!phone || typeof phone !== 'string' || !phoneRegex.test(phone.trim())) {
      res.status(400);
      return next(new AppError('Invalid phone number. Must contain 10-20 digits.', 400));
    }

    if (!city || typeof city !== 'string' || city.trim() === '' || exceedsMaxLength(city, INPUT_LIMITS.CITY_MAX)) {
      res.status(400);
      return next(new AppError('City is required and must be at most 100 characters.', 400));
    }

    if (!state || typeof state !== 'string' || state.trim() === '' || exceedsMaxLength(state, INPUT_LIMITS.STATE_MAX)) {
      res.status(400);
      return next(new AppError('State is required and must be at most 100 characters.', 400));
    }

    const allowedHostels = ['H-7', 'H-8', 'H-9', 'H-10', 'H-11', 'Nivedita Hall of Residence', 'Day Scholar'];
    if (!hostel || typeof hostel !== 'string' || !allowedHostels.includes(hostel)) {
      res.status(400);
      return next(
        new AppError(
          'Hostel must be one of: H-7, H-8, H-9, H-10, H-11, Nivedita Hall of Residence, Day Scholar.',
          400
        )
      );
    }

    if (hostel !== 'Day Scholar') {
      if (!room || typeof room !== 'string' || room.trim() === '' || exceedsMaxLength(room, INPUT_LIMITS.ROOM_MAX)) {
        res.status(400);
        return next(new AppError('Room Number is required for hostel residents (max 30 characters).', 400));
      }
    }

    if (!dateOfBirth || typeof dateOfBirth !== 'string') {
      res.status(400);
      return next(new AppError('Date of Birth is required.', 400));
    }
    const dobDate = new Date(dateOfBirth);
    if (isNaN(dobDate.getTime())) {
      res.status(400);
      return next(new AppError('Invalid Date of Birth format.', 400));
    }
    if (dobDate > new Date()) {
      res.status(400);
      return next(new AppError('Date of Birth cannot be in the future.', 400));
    }

    if (!hobbies || typeof hobbies !== 'string' || hobbies.trim() === '' || exceedsMaxLength(hobbies, INPUT_LIMITS.HOBBIES_MAX)) {
      res.status(400);
      return next(new AppError(`Hobbies description is required (max ${INPUT_LIMITS.HOBBIES_MAX} characters).`, 400));
    }

    if (bio && (typeof bio !== 'string' || exceedsMaxLength(bio, INPUT_LIMITS.BIO_MAX))) {
      res.status(400);
      return next(new AppError(`Bio must be at most ${INPUT_LIMITS.BIO_MAX} characters.`, 400));
    }

    if (interests && (typeof interests !== 'string' || exceedsMaxLength(interests, INPUT_LIMITS.INTERESTS_MAX))) {
      res.status(400);
      return next(new AppError(`Interests must be at most ${INPUT_LIMITS.INTERESTS_MAX} characters.`, 400));
    }

    if (
      !password ||
      typeof password !== 'string' ||
      password.length < INPUT_LIMITS.PASSWORD_MIN_JUNIOR ||
      password.length > INPUT_LIMITS.PASSWORD_MAX
    ) {
      res.status(400);
      return next(
        new AppError(
          `Password must be between ${INPUT_LIMITS.PASSWORD_MIN_JUNIOR} and ${INPUT_LIMITS.PASSWORD_MAX} characters.`,
          400
        )
      );
    }

    if (password !== confirmPassword) {
      res.status(400);
      return next(new AppError('Passwords do not match.', 400));
    }

    // SEC-02: Explicitly enforce http:// or https:// protocols (blocks javascript:, data:, etc.)
    if (github && typeof github === 'string' && github.trim() !== '' && !isValidHttpUrl(github)) {
      res.status(400);
      return next(new AppError('Invalid URL format for GitHub URL. Must start with http:// or https://.', 400));
    }
    if (linkedin && typeof linkedin === 'string' && linkedin.trim() !== '' && !isValidHttpUrl(linkedin)) {
      res.status(400);
      return next(new AppError('Invalid URL format for LinkedIn URL. Must start with http:// or https://.', 400));
    }

    const normalizedGsuite = gsuiteEmail.toLowerCase().trim();

    // 2. Duplicate check before expensive bcrypt hashing
    const existingUser = await prisma.user.findUnique({
      where: { gsuiteEmail: normalizedGsuite },
      select: { id: true },
    });

    if (existingUser) {
      res.status(409);
      return next(new AppError('An account with this G-Suite email address already exists.', 409));
    }

    // 3. Hash password outside DB transaction
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // 4. Atomic nested write (single Prisma transaction with User + JuniorProfile)
    const newUser = await prisma.user.create({
      data: {
        gsuiteEmail: normalizedGsuite,
        name: fullName.trim(),
        passwordHash,
        role: 'JUNIOR',
        juniorProfile: {
          create: {
            fullName: fullName.trim(),
            phone: phone.trim(),
            city: city.trim(),
            state: state.trim(),
            hostel: hostel.trim(),
            room: hostel === 'Day Scholar' ? null : room.trim(),
            hobbies: hobbies.trim(),
            dateOfBirth: dobDate,
            bio: bio && typeof bio === 'string' && bio.trim() !== '' ? bio.trim() : null,
            interests: interests && typeof interests === 'string' && interests.trim() !== '' ? interests.trim() : null,
            github: github && typeof github === 'string' && github.trim() !== '' ? github.trim() : null,
            linkedin: linkedin && typeof linkedin === 'string' && linkedin.trim() !== '' ? linkedin.trim() : null,
            personalEmail: personalEmail.toLowerCase().trim(),
            photoDriveLink: photoDriveLink.trim(),
          },
        },
      },
      select: {
        id: true,
        gsuiteEmail: true,
        role: true,
        name: true,
      },
    });

    const secret = process.env.SESSION_SECRET;
    if (!secret) {
      console.error('CRITICAL: SESSION_SECRET is not configured on the server.');
      res.status(500);
      return next(new AppError('Internal Server Error', 500));
    }

    const { token } = signSessionToken(newUser, secret);
    res.cookie('token', token, getAuthCookieOptions());

    res.status(201).json({
      success: true,
      data: {
        id: newUser.id,
        gsuiteEmail: newUser.gsuiteEmail,
        email: newUser.gsuiteEmail,
        role: newUser.role,
        name: newUser.name,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const changePassword = async (
  req: any,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { currentPassword, newPassword, confirmNewPassword } = req.body;

    if (!req.user) {
      res.status(401);
      return next(new AppError('Not authenticated.', 401));
    }

    if (
      !currentPassword ||
      typeof currentPassword !== 'string' ||
      !newPassword ||
      typeof newPassword !== 'string' ||
      !confirmNewPassword ||
      typeof confirmNewPassword !== 'string'
    ) {
      res.status(400);
      return next(new AppError('All password fields are required.', 400));
    }

    if (
      newPassword.length < INPUT_LIMITS.PASSWORD_MIN_JUNIOR ||
      newPassword.length > INPUT_LIMITS.PASSWORD_MAX
    ) {
      res.status(400);
      return next(
        new AppError(
          `New password must be between ${INPUT_LIMITS.PASSWORD_MIN_JUNIOR} and ${INPUT_LIMITS.PASSWORD_MAX} characters.`,
          400
        )
      );
    }

    if (newPassword !== confirmNewPassword) {
      res.status(400);
      return next(new AppError('New passwords do not match.', 400));
    }

    // Minimal field select: only fetch passwordHash (user auth info already verified by requireAuth)
    const userRecord = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { passwordHash: true },
    });

    if (!userRecord) {
      res.status(404);
      return next(new AppError('User record not found.', 404));
    }

    const isMatch = await bcrypt.compare(currentPassword, userRecord.passwordHash);
    if (!isMatch) {
      res.status(400);
      return next(new AppError('Incorrect current password.', 400));
    }

    const salt = await bcrypt.genSalt(10);
    const newHash = await bcrypt.hash(newPassword, salt);

    await prisma.user.update({
      where: { id: req.user.id },
      data: { passwordHash: newHash },
    });

    // Invalidate all prior JWTs for this user (and explicitly revoke the current jti)
    const cutoffMs = Date.now();
    await revokeAllUserSessions(req.user.id, cutoffMs);
    if (req.tokenPayload?.jti) {
      await revokeTokenByJti(req.tokenPayload.jti, req.tokenPayload.exp);
    }

    // Issue a freshly rotated cookie strictly AFTER cutoffMs so the active browser session stays signed in
    // while every older JWT (including stolen copies) is immediately rejected with 401.
    const secret = process.env.SESSION_SECRET;
    if (secret) {
      const { token } = signSessionToken(
        { id: req.user.id, gsuiteEmail: req.user.gsuiteEmail, role: req.user.role },
        secret,
        cutoffMs + 1
      );
      res.cookie('token', token, getAuthCookieOptions());
    }

    res.status(200).json({
      success: true,
      message: 'Password updated successfully.',
    });
  } catch (error) {
    next(error);
  }
};
