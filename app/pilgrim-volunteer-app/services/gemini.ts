export const fetchNearbyPlaces = async (_latitude: number, _longitude: number) => {
  // Disabled browser-side Gemini SDK usage here so the pilgrim home screen
  // can render safely even when no AI proxy/key is configured.
  return null;
};
