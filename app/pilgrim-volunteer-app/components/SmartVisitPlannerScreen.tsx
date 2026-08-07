import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, BarChart2, Bus, Calendar, Check, ChevronLeft, Clock, CloudSun, Filter, Footprints, Hotel, Info, MapPin, RefreshCw, Route, ShieldAlert, Sparkles, Sun, Target } from 'lucide-react';
import * as api from '../services/apiService';
import { normalizeText, validateRequiredText } from '../utils/validation';

interface SmartVisitPlannerScreenProps {
    onBack: () => void;
    onSavePlan: (plan: any[]) => void;
    darkMode?: boolean;
}

type JourneyType = 'UMRAH' | 'CONTINUE_UMRAH' | 'RAMI_DAY' | 'ZIYARAT_DAY' | 'PRAYER_RECOVERY';
type CurrentLocation = 'hotel' | 'haram' | 'mataf' | 'masaa' | 'mina' | 'jamarat' | 'ziyarat_site' | 'on_route';
type PlanningStyle = 'fast' | 'balanced' | 'gentle';
type DisruptionType = '' | 'crowd' | 'heat' | 'incident';

const JOURNEYS: Array<{ id: JourneyType; title: string; subtitle: string; stage: string }> = [
    { id: 'UMRAH', title: 'Start Umrah', subtitle: 'Guide the full journey from the beginning.', stage: 'before_ihram' },
    { id: 'CONTINUE_UMRAH', title: 'Continue Umrah', subtitle: 'Resume from the stage you already reached.', stage: 'in_ihram' },
    { id: 'RAMI_DAY', title: 'Rami Day', subtitle: 'Plan Mina transfer, ritual timing, and return.', stage: 'hotel' },
    { id: 'ZIYARAT_DAY', title: 'Ziyarat Day', subtitle: 'Build a visit day with travel windows.', stage: 'hotel' },
    { id: 'PRAYER_RECOVERY', title: 'Prayer and Recovery', subtitle: 'Find the next prayer-centered window.', stage: 'before_prayer' },
];

const STAGES: Record<JourneyType, Array<{ id: string; label: string }>> = {
    UMRAH: [{ id: 'before_ihram', label: 'Not in Ihram yet' }, { id: 'in_ihram', label: 'Already in Ihram' }, { id: 'at_haram', label: 'Already at Al-Haram' }, { id: 'tawaf_done', label: 'Tawaf already done' }, { id: 'sai_done', label: 'Sa\'i already done' }],
    CONTINUE_UMRAH: [{ id: 'in_ihram', label: 'Already in Ihram' }, { id: 'at_haram', label: 'Already at Al-Haram' }, { id: 'tawaf_done', label: 'Tawaf already done' }, { id: 'sai_done', label: 'Sa\'i already done' }],
    RAMI_DAY: [{ id: 'hotel', label: 'Still at the hotel' }, { id: 'on_route', label: 'Already on the way' }, { id: 'at_mina', label: 'Already at Mina / Jamarat' }, { id: 'rami_done', label: 'Rami already done' }],
    ZIYARAT_DAY: [{ id: 'hotel', label: 'Still at the hotel' }, { id: 'on_route', label: 'Already on the way' }, { id: 'at_site', label: 'Already at the site' }, { id: 'ziyarat_done', label: 'Visit already done' }],
    PRAYER_RECOVERY: [{ id: 'before_prayer', label: 'Need the next prayer plan' }, { id: 'after_prayer', label: 'Prayer already done' }, { id: 'recovery_done', label: 'Recovery already done' }],
};

const LOCATIONS: Record<JourneyType, Array<{ id: CurrentLocation; label: string }>> = {
    UMRAH: [{ id: 'hotel', label: 'Hotel / camp' }, { id: 'on_route', label: 'On the way' }, { id: 'haram', label: 'Al-Haram outer area' }, { id: 'mataf', label: 'Mataf' }, { id: 'masaa', label: 'Masaa' }],
    CONTINUE_UMRAH: [{ id: 'hotel', label: 'Hotel / camp' }, { id: 'on_route', label: 'On the way' }, { id: 'haram', label: 'Al-Haram outer area' }, { id: 'mataf', label: 'Mataf' }, { id: 'masaa', label: 'Masaa' }],
    RAMI_DAY: [{ id: 'hotel', label: 'Hotel / camp' }, { id: 'on_route', label: 'On the way' }, { id: 'mina', label: 'Mina' }, { id: 'jamarat', label: 'Jamarat' }],
    ZIYARAT_DAY: [{ id: 'hotel', label: 'Hotel / camp' }, { id: 'on_route', label: 'On the way' }, { id: 'ziyarat_site', label: 'At the site' }],
    PRAYER_RECOVERY: [{ id: 'hotel', label: 'Hotel / camp' }, { id: 'haram', label: 'Prayer area / Haram' }],
};

const STYLES: Array<{ id: PlanningStyle; title: string; subtitle: string }> = [
    { id: 'fast', title: 'Fast', subtitle: 'Finish sooner' },
    { id: 'balanced', title: 'Balanced', subtitle: 'Mix speed and comfort' },
    { id: 'gentle', title: 'Gentle', subtitle: 'More recovery, less walking' },
];

const PREFS = [
    { id: 'heat', label: 'Avoid Heat', icon: Sun },
    { id: 'crowd', label: 'Least Crowded', icon: BarChart2 },
    { id: 'walking', label: 'Minimal Walking', icon: Footprints },
];

const DISRUPTIONS: Array<{ id: Exclude<DisruptionType, ''>; label: string }> = [
    { id: 'crowd', label: 'Crowd Surge' },
    { id: 'heat', label: 'Heat Alert' },
    { id: 'incident', label: 'Nearby Incident' },
];
const TRIP_DAY_OPTIONS = [1, 2, 3, 4, 5, 6, 7];

function todayDateInputValue() {
    const today = new Date();
    const month = `${today.getMonth() + 1}`.padStart(2, '0');
    const day = `${today.getDate()}`.padStart(2, '0');
    return `${today.getFullYear()}-${month}-${day}`;
}

const statusStyles = (status: string, darkMode: boolean) => {
    if (status === 'completed') return darkMode ? 'bg-green-900/30 text-green-300' : 'bg-green-50 text-green-700';
    if (status === 'current') return darkMode ? 'bg-primary/20 text-primary' : 'bg-primary/10 text-primary';
    return darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-100 text-gray-600';
};

export const SmartVisitPlannerScreen: React.FC<SmartVisitPlannerScreenProps> = ({ onBack, onSavePlan, darkMode = false }) => {
    const [step, setStep] = useState<1 | 2 | 3>(1);
    const [journeyType, setJourneyType] = useState<JourneyType>('UMRAH');
    const [currentStage, setCurrentStage] = useState('before_ihram');
    const [currentLocation, setCurrentLocation] = useState<CurrentLocation>('hotel');
    const [planningStyle, setPlanningStyle] = useState<PlanningStyle>('balanced');
    const [selectedPrefs, setSelectedPrefs] = useState<string[]>(['crowd']);
    const [tripDays, setTripDays] = useState(1);
    const [planDate, setPlanDate] = useState(todayDateInputValue);
    const [hotelName, setHotelName] = useState(() => localStorage.getItem('mulabbi_my_hotel_name') || 'My Hotel');
    const [transportMode, setTransportMode] = useState<'shuttle' | 'bus' | 'walking'>('shuttle');
    const [activeDisruption, setActiveDisruption] = useState<DisruptionType>('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [generatedPlan, setGeneratedPlan] = useState<any[]>([]);
    const [plannerWeather, setPlannerWeather] = useState<any | null>(null);
    const [plannerDays, setPlannerDays] = useState<any[]>([]);
    const [prayerSchedule, setPrayerSchedule] = useState<any[]>([]);
    const [transportPlan, setTransportPlan] = useState<any[]>([]);
    const [plannerDisruption, setPlannerDisruption] = useState<string | null>(null);
    const [plannerGuide, setPlannerGuide] = useState<any | null>(null);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    const stageOptions = useMemo(() => STAGES[journeyType], [journeyType]);
    const locationOptions = useMemo(() => LOCATIONS[journeyType], [journeyType]);

    useEffect(() => {
        const journey = JOURNEYS.find((item) => item.id === journeyType);
        setCurrentStage(journey?.stage || STAGES[journeyType][0].id);
        setCurrentLocation(LOCATIONS[journeyType][0].id);
        setActiveDisruption('');
    }, [journeyType]);

    const togglePref = (id: string) => {
        setSelectedPrefs((prev) => prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]);
    };

    const applyPlannerResponse = (response: any) => {
        setPlannerWeather(response.weather || null);
        setGeneratedPlan(response.plan || []);
        setPlannerDays(response.itineraryDays || []);
        setPrayerSchedule(response.prayerSchedule || []);
        setTransportPlan(response.transportPlan || []);
        setPlannerDisruption(response.disruption || null);
        setPlannerGuide(response.guide || null);
        setStep(3);
    };

    const generatePlan = async (disruptionOverride: DisruptionType = activeDisruption) => {
        const nextErrors: Record<string, string> = {};
        const hotelError = validateRequiredText(hotelName, 'Hotel or camp', { min: 2, max: 80 });
        if (hotelError) nextErrors.hotelName = hotelError;
        if (selectedPrefs.length === 0) nextErrors.preferences = 'Choose at least one preference.';

        setFieldErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) {
            setError('Please correct the highlighted fields before generating a plan.');
            return;
        }

        setIsGenerating(true);
        setStep(2);
        setError('');

        try {
            const safeHotelName = normalizeText(hotelName);
            localStorage.setItem('mulabbi_my_hotel_name', safeHotelName);
            const payload = { journeyType, currentStage, currentLocation, planningStyle, preferences: selectedPrefs, days: tripDays, planDate, hotelName: safeHotelName, transportMode, disruption: disruptionOverride };
            const response = disruptionOverride
                ? await api.replanSmartPlan({ ...payload, disruption: disruptionOverride as 'crowd' | 'heat' | 'incident' })
                : await api.generateSmartPlan(payload);
            if (!response?.plan) throw new Error('Failed to generate plan');
            applyPlannerResponse(response);
        } catch (err) {
            console.error(err);
            setError(err instanceof Error ? err.message : 'Could not build a guided journey right now. Please try again.');
            setStep(1);
        } finally {
            setIsGenerating(false);
        }
    };

    const progressPlan = generatedPlan.filter((item) => item.kind !== 'rest');

    return (
        <div className={`flex flex-col h-full animate-in slide-in-from-right duration-300 ${darkMode ? 'bg-[#3d3d3c] text-white' : 'bg-bgLight text-gray-800'}`}>
            <div className={`p-4 pt-12 pr-24 shadow-sm z-10 flex items-center justify-between ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
                <div className="flex items-center">
                    <button onClick={onBack} className={`p-2 -ml-2 rounded-full ${darkMode ? 'hover:bg-gray-600 text-gray-300' : 'hover:bg-gray-100 text-gray-600'}`}>
                        <ChevronLeft size={24} />
                    </button>
                    <div className="ml-2">
                        <h1 className="font-bold text-xl">Smart Planner</h1>
                        <p className={`text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Goal + stage + location = useful next steps.</p>
                    </div>
                </div>
                <div className={`px-3 py-1 rounded-full text-xs font-bold ${darkMode ? 'bg-primary/20 text-primary' : 'bg-primary/10 text-primary'}`}>Step {step} of 3</div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
                {step === 1 && (
                    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4">
                        <div className={`p-4 rounded-2xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-primary/5 border-primary/10'}`}>
                            <div className="flex items-start space-x-3">
                                <Target size={18} className="text-primary mt-0.5" />
                                <div>
                                    <h2 className="font-bold text-sm">This planner now works like a guide</h2>
                                    <p className={`text-xs mt-1 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>Tell it what journey you are on and where you are now. It will recommend the next best steps instead of repeating your own checklist.</p>
                                </div>
                            </div>
                        </div>

                        {error && (
                            <div className="bg-red-50 text-red-600 p-3 rounded-lg flex items-center space-x-2 text-sm">
                                <AlertCircle size={16} />
                                <span>{error}</span>
                            </div>
                        )}

                        <section>
                            <h2 className="text-lg font-bold mb-4 flex items-center"><Sparkles size={18} className="mr-2 text-primary" />What do you need help with?</h2>
                            <div className="grid grid-cols-1 gap-3">
                                {JOURNEYS.map((option) => {
                                    const isSelected = journeyType === option.id;
                                    return (
                                        <button key={option.id} onClick={() => setJourneyType(option.id)} className={`p-4 rounded-2xl border-2 text-left transition-all ${isSelected ? 'border-primary bg-primary/5 shadow-md' : (darkMode ? 'border-gray-600 bg-gray-700/50' : 'border-gray-200 bg-white')}`}>
                                            <div className="flex items-start justify-between gap-3">
                                                <div>
                                                    <div className={`font-bold text-sm ${isSelected ? 'text-primary' : (darkMode ? 'text-gray-100' : 'text-gray-800')}`}>{option.title}</div>
                                                    <div className={`text-xs mt-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{option.subtitle}</div>
                                                </div>
                                                {isSelected && <div className="bg-primary text-white rounded-full p-1"><Check size={12} strokeWidth={3} /></div>}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        <section className="grid grid-cols-1 gap-4">
                            <div>
                                <h2 className="text-lg font-bold mb-3">Where are you in that journey?</h2>
                                <p className={`text-xs mb-3 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>This tells the planner which ritual steps are already completed.</p>
                                <div className="grid grid-cols-1 gap-3">
                                    {stageOptions.map((option) => (
                                        <button key={option.id} onClick={() => setCurrentStage(option.id)} className={`p-4 rounded-2xl border text-left ${currentStage === option.id ? 'border-secondary bg-secondary text-white shadow-md' : (darkMode ? 'border-gray-600 bg-[#4a4a49] text-gray-200' : 'border-gray-200 bg-white text-gray-700')}`}>
                                            <div className="font-bold text-sm">{option.label}</div>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <h2 className="text-lg font-bold mb-3">Where are you right now?</h2>
                                <p className={`text-xs mb-3 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>This sets your current physical location so the planner can choose the next realistic move.</p>
                                <div className="grid grid-cols-2 gap-3">
                                    {locationOptions.map((option) => (
                                        <button key={option.id} onClick={() => setCurrentLocation(option.id)} className={`p-4 rounded-2xl border text-left ${currentLocation === option.id ? 'border-primary bg-primary/5' : (darkMode ? 'border-gray-600 bg-[#4a4a49]' : 'border-gray-200 bg-white')}`}>
                                            <div className={`font-bold text-sm ${currentLocation === option.id ? 'text-primary' : ''}`}>{option.label}</div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </section>

                        <section>
                            <h2 className="text-lg font-bold mb-4 flex items-center"><Filter size={18} className="mr-2 text-secondary" />How should the plan feel?</h2>
                            <div className="grid grid-cols-3 gap-3">
                                {STYLES.map((option) => (
                                    <button key={option.id} onClick={() => setPlanningStyle(option.id)} className={`p-4 rounded-2xl border text-left ${planningStyle === option.id ? 'bg-primary text-white border-primary' : (darkMode ? 'border-gray-600 bg-[#4a4a49] text-gray-200' : 'border-gray-200 bg-white text-gray-700')}`}>
                                        <div className="font-bold text-sm">{option.title}</div>
                                        <div className={`text-[11px] mt-1 ${planningStyle === option.id ? 'text-white/80' : 'text-gray-500'}`}>{option.subtitle}</div>
                                    </button>
                                ))}
                            </div>
                        </section>

                        <section>
                            <h2 className="text-lg font-bold mb-4 flex items-center"><Filter size={18} className="mr-2 text-secondary" />Preferences</h2>
                            <div className="flex flex-wrap gap-3">
                                {PREFS.map((pref) => {
                                    const selected = selectedPrefs.includes(pref.id);
                                    return (
                                        <button key={pref.id} onClick={() => { togglePref(pref.id); setFieldErrors((prev) => { if (!prev.preferences) return prev; const next = { ...prev }; delete next.preferences; return next; }); setError(''); }} className={`px-4 py-2.5 rounded-xl border flex items-center space-x-2 transition-all ${selected ? 'bg-secondary text-white border-secondary shadow-md' : (darkMode ? 'border-gray-600 bg-gray-700 text-gray-300' : 'border-gray-200 bg-white text-gray-600')}`}>
                                            <pref.icon size={16} />
                                            <span className="text-sm font-bold">{pref.label}</span>
                                        </button>
                                    );
                                })}
                            </div>
                            {fieldErrors.preferences && <p className="text-xs text-red-500 mt-2">{fieldErrors.preferences}</p>}
                        </section>

                        <section className="grid grid-cols-1 gap-4">
                            <div className={`p-4 rounded-2xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                                <div className="flex items-center space-x-2 mb-3"><Hotel size={16} className="text-primary" /><h3 className="font-bold text-sm">Base / return point</h3></div>
                                <input value={hotelName} onChange={(e) => { setHotelName(e.target.value); setFieldErrors((prev) => { if (!prev.hotelName) return prev; const next = { ...prev }; delete next.hotelName; return next; }); setError(''); }} placeholder="Your hotel or camp" className={`w-full px-4 py-3 rounded-xl border text-sm font-medium ${fieldErrors.hotelName ? 'border-red-300 bg-red-50 text-red-700' : darkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-gray-50 border-gray-200 text-gray-800'}`} />
                                {fieldErrors.hotelName && <p className="text-xs text-red-500 mt-2">{fieldErrors.hotelName}</p>}
                                <p className="text-[11px] text-gray-500 mt-2">Used as your start point, meeting point, and return destination for each day.</p>
                            </div>

                            <div className="grid grid-cols-1 gap-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className={`p-4 rounded-2xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                                        <div className="flex items-center space-x-2 mb-3"><Calendar size={16} className="text-primary" /><h3 className="font-bold text-sm">Trip Days</h3></div>
                                        <select value={tripDays} onChange={(e) => setTripDays(Number(e.target.value))} className={`w-full px-3 py-3 rounded-xl border text-sm font-medium ${darkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-gray-50 border-gray-200 text-gray-800'}`}>
                                            {TRIP_DAY_OPTIONS.map((dayCount) => (
                                                <option key={dayCount} value={dayCount}>
                                                    {dayCount} {dayCount === 1 ? 'day' : 'days'}
                                                </option>
                                            ))}
                                        </select>
                                        <p className="text-[11px] text-gray-500 mt-2">Choose from 1 to 7 days. The planner can spread the journey across calmer windows instead of only using fixed placeholder timing.</p>
                                    </div>
                                    <div className={`p-4 rounded-2xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                                        <div className="flex items-center space-x-2 mb-3"><Calendar size={16} className="text-primary" /><h3 className="font-bold text-sm">Journey Date</h3></div>
                                        <input
                                            type="date"
                                            value={planDate}
                                            onChange={(e) => setPlanDate(e.target.value || todayDateInputValue())}
                                            className={`w-full px-3 py-3 rounded-xl border text-sm font-medium ${darkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-gray-50 border-gray-200 text-gray-800'}`}
                                        />
                                        <p className="text-[11px] text-gray-500 mt-2">Prayer windows are estimated for Makkah on this date, so Dhuhr, Asr, Maghrib, and Isha are placed against the actual selected day.</p>
                                    </div>
                                </div>
                                <div className={`p-4 rounded-2xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                                    <div className="flex items-center space-x-2 mb-3"><Bus size={16} className="text-primary" /><h3 className="font-bold text-sm">Transport</h3></div>
                                    <div className="grid grid-cols-3 gap-2">
                                        {[{ id: 'shuttle', icon: Route, label: 'Shuttle' }, { id: 'bus', icon: Bus, label: 'Bus' }, { id: 'walking', icon: Footprints, label: 'Walk' }].map((mode) => (
                                            <button key={mode.id} onClick={() => setTransportMode(mode.id as 'shuttle' | 'bus' | 'walking')} className={`px-2 py-3 rounded-xl border text-xs font-bold flex flex-col items-center space-y-1 ${transportMode === mode.id ? 'bg-primary text-white border-primary' : (darkMode ? 'bg-gray-700 text-gray-300 border-gray-600' : 'bg-gray-50 text-gray-600 border-gray-200')}`}>
                                                <mode.icon size={14} />
                                                <span>{mode.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </section>
                    </div>
                )}

                {step === 2 && (
                    <div className="flex flex-col items-center justify-center h-full text-center space-y-6 animate-in fade-in">
                        <div className="relative">
                            <div className="w-24 h-24 border-4 border-gray-200 rounded-full"></div>
                            <div className="w-24 h-24 border-4 border-primary border-t-transparent rounded-full animate-spin absolute top-0 left-0"></div>
                            <div className="absolute inset-0 flex items-center justify-center"><Sparkles size={32} className="text-primary animate-pulse" /></div>
                        </div>
                        <div>
                            <h2 className={`text-xl font-bold mb-2 ${darkMode ? 'text-white' : 'text-gray-800'}`}>Building Your Next Best Steps</h2>
                            <p className={`text-sm ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Using journey stage, prayer windows, crowd conditions, hotel return, and transport...</p>
                        </div>
                    </div>
                )}

                {step === 3 && (
                    <div className="space-y-6 animate-in slide-in-from-bottom-8">
                        <div className={`p-4 rounded-2xl flex items-start space-x-3 ${darkMode ? 'bg-green-900/20 border border-green-800' : 'bg-green-50 border border-green-100'}`}>
                            <Info size={20} className="text-green-600 mt-0.5" />
                            <div>
                                <h3 className={`font-bold text-sm ${darkMode ? 'text-white' : 'text-green-800'}`}>Guided journey ready</h3>
                                <p className={`text-xs mt-1 ${darkMode ? 'text-gray-300' : 'text-green-700'}`}>This plan is based on your stage, location, hotel, transport, and safer timing windows.</p>
                            </div>
                        </div>

                        {plannerGuide && (
                            <div className={`p-5 rounded-3xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
                                <div className="flex items-start justify-between gap-4">
                                    <div>
                                        <div className="text-[11px] uppercase tracking-wider text-gray-500 font-bold">Guide</div>
                                        <h2 className="text-xl font-bold mt-1">{plannerGuide.goalTitle}</h2>
                                        <p className={`text-sm mt-1 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>{plannerGuide.stageLabel}</p>
                                    </div>
                                    <div className={`px-3 py-2 rounded-2xl text-xs font-bold ${darkMode ? 'bg-primary/20 text-primary' : 'bg-primary/10 text-primary'}`}>{plannerGuide.completedCount || 0} done / {plannerGuide.remainingCount || 0} left</div>
                                </div>
                                {plannerGuide.nextAction && (
                                    <div className={`mt-4 p-4 rounded-2xl border ${darkMode ? 'bg-[#3d3d3c] border-gray-700' : 'bg-primary/5 border-primary/10'}`}>
                                        <div className="text-[11px] uppercase tracking-wider font-bold text-primary">Next best action</div>
                                        <div className="font-bold text-lg mt-1">{plannerGuide.nextAction.title}</div>
                                        <div className="flex flex-wrap gap-2 mt-3">
                                            <span className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-white text-gray-700 border border-gray-200'}`}>{plannerGuide.nextAction.time}</span>
                                            <span className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-white text-gray-700 border border-gray-200'}`}>{plannerGuide.nextAction.location}</span>
                                        </div>
                                        <p className={`text-xs mt-3 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>{plannerGuide.nextAction.why}</p>
                                    </div>
                                )}
                                <p className={`text-sm mt-4 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>{plannerGuide.summary}</p>
                                {plannerGuide.completedTitles?.length > 0 && (
                                    <div className="mt-4 flex flex-wrap gap-2">
                                        {plannerGuide.completedTitles.map((title: string) => (
                                            <span key={title} className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-green-900/30 text-green-300' : 'bg-green-50 text-green-700'}`}>{title}</span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        <div className={`p-4 rounded-2xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                            <div className="flex items-center space-x-2 mb-3"><Info size={16} className="text-primary" /><h3 className="font-bold text-sm">What this plan is based on</h3></div>
                            <div className="flex flex-wrap gap-2">
                                <span className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-50 text-gray-700'}`}>{JOURNEYS.find((item) => item.id === journeyType)?.title || journeyType}</span>
                                <span className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-50 text-gray-700'}`}>{stageOptions.find((item) => item.id === currentStage)?.label || currentStage}</span>
                                <span className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-50 text-gray-700'}`}>{locationOptions.find((item) => item.id === currentLocation)?.label || currentLocation}</span>
                                <span className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-50 text-gray-700'}`}>{tripDays} {tripDays === 1 ? 'day' : 'days'}</span>
                                <span className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-50 text-gray-700'}`}>{planDate}</span>
                                <span className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-50 text-gray-700'}`}>{hotelName}</span>
                                <span className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-50 text-gray-700'}`}>{STYLES.find((item) => item.id === planningStyle)?.title || planningStyle}</span>
                                <span className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-50 text-gray-700'}`}>{transportMode}</span>
                                {selectedPrefs.map((prefId) => (
                                    <span key={prefId} className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-primary/20 text-primary' : 'bg-primary/10 text-primary'}`}>
                                        {PREFS.find((item) => item.id === prefId)?.label || prefId}
                                    </span>
                                ))}
                            </div>
                        </div>

                        {plannerDisruption && (
                            <div className={`p-4 rounded-2xl border flex items-center justify-between ${darkMode ? 'bg-orange-900/20 border-orange-700' : 'bg-orange-50 border-orange-100'}`}>
                                <div className="flex items-center space-x-2"><ShieldAlert size={16} className="text-orange-500" /><span className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-orange-800'}`}>{plannerDisruption}</span></div>
                                <span className="text-[11px] text-orange-500 font-bold">Replanned</span>
                            </div>
                        )}

                        {plannerWeather && (
                            <div className={`grid grid-cols-3 gap-3 ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}>
                                <div className={`p-3 rounded-2xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}><div className="text-[10px] uppercase font-bold opacity-60">Temp</div><div className="font-bold text-sm">{plannerWeather.tempC}C</div></div>
                                <div className={`p-3 rounded-2xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}><div className="text-[10px] uppercase font-bold opacity-60">Feels Like</div><div className="font-bold text-sm">{plannerWeather.feelsLikeC}C</div></div>
                                <div className={`p-3 rounded-2xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}><div className="text-[10px] uppercase font-bold opacity-60">Heat Risk</div><div className="font-bold text-sm">{plannerWeather.risk}</div></div>
                            </div>
                        )}

                        {prayerSchedule.length > 0 && (
                            <div className={`p-4 rounded-2xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                                <div className="flex items-center space-x-2 mb-3"><CloudSun size={16} className="text-primary" /><h3 className="font-bold text-sm">Prayer windows shaping the plan</h3></div>
                                <div className="flex flex-wrap gap-2">
                                    {prayerSchedule.map((prayer) => (
                                        <span key={prayer.key} className={`px-3 py-2 rounded-xl text-xs font-bold ${darkMode ? 'bg-gray-700 text-gray-200' : 'bg-gray-50 text-gray-700'}`}>{prayer.label}: {prayer.time}</span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {transportPlan.length > 0 && (
                            <div className={`p-4 rounded-2xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                                <div className="flex items-center space-x-2 mb-3"><Bus size={16} className="text-primary" /><h3 className="font-bold text-sm">Transport and shuttle blocks</h3></div>
                                <div className="space-y-2">
                                    {transportPlan.map((item) => (
                                        <div key={item.id} className={`p-3 rounded-xl ${darkMode ? 'bg-gray-700' : 'bg-gray-50'}`}>
                                            <div className="flex justify-between items-center gap-3"><div><div className="font-bold text-sm">{item.title}</div><div className="text-[11px] text-gray-500 mt-1">{item.location}</div></div><div className="text-xs font-bold text-primary">{item.time}</div></div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="space-y-4">
                            {plannerDays.map((day) => (
                                <div key={day.day} className={`p-4 rounded-2xl border ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                                    <div className="flex items-start justify-between mb-4 gap-4">
                                        <div>
                                            <h3 className="font-bold text-lg">{day.title}</h3>
                                            <p className="text-xs text-gray-500 mt-1">Leave {day.accommodation} at {day.departureTime}, return by {day.returnBy}</p>
                                        </div>
                                        <span className={`px-3 py-1 rounded-full text-[10px] font-bold ${darkMode ? 'bg-primary/20 text-primary' : 'bg-primary/10 text-primary'}`}>{day.items.length} blocks</span>
                                    </div>
                                    <div className="space-y-3">
                                        {day.items.map((item: any) => (
                                            <div key={item.id} className={`p-4 rounded-2xl border ${darkMode ? 'bg-[#3d3d3c] border-gray-700' : 'bg-gray-50 border-gray-100'}`}>
                                                <div className="flex justify-between items-start gap-3 mb-2">
                                                    <div>
                                                        <div className="flex items-center flex-wrap gap-2"><h4 className="font-bold text-base">{item.title}</h4><span className={`px-2 py-1 rounded-lg text-[10px] font-bold ${statusStyles(item.status, darkMode)}`}>{item.status === 'completed' ? 'Done' : item.status === 'current' ? 'Now' : 'Next'}</span></div>
                                                        <div className={`flex items-center text-xs mt-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}><MapPin size={12} className="mr-1" /> {item.location}</div>
                                                    </div>
                                                    <span className="text-xs font-bold bg-primary/10 text-primary px-2 py-1 rounded-md">{item.time}</span>
                                                </div>
                                                <div className="flex flex-wrap gap-2 mb-2">
                                                    {item.duration && <div className={`flex items-center space-x-1 text-[10px] font-bold px-2 py-1 rounded-full ${darkMode ? 'bg-blue-900/30 text-blue-300' : 'bg-blue-50 text-blue-600'}`}><Clock size={10} /><span>{item.duration}</span></div>}
                                                    {item.crowdLevel && <div className={`flex items-center space-x-1 text-[10px] font-bold px-2 py-1 rounded-full ${darkMode ? 'bg-green-900/30 text-green-300' : 'bg-green-50 text-green-600'}`}><BarChart2 size={10} /><span>{item.crowdLevel}</span></div>}
                                                    {item.transportMode && <div className={`flex items-center space-x-1 text-[10px] font-bold px-2 py-1 rounded-full ${darkMode ? 'bg-orange-900/30 text-orange-300' : 'bg-orange-50 text-orange-600'}`}><Bus size={10} /><span>{item.transportMode}</span></div>}
                                                </div>
                                                {item.recommendedWindow && <div className={`text-[11px] ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>Window: <span className="font-bold">{item.recommendedWindow}</span></div>}
                                                {item.meetingPoint && <div className={`text-[11px] mt-1 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>Meeting point: <span className="font-bold">{item.meetingPoint}</span></div>}
                                                <div className={`text-[10px] mt-2 italic px-3 border-l-2 ${darkMode ? 'text-gray-400 border-gray-500' : 'text-gray-500 border-gray-300'}`}>"{item.aiReason}"</div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            <div className={`p-6 pb-24 border-t ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
                {step === 1 && (
                    <button onClick={() => generatePlan()} disabled={isGenerating} className={`w-full py-4 rounded-2xl font-bold flex items-center justify-center space-x-2 shadow-lg transition-transform active:scale-[0.98] ${isGenerating ? 'bg-gray-300 text-gray-500 cursor-not-allowed' : 'bg-primary text-white shadow-primary/30'}`}>
                        <Sparkles size={20} />
                        <span>Show My Next Best Steps</span>
                    </button>
                )}
                {step === 3 && (
                    <div className="space-y-3">
                        <div className="grid grid-cols-3 gap-2">
                            {DISRUPTIONS.map((option) => (
                                <button key={option.id} onClick={() => { setActiveDisruption(option.id); generatePlan(option.id); }} className={`px-3 py-3 rounded-xl text-xs font-bold border ${darkMode ? 'bg-gray-700 text-gray-200 border-gray-600' : 'bg-gray-50 text-gray-700 border-gray-200'}`}>
                                    Replan: {option.label}
                                </button>
                            ))}
                        </div>
                        <div className="flex space-x-3">
                            <button onClick={() => setStep(1)} className={`p-4 rounded-2xl border ${darkMode ? 'border-gray-600 text-gray-300 hover:bg-gray-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
                                <RefreshCw size={24} />
                            </button>
                            <button onClick={() => onSavePlan(progressPlan)} disabled={progressPlan.length === 0} className={`flex-1 py-4 rounded-2xl font-bold flex items-center justify-center space-x-2 active:scale-[0.98] transition-transform ${progressPlan.length === 0 ? 'bg-gray-300 text-gray-500' : 'bg-secondary text-white shadow-lg shadow-green-200'}`}>
                                <Check size={20} />
                                <span>Use This as My Journey Progress</span>
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};
