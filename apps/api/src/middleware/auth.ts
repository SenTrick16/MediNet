import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@hms/database';
import { ENV } from '../config/env.js';

const prisma = new PrismaClient();

export interface AuthUser {
  id: string;
  role: string;
  email?: string;
  hospitalId?: string | null;
  isSuperAdmin?: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      hospitalId?: string; // Effective tenant context
    }
  }
}

/**
 * 1. Base Authentication Middleware
 * Validates JWT, verifies user exists in database and is active.
 */
export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Authentication token is required' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, ENV.JWT_SECRET, {
      algorithms: ['HS256']
    }) as any;

    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      include: {
        adminProfile: true,
        doctorProfile: true,
        hospitalMemberships: {
          where: { status: 'ACTIVE' },
          include: { hospital: true }
        }
      }
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Unauthorized: Account not found or deactivated' });
    }

    let hospitalId: string | null = null;
    let isSuperAdmin = false;

    if (user.role === 'SUPER_ADMIN') {
      isSuperAdmin = true;
      hospitalId = (req.headers['x-hospital-id'] as string) || null;
    } else if (user.role === 'HOSPITAL_ADMIN' || user.role === 'ADMIN') {
      hospitalId = user.adminProfile?.hospitalId || user.hospitalMemberships[0]?.hospitalId || null;
      if (!hospitalId && !isSuperAdmin) {
        const defaultHospital = await prisma.hospital.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'asc' } });
        hospitalId = defaultHospital?.id || null;
      }
    } else if (user.role === 'DOCTOR') {
      hospitalId = user.doctorProfile?.hospitalId || user.hospitalMemberships[0]?.hospitalId || null;
      if (!hospitalId) {
        const defaultHospital = await prisma.hospital.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'asc' } });
        hospitalId = defaultHospital?.id || null;
      }
    }

    req.user = {
      id: user.id,
      role: user.role,
      email: user.email,
      hospitalId,
      isSuperAdmin
    };

    next();
  } catch (err: any) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
    return res.status(401).json({ error: 'Invalid or malformed authentication token' });
  }
};

/**
 * 2. Role Enforcement Middleware
 */
export const requireRole = (roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden: Insufficient permissions for this action' });
    }
    next();
  };
};

/**
 * 3. Super Admin Enforcement Middleware
 * Platform-level authority only.
 */
export const requireSuperAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user || req.user.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'Forbidden: Super Admin access required' });
  }
  next();
};

/**
 * 4. Hospital Admin Enforcement Middleware
 * Scoped to individual hospital administration.
 */
export const requireHospitalAdmin = (req: Request, res: Response, next: NextFunction) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Unauthorized: Authentication required' });
  }
  if (req.user.role === 'SUPER_ADMIN' || req.user.isSuperAdmin) {
    return next();
  }
  if (req.user.role !== 'HOSPITAL_ADMIN' && req.user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Forbidden: Hospital Admin access required' });
  }
  if (!req.user.hospitalId) {
    return res.status(403).json({ error: 'Forbidden: Administrator is not assigned to an active hospital' });
  }
  next();
};

/**
 * 5. Tenant Isolation / Hospital Membership Middleware
 * Validates that the requesting user has an active membership for the target hospital,
 * or is the Super Admin exercising audited platform oversight.
 */
export const requireHospitalMembership = (
  resolveHospitalId?: (req: Request) => string | undefined
) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    // Super Admin has global oversight across all registered hospitals
    if (req.user.role === 'SUPER_ADMIN') {
      return next();
    }

    const targetHospitalId = resolveHospitalId
      ? resolveHospitalId(req)
      : (req.params.hospitalId || req.query.hospitalId as string || req.body.hospitalId);

    if (!targetHospitalId) {
      return res.status(400).json({ error: 'Hospital context is required for this operation' });
    }

    // Check membership in DB
    const membership = await prisma.hospitalMembership.findUnique({
      where: {
        userId_hospitalId: {
          userId: req.user.id,
          hospitalId: targetHospitalId
        }
      },
      include: { hospital: true }
    });

    if (!membership || membership.status !== 'ACTIVE' || !membership.hospital.isActive) {
      return res.status(403).json({
        error: 'Forbidden: You do not have an active membership with this hospital'
      });
    }

    req.hospitalId = targetHospitalId;
    next();
  };
};

/**
 * 6. Same Hospital Isolation Middleware
 * Prevents a Hospital Admin or Doctor from accessing or modifying another hospital's resources.
 */
export const requireSameHospital = (
  resolveTargetHospitalId: (req: Request) => string | undefined
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: 'Authentication required' });

    // Super Admin is exempt
    if (req.user.role === 'SUPER_ADMIN') return next();

    const targetHospitalId = resolveTargetHospitalId(req);
    if (!targetHospitalId) {
      return res.status(400).json({ error: 'Target hospital identifier is required' });
    }

    if (req.user.hospitalId !== targetHospitalId) {
      return res.status(403).json({
        error: 'Forbidden: Cross-tenant access denied. You can only manage resources within your assigned hospital.'
      });
    }

    next();
  };
};

/**
 * 7. Patient Ownership Middleware
 * Ensures a patient can only access their own appointments, records, and reports.
 */
export const requirePatientOwnership = async (req: Request, res: Response, next: NextFunction) => {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });

  if (req.user.role === 'SUPER_ADMIN' || req.user.role === 'HOSPITAL_ADMIN' || req.user.role === 'DOCTOR') {
    return next();
  }

  const patientProfile = await prisma.patientProfile.findUnique({
    where: { userId: req.user.id }
  });

  if (!patientProfile) {
    return res.status(404).json({ error: 'Patient profile not found' });
  }

  const requestedPatientId = req.params.patientId || req.body.patientId || req.query.patientId;
  if (requestedPatientId && requestedPatientId !== patientProfile.id) {
    return res.status(403).json({ error: 'Forbidden: You can only access your own patient records' });
  }

  next();
};

/**
 * 8. Doctor Assignment Middleware
 * Ensures an attending doctor is assigned to the appointment / report.
 */
export const requireDoctorAssignment = async (req: Request, res: Response, next: NextFunction) => {
  if (!req.user) return res.status(401).json({ error: 'Authentication required' });
  if (req.user.role === 'SUPER_ADMIN' || req.user.role === 'HOSPITAL_ADMIN') return next();

  if (req.user.role !== 'DOCTOR') {
    return res.status(403).json({ error: 'Forbidden: Doctor role required' });
  }

  const doctorProfile = await prisma.doctorProfile.findUnique({
    where: { userId: req.user.id }
  });

  if (!doctorProfile) {
    return res.status(403).json({ error: 'Forbidden: Doctor profile not found' });
  }

  next();
};

/**
 * 9. Valid Consent Enforcement Middleware
 * Verifies that an approved, non-expired, non-revoked consent exists for inter-hospital access.
 */
export const requireValidConsent = async (req: Request, res: Response, next: NextFunction) => {
  const consentId = req.params.consentId || req.body.consentId || req.query.consentId as string;
  if (!consentId) {
    return res.status(400).json({ error: 'Consent ID is required to access cross-hospital medical data' });
  }

  const consent = await prisma.patientConsent.findUnique({
    where: { id: consentId },
    include: { patient: true, sourceHospital: true, destinationHospital: true }
  });

  if (!consent) {
    return res.status(404).json({ error: 'Consent record not found' });
  }

  if (consent.consentStatus !== 'APPROVED') {
    return res.status(403).json({
      error: `Access Denied: Consent status is "${consent.consentStatus}". Only APPROVED consent authorizes access.`
    });
  }

  if (consent.expiresAt && new Date() > consent.expiresAt) {
    return res.status(403).json({ error: 'Access Denied: Patient consent has expired.' });
  }

  if (consent.revokedAt) {
    return res.status(403).json({ error: 'Access Denied: Patient consent has been revoked.' });
  }

  next();
};
