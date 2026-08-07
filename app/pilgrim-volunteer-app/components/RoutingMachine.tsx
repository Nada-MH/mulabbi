import { useEffect } from "react";
import L from "leaflet";
import "leaflet-routing-machine";
import { useMap } from "react-leaflet";

interface RoutingMachineProps {
    userLocation: { lat: number; lng: number } | null;
    destination: { lat: number; lng: number } | null;
    color?: string;
    travelMode?: 'walking' | 'driving';
}

const RoutingMachine = ({ userLocation, destination, color = "#245730", travelMode = 'walking' }: RoutingMachineProps) => {
    const map = useMap();

    useEffect(() => {
        if (!map || !userLocation || !destination) return;

        let routingControl: L.Routing.Control | null = null;
        try {
            if (!L.Routing) {
                console.error("Leaflet Routing Machine is not loaded properly.");
                return;
            }

            // Determine OSRM profile based on travel mode
            const profile = travelMode === 'walking' ? 'foot' : 'driving';

            // Create the routing control
            const controlOptions: any = {
                waypoints: [
                    L.latLng(userLocation.lat, userLocation.lng),
                    L.latLng(destination.lat, destination.lng)
                ],
                routeWhileDragging: false,
                show: false, // Hide the textual instructions panel
                addWaypoints: false,
                draggableWaypoints: false,
                fitSelectedRoutes: true,
                lineOptions: {
                    styles: [{ color: color, opacity: 0.8, weight: 6 }],
                    addWaypoints: false
                },
                createMarker: function () { return null; }, // We already draw our own markers
                router: L.Routing.osrmv1({
                    serviceUrl: 'https://router.project-osrm.org/route/v1',
                    profile: profile
                })
            };

            routingControl = L.Routing.control(controlOptions);
            routingControl.addTo(map);

        } catch (err) {
            console.error("Error adding routing control:", err);
        }

        return () => {
            if (routingControl && map) {
                try {
                    map.removeControl(routingControl);
                } catch (e) {
                    // map might already be unmounted
                }
            }
        };
    }, [map, userLocation, destination, color, travelMode]);

    return null;
};

export default RoutingMachine;
