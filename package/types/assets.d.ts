/**
 * TypeScript declarations for non-JS asset imports.
 *
 * The `*.scss?inline` / `*.css?inline` imports return the compiled stylesheet (CSS) as a string,
 * ready to be injected into the DOM; images are imported as URLs (inlined as data URIs by the
 * library build).
 */
declare module '*.scss?inline' {
    const css: string;
    export default css;
}

declare module '*.css?inline' {
    const css: string;
    export default css;
}

declare module '*.png' {
    const url: string;
    export default url;
}

/** Leaflet.GridLayer.GoogleMutant: extends the global `L` (no type declarations shipped). */
declare module 'leaflet.gridlayer.googlemutant/dist/Leaflet.GoogleMutant.js';
