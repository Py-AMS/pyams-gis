/**
 * Resolution of the projections (CRS) of a configuration.
 *
 * Leaflet built-in projections are resolved synchronously; any other projection is created with
 * Proj4Leaflet, loaded on demand. Legacy PyAMS notations (`L.CRS.EPSG3857`,
 * `L.geoportalCRS.EPSG2154`) are accepted.
 */
import L from 'leaflet';
import { loadProj4Leaflet } from './plugins';
import type { CRSInput, ProjectedCRSConfig } from '../types/map';

/** proj4 definitions of the projections known without any configuration. */
export const PROJ4_DEFINITIONS: Record<string, string> = {
    'EPSG:2154': '+proj=lcc +lat_0=46.5 +lon_0=3 +lat_1=49 +lat_2=44 +x_0=700000 +y_0=6600000 +ellps=GRS80 '
        + '+towgs84=0,0,0,0,0,0,0 +units=m +no_defs +type=crs',
    'EPSG:27572': '+proj=lcc +lat_1=46.8 +lat_0=46.8 +lon_0=0 +k_0=0.99987742 +x_0=600000 +y_0=2200000 '
        + '+a=6378249.2 +b=6356515 +towgs84=-168,-60,320,0,0,0,0 +pm=paris +units=m +no_defs +type=crs',
};

const BUILTIN_CRS: Record<string, L.CRS> = {
    'EPSG:3857': L.CRS.EPSG3857,
    'EPSG:900913': L.CRS.EPSG3857,
    'EPSG:4326': L.CRS.EPSG4326,
    'EPSG:3395': L.CRS.EPSG3395,
    SIMPLE: L.CRS.Simple,
};

/** Number of zoom levels generated when only the projected bounds of a projection are known. */
const GENERATED_ZOOM_LEVELS = 21;

/**
 * Normalizes a projection code: `L.CRS.EPSG3857`, `L.geoportalCRS.EPSG2154`, `epsg:2154` or
 * `EPSG2154` all give `EPSG:xxxx`; `Simple` gives `SIMPLE`.
 */
export function normalizeCRSCode(code: string): string {
    const name = code.trim().split('.').pop() ?? '';
    const match = /^EPSG:?(\d+)$/i.exec(name);
    if (match) {
        return `EPSG:${match[1]}`;
    }
    return name.toUpperCase() === 'SIMPLE' ? 'SIMPLE' : name;
}

/** Returns the Leaflet built-in projection matching a configuration, if any. */
export function getBuiltinCRS(input: CRSInput | null | undefined): L.CRS | undefined {
    if (input == null) {
        return undefined;
    }
    const code = normalizeCRSCode(typeof input === 'string' ? input : input.code);
    return BUILTIN_CRS[code];
}

function generateResolutions(bounds: [[number, number], [number, number]]): number[] {
    const [[minX, minY], [maxX, maxY]] = bounds;
    const base = Math.max(maxX - minX, maxY - minY) / 256;
    return Array.from({ length: GENERATED_ZOOM_LEVELS }, (_, zoom) => base / 2 ** zoom);
}

/**
 * Resolves a projection.
 *
 * @param input Projection code or definition (`EPSG:3857` when missing).
 * @param asMapCRS The projection is used by the map itself: zoom levels resolutions are then
 *     required (given, or generated from the projected bounds).
 * @returns The Leaflet projection, or `undefined` if it cannot be resolved.
 */
export async function resolveCRS(input: CRSInput | null | undefined, asMapCRS = false): Promise<L.CRS | undefined> {
    if (input == null || input === '') {
        return undefined;
    }
    const builtin = getBuiltinCRS(input);
    if (builtin) {
        return builtin;
    }
    const config: ProjectedCRSConfig = typeof input === 'string' ? { code: input } : input;
    const code = normalizeCRSCode(config.code);
    const proj4def = config.proj4def ?? PROJ4_DEFINITIONS[code];
    if (!proj4def) {
        console.warn(`[pyams_gis] Unknown projection "${config.code}": a proj4 definition is required.`);
        return undefined;
    }
    const resolutions = config.resolutions ?? (config.bounds ? generateResolutions(config.bounds) : undefined);
    if (asMapCRS && !resolutions) {
        console.warn(`[pyams_gis] Projection "${code}" cannot be used by a map without resolutions or bounds.`);
        return undefined;
    }
    await loadProj4Leaflet();
    const options: L.Proj.ProjCRSOptions = {};
    if (resolutions) {
        options.resolutions = resolutions;
    }
    if (config.origin) {
        options.origin = config.origin;
    } else if (config.bounds) {
        options.origin = [config.bounds[0][0], config.bounds[1][1]];
    }
    if (config.bounds) {
        options.bounds = L.bounds(config.bounds[0], config.bounds[1]);
    }
    return new L.Proj.CRS(code, proj4def, options);
}
