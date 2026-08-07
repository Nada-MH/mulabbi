import React, { useState, useEffect } from 'react';
import { Camera, MapPin, AlertTriangle, ChevronLeft, CheckCircle, Loader2, Locate } from 'lucide-react';
import * as api from '../services/apiService';
import { normalizeText, validateRequiredText } from '../utils/validation';

interface ReportIssueScreenProps {
  onBack: () => void;
  darkMode?: boolean;
}

const ISSUE_TYPES = [
  { id: 'HAZARD', label: 'Crowd Hazard', emoji: '⚠️' },
  { id: 'MEDICAL', label: 'Medical Emergency', emoji: '🏥' },
  { id: 'GENERAL', label: 'General Issue', emoji: '📝' },
  { id: 'NON_URGENT', label: 'Non-Urgent', emoji: '🔧' },
];

export const ReportIssueScreen: React.FC<ReportIssueScreenProps> = ({ onBack, darkMode = false }) => {
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [incidentId, setIncidentId] = useState('');
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [formData, setFormData] = useState({
    type: 'HAZARD',
    title: '',
    description: ''
  });

  // Auto-detect GPS location on mount
  useEffect(() => {
    getLocation();
  }, []);

  const getLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation not supported');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      (err) => {
        console.warn('Geolocation error:', err);
        // Fallback to Makkah coordinates
        setLocation({ lat: 21.4225, lng: 39.8262 });
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};

    if (formData.title && normalizeText(formData.title).length > 80) {
      nextErrors.title = 'Title must be 80 characters or fewer.';
    }

    const descriptionError = validateRequiredText(formData.description, 'Description', { min: 10, max: 400 });
    if (descriptionError) {
      nextErrors.description = descriptionError;
    }

    setFieldErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setError('Please correct the highlighted fields.');
      return;
    }

    if (!location) {
      setError('Location not available. Please enable GPS.');
      return;
    }

    setIsSubmitting(true);
    setError('');

    try {
      const result = await api.createIncident({
        type: formData.type,
        title: normalizeText(formData.title) || undefined,
        description: normalizeText(formData.description) || undefined,
        latitude: location.lat,
        longitude: location.lng,
      });

      setIncidentId(result.incident?.id || '');
      setIsSubmitted(true);
    } catch (err: any) {
      setError(err.message || 'Failed to submit report. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSubmitted) {
    return (
      <div className={`flex-1 flex flex-col items-center justify-center p-8 ${darkMode ? 'bg-[#3d3d3c]' : 'bg-white'}`}>
        <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mb-6 animate-bounce">
          <CheckCircle size={40} className="text-green-600" />
        </div>
        <h2 className={`text-2xl font-bold text-center ${darkMode ? 'text-white' : 'text-gray-800'}`}>Report Submitted!</h2>
        <p className="text-gray-500 text-center mt-2">A volunteer will be dispatched to assess the situation.</p>
        {incidentId && (
          <p className="text-xs text-gray-400 mt-4 font-mono">Incident ID: {incidentId.slice(0, 8)}</p>
        )}
        <button
          onClick={onBack}
          className="mt-8 px-8 py-3 bg-primary text-white rounded-2xl font-bold active:scale-95 transition-transform"
        >
          Done
        </button>
      </div>
    );
  }

  return (
    <div className={`flex-1 flex flex-col h-full overflow-y-auto ${darkMode ? 'bg-[#3d3d3c]' : 'bg-gray-50'}`}>
      {/* Header */}
      <div className={`p-4 flex items-center shadow-sm ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
        <button onClick={onBack} className="p-2 rounded-full hover:bg-gray-100/10">
          <ChevronLeft size={24} className={darkMode ? 'text-white' : 'text-gray-600'} />
        </button>
        <h1 className={`text-lg font-bold ml-2 ${darkMode ? 'text-white' : 'text-gray-800'}`}>Report an Incident</h1>
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-6">
        {/* Issue Type */}
        <div className="space-y-2">
          <label className={`text-xs font-bold uppercase tracking-wider ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
            Incident Type
          </label>
          <div className="grid grid-cols-2 gap-3">
            {ISSUE_TYPES.map(t => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFormData({ ...formData, type: t.id })}
                className={`p-3 rounded-xl text-sm font-bold border transition-all ${formData.type === t.id
                    ? 'bg-primary text-white border-primary shadow-md scale-[1.02]'
                    : darkMode
                      ? 'bg-[#4a4a49] text-gray-300 border-gray-600'
                      : 'bg-white text-gray-500 border-gray-200'
                  }`}
              >
                <span className="text-lg mr-1">{t.emoji}</span> {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Title */}
        <div className="space-y-2">
          <label className={`text-xs font-bold uppercase tracking-wider ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
            Title (optional)
          </label>
          <input
            type="text"
            placeholder="e.g., Overcrowding near Gate 21"
            className={`w-full px-4 py-3 rounded-xl border outline-none font-medium ${darkMode ? 'bg-[#4a4a49] border-gray-600 text-white' : 'bg-white border-gray-200 text-gray-800'
              }`}
            value={formData.title}
            onChange={(e) => {
              setFormData({ ...formData, title: e.target.value });
              setFieldErrors((prev) => {
                if (!prev.title) return prev;
                const next = { ...prev };
                delete next.title;
                return next;
              });
              setError('');
            }}
          />
          {fieldErrors.title && <p className="text-xs text-red-500">{fieldErrors.title}</p>}
        </div>

        {/* Location */}
        <div className="space-y-2">
          <label className={`text-xs font-bold uppercase tracking-wider ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
            Location (GPS)
          </label>
          <div className={`flex items-center px-4 py-3 rounded-xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-200'
            }`}>
            {locating ? (
              <Loader2 size={18} className="text-primary animate-spin mr-2" />
            ) : (
              <MapPin size={18} className="text-primary mr-2" />
            )}
            <span className={`flex-1 text-sm font-medium ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>
              {location
                ? `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}`
                : locating ? 'Detecting...' : 'Location unavailable'}
            </span>
            <button type="button" onClick={getLocation} className="p-1 rounded-full hover:bg-primary/10">
              <Locate size={16} className="text-primary" />
            </button>
          </div>
        </div>

        {/* Description */}
        <div className="space-y-2">
          <label className={`text-xs font-bold uppercase tracking-wider ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
            Description
          </label>
          <textarea
            rows={3}
            className={`w-full p-4 rounded-xl border outline-none font-medium resize-none ${fieldErrors.description ? 'border-red-300 bg-red-50 text-red-700' : darkMode ? 'bg-[#4a4a49] border-gray-600 text-white' : 'bg-white border-gray-200 text-gray-800'
              }`}
            placeholder="Describe what you see..."
            value={formData.description}
            onChange={(e) => {
              setFormData({ ...formData, description: e.target.value });
              setFieldErrors((prev) => {
                if (!prev.description) return prev;
                const next = { ...prev };
                delete next.description;
                return next;
              });
              setError('');
            }}
          />
          {fieldErrors.description && <p className="text-xs text-red-500">{fieldErrors.description}</p>}
        </div>

        {/* Error */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3">
            <p className="text-red-600 text-sm font-medium">{error}</p>
          </div>
        )}

        {/* Submit */}
        <button
          type="submit"
          disabled={isSubmitting || !location}
          className={`w-full py-4 rounded-2xl font-bold flex items-center justify-center space-x-2 shadow-lg active:scale-95 transition-transform ${isSubmitting ? 'bg-gray-400 cursor-not-allowed' : 'bg-red-500 text-white shadow-red-200'
            }`}
        >
          {isSubmitting ? (
            <Loader2 size={20} className="animate-spin" />
          ) : (
            <AlertTriangle size={20} />
          )}
          <span>{isSubmitting ? 'Submitting...' : 'Submit Report'}</span>
        </button>
      </form>
    </div>
  );
};
