import L from 'leaflet';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExtensionLoader } from '@myams/core/all';
import { createFactoryContext, registerBuiltinLayers } from '../package/leaflet/builtinLayers';
import { createLayer, UnknownLayerTypeError } from '../package/leaflet/layers';
import {
    GLOBAL_REGISTRY_NAME,
    getLayerFactory,
    listLayerTypes,
    normalizeLayerConfig,
    registerLayerFactory,
    unregisterLayerFactory,
} from '../package/leaflet/registry';

const globalWindow = window as unknown as Record<string, unknown>;

describe('layer factories registry', () => {
    afterEach(() => {
        delete globalWindow[GLOBAL_REGISTRY_NAME];
        unregisterLayerFactory('test.layer');
    });

    it('converts the legacy PyAMS layer configurations', () => {
        expect(normalizeLayerConfig({ name: 'osm', factory: 'MyAMS.gis.factory.TileLayer' }).type).toBe('tile');
        const google = normalizeLayerConfig({ name: 'g', factory: 'MyAMS.gis.factory.Google', type: 'satellite' });
        expect(google).toMatchObject({ type: 'google', mapType: 'satellite' });
        const geoportal = normalizeLayerConfig({ name: 'ign', factory: 'MyAMS.gis.factory.Geoportal.WMS' });
        expect(geoportal).toMatchObject({ type: 'geoportal', service: 'wms' });
        const modern = { name: 'osm', type: 'tile', url: 'x' };
        expect(normalizeLayerConfig(modern)).toBe(modern);
    });

    it('finds the factories registered locally or through the global registry', () => {
        const local = vi.fn(() => null);
        registerLayerFactory('test.layer', local);
        expect(getLayerFactory('test.layer')).toBe(local);
        const external = vi.fn(() => null);
        globalWindow[GLOBAL_REGISTRY_NAME] = { 'external.layer': external };
        expect(getLayerFactory('external.layer')).toBe(external);
        expect(listLayerTypes()).toEqual(expect.arrayContaining(['test.layer', 'external.layer']));
    });

    it('loads the extension providing an unknown layer type', async () => {
        registerBuiltinLayers();
        const context = createFactoryContext({});
        const layer = L.layerGroup();
        vi.mocked(ExtensionLoader.loadExtension).mockImplementationOnce(async () => {
            globalWindow[GLOBAL_REGISTRY_NAME] = { 'external.layer': () => layer };
        });
        await expect(createLayer({ name: 'ext', type: 'external.layer', extension: '@acme/maps' }, context))
            .resolves.toBe(layer);
        expect(ExtensionLoader.loadExtension).toHaveBeenCalledWith('@acme/maps');
        await expect(createLayer({ name: 'none', type: 'missing.layer' }, context))
            .rejects.toBeInstanceOf(UnknownLayerTypeError);
    });
});
