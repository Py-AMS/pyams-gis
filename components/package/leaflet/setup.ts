/**
 * Leaflet initialisation, shared by every component of the extension.
 *
 * - Leaflet is bundled with the extension (it is not provided by the MyAMS host), and published
 *   as `window.L`: the Leaflet plugins (markercluster, GoogleMutant) and the layer types provided
 *   by other extensions reference this global.
 * - Under Module Federation the CSS imported by a remote is not injected into the host page: the
 *   stylesheets are imported as strings and injected once in a `<style>` element.
 * - The default marker icon is resolved from the bundled images (Leaflet guesses its URL from its
 *   own stylesheet location, which does not exist here).
 */
import L from 'leaflet';
import leafletCss from 'leaflet/dist/leaflet.css?inline';
import clusterCss from 'leaflet.markercluster/dist/MarkerCluster.css?inline';
import clusterDefaultCss from 'leaflet.markercluster/dist/MarkerCluster.Default.css?inline';
import iconUrl from 'leaflet/dist/images/marker-icon.png';
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png';
import shadowUrl from 'leaflet/dist/images/marker-shadow.png';
import extensionCss from '../styles/map.scss?inline';

export const STYLES_ID = 'pyams-gis-styles';

interface LeafletWindow {
    L?: typeof L;
}

let initialized = false;

/** Publishes Leaflet as `window.L` and fixes the default icon; idempotent. */
export function setupLeaflet(): typeof L {
    if (!initialized) {
        initialized = true;
        const win = window as unknown as LeafletWindow;
        if (win.L && win.L !== L) {
            console.warn('[pyams_gis] Another Leaflet instance is already loaded as "window.L"; it is replaced.');
        }
        win.L = L;
        L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl, shadowUrl });
        // `_getIconUrl` would otherwise prefix the URLs with a path guessed from the stylesheet.
        delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
    }
    return L;
}

/** Injects the stylesheets of Leaflet, of its plugins and of the extension, once. */
export function injectStyles(): void {
    if (typeof document === 'undefined' || document.getElementById(STYLES_ID)) {
        return;
    }
    const style = document.createElement('style');
    style.id = STYLES_ID;
    style.textContent = [leafletCss, clusterCss, clusterDefaultCss, extensionCss].join('\n');
    document.head.appendChild(style);
}

export { L };
