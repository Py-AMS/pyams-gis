/**
 * Lazy loading of the Leaflet plugins: each one is only downloaded by a map using it.
 *
 * markercluster and GoogleMutant extend the global `L` when they are evaluated: `setupLeaflet()`
 * must therefore have published it first.
 */
import { setupLeaflet } from './setup';

/** Loads Leaflet.markercluster (`L.MarkerClusterGroup`). */
export async function loadMarkerCluster(): Promise<void> {
    setupLeaflet();
    await import('leaflet.markercluster');
}

/** Loads esri-leaflet. */
export function loadEsriLeaflet(): Promise<typeof import('esri-leaflet')> {
    setupLeaflet();
    return import('esri-leaflet');
}

/** Loads Proj4Leaflet (`L.Proj.CRS`) and proj4. */
export async function loadProj4Leaflet(): Promise<void> {
    setupLeaflet();
    await import('proj4');
    await import('proj4leaflet');
}

/** Loads Leaflet.GridLayer.GoogleMutant (`L.gridLayer.googleMutant`). */
export async function loadGoogleMutant(): Promise<void> {
    setupLeaflet();
    await import('leaflet.gridlayer.googlemutant/dist/Leaflet.GoogleMutant.js');
}

const GOOGLE_MAPS_SCRIPT_ID = 'pyams-gis-google-maps-api';

let googleMapsPromise: Promise<void> | null = null;

interface GoogleWindow {
    google?: { maps?: { Map?: unknown } };
}

/** Loads the Google Maps JavaScript API, once per page. */
export function loadGoogleMapsApi(apiKey: string | undefined): Promise<void> {
    if ((window as unknown as GoogleWindow).google?.maps?.Map) {
        return Promise.resolve();
    }
    if (!googleMapsPromise) {
        googleMapsPromise = new Promise<void>((resolve, reject) => {
            const script = document.createElement('script');
            script.id = GOOGLE_MAPS_SCRIPT_ID;
            const params = new URLSearchParams({ v: 'weekly' });
            if (apiKey) {
                params.set('key', apiKey);
            }
            script.src = `https://maps.googleapis.com/maps/api/js?${params.toString()}`;
            script.async = true;
            script.onload = (): void => resolve();
            script.onerror = (): void => {
                googleMapsPromise = null;
                script.remove();
                reject(new Error('Unable to load the Google Maps API'));
            };
            document.head.appendChild(script);
        });
    }
    return googleMapsPromise;
}
