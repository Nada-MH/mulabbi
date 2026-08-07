export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const NATIONAL_ID_PATTERN = /^\d{10}$/;
export const PHONE_PATTERN = /^\+?[0-9\s-]{7,20}$/;
export const OTP_PATTERN = /^\d{4}$/;

export function normalizeText(value: string): string {
    return value.trim().replace(/\s+/g, ' ');
}

export function validateRequiredText(
    value: string,
    label: string,
    options: { min?: number; max?: number } = {}
): string {
    const trimmed = normalizeText(value);
    const min = options.min ?? 1;
    const max = options.max ?? 120;

    if (!trimmed) return `${label} is required.`;
    if (trimmed.length < min) return `${label} must be at least ${min} characters.`;
    if (trimmed.length > max) return `${label} must be ${max} characters or fewer.`;
    return '';
}

export function validateOptionalText(
    value: string,
    label: string,
    options: { min?: number; max?: number } = {}
): string {
    const trimmed = normalizeText(value);
    if (!trimmed) return '';

    const min = options.min ?? 1;
    const max = options.max ?? 120;

    if (trimmed.length < min) return `${label} must be at least ${min} characters.`;
    if (trimmed.length > max) return `${label} must be ${max} characters or fewer.`;
    return '';
}

export function validateEmail(value: string): string {
    const trimmed = normalizeText(value);
    if (!trimmed) return 'Email is required.';
    if (!EMAIL_PATTERN.test(trimmed)) return 'Enter a valid email address.';
    return '';
}

export function validateNationalId(value: string): string {
    const trimmed = value.trim();
    if (!trimmed) return 'National ID is required.';
    if (!NATIONAL_ID_PATTERN.test(trimmed)) return 'National ID must be 10 digits.';
    return '';
}

export function validatePassword(value: string, min = 8): string {
    if (!value.trim()) return 'Password is required.';
    if (value.length < min) return `Password must be at least ${min} characters.`;
    return '';
}

export function validatePhone(value: string, required = true): string {
    const trimmed = normalizeText(value);
    if (!trimmed) return required ? 'Phone number is required.' : '';
    if (!PHONE_PATTERN.test(trimmed)) return 'Enter a valid phone number.';
    return '';
}

export function validateDateOfBirth(value: string): string {
    if (!value) return 'Date of birth is required.';
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return 'Enter a valid date of birth.';

    const today = new Date();
    if (parsed > today) return 'Date of birth cannot be in the future.';
    return '';
}

export function validateHeartRate(value: number): string {
    if (!Number.isFinite(value)) return 'Enter a valid heart rate.';
    if (value < 30 || value > 220) return 'Heart rate must be between 30 and 220 bpm.';
    return '';
}

export function validateTemperature(value: number): string {
    if (!Number.isFinite(value)) return 'Enter a valid temperature.';
    if (value < 34 || value > 43) return 'Temperature must be between 34C and 43C.';
    return '';
}

export function splitListInput(value: string): string[] {
    return value
        .split(',')
        .map((item) => normalizeText(item))
        .filter(Boolean);
}

export function formatListInput(value: unknown): string {
    if (Array.isArray(value)) {
        return value
            .map((item) => normalizeText(String(item)))
            .filter(Boolean)
            .join(', ');
    }

    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!trimmed) return '';

        try {
            const parsed = JSON.parse(trimmed);
            if (Array.isArray(parsed)) {
                return parsed
                    .map((item) => normalizeText(String(item)))
                    .filter(Boolean)
                    .join(', ');
            }
        } catch {
            return trimmed;
        }

        return trimmed;
    }

    return '';
}
