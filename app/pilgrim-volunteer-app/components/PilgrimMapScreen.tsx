import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
   Search, MapPin, Users, Sun, Accessibility, Navigation, Footprints, Clock,
   ChevronDown, ChevronUp, X, Locate, DoorOpen, Building2, Droplets, Plus,
   Stethoscope, Heart, Star, Route, ArrowRight, Hotel, Filter, Layers,
   AlertCircle, Compass,
} from 'lucide-react';
import { MapComponent, MapMarker, MapZone } from './MapComponent';
import * as api from '../services/apiService';
import { normalizeText } from '../utils/validation';

interface PilgrimMapScreenProps {
   darkMode?: boolean;
}

// =============================================================================
// COMPREHENSIVE POI DATABASE — Real Makkah Al-Mukarramah Coordinates
// =============================================================================

interface POI {
   id: string;
   name: string;
   nameAr?: string;
   category: 'gate' | 'health' | 'hotel' | 'water' | 'wc' | 'landmark' | 'service';
   lat: number;
   lng: number;
   description?: string;
   icon?: string;
}

interface CrowdAreaOption {
   id: string;
   name: string;
   hint: string;
   density: number;
   riskLevel: string;
   trend: string;
   lat: number | null;
   lng: number | null;
}

const MAKKAH_POIS: POI[] = [
   // ─── Al-Haram Gates ────────────────────────────────────────────────
   { id: 'gate-1', name: 'Gate 1 — King Abdulaziz', nameAr: 'باب الملك عبد العزيز', category: 'gate', lat: 21.42110, lng: 39.82660, description: 'Main entrance, south side' },
   { id: 'gate-5', name: 'Gate 5 — Bab Al-Umrah', nameAr: 'باب العمرة', category: 'gate', lat: 21.42350, lng: 39.82420, description: 'Western entrance for Umrah' },
   { id: 'gate-11', name: 'Gate 11 — Bab As-Salam', nameAr: 'باب السلام', category: 'gate', lat: 21.42380, lng: 39.82500, description: 'Peace Gate, northwest' },
   { id: 'gate-17', name: 'Gate 17 — Bab Al-Fatah', nameAr: 'باب الفتح', category: 'gate', lat: 21.42420, lng: 39.82600, description: 'Victory Gate, north side' },
   { id: 'gate-25', name: 'Gate 25 — Bab Bani Shaybah', nameAr: 'باب بني شيبة', category: 'gate', lat: 21.42290, lng: 39.82700, description: 'Near Safa hill' },
   { id: 'gate-45', name: 'Gate 45 — Bab Al-Nabi', nameAr: 'باب النبي', category: 'gate', lat: 21.42180, lng: 39.82760, description: 'Prophet\'s Gate, east side' },
   { id: 'gate-62', name: 'Gate 62 — Bab Ali', nameAr: 'باب علي', category: 'gate', lat: 21.42050, lng: 39.82700, description: 'South-east entrance' },
   { id: 'gate-79', name: 'Gate 79 — King Fahd', nameAr: 'باب الملك فهد', category: 'gate', lat: 21.42150, lng: 39.82550, description: 'King Fahd expansion entrance' },
   { id: 'gate-84', name: 'Gate 84 — Bab Al-Marwa', nameAr: 'باب المروة', category: 'gate', lat: 21.42400, lng: 39.82750, description: 'Near Marwa hill' },
   { id: 'gate-94', name: 'Gate 94 — South Expansion', nameAr: 'باب التوسعة الجنوبية', category: 'gate', lat: 21.42000, lng: 39.82600, description: 'New southern expansion gate' },
   { id: 'gate-king-abdullah', name: 'King Abdullah Gate', nameAr: 'باب الملك عبد الله', category: 'gate', lat: 21.42050, lng: 39.82450, description: 'New expansion, west side' },

   // ─── Health Facilities ─────────────────────────────────────────────
   { id: 'clinic-ajyad', name: 'Ajyad Health Center', category: 'health', lat: 21.41950, lng: 39.82850, description: '24/7 Emergency & First Aid' },
   { id: 'clinic-haram', name: 'Al-Haram Medical Clinic', category: 'health', lat: 21.42350, lng: 39.82550, description: 'Inside Al-Haram, Ground Floor' },
   { id: 'clinic-shamiyah', name: 'Shamiyah Polyclinic', category: 'health', lat: 21.42550, lng: 39.82400, description: 'Walk-in clinic, north of Haram' },
   { id: 'hospital-noor', name: 'Al-Noor Specialist Hospital', category: 'health', lat: 21.42700, lng: 39.82800, description: 'Full hospital with ER' },
   { id: 'hospital-hira', name: 'Hira General Hospital', category: 'health', lat: 21.43200, lng: 39.83500, description: 'Government hospital' },
   { id: 'clinic-mobile-1', name: 'Mobile Health Unit (Mataf)', category: 'health', lat: 21.42250, lng: 39.82620, description: 'First aid station near Mataf' },
   { id: 'redcrescent', name: 'Saudi Red Crescent Station', category: 'health', lat: 21.42100, lng: 39.82400, description: 'Ambulance & emergency services' },

   // ─── Hotels ────────────────────────────────────────────────────────
   { id: 'hotel-hilton', name: 'Hilton Suites Makkah', category: 'hotel', lat: 21.41800, lng: 39.82450, description: '⭐⭐⭐⭐⭐ 5 min walk to Haram' },
   { id: 'hotel-fairmont', name: 'Fairmont Makkah Clock Tower', category: 'hotel', lat: 21.41900, lng: 39.82650, description: '⭐⭐⭐⭐⭐ Abraj Al-Bait, 2 min' },
   { id: 'hotel-pullman', name: 'Pullman ZamZam Makkah', category: 'hotel', lat: 21.42000, lng: 39.82750, description: '⭐⭐⭐⭐⭐ East of Haram' },
   { id: 'hotel-swissotel', name: 'Swissôtel Al Maqam Makkah', category: 'hotel', lat: 21.41850, lng: 39.82700, description: '⭐⭐⭐⭐⭐ Abraj Al-Bait' },
   { id: 'hotel-conrad', name: 'Conrad Makkah', category: 'hotel', lat: 21.41750, lng: 39.82550, description: '⭐⭐⭐⭐⭐ Jabal Omar' },
   { id: 'hotel-jabal-omar', name: 'Jabal Omar Hyatt Regency', category: 'hotel', lat: 21.41650, lng: 39.82400, description: '⭐⭐⭐⭐ Jabal Omar area' },

   // ─── Water Stations ────────────────────────────────────────────────
   { id: 'water-mataf', name: 'Zamzam Station (Mataf)', category: 'water', lat: 21.42280, lng: 39.82670, description: 'Zamzam water, chilled & room-temp' },
   { id: 'water-masa', name: 'Zamzam Station (Mas\'a)', category: 'water', lat: 21.42320, lng: 39.82720, description: 'Between Safa & Marwa' },
   { id: 'water-basement', name: 'Zamzam Station (Basement)', category: 'water', lat: 21.42220, lng: 39.82620, description: 'Basement level, air-conditioned' },
   { id: 'water-expansion', name: 'Zamzam Station (K. Abdullah)', category: 'water', lat: 21.42080, lng: 39.82500, description: 'New expansion area' },

   // ─── Restrooms ─────────────────────────────────────────────────────
   { id: 'wc-north', name: 'Restrooms (North)', category: 'wc', lat: 21.42450, lng: 39.82580, description: 'Near Gate 17, air-conditioned' },
   { id: 'wc-south', name: 'Restrooms (South)', category: 'wc', lat: 21.41980, lng: 39.82600, description: 'Near King Fahd expansion' },
   { id: 'wc-east', name: 'Restrooms (East)', category: 'wc', lat: 21.42200, lng: 39.82800, description: 'Near Marwa side' },
   { id: 'wc-basement', name: 'Restrooms (Basement)', category: 'wc', lat: 21.42230, lng: 39.82640, description: 'Spacious, lower level' },

   // ─── Landmarks ─────────────────────────────────────────────────────
   { id: 'kaaba', name: 'Kaaba (Mataf)', category: 'landmark', lat: 21.42250, lng: 39.82620, description: 'The Holy Kaaba — center of Mataf' },
   { id: 'safa', name: 'Safa Hill', category: 'landmark', lat: 21.42350, lng: 39.82720, description: 'Start of Sa\'i ritual' },
   { id: 'marwa', name: 'Marwa Hill', category: 'landmark', lat: 21.42460, lng: 39.82740, description: 'End of Sa\'i ritual' },
   { id: 'maqam', name: 'Maqam Ibrahim', category: 'landmark', lat: 21.42260, lng: 39.82640, description: 'Station of Ibrahim (AS)' },
   { id: 'hateem', name: 'Al-Hateem (Hijr Ismail)', category: 'landmark', lat: 21.42270, lng: 39.82590, description: 'Semi-circular wall' },
   { id: 'multazam', name: 'Al-Multazam', category: 'landmark', lat: 21.42240, lng: 39.82635, description: 'Between door of Kaaba and Black Stone' },
   { id: 'blackstone', name: 'Black Stone (Hajar al-Aswad)', category: 'landmark', lat: 21.42245, lng: 39.82632, description: 'Starting point of Tawaf' },
];

// Category definitions
const CATEGORIES = [
   { key: 'all', label: 'All', icon: <Layers size={14} />, color: 'bg-gray-100 text-gray-700 border-gray-200', active: 'bg-primary text-white border-primary' },
   { key: 'gate', label: 'Gates', icon: <DoorOpen size={14} />, color: 'bg-amber-50 text-amber-700 border-amber-200', active: 'bg-amber-500 text-white border-amber-500' },
   { key: 'health', label: 'Health', icon: <Plus size={14} />, color: 'bg-red-50 text-red-700 border-red-200', active: 'bg-red-500 text-white border-red-500' },
   { key: 'hotel', label: 'Hotels', icon: <Building2 size={14} />, color: 'bg-blue-50 text-blue-700 border-blue-200', active: 'bg-blue-600 text-white border-blue-600' },
   { key: 'water', label: 'Water', icon: <Droplets size={14} />, color: 'bg-cyan-50 text-cyan-700 border-cyan-200', active: 'bg-cyan-500 text-white border-cyan-500' },
   { key: 'wc', label: 'WC', icon: <span className="text-[10px] font-black">WC</span>, color: 'bg-violet-50 text-violet-700 border-violet-200', active: 'bg-violet-500 text-white border-violet-500' },
   { key: 'landmark', label: 'Holy Sites', icon: <Star size={14} />, color: 'bg-emerald-50 text-emerald-700 border-emerald-200', active: 'bg-emerald-600 text-white border-emerald-600' },
];

const CROWD_MAP_ORDER = [
   'mataf_ground',
   'safa_hill',
   'marwa_hill',
   'masaa_ground',
   'king_fahd_gate',
   'king_abdulaziz_gate',
   'mataf_first',
   'masaa_first',
];
const MAP_SEARCH_MAX = 80;

const toFiniteCoordinate = (value: unknown): number | null => {
   const parsed = typeof value === 'number' ? value : Number(value);
   return Number.isFinite(parsed) ? parsed : null;
};

const hasValidMapCoords = (coords: { lat: number | null; lng: number | null } | null | undefined): coords is { lat: number; lng: number } => {
   return !!coords && Number.isFinite(coords.lat) && Number.isFinite(coords.lng);
};

const getCrowdAreaName = (zoneId: string, zoneName?: string) => {
   if (zoneId === 'mataf_ground') return 'Kaaba / Mataf';
   if (zoneId === 'mataf_first') return 'Mataf First Floor';
   if (zoneId === 'mataf_roof') return 'Mataf Roof';
   if (zoneId === 'safa_hill') return 'Safa';
   if (zoneId === 'marwa_hill') return 'Marwa';
   if (zoneId === 'masaa_ground') return "Sa'i Path";
   if (zoneId === 'masaa_first') return "Sa'i First Floor";
   if (zoneId === 'masaa_second') return "Sa'i Second Floor";
   if (zoneId === 'masaa_roof') return "Sa'i Roof";
   if (zoneId === 'king_fahd_gate') return 'King Fahd Gate';
   if (zoneId === 'king_abdulaziz_gate') return 'King Abdulaziz Gate';
   return zoneName || zoneId;
};

const getCrowdAreaHint = (zoneId: string, gates: string[] = []) => {
   if (zoneId === 'mataf_ground') return 'Ground-level Tawaf area';
   if (zoneId === 'safa_hill') return 'Start of Sa\'i';
   if (zoneId === 'marwa_hill') return 'End of Sa\'i';
   if (zoneId === 'masaa_ground') return 'Main Safa-Marwa walkway';
   if (zoneId === 'king_fahd_gate' || zoneId === 'king_abdulaziz_gate') return `Access via ${gates.slice(0, 2).join(' • ')}`;
   return gates.length > 0 ? `Access via ${gates.slice(0, 2).join(' • ')}` : 'Live crowd reading';
};

const getCrowdTone = (risk: string, darkMode: boolean) => {
   if (risk === 'CRITICAL' || risk === 'EXTREME') return darkMode ? 'bg-red-900/30 border-red-700 text-red-300' : 'bg-red-50 border-red-100 text-red-700';
   if (risk === 'HIGH') return darkMode ? 'bg-amber-900/30 border-amber-700 text-amber-300' : 'bg-amber-50 border-amber-100 text-amber-700';
   if (risk === 'MEDIUM') return darkMode ? 'bg-blue-900/30 border-blue-700 text-blue-300' : 'bg-blue-50 border-blue-100 text-blue-700';
   return darkMode ? 'bg-green-900/30 border-green-700 text-green-300' : 'bg-green-50 border-green-100 text-green-700';
};

const getCrowdLabel = (risk: string) => {
   if (risk === 'CRITICAL') return 'Very Busy';
   if (risk === 'HIGH') return 'Busy';
   if (risk === 'MEDIUM') return 'Moderate';
   return 'Comfortable';
};

const getTrendLabel = (trend?: string) => {
   if (trend === 'increasing') return 'Rising';
   if (trend === 'decreasing') return 'Easing';
   return 'Stable';
};

// ETA estimation helper
function estimateETA(fromLat: number, fromLng: number, toLat: number, toLng: number, mode: 'walking' | 'driving' = 'walking'): { minutes: number; meters: number; steps: number } {
   const R = 6371000;
   const dLat = (toLat - fromLat) * Math.PI / 180;
   const dLng = (toLng - fromLng) * Math.PI / 180;
   const a = Math.sin(dLat / 2) ** 2 + Math.cos(fromLat * Math.PI / 180) * Math.cos(toLat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
   const meters = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

   if (mode === 'driving') {
      const driveFactor = 1.35; // Roads are not straight lines
      const driveMeters = Math.round(meters * driveFactor);
      const minutes = Math.max(2, Math.round(driveMeters / 333)); // ~20km/h in Makkah traffic
      return { minutes, meters: driveMeters, steps: 0 };
   } else {
      const walkFactor = 1.4; // Walking routes are ~1.4x straight-line
      const walkMeters = Math.round(meters * walkFactor);
      const minutes = Math.max(1, Math.round(walkMeters / 67)); // ~4km/h walk speed
      const steps = Math.round(walkMeters / 0.75); // ~0.75m per step
      return { minutes, meters: walkMeters, steps };
   }
}

export const PilgrimMapScreen: React.FC<PilgrimMapScreenProps> = ({ darkMode = false }) => {
   // State
   const [activeCategory, setActiveCategory] = useState('all');
   const [searchQuery, setSearchQuery] = useState('');
   const [searchError, setSearchError] = useState('');
   const [selectedPOI, setSelectedPOI] = useState<POI | null>(null);
   const [myHotel, setMyHotel] = useState<POI | null>(() => {
      const saved = localStorage.getItem('mulabbi_my_hotel');
      if (saved) return MAKKAH_POIS.find(p => p.id === saved) || null;
      return null;
   });
   const [showHotelPicker, setShowHotelPicker] = useState(false);
   const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
   const [isNavigating, setIsNavigating] = useState(false);
   const [sheetExpanded, setSheetExpanded] = useState(false);
   const [flyTo, setFlyTo] = useState<{ lat: number; lng: number } | null>(null);
   const [travelMode, setTravelMode] = useState<'walking' | 'driving'>('walking');

   // Route filter
   const [avoidCrowd, setAvoidCrowd] = useState(true);
   const [wheelchair, setWheelchair] = useState(false);

   // Crowd zones
   const [zones, setZones] = useState<MapZone[]>([]);
   const [crowdRisk, setCrowdRisk] = useState<'LOW' | 'MEDIUM' | 'HIGH' | null>(null);
   const [crowdAreas, setCrowdAreas] = useState<CrowdAreaOption[]>([]);
   const [selectedCrowdAreaId, setSelectedCrowdAreaId] = useState('');
   const [crowdStatusLoading, setCrowdStatusLoading] = useState(true);
   const [nearestHealth, setNearestHealth] = useState<any | null>(null);
   const [nearestFacility, setNearestFacility] = useState<any | null>(null);
   const [nearestLoading, setNearestLoading] = useState(false);

   const searchRef = useRef<HTMLInputElement>(null);

   // Persist hotel choice
   useEffect(() => {
      if (myHotel) {
         localStorage.setItem('mulabbi_my_hotel', myHotel.id);
         localStorage.setItem('mulabbi_my_hotel_name', myHotel.name);
      }
   }, [myHotel]);

   const handleLocationFound = useCallback((lat: number, lng: number) => {
      setUserLocation({ lat, lng });
   }, []);

   // Crowd heatmap from backend
   useEffect(() => {
      let interval: any;
      const refresh = async () => {
         try {
            const data = await api.getCrowdHeatmap();
            const pts = (data?.points || [])
               .map((p: any) => ({ latitude: p.latitude ?? p.lat, longitude: p.longitude ?? p.lng }))
               .filter((p: any) => typeof p.latitude === 'number' && !isNaN(p.latitude));
            if (pts.length > 0) {
               const cellSize = 0.0007;
               const bins = new Map<string, { count: number; latSum: number; lngSum: number }>();
               for (const p of pts) {
                  const key = `${Math.round(p.latitude / cellSize)}:${Math.round(p.longitude / cellSize)}`;
                  const b = bins.get(key) || { count: 0, latSum: 0, lngSum: 0 };
                  b.count++; b.latSum += p.latitude; b.lngSum += p.longitude;
                  bins.set(key, b);
               }
               const sorted = [...bins.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 3);
               setZones(sorted.map(([key, b], i) => ({
                  id: `crowd-${i}`, type: 'crowd', lat: b.latSum / b.count, lng: b.lngSum / b.count,
                  radius: b.count >= 80 ? 120 : 80, intensity: b.count >= 80 ? 'high' : 'medium',
               })));
            }
         } catch { /* fallback empty */ }
      };
      refresh();
      interval = setInterval(refresh, 15000);
      return () => clearInterval(interval);
   }, []);

   useEffect(() => {
      let cancelled = false;

      const loadCrowdAreas = async () => {
         try {
            if (!cancelled && crowdAreas.length === 0) {
               setCrowdStatusLoading(true);
            }

            const response = await api.getCrowdStatus();
            const statuses = Array.isArray(response?.data) ? response.data : [];
            const zoneMeta = Array.isArray(response?.zones) ? response.zones : [];
            const statusById = new Map(statuses.map((entry: any) => [entry.zoneId, entry]));

            const preferredAreas: CrowdAreaOption[] = CROWD_MAP_ORDER
               .map((zoneId) => {
                  const zone = zoneMeta.find((item: any) => item.id === zoneId);
                  const status = statusById.get(zoneId);
                  if (!zone || !status) return null;

                  return {
                     id: zoneId,
                     name: getCrowdAreaName(zoneId, zone.name || zone.nameEn),
                     hint: getCrowdAreaHint(zoneId, zone.gates || []),
                     density: status.density || 0,
                     riskLevel: status.riskLevel || 'LOW',
                     trend: status.trend || 'stable',
                     lat: toFiniteCoordinate(zone.center?.lat),
                     lng: toFiniteCoordinate(zone.center?.lng),
                  };
               })
               .filter((area): area is CrowdAreaOption => area !== null);

            const remainingAreas: CrowdAreaOption[] = statuses
               .filter((entry: any) => !CROWD_MAP_ORDER.includes(entry.zoneId))
               .map((entry: any) => {
                  const zone = zoneMeta.find((item: any) => item.id === entry.zoneId);
                  return {
                     id: entry.zoneId,
                     name: getCrowdAreaName(entry.zoneId, zone?.name || zone?.nameEn),
                     hint: getCrowdAreaHint(entry.zoneId, zone?.gates || []),
                     density: entry.density || 0,
                     riskLevel: entry.riskLevel || 'LOW',
                     trend: entry.trend || 'stable',
                     lat: toFiniteCoordinate(zone?.center?.lat),
                     lng: toFiniteCoordinate(zone?.center?.lng),
                  };
               });

            const nextAreas = [...preferredAreas, ...remainingAreas].slice(0, 8);
            if (!cancelled) {
               setCrowdAreas(nextAreas);
               setSelectedCrowdAreaId((current) => nextAreas.some((area) => area.id === current) ? current : (nextAreas[0]?.id || ''));
            }
         } catch (error) {
            console.error('Failed to load crowd areas:', error);
            if (!cancelled) {
               setCrowdAreas([]);
            }
         } finally {
            if (!cancelled) {
               setCrowdStatusLoading(false);
            }
         }
      };

      loadCrowdAreas();
      const interval = setInterval(loadCrowdAreas, 30000);
      return () => {
         cancelled = true;
         clearInterval(interval);
      };
   }, []);

   // Crowd risk for user location
   useEffect(() => {
      if (!userLocation) return;
      let interval: any;
      const refresh = async () => {
         try {
            const s = await api.getCrowdSummary(userLocation.lat, userLocation.lng);
            setCrowdRisk(s?.crowd_risk || s?.risk || null);
         } catch { }
      };
      refresh();
      interval = setInterval(refresh, 20000);
      return () => clearInterval(interval);
   }, [userLocation?.lat, userLocation?.lng]);

   useEffect(() => {
      if (!userLocation) return;

      const loadNearestFacilities = async () => {
         setNearestLoading(true);
         try {
            const [healthResponse, facilityResponse] = await Promise.all([
               api.getNearestFacility({
                  lat: userLocation.lat,
                  lng: userLocation.lng,
                  category: 'health',
                  mode: travelMode,
                  avoidCrowd,
                  wheelchair,
                  emergency: true,
               }),
               api.getNearestFacility({
                  lat: userLocation.lat,
                  lng: userLocation.lng,
                  category: activeCategory === 'all' ? 'all' : activeCategory,
                  mode: travelMode,
                  avoidCrowd,
                  wheelchair,
               }),
            ]);

            setNearestHealth(healthResponse?.nearest || null);
            setNearestFacility(facilityResponse?.nearest || null);
         } catch (error) {
            console.error('Nearest facility lookup failed:', error);
         } finally {
            setNearestLoading(false);
         }
      };

      loadNearestFacilities();
   }, [userLocation?.lat, userLocation?.lng, activeCategory, travelMode, avoidCrowd, wheelchair]);

   // Filtered POIs
   const filteredPOIs = useMemo(() => {
      let pois = MAKKAH_POIS;
      if (activeCategory !== 'all') pois = pois.filter(p => p.category === activeCategory);
      if (searchQuery.trim()) {
         const q = normalizeText(searchQuery).toLowerCase();
         pois = pois.filter(p =>
            p.name.toLowerCase().includes(q) ||
            (p.nameAr && p.nameAr.includes(q)) ||
            (p.description && p.description.toLowerCase().includes(q))
         );
      }
      return pois;
   }, [activeCategory, searchQuery]);

   // Build markers for map
   const markers: MapMarker[] = useMemo(() => {
      const m: MapMarker[] = [];
      if (userLocation) m.push({ id: 'me', type: 'user', lat: userLocation.lat, lng: userLocation.lng });

      // Show filtered POIs as markers
      for (const poi of filteredPOIs) {
         let markerType: MapMarker['type'] = 'service';
         if (poi.category === 'gate') markerType = 'gate';
         else if (poi.category === 'health') markerType = 'clinic';
         else if (poi.category === 'hotel') markerType = 'hotel';
         else if (poi.category === 'water') markerType = 'water';
         else if (poi.category === 'wc') markerType = 'wc';
         else if (poi.category === 'landmark') markerType = 'mosque';
         m.push({ id: poi.id, type: markerType, lat: poi.lat, lng: poi.lng, label: poi.name });
      }

      // Target marker for navigation
      if (isNavigating && selectedPOI) {
         m.push({ id: `nav-target`, type: 'target', lat: selectedPOI.lat, lng: selectedPOI.lng, label: selectedPOI.name });
      }

      return m;
   }, [filteredPOIs, userLocation, isNavigating, selectedPOI]);

   const handleMarkerClick = useCallback((marker: MapMarker) => {
      const poi = MAKKAH_POIS.find(p => p.id === marker.id);
      if (poi) {
         setSelectedPOI(poi);
         setSheetExpanded(true);
         setFlyTo({ lat: poi.lat, lng: poi.lng });
      }
   }, []);

   const handleCategorySelect = useCallback((categoryKey: string) => {
      setActiveCategory(categoryKey);
      setSelectedPOI(null);
      setShowHotelPicker(false);
      setSheetExpanded(false);
      if (searchError) setSearchError('');

      const nextPOIs = MAKKAH_POIS.filter((poi) => categoryKey === 'all' || poi.category === categoryKey);
      const firstMatch = nextPOIs[0];
      if (firstMatch) {
         setFlyTo({ lat: firstMatch.lat, lng: firstMatch.lng });
      }
   }, [searchError]);

   const handleNavigate = () => {
      if (!selectedPOI) return;
      setIsNavigating(true);
      setSheetExpanded(false);
   };

   const openFacility = (facility: any) => {
      if (!facility) return;
      const existingPOI = MAKKAH_POIS.find((poi) => poi.id === facility.id);
      const nextPOI = existingPOI || {
         id: facility.id,
         name: facility.name,
         category: facility.category,
         lat: facility.lat,
         lng: facility.lng,
         description: facility.description,
      };
      setSelectedPOI(nextPOI as POI);
      setShowHotelPicker(false);
      setSheetExpanded(true);
      setFlyTo({ lat: facility.lat, lng: facility.lng });
   };

   const stopNavigation = () => {
      setIsNavigating(false);
   };

   // ETA from origin (hotel or user location) to selected POI
   const eta = useMemo(() => {
      if (!selectedPOI) return null;
      const origin = myHotel || (userLocation ? { lat: userLocation.lat, lng: userLocation.lng } : null);
      if (!origin) return null;
      return estimateETA(origin.lat, origin.lng, selectedPOI.lat, selectedPOI.lng, travelMode);
   }, [selectedPOI, myHotel, userLocation, travelMode]);

   const hotels = MAKKAH_POIS.filter(p => p.category === 'hotel');
   const selectedCrowdArea = crowdAreas.find((area) => area.id === selectedCrowdAreaId) || crowdAreas[0] || null;

   // Category icon color helper
   const getCatIconForPOI = (cat: string, size: 'small' | 'large' = 'small') => {
      const iconSize = size === 'large' ? 28 : 16;
      const wcClassName = size === 'large' ? 'text-base font-black leading-none' : 'text-[10px] font-black leading-none';

      switch (cat) {
         case 'gate': return { icon: <DoorOpen size={iconSize} />, bg: 'bg-amber-100 text-amber-600' };
         case 'health': return { icon: <Plus size={iconSize} strokeWidth={3} />, bg: 'bg-red-100 text-red-500' };
         case 'hotel': return { icon: <Building2 size={iconSize} />, bg: 'bg-blue-100 text-blue-600' };
         case 'water': return { icon: <Droplets size={iconSize} />, bg: 'bg-cyan-100 text-cyan-600' };
         case 'wc': return { icon: <span className={wcClassName}>WC</span>, bg: 'bg-violet-100 text-violet-600' };
         case 'landmark': return { icon: <Star size={iconSize} />, bg: 'bg-emerald-100 text-emerald-600' };
         default: return { icon: <MapPin size={iconSize} />, bg: 'bg-gray-100 text-gray-600' };
      }
   };

   const selectedPOICategoryInfo = selectedPOI ? getCatIconForPOI(selectedPOI.category, 'large') : null;

   return (
      <div className={`flex-1 flex flex-col w-full h-full relative overflow-hidden ${darkMode ? 'bg-[#1c1c1e]' : 'bg-[#f2f2f7]'}`}>
         
         {/* ═══════ MAP ═══════ */}
         <div className="absolute inset-0 bottom-16 z-0">
            <MapComponent
               heightClass="h-full"
               markers={markers}
               zones={zones}
               showRoute={isNavigating}
               routeTargetId={isNavigating && selectedPOI ? 'nav-target' : undefined}
               routeColor={avoidCrowd ? '#34C759' : '#1d873b'}
               travelMode={travelMode}
               onLocationFound={handleLocationFound}
               onMarkerClick={handleMarkerClick}
               flyToCoords={flyTo}
            />

            {/* Crowd Alert Banner (Global) */}
            {crowdRisk === 'HIGH' && (
               <div className={`absolute top-28 left-4 right-4 z-[600] p-3 rounded-2xl border shadow-lg animate-in slide-in-from-top duration-500 ${darkMode ? 'bg-red-900/90 border-red-700/50 text-white backdrop-blur-md' : 'bg-red-50/95 border-red-200 text-red-800 backdrop-blur-md'}`}>
                  <div className="flex items-center space-x-3">
                     <div className="bg-red-500/20 p-2 rounded-xl">
                        <AlertCircle size={20} className="text-red-500 animate-pulse" />
                     </div>
                     <div>
                        <p className="text-sm font-bold">High Crowd Density Expected</p>
                        <p className="text-xs opacity-80 mt-0.5">Consider alternative routes to your destination.</p>
                     </div>
                  </div>
               </div>
            )}
         </div>

         {/* ═══════ EXPLORE MODE UI ═══════ */}
         {!isNavigating && (
            <>
               {/* Premium Glassmorphic Top Bar */}
               <div className={`absolute top-0 left-0 right-0 z-[1000] px-4 pt-6 pb-4 transition-all duration-300 ${sheetExpanded ? 'opacity-0 pointer-events-none -translate-y-4' : 'opacity-100 translate-y-0'} ${darkMode ? 'bg-gradient-to-b from-[#1c1c1e] via-[#1c1c1e]/80 to-transparent' : 'bg-gradient-to-b from-white via-white/80 to-transparent'}`}>
                  <div className={`flex items-center px-4 py-3.5 rounded-2xl border shadow-[0_8px_30px_rgb(0,0,0,0.08)] backdrop-blur-2xl ${darkMode ? 'bg-[#2c2c2e]/80 border-gray-700' : 'bg-white/90 border-gray-200/50'}`}>
                     <Search size={20} className="text-gray-400 mr-3 flex-shrink-0" />
                     <input
                        ref={searchRef}
                        type="text"
                        placeholder="Search gates, clinics, hotels..."
                        value={searchQuery}
                        onChange={(e) => {
                           setSearchQuery(e.target.value);
                           if (searchError) setSearchError('');
                        }}
                        maxLength={MAP_SEARCH_MAX}
                        className={`flex-1 bg-transparent outline-none text-[15px] font-medium placeholder:text-gray-400 ${darkMode ? 'text-white' : 'text-gray-900'}`}
                     />
                     {searchQuery && (
                        <button onClick={() => { setSearchQuery(''); setSearchError(''); }} className={`p-1.5 rounded-full ${darkMode ? 'bg-gray-700 text-gray-300' : 'bg-gray-100 text-gray-500'}`}>
                           <X size={14} />
                        </button>
                     )}
                  </div>
                  {(searchError || (searchQuery.trim() && filteredPOIs.length === 0)) && (
                     <div className={`mt-2 rounded-2xl px-4 py-2 text-xs font-medium ${searchError ? (darkMode ? 'bg-red-900/20 text-red-300 border border-red-800' : 'bg-red-50 text-red-600 border border-red-100') : (darkMode ? 'bg-[#2c2c2e] text-gray-300 border border-gray-700' : 'bg-white/90 text-gray-500 border border-gray-100')}`}>
                        {searchError || `No locations match "${normalizeText(searchQuery)}".`}
                     </div>
                  )}

                  {/* Enhanced Category Pills */}
                  <div className="flex space-x-2.5 mt-4 overflow-x-auto no-scrollbar pb-2">
                     {CATEGORIES.map(cat => {
                        const isActive = activeCategory === cat.key;
                        return (
                           <button
                              key={cat.key}
                              onClick={() => handleCategorySelect(cat.key)}
                              className={`flex items-center space-x-1.5 px-4 py-2.5 rounded-2xl text-xs font-bold transition-all whitespace-nowrap active:scale-95 shadow-sm ${isActive 
                                 ? 'bg-gradient-to-br from-primary to-green-600 text-white shadow-primary/30 border-transparent' 
                                 : (darkMode ? 'bg-[#2c2c2e] text-gray-300 border-gray-700 hover:bg-[#3a3a3c]' : 'bg-white text-gray-700 border-gray-200/50 hover:bg-gray-50')} border`}>
                              {cat.icon}
                              <span>{cat.label}</span>
                           </button>
                        );
                     })}
                  </div>
               </div>

               {/* Map Action Buttons (FABs Stack) */}
               <div className={`absolute right-4 z-[500] flex flex-col space-y-3 transition-all duration-300 ease-out ${sheetExpanded ? 'bottom-[400px]' : (selectedPOI ? 'bottom-[400px]' : 'bottom-[200px]')}`}>
                  {/* Select Hotel FAB */}
                  <button
                     onClick={() => { setShowHotelPicker(true); setSelectedPOI(null); setSheetExpanded(true); }}
                     className={`p-3.5 rounded-2xl shadow-xl transition-all active:scale-90 flex items-center justify-center ${myHotel 
                        ? 'bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-blue-500/30' 
                        : (darkMode ? 'bg-[#2c2c2e] text-gray-400 border border-gray-700 shadow-black/40' : 'bg-white text-gray-500 border border-gray-100')}`}
                  >
                     <Hotel size={22} />
                  </button>
                  {/* Locate Me FAB */}
                  <button
                     onClick={() => userLocation && setFlyTo({ ...userLocation })}
                     className={`p-3.5 rounded-2xl shadow-xl transition-all active:scale-90 flex items-center justify-center ${darkMode ? 'bg-[#2c2c2e] text-primary border border-gray-700 shadow-black/40' : 'bg-white text-primary border border-gray-100'}`}
                  >
                     <Locate size={22} />
                  </button>
               </div>

               {userLocation && !isNavigating && (
                  <div className="absolute top-24 left-4 right-20 z-[600] space-y-3">
                     <button
                        onClick={() => openFacility(nearestHealth)}
                        disabled={!nearestHealth}
                        className={`w-full text-left p-4 rounded-[24px] shadow-xl border transition-all active:scale-[0.98] ${darkMode ? 'bg-[#1c1c1e]/95 border-gray-700 text-white' : 'bg-white/95 border-white text-gray-900'} ${!nearestHealth ? 'opacity-60' : ''}`}
                     >
                        <div className="flex items-start justify-between">
                           <div>
                              <div className="flex items-center space-x-2 text-red-500 font-black text-xs uppercase tracking-widest">
                                 <Stethoscope size={14} />
                                 <span>Nearest Health</span>
                              </div>
                              <div className="mt-1 text-sm font-black">{nearestHealth?.name || (nearestLoading ? 'Locating nearest clinic...' : 'Health facility unavailable')}</div>
                              <div className={`mt-1 text-[11px] ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                 {nearestHealth?.route
                                    ? `${nearestHealth.route.minutes} min • ${nearestHealth.route.meters} m • ${nearestHealth.recommended_gate}`
                                    : 'Uses route-aware ETA and access guidance.'}
                              </div>
                           </div>
                           <Heart size={18} className="text-red-500 mt-1" />
                        </div>
                     </button>

                     <button
                        onClick={() => openFacility(nearestFacility)}
                        disabled={!nearestFacility}
                        className={`w-full text-left p-4 rounded-[24px] shadow-xl border transition-all active:scale-[0.98] ${darkMode ? 'bg-[#1c1c1e]/95 border-gray-700 text-white' : 'bg-white/95 border-white text-gray-900'} ${!nearestFacility ? 'opacity-60' : ''}`}
                     >
                        <div className="flex items-start justify-between">
                           <div>
                              <div className="flex items-center space-x-2 text-primary font-black text-xs uppercase tracking-widest">
                                 <Compass size={14} />
                                 <span>Nearest Facility</span>
                              </div>
                              <div className="mt-1 text-sm font-black">{nearestFacility?.name || (nearestLoading ? 'Locating nearby support...' : 'Facility unavailable')}</div>
                              <div className={`mt-1 text-[11px] ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
                                 {nearestFacility?.route
                                    ? `${nearestFacility.route.minutes} min • ${nearestFacility.route.routeProfile}`
                                    : 'Tracks the closest useful stop for your current map filter.'}
                              </div>
                           </div>
                           <ArrowRight size={18} className="text-primary mt-1" />
                        </div>
                     </button>
                  </div>
               )}

               {/* Native-style Bottom Drawer */}
               <div className={`absolute bottom-16 left-0 right-0 z-[1000] transition-all duration-400 ease-out ${sheetExpanded ? 'translate-y-0' : (selectedPOI || showHotelPicker ? 'translate-y-0' : 'translate-y-[calc(100%-120px)]')}`}>
                  <div className={`rounded-t-[32px] shadow-[0_-10px_40px_rgba(0,0,0,0.15)] flex flex-col ${darkMode ? 'bg-[#1c1c1e] border-t border-gray-800' : 'bg-white border-t border-gray-100'}`}>
                     {/* Pull Handle */}
                     <button
                        onClick={() => setSheetExpanded(!sheetExpanded)}
                        className="w-full flex justify-center py-4 cursor-grab active:cursor-grabbing"
                     >
                        <div className={`w-12 h-1.5 rounded-full ${darkMode ? 'bg-gray-600' : 'bg-gray-300'}`} />
                     </button>

                     <div className="px-6 pb-8 h-[360px] flex flex-col">
                        
                        {/* STATE 1: HOTEL PICKER */}
                        {showHotelPicker ? (
                           <div className="flex-1 flex flex-col h-full animate-in fade-in duration-300">
                              <div className="flex items-center justify-between mb-5">
                                 <div>
                                    <h3 className={`text-xl font-black ${darkMode ? 'text-white' : 'text-gray-900'}`}>Your Accommodation</h3>
                                    <p className={`text-xs mt-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Set base for accurate ETAs</p>
                                 </div>
                                 <button onClick={() => setShowHotelPicker(false)} className={`p-2.5 rounded-full ${darkMode ? 'bg-gray-800 text-gray-400 hover:text-white' : 'bg-gray-100 text-gray-500 hover:text-gray-700'}`}>
                                    <X size={18} />
                                 </button>
                              </div>

                              {myHotel && (
                                 <div className={`p-4 rounded-2xl mb-4 border-2 flex items-center justify-between shadow-sm ${darkMode ? 'bg-blue-900/20 border-blue-500/50' : 'bg-blue-50 border-blue-400'}`}>
                                    <div className="flex items-center space-x-4">
                                       <div className="bg-blue-500 p-2.5 rounded-xl text-white shadow-md shadow-blue-500/20"><Hotel size={20} /></div>
                                       <div>
                                          <p className={`text-[15px] font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>{myHotel.name}</p>
                                          <p className="text-xs text-blue-500 font-bold mt-0.5">Current Base</p>
                                       </div>
                                    </div>
                                    <button onClick={() => { setMyHotel(null); localStorage.removeItem('mulabbi_my_hotel'); }} className="px-3 py-1.5 bg-white/50 text-red-500 text-xs font-bold rounded-lg hover:bg-white transition-colors">Clear</button>
                                 </div>
                              )}

                              <h4 className={`text-xs font-bold uppercase tracking-wider mb-3 ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>Nearby Hotels</h4>
                              <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 pb-2">
                                 {hotels.filter(h => h.id !== myHotel?.id).map(hotel => (
                                    <button
                                       key={hotel.id}
                                       onClick={() => { setMyHotel(hotel); setShowHotelPicker(false); setSheetExpanded(false); }}
                                       className={`w-full flex items-center space-x-4 p-3.5 rounded-2xl border transition-all active:scale-[0.98] ${darkMode ? 'bg-[#2c2c2e] border-gray-700 hover:border-gray-600' : 'bg-white border-gray-100 hover:border-blue-200 hover:shadow-sm'}`}
                                    >
                                       <div className="p-2.5 rounded-xl bg-gray-100 text-gray-500"><Building2 size={18} /></div>
                                       <div className="flex-1 text-left">
                                          <p className={`text-sm font-bold ${darkMode ? 'text-white' : 'text-gray-800'}`}>{hotel.name}</p>
                                          <p className={`text-xs mt-0.5 line-clamp-1 ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>{hotel.description}</p>
                                       </div>
                                       <Plus size={18} className="text-gray-400" />
                                    </button>
                                 ))}
                              </div>
                           </div>

                        ) : selectedPOI ? (
                        /* STATE 2: POI DETAIL SHEET */
                           <div className="flex-1 flex flex-col h-full animate-in fade-in duration-300">
                              <div className="flex items-start justify-between mb-5">
                                 <div className="flex pr-4">
                                    <div className={`mt-1 p-3.5 rounded-2xl shadow-sm ${selectedPOICategoryInfo?.bg.replace('100', '500/10').replace('text', 'text').replace('bg-', 'bg-')}`}>
                                       {selectedPOICategoryInfo?.icon}
                                    </div>
                                    <div className="ml-4">
                                       <h2 className={`text-[22px] font-black leading-tight ${darkMode ? 'text-white' : 'text-gray-900'}`}>{selectedPOI.name}</h2>
                                       {selectedPOI.nameAr && <p className={`text-base font-arabic mt-1 opacity-80 ${darkMode ? 'text-emerald-400' : 'text-emerald-600'}`}>{selectedPOI.nameAr}</p>}
                                       {selectedPOI.description && <p className={`text-sm mt-1.5 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{selectedPOI.description}</p>}
                                    </div>
                                 </div>
                                 <button onClick={() => { setSelectedPOI(null); setSheetExpanded(false); }} className={`p-2.5 rounded-full flex-shrink-0 ${darkMode ? 'bg-gray-800 text-gray-400' : 'bg-gray-100 text-gray-500'}`}>
                                    <X size={18} />
                                 </button>
                              </div>

                              {/* Apple-style Metric Cards */}
                              {eta && (
                                 <div className={`grid grid-cols-2 gap-3 mb-5 p-4 rounded-[20px] ${darkMode ? 'bg-[#2c2c2e]' : 'bg-gray-50'}`}>
                                    <div className="flex flex-col border-r border-gray-200 dark:border-gray-700 pr-3">
                                       <span className={`text-xs font-bold uppercase tracking-wider mb-1 ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>Travel Time</span>
                                       <div className="flex items-baseline space-x-1">
                                          <span className={`text-3xl font-black ${darkMode ? 'text-white' : 'text-gray-900'}`}>{eta.minutes}</span>
                                          <span className="text-sm text-gray-500 font-bold">min</span>
                                       </div>
                                       {travelMode === 'walking' && <span className="text-[10px] text-gray-400 font-medium mt-1">👟 {eta.steps.toLocaleString()} steps</span>}
                                    </div>
                                    <div className="flex flex-col pl-1 justify-center">
                                       <span className={`text-xs font-bold uppercase tracking-wider mb-1 ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>Distance</span>
                                       <div className="flex items-baseline space-x-1">
                                          <span className={`text-2xl font-black ${darkMode ? 'text-white' : 'text-gray-900'}`}>{eta.meters}</span>
                                          <span className="text-sm text-gray-500 font-bold">m</span>
                                       </div>
                                    </div>
                                    <div className="col-span-2 mt-2 pt-2 border-t border-gray-200 dark:border-gray-700 flex justify-between items-center">
                                       <div className="flex bg-white dark:bg-gray-800 rounded-lg p-0.5 shadow-sm border border-gray-100 dark:border-gray-700">
                                          <button onClick={() => setTravelMode('walking')} className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center space-x-1 ${travelMode === 'walking' ? (darkMode ? 'bg-gray-700 text-white' : 'bg-gray-100 text-gray-900') : 'text-gray-400'}`}><Footprints size={12}/> <span>Walk</span></button>
                                          <button onClick={() => setTravelMode('driving')} className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center space-x-1 ${travelMode === 'driving' ? (darkMode ? 'bg-blue-600/50 text-white' : 'bg-blue-50 text-blue-600') : 'text-gray-400'}`}><Navigation size={12}/> <span>Drive</span></button>
                                       </div>
                                       <p className="text-[10px] text-gray-400 font-medium text-right leading-tight max-w-[50%]">from {myHotel ? myHotel.name.split(' ').slice(0, 2).join(' ') : 'Your Location'}</p>
                                    </div>
                                 </div>
                              )}

                              <div className="mt-auto pointer-events-auto">
                                 <button
                                    onClick={handleNavigate}
                                    className="w-full bg-gradient-to-r from-primary to-green-500 text-white py-4 mt-auto rounded-[20px] font-black text-lg shadow-[0_8px_20px_rgba(34,197,94,0.3)] active:scale-[0.98] transition-all flex items-center justify-center space-x-2"
                                 >
                                    <Navigation size={20} fill="currentColor" className="mr-1" />
                                    <span>START {travelMode === 'walking' ? 'WALKING' : 'DRIVING'}</span>
                                 </button>
                              </div>
                           </div>

                        ) : (
                        /* STATE 3: NEARBY PLACES (DEFAULT) */
                           <div className="flex-1 flex flex-col h-full">
                              <div className={`rounded-[24px] border p-4 mb-4 ${darkMode ? 'bg-[#2c2c2e] border-gray-700/50' : 'bg-gray-50 border-gray-100'}`}>
                                 <div className="flex items-center justify-between gap-3 mb-3">
                                    <div className="flex items-center space-x-2">
                                       <Users size={16} className="text-primary" />
                                       <h3 className={`text-sm font-black ${darkMode ? 'text-white' : 'text-gray-900'}`}>Crowd Areas</h3>
                                    </div>
                                    <button
                                       onClick={() => hasValidMapCoords(selectedCrowdArea) && setFlyTo({ lat: selectedCrowdArea.lat, lng: selectedCrowdArea.lng })}
                                       disabled={!hasValidMapCoords(selectedCrowdArea)}
                                       className={`px-3 py-1.5 rounded-xl text-[11px] font-bold ${darkMode ? 'bg-[#1c1c1e] text-gray-200 border border-gray-700' : 'bg-white text-gray-700 border border-gray-100'}`}
                                    >
                                       View on Map
                                    </button>
                                 </div>

                                 {crowdStatusLoading && crowdAreas.length === 0 ? (
                                    <div className="text-xs text-gray-500">Loading live crowd areas...</div>
                                 ) : crowdAreas.length > 0 && selectedCrowdArea ? (
                                    <>
                                       <select
                                          value={selectedCrowdArea.id}
                                          onChange={(e) => {
                                             const nextArea = crowdAreas.find((area) => area.id === e.target.value);
                                             if (!nextArea) {
                                                setSearchError('That crowd area is no longer available. Please choose another one.');
                                                return;
                                             }
                                             setSelectedCrowdAreaId(nextArea.id);
                                             if (searchError) setSearchError('');
                                          }}
                                          className={`w-full rounded-2xl border px-4 py-3 text-sm font-bold outline-none ${darkMode ? 'bg-[#1c1c1e] border-gray-700 text-white' : 'bg-white border-gray-100 text-gray-800'}`}
                                       >
                                          {crowdAreas.map((area) => (
                                             <option key={area.id} value={area.id}>
                                                {area.name}
                                             </option>
                                          ))}
                                       </select>

                                       <div className="mt-3 flex items-start justify-between gap-3">
                                          <div>
                                             <div className={`font-bold text-sm ${darkMode ? 'text-white' : 'text-gray-800'}`}>{selectedCrowdArea.name}</div>
                                             <div className="text-[11px] text-gray-500 mt-1">{selectedCrowdArea.hint}</div>
                                             <div className="text-[11px] text-gray-500 mt-2">{Math.round(selectedCrowdArea.density)}% density • {getTrendLabel(selectedCrowdArea.trend)}</div>
                                          </div>
                                          <div className={`inline-flex px-3 py-2 rounded-xl border text-[11px] font-bold ${getCrowdTone(selectedCrowdArea.riskLevel, darkMode)}`}>
                                             {getCrowdLabel(selectedCrowdArea.riskLevel)}
                                          </div>
                                       </div>
                                    </>
                                 ) : (
                                    <div className="text-xs text-gray-500">Crowd area details are temporarily unavailable.</div>
                                 )}
                              </div>

                              <div className="flex items-end justify-between mb-4 px-1">
                                 <h3 className={`text-lg font-black tracking-tight ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                                    {activeCategory === 'all' ? 'Nearby Places' : CATEGORIES.find(c => c.key === activeCategory)?.label}
                                 </h3>
                              </div>
                              
                              <div className="flex-1 overflow-y-auto no-scrollbar space-y-2.5 pb-2 px-1">
                                 {filteredPOIs.slice(0, sheetExpanded ? 100 : 4).map(poi => {
                                    const catInfo = getCatIconForPOI(poi.category);
                                    const poiEta = myHotel ? estimateETA(myHotel.lat, myHotel.lng, poi.lat, poi.lng)
                                       : userLocation ? estimateETA(userLocation.lat, userLocation.lng, poi.lat, poi.lng) : null;
                                    return (
                                       <button
                                          key={poi.id}
                                          onClick={() => { setSelectedPOI(poi); setSheetExpanded(true); setFlyTo({ lat: poi.lat, lng: poi.lng }); }}
                                          className={`w-full flex items-center p-3.5 rounded-[20px] transition-all active:scale-[0.98] border ${darkMode ? 'bg-[#2c2c2e] border-gray-700/50 hover:bg-[#3a3a3c]' : 'bg-white border-gray-100 hover:shadow-md hover:border-gray-200'}`}
                                       >
                                          <div className={`p-3 rounded-2xl flex-shrink-0 ${catInfo.bg}`}>{catInfo.icon}</div>
                                          <div className="flex-1 text-left ml-4 min-w-0">
                                             <p className={`text-[15px] font-bold truncate ${darkMode ? 'text-white' : 'text-gray-800'}`}>{poi.name}</p>
                                             {poi.description && <p className={`text-xs mt-0.5 truncate ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>{poi.description}</p>}
                                          </div>
                                          {poiEta && (
                                             <div className="ml-3 text-right">
                                                <p className={`text-sm font-black ${darkMode ? 'text-white' : 'text-gray-700'}`}>{poiEta.minutes}<span className="text-[10px] text-gray-400 ml-0.5 font-bold">m</span></p>
                                                <p className="text-[10px] text-gray-400 font-medium">{poiEta.meters}m</p>
                                             </div>
                                          )}
                                       </button>
                                    );
                                 })}
                              </div>

                              {!sheetExpanded && filteredPOIs.length > 4 && (
                                 <button
                                    onClick={() => setSheetExpanded(true)}
                                    className="w-full text-center py-3 text-sm font-bold mt-2 text-primary"
                                 >
                                    View all {filteredPOIs.length} locations <ChevronUp size={16} className="inline ml-1" />
                                 </button>
                              )}
                           </div>
                        )}

                     </div>
                     <div className="h-4" /> {/* Bottom padding */}
                  </div>
               </div>
            </>
         )}

         {/* ═══════ NAVIGATION MODE UI ═══════ */}
         {isNavigating && selectedPOI && (
            <>
               {/* Nav Header */}
               <div className={`absolute top-0 left-0 right-0 z-[1000] animate-in slide-in-from-top duration-300 `}>
                  <div className={`px-5 pt-10 pb-6 rounded-b-[32px] shadow-[0_10px_30px_rgba(0,0,0,0.15)] ${darkMode ? 'bg-[#1c1c1e]/95 backdrop-blur-xl border-b border-gray-800' : 'bg-gradient-to-br from-primary to-green-600/90 backdrop-blur-xl text-white'}`}>
                     <div className="flex items-center space-x-4">
                        <div className={`p-3.5 rounded-[20px] shadow-sm ${darkMode ? 'bg-[#2c2c2e]' : 'bg-white/20'}`}>
                           {travelMode === 'walking' ? <Footprints size={26} className={darkMode ? 'text-primary' : 'text-white'} /> : <Navigation size={26} className={darkMode ? 'text-primary' : 'text-white'} />}
                        </div>
                        <div className="flex-1 min-w-0">
                           <p className={`text-[11px] font-bold uppercase tracking-widest ${darkMode ? 'text-gray-400' : 'text-white/70'}`}>Navigating To</p>
                           <h2 className="text-xl font-black truncate text-white">{selectedPOI.name}</h2>
                        </div>
                     </div>
                  </div>
               </div>

               {/* Nav Footer */}
               <div className="absolute bottom-[76px] left-4 right-4 z-[1000] animate-in slide-in-from-bottom duration-300">
                  <div className={`p-5 rounded-[32px] shadow-[0_15px_40px_rgba(0,0,0,0.25)] flex items-center justify-between border ${darkMode ? 'bg-[#2c2c2e] border-gray-700/50' : 'bg-white border-white'}`}>
                     <div className="flex space-x-6 px-2">
                        <div className="text-center">
                           <p className={`text-3xl font-black ${darkMode ? 'text-white' : 'text-gray-900'}`}>{eta?.minutes || '--'}</p>
                           <p className={`text-[11px] font-bold tracking-wider uppercase ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>Min</p>
                        </div>
                        <div className={`w-px h-12 ${darkMode ? 'bg-gray-700' : 'bg-gray-200'}`} />
                        <div className="text-center">
                           <p className={`text-3xl font-black ${darkMode ? 'text-white' : 'text-gray-900'}`}>{eta?.meters || '--'}</p>
                           <p className={`text-[11px] font-bold tracking-wider uppercase ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>Meters</p>
                        </div>
                     </div>
                     <button
                        onClick={stopNavigation}
                        className="bg-red-500 hover:bg-red-600 text-white px-8 py-5 rounded-[24px] font-black tracking-widest text-base shadow-[0_8px_20px_rgba(239,68,68,0.3)] transition-all active:scale-95"
                     >
                        END
                     </button>
                  </div>
               </div>
            </>
         )}

      </div>
   );
};
