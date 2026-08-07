import React, { useEffect, useState } from 'react';
import { Activity, AlertCircle, CheckCircle, ChevronLeft, Heart, Loader2, MessageCircle } from 'lucide-react';
import * as api from '../services/apiService';
import { validateHeartRate, validateTemperature } from '../utils/validation';

interface HealthMonitorScreenProps {
    onBack: () => void;
    darkMode?: boolean;
    onOpenSupportChat?: () => void;
}

type RiskLabel = 'LOW' | 'MODERATE' | 'HIGH';

const riskClasses = (risk: RiskLabel | string, darkMode: boolean) => {
    if (risk === 'HIGH') return darkMode ? 'bg-red-900/30 text-red-300 border-red-700' : 'bg-red-50 text-red-700 border-red-100';
    if (risk === 'MODERATE') return darkMode ? 'bg-amber-900/30 text-amber-300 border-amber-700' : 'bg-amber-50 text-amber-700 border-amber-100';
    return darkMode ? 'bg-green-900/30 text-green-300 border-green-700' : 'bg-green-50 text-green-700 border-green-100';
};

export const HealthMonitorScreen: React.FC<HealthMonitorScreenProps> = ({ onBack, darkMode = false, onOpenSupportChat }) => {
    const [manualForm, setManualForm] = useState({
        heart_rate: 88,
        temperature: 37.0,
        has_chronic: false,
    });
    const [currentRisk, setCurrentRisk] = useState<any>(null);
    const [history, setHistory] = useState<any[]>([]);
    const [lastResult, setLastResult] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [submittingManual, setSubmittingManual] = useState(false);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

    const loadHealthState = async () => {
        setLoading(true);
        setError('');
        try {
            const [current, historyResponse] = await Promise.all([
                api.getCurrentHealthRisk(),
                api.getHealthHistory(),
            ]);
            setCurrentRisk(current);
            setHistory(historyResponse.readings || []);
        } catch (err: any) {
            setError(err.message || 'Failed to load health data.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadHealthState();
    }, []);

    const submitManual = async () => {
        const nextErrors: Record<string, string> = {};
        const heartRateError = validateHeartRate(manualForm.heart_rate);
        if (heartRateError) nextErrors.heart_rate = heartRateError;
        const temperatureError = validateTemperature(manualForm.temperature);
        if (temperatureError) nextErrors.temperature = temperatureError;

        setFieldErrors(nextErrors);
        if (Object.keys(nextErrors).length > 0) {
            setError('Please correct the highlighted health values.');
            return;
        }

        setSubmittingManual(true);
        setError('');
        try {
            const result = await api.submitHealthReading({
                heart_rate: manualForm.heart_rate,
                temperature: manualForm.temperature,
                has_chronic: manualForm.has_chronic,
                latitude: 21.4225,
                longitude: 39.8262,
            });
            setLastResult({ source: 'manual', ...result });
            await loadHealthState();
        } catch (err: any) {
            setError(err.message || 'Unable to complete your health check.');
        } finally {
            setSubmittingManual(false);
        }
    };

    const latestRiskLabel: RiskLabel = currentRisk?.reading?.risk_label || currentRisk?.reading?.riskLabel || currentRisk?.riskLabel || 'LOW';
    const latestAdvice = currentRisk?.advice || 'Complete a quick check to see your current health status.';
    const wearableDeviceName = lastResult?.deviceId || currentRisk?.reading?.device_id || '';
    const hasConnectedWearable = Boolean(wearableDeviceName);

    return (
        <div className={`flex flex-col h-full animate-in slide-in-from-right duration-300 ${darkMode ? 'bg-[#3d3d3c] text-white' : 'bg-bgLight text-gray-800'}`}>
            <div className={`p-4 pt-12 shadow-sm z-10 flex items-center ${darkMode ? 'bg-[#4a4a49]' : 'bg-white'}`}>
                <button onClick={onBack} className={`p-2 -ml-2 rounded-full ${darkMode ? 'hover:bg-gray-600 text-gray-300' : 'hover:bg-gray-100 text-gray-600'}`}>
                    <ChevronLeft size={24} />
                </button>
                <div className="ml-2">
                    <h1 className="font-bold text-xl">Health Check</h1>
                    <p className={`text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Review your latest health status and follow guided care advice.</p>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 pb-24">
                {error && (
                    <div className="bg-red-50 text-red-600 p-3 rounded-lg flex items-center space-x-2 text-sm">
                        <AlertCircle size={16} />
                        <span>{error}</span>
                    </div>
                )}

                <section className={`rounded-3xl border p-5 ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <div className="flex items-center space-x-2 mb-2">
                                <Heart size={18} className="text-primary" />
                                <h2 className="font-bold text-sm">Current Health Status</h2>
                            </div>
                            <p className={`text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{loading ? 'Loading your latest health data...' : latestAdvice}</p>
                        </div>
                        <div className={`px-3 py-2 rounded-2xl border text-xs font-bold ${riskClasses(latestRiskLabel, darkMode)}`}>
                            {loading ? '...' : latestRiskLabel}
                        </div>
                    </div>
                    {currentRisk?.hasReading && currentRisk?.reading && (
                        <div className="grid grid-cols-2 gap-3 mt-4">
                            <div className={`p-3 rounded-2xl ${darkMode ? 'bg-[#3d3d3c]' : 'bg-gray-50'}`}>
                                <div className="text-[10px] uppercase tracking-wider text-gray-500 font-bold">Heart Rate</div>
                                <div className="font-bold text-lg mt-1">{currentRisk.reading.heart_rate} bpm</div>
                            </div>
                            <div className={`p-3 rounded-2xl ${darkMode ? 'bg-[#3d3d3c]' : 'bg-gray-50'}`}>
                                <div className="text-[10px] uppercase tracking-wider text-gray-500 font-bold">Temperature</div>
                                <div className="font-bold text-lg mt-1">{currentRisk.reading.temperature}C</div>
                            </div>
                        </div>
                    )}
                </section>

                <section className={`rounded-3xl border p-5 ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
                    <div className="flex items-center space-x-2 mb-4">
                        <Activity size={18} className="text-primary" />
                        <h2 className="font-bold text-sm">Health Check</h2>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                        <label className="text-xs font-medium">
                            <span className="block mb-1 text-gray-500">Heart rate</span>
                            <input
                                type="number"
                                value={manualForm.heart_rate}
                                onChange={(e) => {
                                    setManualForm((prev) => ({ ...prev, heart_rate: Number(e.target.value) }));
                                    setFieldErrors((prev) => {
                                        if (!prev.heart_rate) return prev;
                                        const next = { ...prev };
                                        delete next.heart_rate;
                                        return next;
                                    });
                                    setError('');
                                }}
                                className={`w-full px-4 py-3 rounded-xl border ${fieldErrors.heart_rate ? 'border-red-300 bg-red-50 text-red-700' : darkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-gray-50 border-gray-200 text-gray-800'}`}
                            />
                            {fieldErrors.heart_rate && <span className="text-xs text-red-500 mt-1 block">{fieldErrors.heart_rate}</span>}
                        </label>
                        <label className="text-xs font-medium">
                            <span className="block mb-1 text-gray-500">Temperature</span>
                            <input
                                type="number"
                                step="0.1"
                                value={manualForm.temperature}
                                onChange={(e) => {
                                    setManualForm((prev) => ({ ...prev, temperature: Number(e.target.value) }));
                                    setFieldErrors((prev) => {
                                        if (!prev.temperature) return prev;
                                        const next = { ...prev };
                                        delete next.temperature;
                                        return next;
                                    });
                                    setError('');
                                }}
                                className={`w-full px-4 py-3 rounded-xl border ${fieldErrors.temperature ? 'border-red-300 bg-red-50 text-red-700' : darkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-gray-50 border-gray-200 text-gray-800'}`}
                            />
                            {fieldErrors.temperature && <span className="text-xs text-red-500 mt-1 block">{fieldErrors.temperature}</span>}
                        </label>
                    </div>
                    <label className="flex items-center space-x-2 mt-4 text-sm">
                        <input
                            type="checkbox"
                            checked={manualForm.has_chronic}
                            onChange={(e) => setManualForm((prev) => ({ ...prev, has_chronic: e.target.checked }))}
                        />
                        <span className={darkMode ? 'text-gray-300' : 'text-gray-700'}>I have a chronic condition</span>
                    </label>
                    <button
                        onClick={submitManual}
                        disabled={submittingManual}
                        className={`mt-4 w-full py-3 rounded-2xl font-bold flex items-center justify-center space-x-2 ${submittingManual ? 'bg-gray-300 text-gray-500' : 'bg-primary text-white shadow-lg shadow-primary/20'}`}
                    >
                        {submittingManual ? <Loader2 size={18} className="animate-spin" /> : <Heart size={18} />}
                        <span>{submittingManual ? 'Checking...' : 'Check My Health'}</span>
                    </button>
                </section>

                <section className={`rounded-3xl border p-5 ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
                    <div className="flex items-start justify-between gap-4">
                        <div>
                            <div className="flex items-center space-x-2 mb-2">
                                <Activity size={18} className="text-secondary" />
                                <h2 className="font-bold text-sm">Wearable Device</h2>
                            </div>
                            <p className={`text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                Connected bands and watches can sync readings automatically when device support is available.
                            </p>
                        </div>
                        <div className={`px-3 py-2 rounded-2xl border text-xs font-bold ${hasConnectedWearable
                            ? (darkMode ? 'bg-green-900/30 text-green-300 border-green-700' : 'bg-green-50 text-green-700 border-green-100')
                            : (darkMode ? 'bg-gray-700 text-gray-300 border-gray-600' : 'bg-gray-50 text-gray-600 border-gray-200')
                            }`}
                        >
                            {hasConnectedWearable ? 'Connected' : 'Not Connected'}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 mt-4">
                        <div className={`p-4 rounded-2xl ${darkMode ? 'bg-[#3d3d3c]' : 'bg-gray-50'}`}>
                            <div className="text-[10px] uppercase tracking-wider text-gray-500 font-bold">Device</div>
                            <div className="font-bold text-sm mt-1">{hasConnectedWearable ? wearableDeviceName : 'No device connected'}</div>
                            <div className={`text-xs mt-2 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                {hasConnectedWearable
                                    ? 'Your latest connected device is ready to share readings automatically.'
                                    : 'Use the health check above until your wearable is paired.'}
                            </div>
                        </div>

                        <div className={`p-4 rounded-2xl border ${darkMode ? 'bg-[#3d3d3c] border-gray-700 text-gray-300' : 'bg-white border-gray-100 text-gray-700'}`}>
                            <div className="font-bold text-sm">Automatic Sync</div>
                            <div className={`text-xs mt-2 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                When wearable support is enabled, heart rate and temperature can sync in the background and trigger emergency help if readings become dangerous.
                            </div>
                        </div>
                    </div>
                </section>

                {lastResult && (
                    <section className={`rounded-3xl border p-5 ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
                        <div className="flex items-center justify-between gap-4">
                            <div>
                                <h2 className="font-bold text-sm">Latest Result</h2>
                                <p className={`text-xs mt-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{lastResult.advice}</p>
                            </div>
                            <div className={`px-3 py-2 rounded-2xl border text-xs font-bold ${riskClasses(lastResult.reading?.riskLabel || lastResult.reading?.risk_label || 'LOW', darkMode)}`}>
                                {lastResult.reading?.riskLabel || lastResult.reading?.risk_label || 'LOW'}
                            </div>
                        </div>
                        {lastResult.incident?.dispatched && (
                            <div className={`mt-4 p-4 rounded-2xl ${darkMode ? 'bg-red-900/20 border border-red-800' : 'bg-red-50 border border-red-100'}`}>
                                <div className="flex items-center space-x-2 text-red-600 font-bold text-sm">
                                    <AlertCircle size={16} />
                                    <span>Volunteer dispatched automatically</span>
                                </div>
                                <p className="text-xs text-red-500 mt-1">
                                    {lastResult.incident.volunteer ? `${lastResult.incident.volunteer} is on the way` : 'A medical incident was created'}{lastResult.incident.eta ? ` • ETA ${lastResult.incident.eta}` : ''}.
                                </p>
                                {onOpenSupportChat && (
                                    <button
                                        onClick={onOpenSupportChat}
                                        className="mt-3 px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold flex items-center space-x-2"
                                    >
                                        <MessageCircle size={14} />
                                        <span>Open Support Chat</span>
                                    </button>
                                )}
                            </div>
                        )}
                    </section>
                )}

                <section className={`rounded-3xl border p-5 ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100 shadow-sm'}`}>
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="font-bold text-sm">Recent Check-ins</h2>
                        <button onClick={loadHealthState} className="text-xs font-bold text-primary">Update</button>
                    </div>
                    <div className="space-y-3">
                        {history.length === 0 && !loading && (
                            <div className={`p-4 rounded-2xl text-sm ${darkMode ? 'bg-[#3d3d3c] text-gray-400' : 'bg-gray-50 text-gray-500'}`}>
                                No check-ins yet. Complete a health check to begin your history.
                            </div>
                        )}
                        {history.map((reading) => (
                            <div key={reading.id} className={`p-4 rounded-2xl border ${darkMode ? 'bg-[#3d3d3c] border-gray-700' : 'bg-gray-50 border-gray-100'}`}>
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <div className="font-bold text-sm">{reading.heart_rate} bpm • {reading.temperature}C</div>
                                        <div className="text-[11px] text-gray-500 mt-1">{new Date(reading.recorded_at).toLocaleString()}</div>
                                    </div>
                                    <div className={`px-3 py-2 rounded-xl border text-[11px] font-bold ${riskClasses(reading.risk_label || reading.riskLabel || 'LOW', darkMode)}`}>
                                        {reading.risk_label || reading.riskLabel || 'LOW'}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                {currentRisk?.hasReading && currentRisk?.reading?.risk_level === 1 && (
                    <div className={`rounded-2xl p-4 flex items-center space-x-2 ${darkMode ? 'bg-green-900/20 border border-green-800 text-green-300' : 'bg-green-50 border border-green-100 text-green-700'}`}>
                        <CheckCircle size={18} />
                        <span className="text-sm font-medium">Your latest check-in looks stable.</span>
                    </div>
                )}
            </div>
        </div>
    );
};

export default HealthMonitorScreen;
