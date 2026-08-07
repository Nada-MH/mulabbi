import React, { useEffect, useState } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMapEvents, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import RoutingMachine from './RoutingMachine';
import { MapPin, User, Plus, Home, Flame, Users, Navigation, Droplets, DoorOpen, Building2, Stethoscope } from 'lucide-react';
import { renderToStaticMarkup } from 'react-dom/server';

// Fix for default Leaflet icons in Webpack/Vite
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
  iconUrl: icon,
  shadowUrl: iconShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41]
});
L.Marker.prototype.options.icon = DefaultIcon;

export interface MapMarker {
  id: string;
  type: 'user' | 'health' | 'hotel' | 'service' | 'target' | 'hazard' | 'gate' | 'clinic' | 'water' | 'wc' | 'mosque';
  lat: number;
  lng: number;
  label?: string;
}

export interface MapZone {
  id: string;
  lat: number;
  lng: number;
  radius: number; // in meters
  type: 'heat' | 'crowd';
  intensity: 'high' | 'medium';
}

interface MapComponentProps {
  heightClass?: string;
  markers: MapMarker[];
  zones?: MapZone[];
  showRoute?: boolean;
  routeTargetId?: string;
  routeColor?: string;
  travelMode?: 'walking' | 'driving';
  onLocationFound?: (lat: number, lng: number) => void;
  showHeatmap?: boolean;
  onMarkerClick?: (marker: MapMarker) => void;
  flyToCoords?: { lat: number; lng: number } | null;
}

// Component to handle user location
const LocationMarker = ({ onLocationFound }: { onLocationFound?: (lat: number, lng: number) => void }) => {
  const [position, setPosition] = useState<L.LatLng | null>(null);
  const map = useMapEvents({
    click() {
      map.locate();
    },
    locationfound(e) {
      setPosition(e.latlng);
      map.flyTo(e.latlng, map.getZoom());
      if (onLocationFound) onLocationFound(e.latlng.lat, e.latlng.lng);
    },
  });

  useEffect(() => {
    map.locate();
  }, [map]);

  return position === null ? null : (
    <Marker position={position} icon={createCustomIcon(<User size={16} className="text-white" />, 'bg-primary')}>
      <Popup>You are here</Popup>
    </Marker>
  );
}

// Component to fly to coords
const FlyToHandler = ({ coords }: { coords: { lat: number; lng: number } | null }) => {
  const map = useMap();
  useEffect(() => {
    if (!coords) return;
    if (!Number.isFinite(coords.lat) || !Number.isFinite(coords.lng)) return;
    try {
      map.flyTo([coords.lat, coords.lng], 17, { duration: 1 });
    } catch (error) {
      console.error('Map flyTo failed:', coords, error);
    }
  }, [coords, map]);
  return null;
};

// Helper to create custom icons
const createCustomIcon = (iconNode: React.ReactNode, bgColor: string = 'bg-white', size: number = 32) => {
  const html = renderToStaticMarkup(
    <div className={`flex items-center justify-center rounded-full shadow-lg border-2 border-white ${bgColor}`}
      style={{ width: size, height: size }}>
      {iconNode}
    </div>
  );
  return L.divIcon({
    html: html,
    className: 'custom-icon-marker',
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size]
  });
};

// Icon mapping for marker types
const getMarkerIcon = (type: MapMarker['type']) => {
  switch (type) {
    case 'gate':
      return createCustomIcon(<DoorOpen size={16} className="text-white" />, 'bg-amber-500', 30);
    case 'clinic':
    case 'health':
      return createCustomIcon(<Plus size={16} className="text-white" strokeWidth={4} />, 'bg-red-500', 30);
    case 'hotel':
      return createCustomIcon(<Building2 size={16} className="text-white" />, 'bg-blue-600', 30);
    case 'water':
      return createCustomIcon(<Droplets size={16} className="text-white" />, 'bg-cyan-500', 28);
    case 'wc':
      return createCustomIcon(<span className="text-white text-[10px] font-black">WC</span>, 'bg-violet-500', 26);
    case 'mosque':
      return createCustomIcon(<span className="text-white text-sm">🕌</span>, 'bg-emerald-600', 30);
    case 'target':
      return createCustomIcon(<MapPin size={20} className="text-white fill-current" />, 'bg-green-600', 36);
    case 'hazard':
      return createCustomIcon(<span className="text-white font-bold text-lg">!</span>, 'bg-orange-500 animate-pulse', 32);
    case 'service':
      return createCustomIcon(<MapPin size={16} className="text-gray-600" />, 'bg-white', 28);
    default:
      return createCustomIcon(<MapPin size={16} className="text-gray-600" />, 'bg-white', 28);
  }
};

export const MapComponent: React.FC<MapComponentProps> = ({
  heightClass = "h-full",
  markers,
  zones = [],
  showRoute = false,
  routeTargetId,
  routeColor = "#245730",
  travelMode = 'walking',
  onLocationFound,
  onMarkerClick,
  flyToCoords,
}) => {

  const userMarker = markers.find(m => m.type === 'user');
  const targetMarker = routeTargetId ? markers.find(m => m.id === routeTargetId) : null;
  const initialCenter: [number, number] = userMarker ? [userMarker.lat, userMarker.lng] : [21.4225, 39.8262];

  return (
    <div className={`relative w-full ${heightClass} overflow-hidden z-0`}>
      <MapContainer
        center={initialCenter}
        zoom={16}
        style={{ height: '100%', width: '100%' }}
        scrollWheelZoom={true}
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* Fly to handler */}
        <FlyToHandler coords={flyToCoords || null} />

        {/* Heatmap/Crowd Zones */}
        {zones.map(zone => (
          <Circle
            key={zone.id}
            center={[zone.lat, zone.lng]}
            radius={zone.radius}
            pathOptions={{
              color: zone.type === 'heat' ? 'orange' : 'red',
              fillColor: zone.type === 'heat' ? 'orange' : 'red',
              fillOpacity: 0.35,
              stroke: false
            }}
          />
        ))}

        {/* Markers */}
        {markers.map((marker) => {
          if (marker.type === 'user') return null;

          return (
            <Marker
              key={marker.id}
              position={[marker.lat, marker.lng]}
              icon={getMarkerIcon(marker.type)}
              eventHandlers={{
                click: () => onMarkerClick?.(marker),
              }}
            >
              {marker.label && <Popup>{marker.label}</Popup>}
            </Marker>
          );
        })}

        {/* Routing */}
        {showRoute && userMarker && targetMarker && (
          <RoutingMachine
            userLocation={{ lat: userMarker.lat, lng: userMarker.lng }}
            destination={{ lat: targetMarker.lat, lng: targetMarker.lng }}
            color={routeColor}
            travelMode={travelMode}
          />
        )}

        {/* User Location Handler */}
        {!userMarker && <LocationMarker onLocationFound={onLocationFound} />}

      </MapContainer>
    </div>
  );
};
