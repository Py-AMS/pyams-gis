import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { MapView } from '../package/components/map/MapView';

vi.mock('i18next', () => ({ default: { addResourceBundle: vi.fn(), t: (key: string) => key } }));

const baseLayers = [
    { type: 'tile' as const, name: 'osm', title: 'OpenStreetMap', url: 'https://t/{z}/{x}/{y}.png' },
    { type: 'tile' as const, name: 'topo', title: 'Topo', url: 'https://o/{z}/{x}/{y}.png' },
];
const overlay = {
    type: 'markers' as const, name: 'places', title: 'Places', cluster: false,
    markers: [{ lat: 48.85, lon: 2.35, tooltip: 'Paris' }],
};

async function renderMap(props: Partial<Parameters<typeof MapView>[0]> = {}) {
    const view = render(<MapView layers={[...baseLayers, overlay]} {...props} />);
    await waitFor(() => expect(view.container.querySelector('.leaflet-container')).not.toBeNull());
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    return view;
}

describe('MapView', () => {
    it('renders an accessible map region with its visible layers', async () => {
        const { container } = await renderMap({ ariaLabel: 'Shops map' });
        expect(screen.getByRole('region', { name: 'Shops map' })).toBeTruthy();
        // first base layer + markers overlay
        expect(container.querySelectorAll('.leaflet-tile-pane .leaflet-layer')).toHaveLength(1);
        expect(container.querySelectorAll('.leaflet-marker-icon')).toHaveLength(1);
    });

    it('switches the base layer and toggles the overlays from the layers control', async () => {
        const { container } = await renderMap();
        fireEvent.click(screen.getByRole('button', { name: 'map.layers' }));
        const topo = screen.getByRole('radio', { name: 'Topo' }) as HTMLInputElement;
        fireEvent.click(topo);
        expect(topo.checked).toBe(true);
        expect(container.querySelectorAll('.leaflet-tile-pane .leaflet-layer')).toHaveLength(1);

        fireEvent.click(screen.getByRole('checkbox', { name: 'Places' }));
        expect(container.querySelectorAll('.leaflet-marker-icon')).toHaveLength(0);
    });

    it('hides the disabled controls', async () => {
        const { container } = await renderMap({
            layers: [baseLayers[0]], zoomControl: false, attributionControl: false, fullscreenControl: false,
        });
        expect(container.querySelector('.leaflet-control-zoom')).toBeNull();
        expect(container.querySelector('.leaflet-control-attribution')).toBeNull();
        expect(screen.queryByRole('button', { name: 'map.layers' })).toBeNull();
        expect(screen.queryByRole('button', { name: 'map.fullscreen' })).toBeNull();
    });

    it('falls back to a pseudo fullscreen mode', async () => {
        const { container } = await renderMap({ fullscreenControl: true });
        fireEvent.click(screen.getByRole('button', { name: 'map.fullscreen' }));
        expect(container.querySelector('.pyams-gis-map--fullscreen')).not.toBeNull();
        fireEvent.click(screen.getByRole('button', { name: 'map.exitFullscreen' }));
        expect(container.querySelector('.pyams-gis-map--fullscreen')).toBeNull();
    });

    it('reports the layers which could not be created', async () => {
        await renderMap({ layers: [baseLayers[0], { name: 'bad', title: 'Bad', type: 'unknown.type' }] });
        expect(await screen.findByText(/map\.layerError/)).toBeTruthy();
    });
});
