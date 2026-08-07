import React, { useState } from 'react';
import { ArrowRight, Lock, Mail } from 'lucide-react';
import { Logo } from '../components/Logo';
import { PORTAL_BRAND, ROLE_DESCRIPTIONS } from '../constants';
import { portalApi } from '../services/portalApi';
import { PortalSessionUser, UserRole } from '../types';

interface AuthViewProps {
  onLogin: (user: PortalSessionUser) => void;
}

export const AuthView: React.FC<AuthViewProps> = ({ onLogin }) => {
  const [role, setRole] = useState<UserRole>('MOHU');
  const [isLoading, setIsLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const toggleRole = () => {
    setRole((current) => (current === 'MOHU' ? 'ADMIN' : 'MOHU'));
    setError('');
    setEmail('');
    setPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');

    try {
      const response = await portalApi.login(email, password, role);
      onLogin(response.user);
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in. Please check your credentials.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-cream flex flex-col items-center justify-center p-4">
      <div className="mb-8 flex flex-col items-center text-center">
        <div className="mb-4 transform hover:scale-105 transition-transform duration-500">
          <Logo className="w-24 h-24" color="dark" />
        </div>
        <h1 className="font-serif text-5xl font-bold tracking-wider text-dark-green">{PORTAL_BRAND.title}</h1>
        <span className="text-xl font-sans tracking-[0.4em] text-gold uppercase mt-2 block">
          {PORTAL_BRAND.subtitle}
        </span>
      </div>

      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden">
        <div className="p-6 pb-0">
          <div
            className="relative bg-gray-100 p-1 rounded-xl flex cursor-pointer select-none h-14 border border-gray-200 shadow-inner"
            onClick={toggleRole}
          >
            <div
              className={`absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-lg bg-white shadow-md transition-all duration-300 ease-out flex items-center justify-center border border-gray-100 ${
                role === 'MOHU' ? 'left-1' : 'left-[calc(50%+4px)]'
              }`}
            >
              <div className={`h-1 w-12 rounded-full absolute bottom-1 transition-colors duration-300 ${role === 'MOHU' ? 'bg-gold' : 'bg-purple-600'}`}></div>
            </div>

            <div className={`flex-1 flex items-center justify-center z-10 transition-colors duration-300 ${role === 'MOHU' ? 'font-bold text-charcoal' : 'text-gray-400 font-medium'}`}>
              MoHU Authority
            </div>
            <div className={`flex-1 flex items-center justify-center z-10 transition-colors duration-300 ${role === 'ADMIN' ? 'font-bold text-charcoal' : 'text-gray-400 font-medium'}`}>
              Administrator
            </div>
          </div>

          <p className="text-center text-xs text-gray-400 mt-3">
            {ROLE_DESCRIPTIONS[role]}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1 ml-1">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold/20 focus:border-gold outline-none transition-all"
                placeholder="name@mohu.gov.sa"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-500 uppercase mb-1 ml-1">Password</label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gold/20 focus:border-gold outline-none transition-all"
                placeholder="Enter your password"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <div className="flex justify-between items-center text-sm pt-2">
            <label className="flex items-center gap-2 cursor-pointer text-gray-500">
              <input type="checkbox" className="rounded border-gray-300 text-gold focus:ring-gold" />
              <span>Remember me</span>
            </label>
            <span className="text-gold font-medium">Use an authorized portal account</span>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className={`w-full py-4 rounded-xl text-white font-bold text-lg shadow-lg flex items-center justify-center gap-2 transition-all transform hover:-translate-y-0.5 ${
              role === 'MOHU' ? 'bg-gold hover:bg-gold-hover' : 'bg-charcoal hover:bg-black'
            }`}
          >
            {isLoading ? (
              <span className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight size={20} />
              </>
            )}
          </button>
        </form>

        <div className="p-4 bg-gray-50 border-t border-gray-100 text-center text-xs text-gray-400">
          {PORTAL_BRAND.footerLabel}
        </div>
      </div>
    </div>
  );
};
