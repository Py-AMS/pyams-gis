import L from 'leaflet';
import { beforeAll, describe, expect, it } from 'vitest';
import {
    GEOPORTAL_WMS_URL,
    createFactoryContext,
    getCommonOptions,
    getGeoportalWMTSUrl,
    registerBuiltinLayers,
    renderTemplate,
} from '../package/leaflet/builtinLayers';
import { createLayer, setLayerOpacity } from '../package/leaflet/layers';

const context = createFactoryContext({});

describe('built-in layers', () => {
    beforeAll(() => registerBuiltinLayers());

    it('maps the shared layer properties to Leaflet options', () => {
        const options = getCommonOptions({
            name: 'osm', minZoom: 3, maxZoom: 18, opacity: 0.5,
            bounds: { south: 42, west: -5, north: 51, east: 8 }, options: { detectRetina: true },
        });
        expect(options).toMatchObject({ minZoom: 3, maxZoom: 18, opacity: 0.5, detectRetina: true });
        expect(options.bounds).toBeInstanceOf(L.LatLngBounds);
        expect('zIndex' in options).toBe(false);
    });

    it('escapes the feature properties inserted in a popup template', () => {
        expect(renderTemplate('<b>{ NAME }</b> {missing}', { NAME: '<script>' }))
            .toBe('<b>&lt;script&gt;</b> ');
    });

    it('builds the Géoplateforme WMTS URL template', () => {
        const url = getGeoportalWMTSUrl({ type: 'geoportal', name: 'ign', layer: 'GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2' });
        expect(url).toContain('https://data.geopf.fr/wmts?');
        expect(url).toContain('LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2');
        expect(url).toContain('TILEMATRIXSET=PM');
        expect(url).toMatch(/TILEMATRIX=\{z\}&TILEROW=\{y\}&TILECOL=\{x\}$/);
        expect(getGeoportalWMTSUrl({ type: 'geoportal', name: 'p', layer: 'X', apiKey: 'k' }))
            .toContain('/private/wmts?');
    });

    it('creates tile, WMS and Géoportail layers', async () => {
        const tile = await createLayer({ type: 'tile', name: 'osm', url: 'https://t/{z}/{x}/{y}.png', maxZoom: 17 }, context);
        expect(tile).toBeInstanceOf(L.TileLayer);
        expect((tile as L.TileLayer).options.maxZoom).toBe(17);

        const wms = await createLayer({ type: 'wms', name: 'w', url: 'https://w/wms', layers: 'a,b' }, context);
        expect(wms).toBeInstanceOf(L.TileLayer.WMS);
        expect((wms as L.TileLayer.WMS).wmsParams).toMatchObject({ layers: 'a,b', transparent: true });

        const wmsGeoportal = await createLayer(
            { factory: 'MyAMS.gis.factory.Geoportal.WMS', name: 'ign', layer: 'ORTHOIMAGERY.ORTHOPHOTOS' },
            context,
        );
        expect(wmsGeoportal).toBeInstanceOf(L.TileLayer.WMS);
        expect((wmsGeoportal as unknown as { _url: string })._url).toBe(GEOPORTAL_WMS_URL);
    });

    it('creates GeoJSON layers and changes their opacity', async () => {
        const data = { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[2, 48], [3, 49]] } };
        const layer = await createLayer({ type: 'geojson', name: 'g', data, opacity: 0.4 }, context) as L.GeoJSON;
        const path = layer.getLayers()[0] as L.Polyline;
        expect(path.options.opacity).toBe(0.4);
        setLayerOpacity(layer, 0.8);
        expect(path.options.opacity).toBe(0.8);
    });
});
