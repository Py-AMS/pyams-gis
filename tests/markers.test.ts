import L from 'leaflet';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClient, NavigationHandler } from '@myams/core/all';
import { createFactoryContext } from '../package/leaflet/builtinLayers';
import { setLayerOpacity } from '../package/leaflet/layers';
import {
    MARKER_ACTION_SOURCE,
    createMarker,
    createMarkersLayer,
    getMarkerAction,
    getMarkerPosition,
} from '../package/leaflet/markers';
import type { MarkersLayerConfig } from '../package/types/map';

const context = createFactoryContext({});
const layerConfig: MarkersLayerConfig = { type: 'markers', name: 'markers' };

describe('markers', () => {
    beforeEach(() => {
        vi.mocked(NavigationHandler.execute).mockClear();
    });

    it('reads the modern and legacy positions and actions', () => {
        expect(getMarkerPosition({ lat: 48, lon: 2 })?.lng).toBe(2);
        expect(getMarkerPosition({ point: { x: 2, y: 48 } })?.lat).toBe(48);
        expect(getMarkerPosition({ title: 'nowhere' })).toBeNull();
        expect(getMarkerAction({ href: '/page.html' })).toEqual({ type: 'redirect', target: '/page.html' });
    });

    it('displays a plain text tooltip, never interpreted as HTML', () => {
        const marker = createMarker({ lat: 48, lon: 2, tooltip: '<img src=x onerror=alert(1)>' }, layerConfig)!;
        const content = marker.getTooltip()?.getContent() as HTMLElement;
        expect(content).toBeInstanceOf(HTMLElement);
        expect(content.querySelector('img')).toBeNull();
        expect(content.textContent).toBe('<img src=x onerror=alert(1)>');
    });

    it('executes the marker action when it is activated', () => {
        const action = { type: 'modal' as const, target: '/marker.html' };
        const config = { id: 1, lat: 48, lon: 2, action };
        const marker = createMarker(config, layerConfig)!;
        marker.fire('click');
        expect(NavigationHandler.execute).toHaveBeenCalledWith(
            action,
            expect.objectContaining({ source: MARKER_ACTION_SOURCE, values: config }),
        );
    });

    it('groups the markers in clusters by default', async () => {
        const markers = [{ lat: 48, lon: 2 }, { lat: 48.1, lon: 2.1 }, { title: 'invalid' }];
        const clustered = await createMarkersLayer({ ...layerConfig, markers }, context);
        expect(clustered).toBeInstanceOf(L.MarkerClusterGroup);
        expect(clustered.getLayers()).toHaveLength(2);
        setLayerOpacity(clustered, 0.5);
        expect((clustered.getLayers()[0] as L.Marker).options.opacity).toBe(0.5);

        const plain = await createMarkersLayer({ ...layerConfig, markers, cluster: false }, context);
        expect(plain).not.toBeInstanceOf(L.MarkerClusterGroup);
        expect(plain.getBounds().isValid()).toBe(true);
    });

    it('loads the markers from a same-origin URL through the ApiClient', async () => {
        vi.mocked(ApiClient.get).mockResolvedValueOnce({ data: { markers: [{ lat: 45, lon: 5 }] } });
        const layer = await createMarkersLayer({ ...layerConfig, url: '/api/markers.json', cluster: false }, context);
        expect(ApiClient.get).toHaveBeenCalledWith('/api/markers.json');
        expect(layer.getLayers()).toHaveLength(1);
    });
});
