const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { authenticate, JWT_SECRET } = require('../middleware/auth');
const { logEvent } = require('../utils/helpers');

const router = express.Router();

const PHONE_PATTERN = /^\+?[0-9\s-]{7,20}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const BLOOD_TYPES = new Set(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']);
const VOLUNTEER_TYPES = new Set(['General', 'Medical', 'Translation', 'Guide']);
const SHIFT_TYPES = new Set(['DAY', 'NIGHT']);

function normalizeText(value) {
    return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

function parseTextArray(value) {
    if (Array.isArray(value)) {
        return value.map((item) => normalizeText(String(item))).filter(Boolean);
    }

    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return [];

        try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) {
                return parsed.map((item) => normalizeText(String(item))).filter(Boolean);
            }
        } catch {
            return trimmed.split(',').map((item) => normalizeText(item)).filter(Boolean);
        }
    }

    return [];
}

function normalizeStoredProfile(user, profileData) {
    const merged = { ...user, ...profileData };
    const normalized = {
        ...merged,
        id: user.id,
        user_id: user.id,
        profile_id: profileData?.id || null,
        full_name: merged.full_name || '',
        phone: merged.phone || '',
        city: merged.city || '',
        date_of_birth: merged.date_of_birth || '',
    };

    if (normalized.role === 'PILGRIM') {
        normalized.allergies = parseTextArray(merged.allergies);
        normalized.languages = parseTextArray(merged.languages);
        normalized.chronic_conditions = parseTextArray(merged.chronic_conditions);
        normalized.blood_type = merged.blood_type || '';
        normalized.emergency_contact_name = merged.emergency_contact_name || '';
        normalized.emergency_contact_phone = merged.emergency_contact_phone || '';
    }

    if (normalized.role === 'VOLUNTEER') {
        normalized.volunteer_type = merged.volunteer_type || 'General';
        normalized.preferred_shift = merged.preferred_shift || 'DAY';
    }

    return normalized;
}

function getUserWithProfile(db, userId) {
    const user = db
        .prepare('SELECT id, email, national_id, full_name, phone, role, city, date_of_birth, created_at, updated_at FROM Users WHERE id = ?')
        .get(userId);

    if (!user) return null;

    let profileData = {};
    if (user.role === 'PILGRIM') {
        profileData = db.prepare('SELECT * FROM Pilgrims WHERE user_id = ?').get(user.id) || {};
    } else if (user.role === 'VOLUNTEER') {
        profileData = db.prepare('SELECT * FROM Volunteers WHERE user_id = ?').get(user.id) || {};
    }

    return normalizeStoredProfile(user, profileData);
}

function validateCommonProfileFields(payload, { requireFullName = false } = {}) {
    const errors = {};
    const fullName = normalizeText(payload.full_name);
    const phone = normalizeText(payload.phone);
    const city = normalizeText(payload.city);
    const dateOfBirth = payload.date_of_birth ? String(payload.date_of_birth).trim() : '';

    if (requireFullName || payload.full_name !== undefined) {
        if (!fullName) {
            errors.full_name = 'Full name is required';
        } else if (fullName.length < 2) {
            errors.full_name = 'Full name must be at least 2 characters';
        } else if (fullName.length > 120) {
            errors.full_name = 'Full name must be 120 characters or fewer';
        }
    }

    if (payload.phone !== undefined && phone && !PHONE_PATTERN.test(phone)) {
        errors.phone = 'Phone number format is invalid';
    }

    if (payload.city !== undefined && city.length > 80) {
        errors.city = 'City must be 80 characters or fewer';
    }

    if (payload.date_of_birth !== undefined && dateOfBirth) {
        if (!DATE_PATTERN.test(dateOfBirth) || Number.isNaN(new Date(dateOfBirth).getTime())) {
            errors.date_of_birth = 'Date of birth must be a valid YYYY-MM-DD date';
        } else if (new Date(dateOfBirth) > new Date()) {
            errors.date_of_birth = 'Date of birth cannot be in the future';
        }
    }

    return { errors, fullName, phone, city, dateOfBirth };
}

function validatePilgrimProfileFields(payload) {
    const errors = {};
    const bloodType = normalizeText(payload.blood_type);
    const emergencyContactName = normalizeText(payload.emergency_contact_name);
    const emergencyContactPhone = normalizeText(payload.emergency_contact_phone);
    const allergies = parseTextArray(payload.allergies);
    const languages = parseTextArray(payload.languages);
    const chronicConditions = parseTextArray(payload.chronic_conditions);

    if (payload.blood_type !== undefined && bloodType && !BLOOD_TYPES.has(bloodType)) {
        errors.blood_type = 'Blood type must be one of A+, A-, B+, B-, AB+, AB-, O+, O-';
    }

    if (payload.emergency_contact_name !== undefined && emergencyContactName.length > 120) {
        errors.emergency_contact_name = 'Emergency contact name must be 120 characters or fewer';
    }

    if (payload.emergency_contact_phone !== undefined && emergencyContactPhone && !PHONE_PATTERN.test(emergencyContactPhone)) {
        errors.emergency_contact_phone = 'Emergency contact phone number format is invalid';
    }

    return {
        errors,
        bloodType,
        emergencyContactName,
        emergencyContactPhone,
        allergies,
        languages,
        chronicConditions,
    };
}

function validateVolunteerProfileFields(payload) {
    const errors = {};
    const volunteerType = normalizeText(payload.volunteer_type);
    const preferredShift = normalizeText(payload.preferred_shift);

    if (payload.volunteer_type !== undefined && volunteerType && !VOLUNTEER_TYPES.has(volunteerType)) {
        errors.volunteer_type = 'Volunteer type must be General, Medical, Translation, or Guide';
    }

    if (payload.preferred_shift !== undefined && preferredShift && !SHIFT_TYPES.has(preferredShift)) {
        errors.preferred_shift = 'Preferred shift must be DAY or NIGHT';
    }

    return {
        errors,
        volunteerType,
        preferredShift,
    };
}

// POST /api/auth/signup
router.post('/signup', async (req, res) => {
    try {
        const db = getDb();
        const {
            email,
            national_id,
            password,
            full_name,
            phone,
            role,
            city,
            date_of_birth,
            blood_type,
            allergies,
            languages,
            emergency_contact_name,
            emergency_contact_phone,
            volunteer_type,
            preferred_shift,
        } = req.body;

        if (!['PILGRIM', 'VOLUNTEER'].includes(role)) {
            return res.status(400).json({ error: 'Role must be PILGRIM or VOLUNTEER' });
        }

        if (!password) {
            return res.status(400).json({ error: 'Password is required' });
        }

        const commonValidation = validateCommonProfileFields(
            { full_name, phone, city, date_of_birth },
            { requireFullName: true }
        );

        const emailValue = normalizeText(email).toLowerCase();
        const nationalIdValue = normalizeText(national_id);
        const passwordValue = String(password);
        const fieldErrors = { ...commonValidation.errors };

        if (role === 'PILGRIM') {
            if (!nationalIdValue) {
                fieldErrors.national_id = 'National ID is required for pilgrims';
            } else if (!/^\d{10}$/.test(nationalIdValue)) {
                fieldErrors.national_id = 'National ID must be 10 digits';
            }
        }

        if (role === 'VOLUNTEER') {
            if (!emailValue) {
                fieldErrors.email = 'Email is required for volunteers';
            } else if (!EMAIL_PATTERN.test(emailValue)) {
                fieldErrors.email = 'Email format is invalid';
            }
        }

        if (passwordValue.length < 8) {
            fieldErrors.password = 'Password must be at least 8 characters';
        }

        if (role === 'PILGRIM') {
            Object.assign(fieldErrors, validatePilgrimProfileFields({ blood_type, allergies, languages, emergency_contact_name, emergency_contact_phone }).errors);
        } else {
            Object.assign(fieldErrors, validateVolunteerProfileFields({ volunteer_type, preferred_shift }).errors);
        }

        if (Object.keys(fieldErrors).length > 0) {
            return res.status(400).json({ error: 'Please correct the highlighted fields.', fields: fieldErrors });
        }

        if (emailValue) {
            const existingEmail = db.prepare('SELECT id FROM Users WHERE email = ?').get(emailValue);
            if (existingEmail) return res.status(409).json({ error: 'An account with this email already exists' });
        }

        if (nationalIdValue) {
            const existingNid = db.prepare('SELECT id FROM Users WHERE national_id = ?').get(nationalIdValue);
            if (existingNid) return res.status(409).json({ error: 'An account with this National ID already exists' });
        }

        const salt = await bcrypt.genSalt(10);
        const password_hash = await bcrypt.hash(passwordValue, salt);

        const userId = uuidv4();
        db.prepare(`
      INSERT INTO Users (id, email, national_id, password_hash, full_name, phone, role, city, date_of_birth)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
            userId,
            emailValue || null,
            nationalIdValue || null,
            password_hash,
            commonValidation.fullName,
            commonValidation.phone || null,
            role,
            commonValidation.city || null,
            commonValidation.dateOfBirth || null
        );

        if (role === 'PILGRIM') {
            const pilgrimId = uuidv4();
            const pilgrimFields = validatePilgrimProfileFields({ blood_type, allergies, languages, emergency_contact_name, emergency_contact_phone });
            db.prepare(`
        INSERT INTO Pilgrims (id, user_id, blood_type, allergies, languages, emergency_contact_name, emergency_contact_phone)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
                pilgrimId,
                userId,
                pilgrimFields.bloodType || null,
                pilgrimFields.allergies.length ? JSON.stringify(pilgrimFields.allergies) : null,
                pilgrimFields.languages.length ? JSON.stringify(pilgrimFields.languages) : null,
                pilgrimFields.emergencyContactName || null,
                pilgrimFields.emergencyContactPhone || null
            );
        } else {
            const volunteerId = uuidv4();
            const volunteerFields = validateVolunteerProfileFields({ volunteer_type, preferred_shift });
            db.prepare(`
        INSERT INTO Volunteers (id, user_id, volunteer_type, preferred_shift)
        VALUES (?, ?, ?, ?)
      `).run(
                volunteerId,
                userId,
                volunteerFields.volunteerType || 'General',
                volunteerFields.preferredShift || 'DAY'
            );
        }

        const createdUser = getUserWithProfile(db, userId);
        const token = jwt.sign(
            { userId, role, email: createdUser?.email || null, national_id: createdUser?.national_id || null, full_name: createdUser?.full_name || commonValidation.fullName },
            JWT_SECRET,
            { expiresIn: '7d' }
        );

        logEvent(db, { userId, action: 'SIGNUP', entityType: 'User', entityId: userId, details: { role } });

        res.status(201).json({
            message: 'Account created successfully',
            token,
            user: createdUser,
        });
    } catch (err) {
        console.error('Signup error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
    try {
        const db = getDb();
        const { email, national_id, password } = req.body;

        if (!password) {
            return res.status(400).json({ error: 'Password is required' });
        }

        const emailValue = normalizeText(email).toLowerCase();
        const nationalIdValue = normalizeText(national_id);

        let user;
        if (emailValue) {
            user = db.prepare('SELECT * FROM Users WHERE email = ?').get(emailValue);
        } else if (nationalIdValue) {
            user = db.prepare('SELECT * FROM Users WHERE national_id = ?').get(nationalIdValue);
        } else {
            return res.status(400).json({ error: 'Email or National ID is required' });
        }

        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials. Account not found.' });
        }

        const isMatch = await bcrypt.compare(password, user.password_hash);
        if (!isMatch) {
            return res.status(401).json({ error: 'Invalid credentials. Wrong password.' });
        }

        const profile = getUserWithProfile(db, user.id);
        const token = jwt.sign(
            {
                userId: user.id,
                role: user.role,
                email: user.email,
                national_id: user.national_id,
                full_name: user.full_name,
            },
            JWT_SECRET,
            { expiresIn: '7d' }
        );

        logEvent(db, { userId: user.id, action: 'LOGIN', entityType: 'User', entityId: user.id });

        res.json({
            message: 'Login successful',
            token,
            user: profile,
        });
    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/auth/me — Get current user profile
router.get('/me', authenticate, (req, res) => {
    try {
        const db = getDb();
        const user = getUserWithProfile(db, req.user.userId);

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({ user });
    } catch (err) {
        console.error('Get profile error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PATCH /api/auth/me — Update current user profile
router.patch('/me', authenticate, (req, res) => {
    try {
        const db = getDb();
        const existingUser = getUserWithProfile(db, req.user.userId);

        if (!existingUser) {
            return res.status(404).json({ error: 'User not found' });
        }

        const commonValidation = validateCommonProfileFields(req.body);
        const fieldErrors = { ...commonValidation.errors };

        let pilgrimFields = null;
        let volunteerFields = null;

        if (existingUser.role === 'PILGRIM') {
            pilgrimFields = validatePilgrimProfileFields(req.body);
            Object.assign(fieldErrors, pilgrimFields.errors);
        } else if (existingUser.role === 'VOLUNTEER') {
            volunteerFields = validateVolunteerProfileFields(req.body);
            Object.assign(fieldErrors, volunteerFields.errors);
        }

        if (Object.keys(fieldErrors).length > 0) {
            return res.status(400).json({ error: 'Please correct the highlighted fields.', fields: fieldErrors });
        }

        const nextFullName = req.body.full_name !== undefined ? commonValidation.fullName : existingUser.full_name;
        const nextPhone = req.body.phone !== undefined ? commonValidation.phone : (existingUser.phone || '');
        const nextCity = req.body.city !== undefined ? commonValidation.city : (existingUser.city || '');
        const nextDateOfBirth = req.body.date_of_birth !== undefined ? commonValidation.dateOfBirth : (existingUser.date_of_birth || '');

        db.prepare(`
      UPDATE Users
      SET full_name = ?, phone = ?, city = ?, date_of_birth = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
            nextFullName || null,
            nextPhone || null,
            nextCity || null,
            nextDateOfBirth || null,
            req.user.userId
        );

        if (existingUser.role === 'PILGRIM' && pilgrimFields) {
            const nextBloodType = req.body.blood_type !== undefined ? pilgrimFields.bloodType : (existingUser.blood_type || '');
            const nextAllergies = req.body.allergies !== undefined ? pilgrimFields.allergies : parseTextArray(existingUser.allergies);
            const nextLanguages = req.body.languages !== undefined ? pilgrimFields.languages : parseTextArray(existingUser.languages);
            const nextChronicConditions = req.body.chronic_conditions !== undefined ? pilgrimFields.chronicConditions : parseTextArray(existingUser.chronic_conditions);
            const nextEmergencyContactName = req.body.emergency_contact_name !== undefined ? pilgrimFields.emergencyContactName : (existingUser.emergency_contact_name || '');
            const nextEmergencyContactPhone = req.body.emergency_contact_phone !== undefined ? pilgrimFields.emergencyContactPhone : (existingUser.emergency_contact_phone || '');

            db.prepare(`
        UPDATE Pilgrims
        SET blood_type = ?, allergies = ?, languages = ?, chronic_conditions = ?, emergency_contact_name = ?, emergency_contact_phone = ?
        WHERE user_id = ?
      `).run(
                nextBloodType || null,
                nextAllergies.length ? JSON.stringify(nextAllergies) : null,
                nextLanguages.length ? JSON.stringify(nextLanguages) : null,
                nextChronicConditions.length ? JSON.stringify(nextChronicConditions) : null,
                nextEmergencyContactName || null,
                nextEmergencyContactPhone || null,
                req.user.userId
            );
        }

        if (existingUser.role === 'VOLUNTEER' && volunteerFields) {
            const nextVolunteerType = req.body.volunteer_type !== undefined ? volunteerFields.volunteerType : (existingUser.volunteer_type || 'General');
            const nextPreferredShift = req.body.preferred_shift !== undefined ? volunteerFields.preferredShift : (existingUser.preferred_shift || 'DAY');

            db.prepare(`
        UPDATE Volunteers
        SET volunteer_type = ?, preferred_shift = ?
        WHERE user_id = ?
      `).run(nextVolunteerType || 'General', nextPreferredShift || 'DAY', req.user.userId);
        }

        const updatedUser = getUserWithProfile(db, req.user.userId);

        logEvent(db, {
            userId: req.user.userId,
            action: 'PROFILE_UPDATE',
            entityType: 'User',
            entityId: req.user.userId,
            details: { role: existingUser.role },
        });

        res.json({
            message: 'Profile updated successfully',
            user: updatedUser,
        });
    } catch (err) {
        console.error('Update profile error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
