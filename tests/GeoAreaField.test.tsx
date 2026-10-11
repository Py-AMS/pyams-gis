import React, { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClient, EventBus } from '@myams/core/all';
import L from 'leaflet';

import { GeoAreaField } from '../package/components/fields/GeoAreaField';
import { GEO_POINT_LOCATE_EVENT } from '../package/fields/geoCommon';
import { DEFAULT_AREA_TRANSFORM_URL } from '../package/fields/geoArea';
import type { GeoAreaFieldProps, GeoAreaValue } from '../package/types/geoArea';

vi.mock('i18next', () => ({ default: { addResourceBundle: vi.fn(), t: (key: string) => key } }));

const PROJECTIONS = [
    { value: 4326, label: 'WGS84' },
    { value: 2154, label: 'Lambert 93' },
];
const MAP = {
    layers: [{ type: 'tile' as const, name: 'osm', title: 'OSM', url: 'https://t/{z}/{x}/{y}.png' }],
    center: { lat: 45, lon: 5 },
    zoom: 6,
};

// Leaflet maps created by the tests
const maps: L.Map[] = [];
L.Map.addInitHook(function capture(this: L.Map) {
    maps.push(this);
});

function renderField(initial: Partial<GeoAreaValue> | undefined, props: Partial<GeoAreaFieldProps> = {}) {
    const onChange = vi.fn();
    const Harness: React.FC = () => {
        const [value, setValue] = useState<unknown>(initial);
        return (
            <GeoAreaField
                name="form.widgets.area"
                value={value}
                onChange={(next) => {
                    onChange(next);
                    setValue(next);
                }}
                projections={PROJECTIONS}
                defaultProjection={4326}
                map={MAP}
                {...props}
            />
        );
    };
    return { ...render(<Harness />), onChange };
}

const input = (key: string): HTMLInputElement => screen.getByLabelText(new RegExp(`^geoArea.${key}`)) as HTMLInputElement;
const projection = (): HTMLSelectElement => screen.getByLabelText(/^geoPoint.projection/) as HTMLSelectElement;

async function openMap(): Promise<{ dialog: HTMLElement; map: L.Map }> {
    fireEvent.click(screen.getByRole('button', { name: 'geoPoint.selectOnMap' }));
    const dialog = await screen.findByRole('dialog');
    const useExtent = screen.getByRole('button', { name: 'geoArea.useExtent' });
    await waitFor(() => expect(useExtent).toHaveProperty('disabled', false));
    return { dialog, map: maps[maps.length - 1] };
}

describe('GeoAreaField', () => {
    // jsdom provides no SVG renderer to Leaflet: the area rectangle is stubbed
    let rectangle: ReturnType<typeof vi.spyOn>;
    let rectangles: Array<{ bounds: L.LatLngBounds; remove: ReturnType<typeof vi.fn> }>;

    beforeEach(() => {
        vi.mocked(ApiClient.post).mockReset();
        rectangles = [];
        rectangle = vi.spyOn(L, 'rectangle').mockImplementation(((bounds: L.LatLngBounds) => {
            const layer = {
                bounds,
                remove: vi.fn(),
                addTo: vi.fn(() => layer),
                setBounds: vi.fn((next: L.LatLngBounds) => {
                    layer.bounds = next;
                    return layer;
                }),
            };
            rectangles.push(layer);
            return layer;
        }) as unknown as typeof L.rectangle);
    });

    afterEach(() => {
        rectangle.mockRestore();
        document.body.classList.remove('modal-open');
    });

    it('is rendered in a fieldset, the four coordinates and the projection stacked', () => {
        renderField({ x1: '1', y1: '2', x2: '3', y2: '4', projection: '4326' }, { legend: 'Area', required: true });
        const fieldset = screen.getByRole('group', { name: 'Area' });
        const inputs = Array.from(fieldset.querySelectorAll('input, select')).map((element) => element.getAttribute('name') ?? element.id);
        expect(inputs).toEqual(['x1', 'y1', 'x2', 'y2', 'projection'].map((key) => `form.widgets.area.widgets.${key}`));
        expect(input('x1').id).toBe('field-form.widgets.area');
        expect(input('y2').value).toBe('4');
        expect([input('x1'), input('y2'), projection()].every((element) => element.required)).toBe(true);
    });

    it('transforms the area when the projection is changed, and clears the coordinates only', async () => {
        vi.mocked(ApiClient.post).mockResolvedValue({
            data: { status: 'success', area: { x1: 700000, y1: 6600000, x2: 650000, y2: 6900000 }, srid: 2154 },
        });
        const { onChange } = renderField({ x1: '2', y1: '45', x2: '3', y2: '48', projection: '4326' });
        fireEvent.change(projection(), { target: { value: '2154' } });
        // Corners are reordered: x1/y1 is the west/south corner
        await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({
            x1: '650000', y1: '6600000', x2: '700000', y2: '6900000', projection: '2154',
        }));
        expect(ApiClient.post).toHaveBeenCalledWith(DEFAULT_AREA_TRANSFORM_URL, {
            area: { x1: 2, y1: 45, x2: 3, y2: 48 }, from_srid: 4326, to_srid: 2154,
        });
        fireEvent.click(screen.getByRole('button', { name: 'geoPoint.clear' }));
        expect(onChange).toHaveBeenLastCalledWith({ x1: '', y1: '', x2: '', y2: '', projection: '2154' });
    });

    it('draws an area with two clicks on the map, accepted into the fields', async () => {
        const { onChange } = renderField(undefined);
        const { dialog, map } = await openMap();
        const accept = screen.getByRole('button', { name: 'geoPoint.accept' });
        expect(accept).toHaveProperty('disabled', true);
        act(() => {
            map.fire('click', { latlng: L.latLng(48, 3) });
        });
        expect(dialog.querySelectorAll('.leaflet-marker-icon')).toHaveLength(1);
        expect(screen.getByText('geoArea.secondCornerHint')).toBeTruthy();
        expect(accept).toHaveProperty('disabled', true);
        act(() => {
            map.fire('click', { latlng: L.latLng(45, 2) });
        });
        // The first corner marker is replaced by the two draggable corners
        expect(dialog.querySelectorAll('.leaflet-marker-icon')).toHaveLength(2);
        expect(rectangles).toHaveLength(1);
        expect(rectangle.mock.calls[0][1]).toMatchObject({ interactive: false });
        fireEvent.click(accept);
        await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ x1: '2', y1: '45', x2: '3', y2: '48', projection: '4326' }));
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('opens the map on the current area, transformed into WGS84', async () => {
        vi.mocked(ApiClient.post).mockResolvedValue({
            data: { status: 'success', area: { x1: 2, y1: 45, x2: 3, y2: 48 }, srid: 4326 },
        });
        renderField({ x1: '650000', y1: '6600000', x2: '700000', y2: '6900000', projection: '2154' });
        const { dialog } = await openMap();
        expect(ApiClient.post).toHaveBeenCalledWith(DEFAULT_AREA_TRANSFORM_URL, {
            area: { x1: 650000, y1: 6600000, x2: 700000, y2: 6900000 }, from_srid: 2154, to_srid: 4326,
        });
        const corners = Array.from(dialog.querySelectorAll<HTMLElement>('.leaflet-marker-icon')).map((marker) => marker.title);
        expect(corners).toEqual(['geoArea.northWest', 'geoArea.southEast']);
        expect(rectangles[0].bounds.toBBoxString()).toBe('2,45,3,48');
        const markers: L.LatLng[] = [];
        maps[maps.length - 1].eachLayer((layer) => {
            if (layer instanceof L.Marker) {
                markers.push(layer.getLatLng());
            }
        });
        // Top-left (x1, y2) and bottom-right (x2, y1)
        expect(markers.map(({ lat, lng }) => [lat, lng])).toEqual([[48, 2], [45, 3]]);
    });

    it('selects the bounds of a locate event, else the extent of its GeoJSON result', async () => {
        const geoJSON = vi.spyOn(L, 'geoJSON').mockImplementation((() => {
            const layer = { remove: vi.fn(), addTo: vi.fn(() => layer), getBounds: () => L.latLngBounds([46, 4], [47, 6]) };
            return layer;
        }) as unknown as typeof L.geoJSON);
        try {
            const { onChange } = renderField(undefined);
            await openMap();
            act(() => EventBus.emit(GEO_POINT_LOCATE_EVENT, { bounds: [[45, 2], [48, 3]] }));
            expect(rectangles[0].bounds.toBBoxString()).toBe('2,45,3,48');
            act(() => EventBus.emit(GEO_POINT_LOCATE_EVENT, { geojson: { type: 'Polygon', coordinates: [] } }));
            expect(rectangles[0].bounds.toBBoxString()).toBe('4,46,6,47');
            fireEvent.click(screen.getByRole('button', { name: 'geoPoint.accept' }));
            await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ x1: '4', y1: '46', x2: '6', y2: '47', projection: '4326' }));
        } finally {
            geoJSON.mockRestore();
        }
    });

    it('is registered with its submission serializer and validation hooks', () => {
        expect(GeoAreaField.getSubmittedValues({ x1: '1', y1: '2', x2: '3', y2: '4', projection: '4326' }, { name: 'a' }))
            .toMatchObject({ 'a.widgets.x1': '1', 'a.widgets.y2': '4', 'a-empty-marker': '1' });
        expect(GeoAreaField.isEmptyValue({ x1: '1', projection: '4326' })).toBe(true);
        expect(GeoAreaField.validateValue({ x1: '1', projection: '4326' }, { t: (key: string) => key })).toEqual(['geoArea.incomplete']);
    });
});
