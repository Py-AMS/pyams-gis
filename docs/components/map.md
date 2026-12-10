# `pyams_gis.map` — Leaflet map

| | |
| --- | --- |
| **Registry key** | `pyams_gis.map` |
| **Extension** | `@pyams/gis` (exposed module `./MapView`) |
| **Source** | `components/package/components/map/MapView.tsx` |

## Description

Displays an interactive [Leaflet](https://leafletjs.com) map built from a list of **layers**,
entirely described by the server JSON configuration.

- **Base layers and overlays** — every layer is either a *base layer* (only one displayed at a
  time) or an *overlay* (displayed on top, independently toggled). Markers layers are overlays by
  default, every other layer type is a base layer unless `isOverlay: true` is set.
- **Layers selector** — when the map has several base layers, or at least one overlay, a button
  in the top-right corner opens a panel to choose the base layer (radio buttons), to show / hide
  the overlays (checkboxes) and to change their opacity (slider, `opacityControl`).
- **Navigation** — zoom buttons, scale, mouse wheel, keyboard, drag and the touch gestures
  (pinch-zoom, one-finger move) of Leaflet; each one may be disabled.
- **Full screen** — optional button using the Fullscreen API, with a *pseudo full screen*
  fallback (fixed position, over the whole viewport) when the API is unavailable (iOS Safari…).
- **Initial position** — `bounds`, or `center` + `zoom`; when neither is set, the view is fitted to
  the visible markers (`adjust: "auto"`), or falls back to the whole of France.
- **Markers** — clustered by default, with an optional plain text (or HTML) tooltip, a popup and a
  navigation action executed by a click or by the Enter key.
- **Extensible** — any other MyAMS extension can provide new layer types (see
  [External layer types](#external-layer-types)).

A layer which cannot be created (unknown type, network or configuration error) does not prevent
the map from being displayed: the other layers are shown and a dismissible warning lists the
failing ones.

## Styling

| CSS class | Element |
| --- | --- |
| `pyams-gis-map` | Container (`role="region"`) |
| `pyams-gis-map__canvas` | Leaflet container |
| `pyams-gis-map__controls` / `pyams-gis-map__control` | Custom controls (layers, full screen) |
| `pyams-gis-map__layers` | Layers selector panel |
| `pyams-gis-map--fullscreen` | Pseudo full screen mode |
| `pyams-gis-marker--action` | Marker carrying a navigation action |
| `pyams-gis-tooltip` | Markers tooltips |

The stylesheets of Leaflet and Leaflet.markercluster are bundled and injected once in a
`<style id="pyams-gis-styles">` element.

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | — | Element id |
| `layers` | `LayerConfig[]` | OpenStreetMap | Layers, in display order |
| `crs` | `CRSInput` | `"EPSG:3857"` | Map projection (see [Projections](#projections)) |
| `center` | `LatLngInput` | France | Initial center |
| `zoom` | `number` | `5` | Initial zoom level |
| `bounds` | `BoundsInput` | — | Initial extent (takes precedence over `center` / `zoom`) |
| `adjust` | `"auto"｜"none"` | see description | `auto` fits the initial view to the visible markers; defaults to `auto` when neither `bounds` nor `center` is set |
| `minZoom` / `maxZoom` | `number` | — | Zoom limits of the map |
| `maxBounds` | `BoundsInput` | — | Extent outside of which the map cannot be moved |
| `attributionControl` | `boolean` | `true` | Displays the attributions |
| `zoomControl` | `boolean` | `true` | Displays the zoom buttons |
| `scaleControl` | `boolean` | `zoomControl` | Displays the scale |
| `fullscreenControl` | `boolean` | `false` | Displays the full screen button |
| `layerControl` | `boolean` | `true` | Displays the layers selector, when there is something to select |
| `keyboard` | `boolean` | `true` | Keyboard navigation (arrows, `+` / `-`) |
| `scrollWheelZoom` | `boolean` | `true` | Zoom with the mouse wheel |
| `dragging` | `boolean` | `true` | Map moves by drag (mouse and touch) |
| `height` | `string｜number` | `400px` | Map height (CSS length, or pixels) |
| `className` | `string` | — | Extra CSS class of the container |
| `ariaLabel` | `string` | i18n | Accessible label of the map |
| `options` | `object` | — | Raw Leaflet map options, merged last |
| `onMapReady` | `(map: L.Map｜null) => void` | — | Programmatic use only: called with the Leaflet map once built, and with `null` when it is removed; never rebuilds the map |

Positions (`LatLngInput`) are written `{"lat": 48.85, "lon": 2.35}` (PyAMS), `{"lat", "lng"}`
(Leaflet) or `[lat, lng]`. Extents (`BoundsInput`) are two opposite corners `[[lat, lng], [lat, lng]]`
or `{"south", "west", "north", "east"}`.

### Common layer properties

| Property | Type | Default | Description |
| --- | --- | --- | --- |
| `type` | `string` | `"tile"` | Layer type (see below), or a type registered by an extension |
| `name` | `string` | — | **Required** — unique layer name |
| `title` | `string` | `name` | Label displayed in the layers selector |
| `isOverlay` | `boolean` | `false` (`true` for markers) | Overlay or base layer |
| `isVisible` | `boolean` | see description | Initial visibility. The first visible base layer is displayed (the first one by default); overlays are visible by default |
| `opacity` | `number` | — | Initial opacity, between 0 and 1 |
| `opacityControl` | `boolean` | `true` | Opacity slider of an overlay in the layers selector |
| `minZoom` / `maxZoom` | `number` | — | Zoom levels between which the layer is displayed |
| `bounds` | `BoundsInput` | — | Extent outside of which the layer is not loaded |
| `crs` | `CRSInput` | — | Projection used to request the layer (WMS) |
| `attribution` | `string` | — | Attribution (HTML) |
| `zIndex` | `number` | — | Stacking order |
| `extension` | `string` | — | MyAMS extension providing this layer type, loaded on demand |
| `options` | `object` | — | Raw Leaflet layer options, merged last |
| `factory` | `string` | — | Legacy PyAMS factory name (`MyAMS.gis.factory.TileLayer`, `.WMS`, `.Geoportal.WMS`, `.ESRI.Feature`, `.Google`, `.GeoJSON`), used when `type` is missing |

### Layer types

| `type` | Specific properties |
| --- | --- |
| `tile` | `url` (template `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`), `subdomains`, `tms` |
| `wms` | `url`, `layers`, `styles`, `format`, `transparent` (default `true`), `version`, `uppercase` |
| `geoportal` | `layer` (e.g. `GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2`), `apiKey` (private layers only), `service` (`wmts` default, or `wms`), `format`, `style`, `tileMatrixSet` (`PM`), `url` |
| `esri-feature` | `url`, `token` (token or API key), `where` (SQL filter), `fields`, `style`, `popupTemplate` (`{FIELD}` placeholders, escaped) |
| `esri-tiled` / `esri-dynamic` | `url`, `token`, and for dynamic services `layers` (sub-layers ids) and `layerDefs` (per sub-layer filters) |
| `google` | `mapType` (`roadmap`, `satellite`, `hybrid`, `terrain`), `apiKey` (defaults to the `googleApiKey` extension setting) |
| `geojson` | `data` (inline GeoJSON) or `url`, `style` |
| `markers` | `markers` or `url`, `icon`, `cluster` (default `true`), `clusterOptions`, `clusterClass`, `tooltipClass` |

Géoportail layers use the IGN *Géoplateforme* services (`data.geopf.fr`). ESRI, Google and
Proj4Leaflet scripts are only loaded when a map actually needs them.

### Markers

| Property | Type | Description |
| --- | --- | --- |
| `id` | `string｜number` | Identifier, available as `{id}` placeholder in the action |
| `lat` + `lon` (or `lng`) | `number` | Position (legacy `point: {x, y}` accepted) |
| `title` | `string` | Accessible title of the marker |
| `tooltip` | `string｜object` | Plain text tooltip, or `{content, html, permanent, direction, className}` |
| `popup` | `string` | Popup content (HTML) |
| `icon` | `object` | `{url, retinaUrl, html, size, anchor, popupAnchor, tooltipAnchor, className}` |
| `action` | `NavigationAction` | Action executed on click / Enter (legacy `href` is executed as a `redirect`) |

A markers `url` must return `{"markers": [...]}` or a plain array. Same-origin URLs are loaded
through the MyAMS `ApiClient` (authentication, `@myams.*` processing); other URLs with a plain
`fetch()`, so the access token is never sent to a third party.

### Projections

`crs` accepts `"EPSG:3857"` (default), `"EPSG:4326"`, `"EPSG:3395"`, `"Simple"`, the predefined
`"EPSG:2154"` (Lambert 93) and `"EPSG:27572"` (Lambert II extended), legacy notations
(`"L.CRS.EPSG3857"`, `"L.geoportalCRS.EPSG2154"`), or an object
`{code, proj4def, resolutions, origin, bounds}` for any other projection. Used as the **map**
projection, a Proj4 projection requires `resolutions` or `bounds`.

## JSON configuration

```json
{
  "component": "pyams_gis.map",
  "props": {
    "height": 500,
    "fullscreenControl": true,
    "bounds": { "south": 42.3, "west": -4.8, "north": 51.1, "east": 8.2 },
    "layers": [
      { "type": "tile", "name": "osm", "title": "OpenStreetMap",
        "url": "https://tile.openstreetmap.org/{z}/{x}/{y}.png", "maxZoom": 19,
        "attribution": "&copy; OpenStreetMap contributors" },
      { "type": "geoportal", "name": "plan", "title": "Plan IGN",
        "layer": "GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2" },
      { "type": "wms", "name": "cadastre", "title": "Cadastre", "isOverlay": true,
        "url": "https://data.geopf.fr/wms-v/ows", "layers": "CADASTRALPARCELS.PARCELLAIRE_EXPRESS",
        "minZoom": 14, "opacity": 0.7 },
      { "type": "esri-feature", "name": "forests", "title": "Forêts", "isOverlay": true,
        "url": "https://services.arcgis.com/…/FeatureServer/0", "token": "…",
        "where": "SURFACE > 100", "popupTemplate": "<b>{NOM}</b>" },
      { "type": "markers", "name": "sites", "title": "Sites",
        "markers": [
          { "id": 12, "lat": 48.85, "lon": 2.35, "tooltip": "Paris",
            "action": { "type": "modal", "target": "/sites/{id}/properties.html" } }
        ] }
    ]
  }
}
```

## External layer types

Another MyAMS extension provides a layer type by registering a **factory** in the global registry
`window.__pyams_gis_layer_factories__` (it does not need to import `@pyams/gis`), and the layers
using it declare the extension to load:

```typescript
window.__pyams_gis_layer_factories__ = {
    ...window.__pyams_gis_layer_factories__,
    'acme.heatmap': async (config, { L, settings, commonOptions, resolveCRS }) =>
        createHeatmap(L, config, commonOptions(config)),
};
```

```json
{ "type": "acme.heatmap", "name": "heat", "isOverlay": true, "extension": "@acme/maps" }
```

When `@pyams/gis` is loaded, it also publishes `window.__pyams_gis__`
(`L`, `registerLayerFactory`, `unregisterLayerFactory`, `getLayerFactory`, `listLayerTypes`,
`resolveCRS`, `setLayerOpacity`, `toLatLng`, `toBounds`).

## Extension settings

Settings read from the `@pyams/gis` extension settings of the application configuration:

| Setting | Description |
| --- | --- |
| `googleApiKey` | Default Google Maps API key of the `google` layers |

## Accessibility

- The container is a `role="region"` labelled by `ariaLabel` (default: translated `map.label`).
- Leaflet keyboard navigation: arrows move the map, `+` / `-` zoom; markers are focusable and their
  action is executed with Enter.
- The layers selector button exposes `aria-expanded` / `aria-controls`; the panel is closed with
  Escape; every opacity slider is labelled by its layer.
- The full screen button toggles its label; Escape leaves the pseudo full screen mode.
- Marker tooltips are rendered as plain text unless `html: true` is explicitly set.

## i18n

`map.label`, `map.layers`, `map.baseLayers`, `map.overlays`, `map.opacityOf` (`{{layer}}`),
`map.fullscreen`, `map.exitFullscreen`, `map.loading`, `map.error`, `map.layerError`
(`{{layers}}`), `map.close`.
