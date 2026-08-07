import React, { useState } from 'react';
import { UserRole } from '../types';
import { User, ShieldCheck, ArrowRight, ChevronLeft, KeyRound, CheckCircle, Mail, Lock, Loader2 } from 'lucide-react';
import * as api from '../services/apiService';
import {
  OTP_PATTERN,
  normalizeText,
  validateDateOfBirth,
  validateEmail,
  validateNationalId,
  validatePassword,
  validatePhone,
  validateRequiredText,
} from '../utils/validation';

interface AuthScreenProps {
  onLogin: (role: UserRole, userData?: any) => void;
}

type FieldErrors = Record<string, string>;

const mapBackendFieldErrors = (fields: Record<string, string> = {}) => ({
  ...(fields.full_name ? { fullName: fields.full_name } : {}),
  ...(fields.national_id ? { nationalId: fields.national_id } : {}),
  ...(fields.phone ? { phoneNumber: fields.phone } : {}),
  ...(fields.date_of_birth ? { dob: fields.date_of_birth } : {}),
  ...(fields.city ? { city: fields.city } : {}),
  ...(fields.email ? { email: fields.email } : {}),
  ...(fields.password ? { password: fields.password } : {}),
  ...(fields.volunteer_type ? { volunteerType: fields.volunteer_type } : {}),
});

const InputError: React.FC<{ error?: string }> = ({ error }) => (
  error ? <p className="text-xs text-red-500 mt-1 ml-1">{error}</p> : null
);

export const AuthScreen: React.FC<AuthScreenProps> = ({ onLogin }) => {
  const [role, setRole] = useState<UserRole>(UserRole.PILGRIM);
  const [isLogin, setIsLogin] = useState(true);
  const [view, setView] = useState<'auth' | 'forgot' | 'otp'>('auth');

  const [nationalId, setNationalId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [dob, setDob] = useState('');
  const [city, setCity] = useState('');
  const [volunteerType, setVolunteerType] = useState('General');
  const [resetId, setResetId] = useState('');
  const [otp, setOtp] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setError(null);
  };

  const validateAuthFields = () => {
    const nextErrors: FieldErrors = {};

    if (isLogin) {
      if (role === UserRole.PILGRIM) {
        const nationalIdError = validateNationalId(nationalId);
        if (nationalIdError) nextErrors.nationalId = nationalIdError;
      } else {
        const emailError = validateEmail(email);
        if (emailError) nextErrors.email = emailError;
      }

      if (!password.trim()) {
        nextErrors.password = 'Password is required.';
      }
      return nextErrors;
    }

    const fullNameError = validateRequiredText(fullName, 'Full name', { min: 2, max: 120 });
    if (fullNameError) nextErrors.fullName = fullNameError;

    const passwordError = validatePassword(password, 8);
    if (passwordError) nextErrors.password = passwordError;

    const phoneError = validatePhone(phoneNumber, true);
    if (phoneError) nextErrors.phoneNumber = phoneError;

    const dobError = validateDateOfBirth(dob);
    if (dobError) nextErrors.dob = dobError;

    const cityError = validateRequiredText(city, 'City', { min: 2, max: 80 });
    if (cityError) nextErrors.city = cityError;

    if (role === UserRole.PILGRIM) {
      const nationalIdError = validateNationalId(nationalId);
      if (nationalIdError) nextErrors.nationalId = nationalIdError;
    } else {
      const emailError = validateEmail(email);
      if (emailError) nextErrors.email = emailError;
    }

    return nextErrors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = validateAuthFields();
    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setError('Please correct the highlighted fields.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      if (isLogin) {
        const credentials: any = { password };
        if (role === UserRole.PILGRIM) {
          credentials.national_id = nationalId.trim();
        } else {
          credentials.email = normalizeText(email).toLowerCase();
        }

        const data = await api.login(credentials);
        onLogin(data.user.role === 'PILGRIM' ? UserRole.PILGRIM : UserRole.VOLUNTEER, data.user);
      } else {
        const payload: any = {
          full_name: normalizeText(fullName),
          password,
          role,
          phone: normalizeText(phoneNumber),
          city: normalizeText(city),
          date_of_birth: dob,
        };

        if (role === UserRole.PILGRIM) {
          payload.national_id = nationalId.trim();
        } else {
          payload.email = normalizeText(email).toLowerCase();
          payload.volunteer_type = volunteerType;
        }

        const data = await api.signup(payload);
        onLogin(data.user.role === 'PILGRIM' ? UserRole.PILGRIM : UserRole.VOLUNTEER, data.user);
      }
    } catch (err: any) {
      if (err?.fields) {
        setFieldErrors((prev) => ({ ...prev, ...mapBackendFieldErrors(err.fields) }));
      }
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: FieldErrors = {};
    const resetIdError = validateNationalId(resetId);
    if (resetIdError) nextErrors.resetId = resetIdError;
    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setError('Please enter a valid National / Iqama ID.');
      return;
    }

    setError(null);
    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      setView('otp');
    }, 1500);
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: FieldErrors = {};
    if (!OTP_PATTERN.test(otp.trim())) {
      nextErrors.otp = 'OTP must be 4 digits.';
    }
    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setError('Please enter the 4-digit OTP code.');
      return;
    }

    setError(null);
    setIsLoading(true);
    setTimeout(() => {
      setIsLoading(false);
      setView('auth');
      setIsLogin(true);
      setOtp('');
      setResetId('');
      setFieldErrors({});
    }, 1500);
  };

  const resetAuthErrors = () => {
    setError(null);
    setFieldErrors({});
  };

  if (view === 'forgot') {
    return (
      <div className="flex flex-col h-full bg-white relative p-8 justify-center">
        <button onClick={() => { setView('auth'); resetAuthErrors(); }} className="absolute top-8 left-8 p-2 -ml-2 rounded-full hover:bg-gray-100 text-gray-600">
          <ChevronLeft size={24} />
        </button>
        <div className="w-full max-w-sm mx-auto">
          <div className="mb-8">
            <div className="w-16 h-16 bg-blue-50 rounded-full flex items-center justify-center mb-4 text-blue-600">
              <KeyRound size={32} />
            </div>
            <h1 className="text-2xl font-bold text-gray-800 mb-2">Forgot Password?</h1>
            <p className="text-gray-500 text-sm">Enter the National / Iqama ID linked to your account.</p>
          </div>

          {error && (
            <div className="w-full bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-4 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSendOtp} className="space-y-6">
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-500 uppercase ml-1">National / Iqama ID</label>
              <input
                type="text"
                placeholder="e.g., 1012345678"
                value={resetId}
                onChange={(e) => { setResetId(e.target.value); clearFieldError('resetId'); }}
                className={`w-full rounded-2xl px-5 py-4 focus:outline-none focus:ring-2 text-gray-800 font-medium transition-all ${fieldErrors.resetId ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-primary/50'
                  }`}
                required
              />
              <InputError error={fieldErrors.resetId} />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-4 rounded-2xl text-white font-bold shadow-lg bg-black active:scale-[0.98] transition-all flex items-center justify-center"
            >
              {isLoading ? 'Sending...' : 'Send OTP'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (view === 'otp') {
    return (
      <div className="flex flex-col h-full bg-white relative p-8 justify-center">
        <button onClick={() => { setView('forgot'); resetAuthErrors(); }} className="absolute top-8 left-8 p-2 -ml-2 rounded-full hover:bg-gray-100 text-gray-600">
          <ChevronLeft size={24} />
        </button>
        <div className="w-full max-w-sm mx-auto">
          <div className="mb-8">
            <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mb-4 text-green-600">
              <CheckCircle size={32} />
            </div>
            <h1 className="text-2xl font-bold text-gray-800 mb-2">OTP Sent</h1>
            <p className="text-gray-500 text-sm">We sent a 4-digit code to the mobile number registered with {resetId}.</p>
          </div>

          {error && (
            <div className="w-full bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-4 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleVerifyOtp} className="space-y-6">
            <div className="space-y-1">
              <label className="text-xs font-bold text-gray-500 uppercase ml-1">Enter OTP</label>
              <input
                type="text"
                placeholder="• • • •"
                value={otp}
                onChange={(e) => { setOtp(e.target.value); clearFieldError('otp'); }}
                className={`w-full rounded-2xl px-5 py-4 focus:outline-none focus:ring-2 text-gray-800 font-medium text-center text-xl tracking-widest transition-all ${fieldErrors.otp ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-primary/50'
                  }`}
                maxLength={4}
                required
              />
              <InputError error={fieldErrors.otp} />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-4 rounded-2xl text-white font-bold shadow-lg bg-black active:scale-[0.98] transition-all flex items-center justify-center"
            >
              {isLoading ? 'Verifying...' : 'Reset Password'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full bg-white relative p-8 justify-center overflow-y-auto">
      <div className="absolute top-0 left-0 w-full h-64 bg-gradient-to-b from-primary/10 to-transparent rounded-b-[3rem] -z-10" />

      <div className="relative z-10 flex flex-col items-center w-full max-w-sm mx-auto">
        <div className="mb-6 text-center">
          <h1 className="text-3xl font-bold text-gray-800 mb-2">Mulabbi</h1>
          <p className="text-gray-500 text-sm">Your companion for a safe journey</p>
        </div>

        {error && (
          <div className="w-full bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl mb-4 text-sm animate-in fade-in slide-in-from-top-2 duration-300">
            {error}
          </div>
        )}

        <div className="w-full bg-gray-100 p-1.5 rounded-full flex relative mb-6 h-14 shadow-inner">
          <div
            className={`absolute top-1.5 bottom-1.5 w-[calc(50%-6px)] rounded-full shadow-md transition-all duration-300 ease-out bg-white
            ${role === UserRole.PILGRIM ? 'left-1.5 translate-x-0' : 'left-1.5 translate-x-full'}
            `}
          />

          <button
            type="button"
            onClick={() => { setRole(UserRole.PILGRIM); resetAuthErrors(); }}
            className={`flex-1 relative z-10 flex items-center justify-center space-x-2 text-sm font-bold transition-colors duration-300 rounded-full
              ${role === UserRole.PILGRIM ? 'text-primary' : 'text-gray-400 hover:text-gray-600'}`}
          >
            <User size={18} />
            <span>Pilgrim</span>
          </button>

          <button
            type="button"
            onClick={() => { setRole(UserRole.VOLUNTEER); resetAuthErrors(); }}
            className={`flex-1 relative z-10 flex items-center justify-center space-x-2 text-sm font-bold transition-colors duration-300 rounded-full
              ${role === UserRole.VOLUNTEER ? 'text-secondary' : 'text-gray-400 hover:text-gray-600'}`}
          >
            <ShieldCheck size={18} />
            <span>Volunteer</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="w-full space-y-3">
          {isLogin ? (
            <>
              {role === UserRole.PILGRIM && (
                <>
                  <div className="space-y-1 animate-in fade-in slide-in-from-bottom-2 duration-300">
                    <label className="text-xs font-bold text-gray-500 uppercase ml-1">National / Iqama ID</label>
                    <div className="relative">
                      <input
                        type="text"
                        value={nationalId}
                        onChange={(e) => { setNationalId(e.target.value); clearFieldError('nationalId'); }}
                        placeholder="e.g., 1012345678"
                        className={`w-full rounded-2xl pl-12 pr-5 py-4 focus:outline-none focus:ring-2 text-gray-800 font-medium transition-all ${fieldErrors.nationalId ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-primary/50'
                          }`}
                        required
                      />
                      <div className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400">
                        <User size={20} />
                      </div>
                    </div>
                    <InputError error={fieldErrors.nationalId} />
                  </div>

                  <div className="space-y-1 animate-in fade-in slide-in-from-bottom-2 duration-300 delay-75">
                    <label className="text-xs font-bold text-gray-500 uppercase ml-1">Password</label>
                    <div className="relative">
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => { setPassword(e.target.value); clearFieldError('password'); }}
                        placeholder="••••••••"
                        className={`w-full rounded-2xl pl-12 pr-5 py-4 focus:outline-none focus:ring-2 text-gray-800 font-medium transition-all ${fieldErrors.password ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-primary/50'
                          }`}
                        required
                      />
                      <div className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400">
                        <Lock size={20} />
                      </div>
                    </div>
                    <InputError error={fieldErrors.password} />
                  </div>
                </>
              )}

              {role === UserRole.VOLUNTEER && (
                <>
                  <div className="space-y-1 animate-in fade-in slide-in-from-top-2 duration-300">
                    <label className="text-xs font-bold text-gray-500 uppercase ml-1">Email Address</label>
                    <div className="relative">
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => { setEmail(e.target.value); clearFieldError('email'); }}
                        placeholder="name@example.com"
                        className={`w-full rounded-2xl pl-12 pr-5 py-4 focus:outline-none focus:ring-2 text-gray-800 font-medium transition-all ${fieldErrors.email ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-secondary/50'
                          }`}
                        required
                      />
                      <div className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400">
                        <Mail size={20} />
                      </div>
                    </div>
                    <InputError error={fieldErrors.email} />
                  </div>

                  <div className="space-y-1 animate-in fade-in slide-in-from-top-2 duration-300 delay-75">
                    <label className="text-xs font-bold text-gray-500 uppercase ml-1">Password</label>
                    <div className="relative">
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => { setPassword(e.target.value); clearFieldError('password'); }}
                        placeholder="••••••••"
                        className={`w-full rounded-2xl pl-12 pr-5 py-4 focus:outline-none focus:ring-2 text-gray-800 font-medium transition-all ${fieldErrors.password ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-secondary/50'
                          }`}
                        required
                      />
                      <div className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400">
                        <Lock size={20} />
                      </div>
                    </div>
                    <InputError error={fieldErrors.password} />
                  </div>
                </>
              )}
            </>
          ) : (
            <div className="space-y-3 animate-in fade-in duration-300">
              <div>
                <label className="text-xs font-bold text-gray-500 uppercase ml-1">Full Name</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => { setFullName(e.target.value); clearFieldError('fullName'); }}
                  className={`w-full rounded-xl px-4 py-3 focus:outline-none focus:ring-2 ${fieldErrors.fullName ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-primary/50'
                    }`}
                  placeholder="First & Last Name"
                  required
                />
                <InputError error={fieldErrors.fullName} />
              </div>

              {role === UserRole.PILGRIM ? (
                <>
                  <div>
                    <label className="text-xs font-bold text-gray-500 uppercase ml-1">National ID</label>
                    <input
                      type="text"
                      value={nationalId}
                      onChange={(e) => { setNationalId(e.target.value); clearFieldError('nationalId'); }}
                      className={`w-full rounded-xl px-4 py-3 focus:outline-none focus:ring-2 ${fieldErrors.nationalId ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-primary/50'
                        }`}
                      placeholder="10-digit ID"
                      required
                    />
                    <InputError error={fieldErrors.nationalId} />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-500 uppercase ml-1">Password</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); clearFieldError('password'); }}
                      className={`w-full rounded-xl px-4 py-3 focus:outline-none focus:ring-2 ${fieldErrors.password ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-primary/50'
                        }`}
                      placeholder="Min. 8 characters"
                      required
                    />
                    <InputError error={fieldErrors.password} />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="text-xs font-bold text-gray-500 uppercase ml-1">Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); clearFieldError('email'); }}
                      className={`w-full rounded-xl px-4 py-3 focus:outline-none focus:ring-2 ${fieldErrors.email ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-secondary/50'
                        }`}
                      placeholder="name@example.com"
                      required
                    />
                    <InputError error={fieldErrors.email} />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-gray-500 uppercase ml-1">Password</label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); clearFieldError('password'); }}
                      className={`w-full rounded-xl px-4 py-3 focus:outline-none focus:ring-2 ${fieldErrors.password ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-secondary/50'
                        }`}
                      placeholder="Min. 8 characters"
                      required
                    />
                    <InputError error={fieldErrors.password} />
                  </div>
                </>
              )}

              <div>
                <label className="text-xs font-bold text-gray-500 uppercase ml-1">Phone Number</label>
                <input
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => { setPhoneNumber(e.target.value); clearFieldError('phoneNumber'); }}
                  className={`w-full rounded-xl px-4 py-3 focus:outline-none focus:ring-2 ${fieldErrors.phoneNumber ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-primary/50'
                    }`}
                  placeholder="+966 5..."
                  required
                />
                <InputError error={fieldErrors.phoneNumber} />
              </div>

              <div className="flex space-x-3">
                <div className="flex-1">
                  <label className="text-xs font-bold text-gray-500 uppercase ml-1">Date of Birth</label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => { setDob(e.target.value); clearFieldError('dob'); }}
                    className={`w-full rounded-xl px-4 py-3 focus:outline-none focus:ring-2 text-gray-600 ${fieldErrors.dob ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-primary/50'
                      }`}
                    required
                  />
                  <InputError error={fieldErrors.dob} />
                </div>
                <div className="flex-1">
                  <label className="text-xs font-bold text-gray-500 uppercase ml-1">City</label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => { setCity(e.target.value); clearFieldError('city'); }}
                    className={`w-full rounded-xl px-4 py-3 focus:outline-none focus:ring-2 ${fieldErrors.city ? 'bg-red-50 border border-red-200 focus:ring-red-200' : 'bg-gray-50 border border-gray-200 focus:ring-primary/50'
                      }`}
                    placeholder="e.g. Riyadh"
                    required
                  />
                  <InputError error={fieldErrors.city} />
                </div>
              </div>

              {role === UserRole.VOLUNTEER && (
                <div>
                  <label className="text-xs font-bold text-gray-500 uppercase ml-1">Volunteer Type</label>
                  <select
                    value={volunteerType}
                    onChange={(e) => { setVolunteerType(e.target.value); clearFieldError('volunteerType'); }}
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-secondary/50 text-gray-700 cursor-pointer appearance-none"
                  >
                    <option value="General">General Assistance</option>
                    <option value="Medical">Medical Staff</option>
                    <option value="Translation">Translator</option>
                    <option value="Guide">Crowd Control Guide</option>
                  </select>
                </div>
              )}
            </div>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className={`w-full py-4 rounded-2xl text-white font-bold shadow-lg transform active:scale-[0.98] transition-all flex items-center justify-center space-x-2
                ${role === UserRole.PILGRIM ? 'bg-primary shadow-primary/30' : 'bg-secondary shadow-secondary/30'}
                ${isLoading ? 'opacity-70 cursor-not-allowed' : ''}`}
            >
              {isLoading ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  <span>{isLogin ? 'Signing In...' : 'Creating Account...'}</span>
                </>
              ) : (
                <>
                  <span>{isLogin ? 'Sign In' : 'Create Account'}</span>
                  <ArrowRight size={20} />
                </>
              )}
            </button>
          </div>
        </form>

        <div className="mt-8 text-center pb-8">
          <button
            onClick={() => {
              setIsLogin(!isLogin);
              resetAuthErrors();
            }}
            className="text-sm text-gray-500 hover:text-gray-800 transition-colors"
          >
            {isLogin ? "Don't have an account? " : "Already have an account? "}
            <span className={`font-bold ${role === UserRole.PILGRIM ? 'text-primary' : 'text-secondary'}`}>
              {isLogin ? 'Sign Up' : 'Log In'}
            </span>
          </button>

          {isLogin && (
            <div className="mt-2">
              <button
                onClick={() => { setView('forgot'); resetAuthErrors(); }}
                className="text-xs font-bold text-gray-400 hover:text-gray-600 transition-colors"
              >
                Forgot Password?
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
