import React, { useEffect, useState } from 'react';
import { Activity, Calendar, Edit2, FileText, Loader2, LogOut, Mail, MapPin, MessageCircle, Moon, Phone, Save, Sun, User, X } from 'lucide-react';
import { ShiftType, UserRole } from '../types';
import * as api from '../services/apiService';
import {
  formatListInput,
  normalizeText,
  splitListInput,
  validateDateOfBirth,
  validatePhone,
  validateRequiredText,
} from '../utils/validation';

interface ProfileScreenProps {
  user: any;
  onOpenChat?: () => void;
  onLogout?: () => void;
  onProfileUpdated?: (user: any) => void;
}

type ProfileFormState = {
  id: string;
  role: UserRole;
  full_name: string;
  phone: string;
  city: string;
  date_of_birth: string;
  email: string;
  national_id: string;
  blood_type: string;
  allergiesText: string;
  languagesText: string;
  chronicConditionsText: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  volunteer_type: string;
  preferred_shift: ShiftType;
};

type FieldErrors = Record<string, string>;

const BLOOD_TYPES = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

const buildProfileForm = (user: any): ProfileFormState => ({
  id: user?.id || '',
  role: user?.role === UserRole.VOLUNTEER ? UserRole.VOLUNTEER : UserRole.PILGRIM,
  full_name: user?.full_name || user?.name || '',
  phone: user?.phone || '',
  city: user?.city || '',
  date_of_birth: user?.date_of_birth || '',
  email: user?.email || '',
  national_id: user?.national_id || '',
  blood_type: user?.blood_type || user?.bloodType || '',
  allergiesText: formatListInput(user?.allergies),
  languagesText: formatListInput(user?.languages),
  chronicConditionsText: formatListInput(user?.chronic_conditions),
  emergency_contact_name: user?.emergency_contact_name || '',
  emergency_contact_phone: user?.emergency_contact_phone || '',
  volunteer_type: user?.volunteer_type || 'General',
  preferred_shift: user?.preferred_shift === ShiftType.NIGHT || user?.preferredShift === ShiftType.NIGHT ? ShiftType.NIGHT : ShiftType.DAY,
});

const displayValue = (value?: string) => {
  const trimmed = normalizeText(value || '');
  return trimmed || 'Not added yet';
};

const ProfileField: React.FC<{
  label: string;
  value: string;
  isEditing: boolean;
  onChange?: (value: string) => void;
  error?: string;
  type?: string;
  placeholder?: string;
  readOnly?: boolean;
}> = ({ label, value, isEditing, onChange, error, type = 'text', placeholder, readOnly = false }) => (
  <label className="block">
    <span className="text-gray-600 font-medium text-xs block mb-1">{label}</span>
    {isEditing && !readOnly ? (
      <>
        <input
          type={type}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          placeholder={placeholder}
          className={`w-full rounded-xl border px-4 py-3 text-sm font-medium outline-none transition-all ${error ? 'border-red-300 bg-red-50 text-red-700' : 'border-gray-200 bg-gray-50 text-gray-800 focus:ring-2 focus:ring-primary/30'
            }`}
        />
        {error && <span className="text-xs text-red-500 mt-1 block">{error}</span>}
      </>
    ) : (
      <span className="text-gray-800 font-bold block">{displayValue(value)}</span>
    )}
  </label>
);

export const ProfileScreen: React.FC<ProfileScreenProps> = ({ user, onOpenChat, onLogout, onProfileUpdated }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [profile, setProfile] = useState<ProfileFormState>(() => buildProfileForm(user));

  useEffect(() => {
    setProfile(buildProfileForm(user));
    setFieldErrors({});
    setError('');
  }, [user]);

  const handleFieldChange = (field: keyof ProfileFormState, value: string | ShiftType) => {
    setProfile((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setError('');
  };

  const validateProfile = () => {
    const nextErrors: FieldErrors = {};

    const fullNameError = validateRequiredText(profile.full_name, 'Full name', { min: 2, max: 120 });
    if (fullNameError) nextErrors.full_name = fullNameError;

    const phoneError = validatePhone(profile.phone, false);
    if (phoneError) nextErrors.phone = phoneError;

    if (profile.city && normalizeText(profile.city).length > 80) {
      nextErrors.city = 'City must be 80 characters or fewer.';
    }

    if (profile.date_of_birth) {
      const dobError = validateDateOfBirth(profile.date_of_birth);
      if (dobError) nextErrors.date_of_birth = dobError;
    }

    if (profile.role === UserRole.PILGRIM) {
      if (profile.emergency_contact_phone) {
        const emergencyPhoneError = validatePhone(profile.emergency_contact_phone, false);
        if (emergencyPhoneError) nextErrors.emergency_contact_phone = emergencyPhoneError;
      }

      if (profile.emergency_contact_name && normalizeText(profile.emergency_contact_name).length > 120) {
        nextErrors.emergency_contact_name = 'Emergency contact name must be 120 characters or fewer.';
      }
    }

    if (profile.role === UserRole.VOLUNTEER && !profile.volunteer_type) {
      nextErrors.volunteer_type = 'Volunteer type is required.';
    }

    return nextErrors;
  };

  const handleSave = async () => {
    const nextErrors = validateProfile();
    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setError('Please correct the highlighted fields before saving.');
      return;
    }

    setIsSaving(true);
    setError('');

    try {
      const payload: any = {
        full_name: normalizeText(profile.full_name),
        phone: normalizeText(profile.phone),
        city: normalizeText(profile.city),
        date_of_birth: profile.date_of_birth || '',
      };

      if (profile.role === UserRole.PILGRIM) {
        payload.blood_type = profile.blood_type;
        payload.allergies = splitListInput(profile.allergiesText);
        payload.languages = splitListInput(profile.languagesText);
        payload.chronic_conditions = splitListInput(profile.chronicConditionsText);
        payload.emergency_contact_name = normalizeText(profile.emergency_contact_name);
        payload.emergency_contact_phone = normalizeText(profile.emergency_contact_phone);
      } else {
        payload.volunteer_type = profile.volunteer_type;
        payload.preferred_shift = profile.preferred_shift;
      }

      const response = await api.updateProfile(payload);
      const updatedUser = response?.user || user;
      setProfile(buildProfileForm(updatedUser));
      setIsEditing(false);
      setFieldErrors({});
      onProfileUpdated?.(updatedUser);
    } catch (err: any) {
      if (err?.fields) {
        setFieldErrors(err.fields);
      }
      setError(err?.message || 'Unable to save your profile right now.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    setProfile(buildProfileForm(user));
    setFieldErrors({});
    setError('');
    setIsEditing(false);
  };

  const roleLabel = profile.role === UserRole.PILGRIM ? 'Pilgrim' : 'Volunteer';
  const identityLabel = profile.role === UserRole.PILGRIM ? 'Pilgrim ID' : 'Volunteer ID';
  const identityValue = profile.national_id || profile.email || (profile.id ? profile.id.substring(0, 8) : 'Account');

  return (
    <div className="flex-1 flex flex-col bg-bgLight overflow-y-auto pb-20 pt-16 px-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">My Profile</h1>
        {!isEditing ? (
          <button onClick={() => setIsEditing(true)} className="p-2 bg-white rounded-full text-primary shadow-sm border border-gray-100">
            <Edit2 size={20} />
          </button>
        ) : (
          <div className="flex space-x-2">
            <button onClick={handleCancel} className="p-2 bg-gray-100 rounded-full text-gray-500">
              <X size={20} />
            </button>
            <button onClick={handleSave} disabled={isSaving} className={`p-2 rounded-full text-white shadow-md ${isSaving ? 'bg-gray-300' : 'bg-primary'}`}>
              {isSaving ? <Loader2 size={20} className="animate-spin" /> : <Save size={20} />}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-4 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-600">
          {error}
        </div>
      )}

      <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 flex items-center space-x-4 mb-6">
        <div className={`w-16 h-16 rounded-full flex items-center justify-center ${profile.role === UserRole.PILGRIM ? 'bg-primary/10 text-primary' : 'bg-secondary/10 text-secondary'}`}>
          <User size={32} />
        </div>
        <div className="flex-1">
          {isEditing ? (
            <>
              <input
                type="text"
                value={profile.full_name}
                onChange={(e) => handleFieldChange('full_name', e.target.value)}
                className={`w-full border-b-2 outline-none text-xl font-bold bg-transparent mb-1 ${fieldErrors.full_name ? 'border-red-300 text-red-700' : 'border-primary text-gray-800'
                  }`}
              />
              {fieldErrors.full_name && <span className="text-xs text-red-500">{fieldErrors.full_name}</span>}
            </>
          ) : (
            <h2 className="text-xl font-bold text-gray-800">{displayValue(profile.full_name)}</h2>
          )}
          <p className="text-sm text-gray-500 font-medium">{roleLabel} Account</p>
          <p className="text-xs text-gray-500 mt-1">{identityLabel}: <span className="text-gray-800">{identityValue}</span></p>
        </div>
      </div>

      {onOpenChat && (
        <button
          onClick={onOpenChat}
          className="w-full mb-6 bg-secondary text-white p-4 rounded-2xl shadow-lg shadow-green-200 active:scale-[0.98] transition-transform flex items-center justify-between group"
        >
          <div className="flex items-center space-x-3">
            <div className="bg-white/20 p-2 rounded-full">
              <MessageCircle size={24} />
            </div>
            <div className="text-left">
              <h3 className="font-bold">Real-Time Assistance</h3>
              <p className="text-xs text-white/80">Chat with support staff now</p>
            </div>
          </div>
          <div className="bg-white text-secondary text-xs font-bold px-3 py-1 rounded-full group-hover:bg-green-100">Live</div>
        </button>
      )}

      {profile.role === UserRole.VOLUNTEER && (
        <div className="mb-6">
          <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3 ml-1">Shift Preference</h3>
          <div className="bg-white rounded-2xl p-2 shadow-sm border border-gray-100 flex">
            <button
              onClick={() => isEditing && handleFieldChange('preferred_shift', ShiftType.DAY)}
              className={`flex-1 flex items-center justify-center space-x-2 py-3 rounded-xl transition-all duration-300 ${profile.preferred_shift === ShiftType.DAY ? 'bg-orange-100 text-orange-600 shadow-inner' : 'text-gray-400'
                } ${isEditing ? '' : 'cursor-default'}`}
            >
              <Sun size={20} />
              <span className="font-bold text-sm">Day Shift</span>
            </button>
            <button
              onClick={() => isEditing && handleFieldChange('preferred_shift', ShiftType.NIGHT)}
              className={`flex-1 flex items-center justify-center space-x-2 py-3 rounded-xl transition-all duration-300 ${profile.preferred_shift === ShiftType.NIGHT ? 'bg-blue-900 text-white shadow-md' : 'text-gray-400'
                } ${isEditing ? '' : 'cursor-default'}`}
            >
              <Moon size={20} />
              <span className="font-bold text-sm">Night Shift</span>
            </button>
          </div>
          <p className="text-[10px] text-gray-400 mt-2 px-1">
            Day: 06:00 - 18:00 | Night: 18:00 - 06:00. Save changes to update dispatch preference.
          </p>
        </div>
      )}

      <div className="mb-6">
        <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3 ml-1">Contact Details</h3>
        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-4">
          <div className="flex items-start space-x-3">
            <div className="bg-green-50 p-2 rounded-lg text-green-600"><Phone size={18} /></div>
            <div className="flex-1">
              <ProfileField
                label="Phone Number"
                value={profile.phone}
                isEditing={isEditing}
                onChange={(value) => handleFieldChange('phone', value)}
                error={fieldErrors.phone}
                type="tel"
                placeholder="+966 5..."
              />
            </div>
          </div>

          <div className="flex items-start space-x-3">
            <div className="bg-blue-50 p-2 rounded-lg text-blue-600"><MapPin size={18} /></div>
            <div className="flex-1">
              <ProfileField
                label="City"
                value={profile.city}
                isEditing={isEditing}
                onChange={(value) => handleFieldChange('city', value)}
                error={fieldErrors.city}
                placeholder="Your city"
              />
            </div>
          </div>

          <div className="flex items-start space-x-3">
            <div className="bg-orange-50 p-2 rounded-lg text-orange-500"><Calendar size={18} /></div>
            <div className="flex-1">
              <ProfileField
                label="Date of Birth"
                value={profile.date_of_birth}
                isEditing={isEditing}
                onChange={(value) => handleFieldChange('date_of_birth', value)}
                error={fieldErrors.date_of_birth}
                type="date"
              />
            </div>
          </div>

          {profile.role === UserRole.VOLUNTEER && (
            <div className="flex items-start space-x-3">
              <div className="bg-cyan-50 p-2 rounded-lg text-cyan-600"><Mail size={18} /></div>
              <div className="flex-1">
                <ProfileField
                  label="Email Address"
                  value={profile.email}
                  isEditing={false}
                  readOnly
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {profile.role === UserRole.PILGRIM ? (
        <>
          <div className="mb-6">
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3 ml-1">Medical Information</h3>
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-4">
              <label className="block">
                <span className="text-gray-600 font-medium text-xs block mb-1">Blood Type</span>
                {isEditing ? (
                  <select
                    value={profile.blood_type}
                    onChange={(e) => handleFieldChange('blood_type', e.target.value)}
                    className={`w-full rounded-xl border px-4 py-3 text-sm font-medium outline-none ${fieldErrors.blood_type ? 'border-red-300 bg-red-50 text-red-700' : 'border-gray-200 bg-gray-50 text-gray-800'
                      }`}
                  >
                    {BLOOD_TYPES.map((type) => (
                      <option key={type || 'unset'} value={type}>
                        {type || 'Select blood type'}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-gray-800 font-bold block">{displayValue(profile.blood_type)}</span>
                )}
                {fieldErrors.blood_type && <span className="text-xs text-red-500 mt-1 block">{fieldErrors.blood_type}</span>}
              </label>

              <ProfileField
                label="Allergies"
                value={profile.allergiesText}
                isEditing={isEditing}
                onChange={(value) => handleFieldChange('allergiesText', value)}
                placeholder="e.g. Penicillin, peanuts"
              />

              <ProfileField
                label="Languages"
                value={profile.languagesText}
                isEditing={isEditing}
                onChange={(value) => handleFieldChange('languagesText', value)}
                placeholder="e.g. Arabic, English"
              />

              <ProfileField
                label="Chronic Conditions"
                value={profile.chronicConditionsText}
                isEditing={isEditing}
                onChange={(value) => handleFieldChange('chronicConditionsText', value)}
                placeholder="e.g. Diabetes, hypertension"
              />
            </div>
          </div>

          <div className="mb-6">
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3 ml-1">Emergency Contact</h3>
            <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-4">
              <ProfileField
                label="Contact Name"
                value={profile.emergency_contact_name}
                isEditing={isEditing}
                onChange={(value) => handleFieldChange('emergency_contact_name', value)}
                error={fieldErrors.emergency_contact_name}
                placeholder="Emergency contact name"
              />

              <ProfileField
                label="Contact Phone"
                value={profile.emergency_contact_phone}
                isEditing={isEditing}
                onChange={(value) => handleFieldChange('emergency_contact_phone', value)}
                error={fieldErrors.emergency_contact_phone}
                type="tel"
                placeholder="+966 5..."
              />
            </div>
          </div>
        </>
      ) : (
        <div className="mb-6">
          <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3 ml-1">Service Details</h3>
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100 space-y-4">
            <label className="block">
              <span className="text-gray-600 font-medium text-xs block mb-1">Volunteer Type</span>
              {isEditing ? (
                <select
                  value={profile.volunteer_type}
                  onChange={(e) => handleFieldChange('volunteer_type', e.target.value)}
                  className={`w-full rounded-xl border px-4 py-3 text-sm font-medium outline-none ${fieldErrors.volunteer_type ? 'border-red-300 bg-red-50 text-red-700' : 'border-gray-200 bg-gray-50 text-gray-800'
                    }`}
                >
                  <option value="General">General Assistance</option>
                  <option value="Medical">Medical Staff</option>
                  <option value="Translation">Translator</option>
                  <option value="Guide">Crowd Control Guide</option>
                </select>
              ) : (
                <span className="text-gray-800 font-bold block">{displayValue(profile.volunteer_type)}</span>
              )}
              {fieldErrors.volunteer_type && <span className="text-xs text-red-500 mt-1 block">{fieldErrors.volunteer_type}</span>}
            </label>

            <div className="flex items-start space-x-3">
              <div className="bg-blue-50 p-2 rounded-lg text-blue-600"><Activity size={18} /></div>
              <div>
                <span className="text-gray-600 font-medium text-xs block">Assigned Shift</span>
                <span className="text-gray-800 font-bold">{profile.preferred_shift === ShiftType.NIGHT ? 'Night Shift' : 'Day Shift'}</span>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <div className="bg-orange-50 p-2 rounded-lg text-orange-500"><FileText size={18} /></div>
              <div>
                <span className="text-gray-600 font-medium text-xs block">Dispatch Use</span>
                <span className="text-gray-800 font-bold">Your saved profile is used for duty status, shift preference, and task assignment.</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {onLogout && (
        <button
          onClick={onLogout}
          className="w-full mb-8 py-4 rounded-2xl font-bold flex items-center justify-center space-x-2 bg-red-50 text-red-600 active:bg-red-100 transition-colors border border-red-100 shadow-sm"
        >
          <LogOut size={20} />
          <span>Log Out</span>
        </button>
      )}
    </div>
  );
};

export default ProfileScreen;
