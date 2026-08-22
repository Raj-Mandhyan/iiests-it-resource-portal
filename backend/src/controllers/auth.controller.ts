import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { prisma } from '../config/db';
import { AppError } from '../middleware/error.middleware';
import { isValidEmail, isValidGoogleDriveUrl } from '../utils/validation.helper';

export const login = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { email, password } = req.body;

    // Validate inputs
    if (!email || typeof email !== 'string' || !isValidEmail(email)) {
      res.status(400);
      return next(new AppError('Invalid email or password.', 400));
    }

    if (!password || typeof password !== 'string' || password.trim() === '') {
      res.status(400);
      return next(new AppError('Invalid email or password.', 400));
    }

    // Find admin user
    const user = await prisma.user.findUnique({
      where: { gsuiteEmail: email.toLowerCase().trim() },
    });

    // If user does not exist, run a dummy compare to prevent timing attacks
    if (!user) {
      const dummyHash = '$2a$10$abcdefghijklmnopqrstuvwx';
      await bcrypt.compare(password, dummyHash);
      res.status(401);
      return next(new AppError('Invalid email or password.', 401));
    }

    // Verify password hash
    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      res.status(401);
      return next(new AppError('Invalid email or password.', 401));
    }

    // Generate JWT
    const secret = process.env.SESSION_SECRET;
    if (!secret) {
      console.error('CRITICAL: SESSION_SECRET is not configured on the server.');
      res.status(500);
      return next(new AppError('Internal Server Error', 500));
    }

    const token = jwt.sign(
      { id: user.id, gsuiteEmail: user.gsuiteEmail, email: user.gsuiteEmail, role: user.role },
      secret,
      { expiresIn: '24h' }
    );

    // Set token in secure HTTP-only cookie
    const isProduction = process.env.NODE_ENV === 'production';
    res.cookie('token', token, {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    });

    res.status(200).json({
      success: true,
      data: {
        id: user.id,
        gsuiteEmail: user.gsuiteEmail,
        email: user.gsuiteEmail,
        role: user.role,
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
    const isProduction = process.env.NODE_ENV === 'production';
    res.clearCookie('token', {
      httpOnly: true,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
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

    // 1. Basic validation
    if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400);
      return next(new AppError('Full Name must be at least 2 characters.', 400));
    }

    if (!gsuiteEmail || typeof gsuiteEmail !== 'string' || !isValidEmail(gsuiteEmail)) {
      res.status(400);
      return next(new AppError('Invalid G-Suite email format.', 400));
    }

    if (!personalEmail || typeof personalEmail !== 'string' || !isValidEmail(personalEmail)) {
      res.status(400);
      return next(new AppError('Invalid personal email format.', 400));
    }

    if (!photoDriveLink || typeof photoDriveLink !== 'string' || !isValidGoogleDriveUrl(photoDriveLink)) {
      res.status(400);
      return next(new AppError('Invalid photo Google Drive link. Must be a valid Google Drive URL.', 400));
    }

    // Phone validation
    const phoneRegex = /^\+?[0-9\s\-()]{10,20}$/;
    if (!phone || typeof phone !== 'string' || !phoneRegex.test(phone.trim())) {
      res.status(400);
      return next(new AppError('Invalid phone number. Must contain 10-20 digits.', 400));
    }

    if (!city || typeof city !== 'string' || city.trim() === '') {
      res.status(400);
      return next(new AppError('City is required.', 400));
    }

    if (!state || typeof state !== 'string' || state.trim() === '') {
      res.status(400);
      return next(new AppError('State is required.', 400));
    }

    const allowedHostels = ['H-7', 'H-8', 'H-9', 'H-10', 'H-11', 'Nivedita Hall of Residence', 'Day Scholar'];
    if (!hostel || typeof hostel !== 'string' || !allowedHostels.includes(hostel)) {
      res.status(400);
      return next(new AppError('Hostel must be one of: H-7, H-8, H-9, H-10, H-11, Nivedita Hall of Residence, Day Scholar.', 400));
    }

    if (hostel !== 'Day Scholar') {
      if (!room || typeof room !== 'string' || room.trim() === '') {
        res.status(400);
        return next(new AppError('Room Number is required for hostel residents.', 400));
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

    if (!hobbies || typeof hobbies !== 'string' || hobbies.trim() === '') {
      res.status(400);
      return next(new AppError('Hobbies description is required.', 400));
    }

    if (!password || typeof password !== 'string' || password.length < 6) {
      res.status(400);
      return next(new AppError('Password must be at least 6 characters.', 400));
    }

    if (password !== confirmPassword) {
      res.status(400);
      return next(new AppError('Passwords do not match.', 400));
    }

    // URL validation for github/linkedin if provided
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
      validateUrl(github, 'GitHub URL');
      validateUrl(linkedin, 'LinkedIn URL');
    } catch (err: any) {
      res.status(400);
      return next(err);
    }

    // 2. Check for duplicate account
    const existingUser = await prisma.user.findUnique({
      where: { gsuiteEmail: gsuiteEmail.toLowerCase().trim() },
    });

    if (existingUser) {
      res.status(409);
      return next(new AppError('An account with this G-Suite email address already exists.', 409));
    }

    // 3. Hash password
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // 4. Create User and JuniorProfile in transaction
    const newUser = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          gsuiteEmail: gsuiteEmail.toLowerCase().trim(),
          name: fullName.trim(),
          passwordHash,
          role: 'JUNIOR',
        },
      });

      await tx.juniorProfile.create({
        data: {
          userId: user.id,
          fullName: fullName.trim(),
          phone: phone.trim(),
          city: city.trim(),
          state: state.trim(),
          hostel: hostel.trim(),
          room: hostel === 'Day Scholar' ? null : room.trim(),
          hobbies: hobbies.trim(),
          dateOfBirth: dobDate,
          bio: bio ? bio.trim() : null,
          interests: interests ? interests.trim() : null,
          github: github ? github.trim() : null,
          linkedin: linkedin ? linkedin.trim() : null,
          personalEmail: personalEmail.toLowerCase().trim(),
          photoDriveLink: photoDriveLink.trim(),
        },
      });

      return user;
    });

    // 5. Generate JWT session and sign them in immediately
    const secret = process.env.SESSION_SECRET;
    if (!secret) {
      console.error('CRITICAL: SESSION_SECRET is not configured on the server.');
      res.status(500);
      return next(new AppError('Internal Server Error', 500));
    }

    const token = jwt.sign(
      { id: newUser.id, gsuiteEmail: newUser.gsuiteEmail, email: newUser.gsuiteEmail, role: newUser.role },
      secret,
      { expiresIn: '24h' }
    );

    const isProduction = process.env.NODE_ENV === 'production';
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 24 * 60 * 60 * 1000,
    });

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

    if (!currentPassword || !newPassword || !confirmNewPassword) {
      res.status(400);
      return next(new AppError('All password fields are required.', 400));
    }

    if (newPassword.length < 6) {
      res.status(400);
      return next(new AppError('New password must be at least 6 characters.', 400));
    }

    if (newPassword !== confirmNewPassword) {
      res.status(400);
      return next(new AppError('New passwords do not match.', 400));
    }

    // Fetch user with password hash
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
    });

    if (!user) {
      res.status(404);
      return next(new AppError('User record not found.', 404));
    }

    // Check current password match
    const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!isMatch) {
      res.status(400);
      return next(new AppError('Incorrect current password.', 400));
    }

    // Hash and update
    const salt = await bcrypt.genSalt(10);
    const newHash = await bcrypt.hash(newPassword, salt);

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: newHash },
    });

    res.status(200).json({
      success: true,
      message: 'Password updated successfully.',
    });
  } catch (error) {
    next(error);
  }
};
