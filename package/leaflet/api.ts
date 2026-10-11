/**
 * Public JavaScript API of the extension, published as `window.__pyams_gis__`.
 *
 * Other MyAMS extensions (separate Module Federation remotes) cannot import the modules of this
 * one: they use this global to register their own layer types, or to reuse the Leaflet instance
 * and the helpers of the extension.
 */
import L from 'leaflet';
import { resolveCRS } from './crs';
import { toBounds, toLatLng } from './geometry';
import { setLayerOpacity } from './layers';
import { getLayerFactory, listLayerTypes, registerLayerFactory, unregisterLayerFactory } from './registry';

/** Content of `window.__pyams_gis__`. */
export interface PyAMSGisApi {
    L: typeof L;
    registerLayerFactory: typeof registerLayerFactory;
    unregisterLayerFactory: typeof unregisterLayerFactory;
    getLayerFactory: typeof getLayerFactory;
    listLayerTypes: typeof listLayerTypes;
    resolveCRS: typeof resolveCRS;
    setLayerOpacity: typeof setLayerOpacity;
    toLatLng: typeof toLatLng;
    toBounds: typeof toBounds;
}

export const GLOBAL_API_NAME = '__pyams_gis__';

/** Publishes the API of the extension; idempotent. */
export function publishApi(): PyAMSGisApi {
    const win = window as unknown as Record<string, PyAMSGisApi | undefined>;
    win[GLOBAL_API_NAME] ??= {
        L,
        registerLayerFactory,
        unregisterLayerFactory,
        getLayerFactory,
        listLayerTypes,
        resolveCRS,
        setLayerOpacity,
        toLatLng,
        toBounds,
    };
    return win[GLOBAL_API_NAME];
}
