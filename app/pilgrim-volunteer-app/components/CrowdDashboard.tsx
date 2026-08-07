import React, { useEffect, useState } from 'react';
import { fetchCrowdData, getZones } from '../services/crowdService';
import { getCrowdForecast, CrowdForecast } from '../services/crowdForecasting';
import { CrowdData, CrowdRiskLevel } from '../types/crowd';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { TrendingUp, TrendingDown, Minus, X } from 'lucide-react';
import CrowdVisualizer from './CrowdVisualizer';

interface CrowdDashboardProps {
    darkMode?: boolean;
}

const CrowdDashboard: React.FC<CrowdDashboardProps> = ({ darkMode = false }) => {
    const [data, setData] = useState<CrowdData[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [selectedZone, setSelectedZone] = useState<string | null>(null);
    const [forecastData, setForecastData] = useState<CrowdForecast | null>(null);
    const zones = getZones();

    const loadData = async () => {
        setLoading(true);
        try {
            const result = await fetchCrowdData();
            setData(result);
        } catch (error) {
            console.error("Failed to fetch crowd data", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
        const interval = setInterval(loadData, 30000);
        return () => clearInterval(interval);
    }, []);

    // Load forecast when a zone is selected
    useEffect(() => {
        let cancelled = false;
        const loadForecast = async () => {
            if (!selectedZone) {
                setForecastData(null);
                return;
            }

            try {
                const forecast = await getCrowdForecast(selectedZone as any);
                if (!cancelled) setForecastData(forecast);
            } catch (error) {
                console.error('Failed to load forecast', error);
                if (!cancelled) setForecastData(null);
            }
        };

        loadForecast();
        return () => { cancelled = true; };
    }, [selectedZone]);

    const getRiskLabel = (level: CrowdRiskLevel) => {
        switch (level) {
            case CrowdRiskLevel.LOW: return 'Low Traffic';
            case CrowdRiskLevel.MEDIUM: return 'Moderate';
            case CrowdRiskLevel.HIGH: return 'High Traffic';
            case CrowdRiskLevel.CRITICAL: return 'Congested';
            default: return 'Unknown';
        }
    };

    const getTrendIcon = (trend: string) => {
        if (trend === 'increasing') return <TrendingUp size={16} className="text-red-500" />;
        if (trend === 'decreasing') return <TrendingDown size={16} className="text-green-500" />;
        return <Minus size={16} className="text-gray-400" />;
    };

    return (
        <div className={`crowd-dashboard-container p-4 rounded-xl shadow-sm border transition-colors duration-300 relative ${darkMode ? 'bg-[#4a4a49] border-gray-600' : 'bg-white border-gray-100'}`}>
            <div className="flex justify-between items-center mb-4">
                <h2 className={`text-sm font-bold flex items-center ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}>
                    Live Crowd Status
                </h2>
                <button
                    onClick={loadData}
                    disabled={loading}
                    className="text-xs text-blue-500 hover:text-blue-400 flex items-center gap-1 font-medium"
                >
                    {loading ? 'Updating...' : 'Refresh'}
                    <span className={`inline-block w-2 h-2 rounded-full ${loading ? 'bg-gray-400' : 'bg-green-500 animate-pulse'}`}></span>
                </button>
            </div>

            {/* VISUALIZER REPLACES GRID */}
            <CrowdVisualizer
                data={data}
                zones={zones}
                onZoneClick={setSelectedZone}
                darkMode={darkMode}
            />

            {/* FORECAST MODAL OVERLAY */}
            {selectedZone && forecastData && (
                <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm rounded-xl animate-in fade-in duration-200">
                    <div className={`w-[95%] max-h-[95%] overflow-y-auto p-4 rounded-xl shadow-2xl relative ${darkMode ? 'bg-[#3d3d3c] text-white' : 'bg-white text-gray-900'}`}>
                        <button
                            onClick={(e) => { e.stopPropagation(); setSelectedZone(null); }}
                            className="absolute top-3 right-3 p-1.5 rounded-full bg-gray-200/20 hover:bg-gray-200/40"
                        >
                            <X size={18} />
                        </button>

                        <div className="mb-4">
                            <h3 className="text-lg font-bold">Crowd Forecast</h3>
                            <p className="text-xs opacity-70">24-Hour Trend Analysis & Prediction</p>
                        </div>

                        {/* Forecast Summary Stats */}
                        <div className="flex gap-3 mb-4">
                            <div className={`flex-1 p-2 rounded-lg border ${darkMode ? 'border-gray-600 bg-gray-700/30' : 'border-gray-100 bg-gray-50'}`}>
                                <div className="text-[10px] opacity-60 uppercase font-bold">Trend</div>
                                <div className="flex items-center gap-1 font-bold text-sm">
                                    {getTrendIcon(forecastData.trend)}
                                    <span className="capitalize">{forecastData.trend}</span>
                                </div>
                            </div>
                            <div className={`flex-1 p-2 rounded-lg border ${darkMode ? 'border-gray-600 bg-gray-700/30' : 'border-gray-100 bg-gray-50'}`}>
                                <div className="text-[10px] opacity-60 uppercase font-bold">Peak Time</div>
                                <div className="font-bold text-sm">{forecastData.peakTime}</div>
                            </div>
                        </div>

                        {forecastData.weather && (
                            <div className={`grid grid-cols-3 gap-3 mb-4 text-center ${darkMode ? 'text-gray-200' : 'text-gray-700'}`}>
                                <div className={`p-2 rounded-lg border ${darkMode ? 'border-gray-600 bg-gray-700/30' : 'border-gray-100 bg-gray-50'}`}>
                                    <div className="text-[10px] opacity-60 uppercase font-bold">Feels Like</div>
                                    <div className="font-bold text-sm">{forecastData.weather.feelsLikeC}°C</div>
                                </div>
                                <div className={`p-2 rounded-lg border ${darkMode ? 'border-gray-600 bg-gray-700/30' : 'border-gray-100 bg-gray-50'}`}>
                                    <div className="text-[10px] opacity-60 uppercase font-bold">Humidity</div>
                                    <div className="font-bold text-sm">{forecastData.weather.humidity}%</div>
                                </div>
                                <div className={`p-2 rounded-lg border ${darkMode ? 'border-gray-600 bg-gray-700/30' : 'border-gray-100 bg-gray-50'}`}>
                                    <div className="text-[10px] opacity-60 uppercase font-bold">Weather Risk</div>
                                    <div className="font-bold text-sm">{forecastData.weather.risk}</div>
                                </div>
                            </div>
                        )}

                        {/* Chart */}
                        <div className="h-48 w-full mt-2">
                            <p className="text-[10px] font-bold mb-2 opacity-50 uppercase">Past 12h & Next 4h</p>
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={[...forecastData.history, ...forecastData.forecast]}>
                                    <defs>
                                        <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#be924f" stopOpacity={0.8} />
                                            <stop offset="95%" stopColor="#be924f" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <XAxis
                                        dataKey="time"
                                        tick={{ fontSize: 10, fill: darkMode ? '#9ca3af' : '#6b7280' }}
                                        interval={3}
                                    />
                                    <YAxis hide domain={[0, 100]} />
                                    <Tooltip
                                        contentStyle={{
                                            backgroundColor: darkMode ? '#333' : '#fff',
                                            borderColor: darkMode ? '#555' : '#eee',
                                            borderRadius: '8px',
                                            fontSize: '12px'
                                        }}
                                    />
                                    <ReferenceLine x={forecastData.history[forecastData.history.length - 1].time} stroke="red" strokeDasharray="3 3" label={{ position: 'top', value: 'NOW', fill: 'red', fontSize: 10 }} />
                                    <Area
                                        type="monotone"
                                        dataKey="value"
                                        stroke="#be924f"
                                        fillOpacity={1}
                                        fill="url(#colorValue)"
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>

                        {forecastData.recommendation && (
                            <div className={`mt-4 p-3 rounded-lg text-xs ${darkMode ? 'bg-gray-700/40 text-gray-200' : 'bg-amber-50 text-amber-900'}`}>
                                {forecastData.recommendation}
                            </div>
                        )}

                        <div className="mt-4 text-[10px] opacity-50 text-center">
                            * Predictions combine zone-level crowd flow, prayer-time demand, and heat exposure.
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CrowdDashboard;
