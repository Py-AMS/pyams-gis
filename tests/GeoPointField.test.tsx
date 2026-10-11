import React, { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClient, EventBus, ExtensionLoader } from '@myams/core/all';
import L from 'leaflet';

import { GeoPointField } from '../package/components/fields/GeoPointField';
import { DEFAULT_TRANSFORM_URL, GEO_POINT_LOCATE_EVENT } from '../package/fields/geoPoint';
import type { GeoPointFieldProps, GeoPointValue } from '../package/types/geoPoint';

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

function renderField(initial: Partial<GeoPointValue> | undefined, props: Partial<GeoPointFieldProps> = {}) {
    const onChange = vi.fn();
    const Harness: React.FC = () => {
        const [value, setValue] = useState<unknown>(initial);
        return (
            <GeoPointField
                name="form.widgets.position"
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
    const view = render(<Harness />);
    return { ...view, onChange };
}

const longitude = (): HTMLInputElement => screen.getByLabelText(/^geoPoint.longitude/) as HTMLInputElement;
const latitude = (): HTMLInputElement => screen.getByLabelText(/^geoPoint.latitude/) as HTMLInputElement;
const projection = (): HTMLSelectElement => screen.getByLabelText(/^geoPoint.projection/) as HTMLSelectElement;

describe('GeoPointField', () => {
    beforeEach(() => {
        vi.mocked(ApiClient.post).mockReset();
        vi.mocked(ExtensionLoader.resolve).mockClear();
    });

    afterEach(() => {
        document.body.classList.remove('modal-open');
    });

    it('renders the coordinates and a native projection selector when ReactSelect is unavailable', async () => {
        renderField({ longitude: '2.35', latitude: '48.85', projection: '4326' });
        expect(longitude().value).toBe('2.35');
        expect(latitude().id).toBe('field-form.widgets.position');
        expect(latitude().name).toBe('form.widgets.position.widgets.latitude');
        expect(projection().value).toBe('4326');
        await waitFor(() => expect(ExtensionLoader.resolve).toHaveBeenCalledWith('form.react-select'));
    });

    it('is rendered in a fieldset, latitude, longitude and projection stacked, with the actions after the projection', () => {
        renderField(undefined, { legend: 'Position', required: true });
        const fieldset = screen.getByRole('group', { name: 'Position' });
        expect(fieldset.tagName).toBe('FIELDSET');
        const inputs = Array.from(fieldset.querySelectorAll('input, select')).map((element) => element.getAttribute('name') ?? element.id);
        expect(inputs).toEqual([
            'form.widgets.position.widgets.latitude',
            'form.widgets.position.widgets.longitude',
            'form.widgets.position.widgets.projection',
        ]);
        const actions = screen.getByRole('group', { name: 'geoPoint.actions' });
        expect(fieldset.querySelector('select')?.closest('.d-flex')?.contains(actions)).toBe(true);
    });

    it('uses the ReactSelect component when it is available', async () => {
        const ReactSelectStub = vi.fn((props: Record<string, unknown>) => <div data-testid="react-select" data-value={String(props.value)} />);
        vi.mocked(ExtensionLoader.resolve).mockResolvedValueOnce(ReactSelectStub);
        renderField({ longitude: '', latitude: '', projection: '2154' });
        const select = await screen.findByTestId('react-select');
        expect(select.dataset.value).toBe('2154');
        expect(ReactSelectStub.mock.calls.at(-1)?.[0]).toMatchObject({
            name: 'form.widgets.position.widgets.projection',
            options: [{ value: '4326', label: 'WGS84' }, { value: '2154', label: 'Lambert 93' }],
        });
    });

    it('clears the coordinates but keeps the projection', () => {
        const { onChange } = renderField({ longitude: '652000', latitude: '6862000', projection: '2154' });
        fireEvent.click(screen.getByRole('button', { name: 'geoPoint.clear' }));
        expect(onChange).toHaveBeenLastCalledWith({ longitude: '', latitude: '', projection: '2154' });
        expect(projection().value).toBe('2154');
    });

    it('transforms the coordinates when the projection is changed', async () => {
        vi.mocked(ApiClient.post).mockResolvedValue({
            data: { status: 'success', point: { longitude: '652000.123', latitude: '6862000.456' }, srid: 2154 },
        });
        const { onChange } = renderField({ longitude: '2.35', latitude: '48.85', projection: '4326' });
        fireEvent.change(projection(), { target: { value: '2154' } });
        await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({
            longitude: '652000.123', latitude: '6862000.456', projection: '2154',
        }));
        expect(ApiClient.post).toHaveBeenCalledWith(DEFAULT_TRANSFORM_URL, {
            point: { longitude: 2.35, latitude: 48.85 }, from_srid: 4326, to_srid: 2154,
        });
    });

    it('keeps the previous projection and alerts when the transformation fails', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.mocked(ApiClient.post).mockRejectedValue(new Error('boom'));
        const { onChange } = renderField({ longitude: '2.35', latitude: '48.85', projection: '4326' });
        fireEvent.change(projection(), { target: { value: '2154' } });
        expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'geoPoint.transformError');
        expect(onChange).not.toHaveBeenCalled();
        expect(projection().value).toBe('4326');
    });

    it('only changes the projection when there are no coordinates', () => {
        const { onChange } = renderField(undefined);
        fireEvent.change(projection(), { target: { value: '2154' } });
        expect(onChange).toHaveBeenLastCalledWith({ longitude: '', latitude: '', projection: '2154' });
        expect(ApiClient.post).not.toHaveBeenCalled();
    });

    it('can forbid typing the coordinates', () => {
        renderField(undefined, { coordinatesReadOnly: true });
        expect(longitude().readOnly).toBe(true);
        expect(latitude().readOnly).toBe(true);
        expect(screen.getByRole('button', { name: 'geoPoint.selectOnMap' })).toHaveProperty('disabled', false);
    });

    it('selects a position on the map, accepted into the fields', async () => {
        const { onChange } = renderField(undefined);
        fireEvent.click(screen.getByRole('button', { name: 'geoPoint.selectOnMap' }));
        const dialog = await screen.findByRole('dialog');
        expect(document.body.classList.contains('modal-open')).toBe(true);
        const accept = screen.getByRole('button', { name: 'geoPoint.accept' });
        expect(accept).toHaveProperty('disabled', true);
        const useCenter = screen.getByRole('button', { name: 'geoPoint.useCenter' });
        await waitFor(() => expect(useCenter).toHaveProperty('disabled', false));
        fireEvent.click(useCenter);
        expect(dialog.querySelectorAll('.leaflet-marker-icon')).toHaveLength(1);
        fireEvent.click(accept);
        await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ longitude: '5', latitude: '45', projection: '4326' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(document.body.classList.contains('modal-open')).toBe(false);
    });

    it('opens the map on the current position, and closes it with Escape without change', async () => {
        vi.mocked(ApiClient.post).mockResolvedValue({
            data: { status: 'success', point: { longitude: 2.35, latitude: 48.85 }, srid: 4326 },
        });
        const { onChange } = renderField({ longitude: '652000', latitude: '6862000', projection: '2154' });
        fireEvent.click(screen.getByRole('button', { name: 'geoPoint.selectOnMap' }));
        const dialog = await screen.findByRole('dialog');
        expect(ApiClient.post).toHaveBeenCalledWith(DEFAULT_TRANSFORM_URL, {
            point: { longitude: 652000, latitude: 6862000 }, from_srid: 2154, to_srid: 4326,
        });
        await waitFor(() => expect(dialog.querySelectorAll('.leaflet-marker-icon')).toHaveLength(1));

        const documentListener = vi.fn();
        document.addEventListener('keydown', documentListener);
        act(() => {
            fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
        });
        document.removeEventListener('keydown', documentListener);
        expect(documentListener).not.toHaveBeenCalled();
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(onChange).not.toHaveBeenCalled();
    });

    it('displays an overlay over the map, and moves to the position of a locate event', async () => {
        const { onChange } = renderField(undefined, {
            mapOverlay: { components: [{ component: 'my.search' }], position: 'topleft' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'geoPoint.selectOnMap' }));
        const dialog = await screen.findByRole('dialog');
        const overlay = await waitFor(() => {
            const element = dialog.querySelector('.leaflet-top.leaflet-left .pyams-gis-geopoint-modal__overlay [data-component="my.search"]');
            expect(element).not.toBeNull();
            return element as HTMLElement;
        });
        expect(overlay.dataset.extraProps).toBe('geoPoint');

        act(() => EventBus.emit(GEO_POINT_LOCATE_EVENT, { target: 'other.field', position: { lat: 1, lon: 1 } }));
        expect(dialog.querySelectorAll('.leaflet-marker-icon')).toHaveLength(0);
        act(() => EventBus.emit(GEO_POINT_LOCATE_EVENT, { target: 'form.widgets.position', position: { lat: 48.85, lon: 2.35 } }));
        expect(dialog.querySelectorAll('.leaflet-marker-icon')).toHaveLength(1);
        fireEvent.click(screen.getByRole('button', { name: 'geoPoint.accept' }));
        await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ longitude: '2.35', latitude: '48.85', projection: '4326' }));
    });

    it('displays the GeoJSON result of a locate event, replaced by the next one', async () => {
        // jsdom provides no SVG renderer to Leaflet: the result layers are stubbed
        const layers: Array<{ data: unknown; remove: ReturnType<typeof vi.fn> }> = [];
        const geoJSON = vi.spyOn(L, 'geoJSON').mockImplementation(((data: unknown) => {
            const layer = {
                data,
                remove: vi.fn(),
                addTo: vi.fn(() => layer),
                getBounds: () => L.latLngBounds([48, 2], [49, 3]),
            };
            layers.push(layer);
            return layer;
        }) as unknown as typeof L.geoJSON);
        try {
            renderField(undefined);
            fireEvent.click(screen.getByRole('button', { name: 'geoPoint.selectOnMap' }));
            const dialog = await screen.findByRole('dialog');
            await waitFor(() => expect(screen.getByRole('button', { name: 'geoPoint.useCenter' })).toHaveProperty('disabled', false));
            const polygon = { type: 'Polygon', coordinates: [[[2, 48], [3, 48], [3, 49], [2, 48]]] };
            act(() => EventBus.emit(GEO_POINT_LOCATE_EVENT, { geojson: polygon }));
            expect(layers).toHaveLength(1);
            expect(layers[0].data).toBe(polygon);
            expect(geoJSON.mock.calls[0][1]).toMatchObject({ interactive: false });
            expect(dialog.querySelectorAll('.leaflet-marker-icon')).toHaveLength(0);

            const next = { type: 'Point', coordinates: [5, 45] };
            vi.mocked(ApiClient.get).mockResolvedValueOnce({ data: next });
            act(() => EventBus.emit(GEO_POINT_LOCATE_EVENT, { geojsonUrl: '/api/result.json' }));
            expect(layers[0].remove).toHaveBeenCalled();
            await waitFor(() => expect(layers).toHaveLength(2));
            expect(layers[1].data).toEqual(next);
            expect(ApiClient.get).toHaveBeenCalledWith('/api/result.json');
        } finally {
            geoJSON.mockRestore();
        }
    });

    it('marks the coordinates and the projection as required only when the field is required', () => {
        const { unmount } = renderField(undefined, { required: true });
        expect([latitude(), longitude(), projection()].every((input) => input.required)).toBe(true);
        unmount();
        renderField(undefined);
        expect([latitude(), longitude(), projection()].some((input) => input.required)).toBe(false);
        expect(document.querySelector('.myams-form-required')).toBeNull();
    });

    it('exposes its validation hooks', () => {
        expect(GeoPointField.isEmptyValue).toBeTypeOf('function');
        expect(GeoPointField.validateValue).toBeTypeOf('function');
    });

    it('is registered with its submission serializer', () => {
        expect(GeoPointField.getSubmittedValues({ longitude: '1', latitude: '2', projection: '4326' }, { name: 'p' }))
            .toMatchObject({ 'p.widgets.longitude': '1', 'p-empty-marker': '1' });
    });
});
