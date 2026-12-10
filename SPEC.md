# PyAMS GIS components — Technical specification

## Identity

- **Name**: PyAMS_gis UI components
- **Package**: `@pyams/gis` (npm) / `pyams_gis` (Python)
- **Language**: TypeScript (strict, no `any`)
- **Base**: React 19 + Bootstrap 5 + [Leaflet](https://leafletjs.com) 1.9
- **Build**: Vite + Module Federation
- **Host framework**: [MyAMS.js](../myams_js/SPEC.md) v3
- **Backend**: PyAMS v3 (Python)

This document describes the **architecture and the non-obvious behaviours** of the JavaScript
components shipped with the `pyams_gis` Python package. The exhaustive, per-component API reference
(registry keys, props, JSON configuration examples) lives under [`docs/components/`](docs/components/).

It is the counterpart, for this package, of the MyAMS.js `SPEC.md`: everything stated there
(fundamental principles, navigation actions, Event Bus, themes, conventions) applies here and is
**not** repeated. The package is organised exactly like the `pyams_content` extension.

## Architecture

### An external MyAMS extension

`pyams_gis` is a **third-party MyAMS extension** (`@pyams/gis`): it lives outside of the MyAMS
monorepo but is built and loaded exactly like the extensions shipped with it.

```
pyams_gis/
├── components/                 # All MyAMS.js components sources (JS extension)
│   ├── package/                # TypeScript sources of the extension
│   │   ├── components/
│   │   │   ├── fields/         # `form.geo-point`, `form.geo-area` (+ internal modals, shared parts)
│   │   │   └── map/            # `pyams_gis.map` (+ internal LayersControl, FullscreenButton)
│   │   ├── fields/             # Framework-agnostic fields helpers (values, transformations, submission)
│   │   ├── leaflet/            # Framework-agnostic Leaflet engine (layers, markers, projections)
│   │   ├── locales/            # Translation bundles (8 languages)
│   │   ├── styles/             # SCSS, injected at runtime (?inline)
│   │   ├── types/              # Configuration types + ambient declarations
│   │   ├── i18n.ts             # registerTranslations()
│   │   └── index.ts            # Library entry point — registers the components
│   ├── scripts/                # Build scripts (pre-compression, coverage badge)
│   ├── shims/                  # Copy of myams_js/packages/extensions/_shared
│   └── tests/                  # Vitest + React Testing Library
├── docs/components/            # Per-component API reference
└── src/pyams_gis/zmi/resources/{dev,prod}/   # Build output (Fanstatic)
```

The build output goes into the **Python package resources**, served by the Fanstatic library
`pyams_gis_zmi` (`pyams_gis.zmi:library`). The utility
`PyAMSGisComponentsRegistration` (`IComponentRegistration`, named `pyams_gis`) exposes the extension
in `GET /api/app-config`; its `Resource` points to `dev/remoteEntry.js` (resp.
`prod/remoteEntry.js`) — **never** to the library bundle `pyams-gis-<version>.js`, which is not a
Module Federation container.

#### Build and distribution

- The production build is minified, has no source maps and is pre-compressed (Brotli + gzip,
  `components/scripts/precompress.mjs`, a copy of the MyAMS.js script); Module Federation type
  declarations are not generated (`dts: false`).
- The `pyams_gis` wheel only ships `prod/` (and the legacy `src/pyams_gis/resources/`); the `dev/`
  build is distributed in the `pyams_gis_dev` package (`packaging/dev/`, built with
  `python -m build packaging/dev`) and installed through the `pyams_gis[dev]` extra.
- The Fanstatic resource is declared with `myams_js.build_resource(..., library=library)`: when
  `dev/` is not installed, the production build is used in every mode.

### Prepared for form fields

The package is meant to host other components, notably **form fields** (geographic point, area…).
Adding one only requires:

1. the component under `components/package/components/{area}/`, calling `registerTranslations()` at module
   load time;
2. an entry in the `exposes` map of `vite.config.ts` (`'./GeoPointField': …`);
3. an entry in the `COMPONENTS` list of `components/package/index.ts`;
4. an entry in `PyAMSGisComponentsRegistration.components` (`'./GeoPointField': 'form.geo-point'`).
5. an entry in the `EXPOSED_MODULES` list of `components/tests/extension-entry.test.tsx`.

The Leaflet engine (`components/package/leaflet/`) is independent from the `MapView` component, so a field can
reuse it (layers creation, projections, markers) to build its own map.

### Shared modules — the core is never re-bundled

The extension imports the MyAMS core through `components/shims/myams-core-shim.mjs`, a verbatim copy of
`myams_js/packages/extensions/_shared/myams-core-shim.mjs`; `vite.config.ts` aliases
`@myams/core/all`, React, ReactDOM (`react-dom/client` included), i18next and react-i18next onto
those shims. **Always import from `@myams/core/all`**, and only members present in the shim;
`components/package/types/myams-core.d.ts` is a hand-written subset of the core API that must be kept in sync
with `myams_js/packages/core/src/shared.ts`.

Leaflet itself and its plugins are **bundled** in the extension: they are not shared by the host.

### The Leaflet engine

| Module | Role |
| --- | --- |
| `setup.ts` | Publishes `window.L` (required by the plugins), fixes the default icon URLs, injects the styles |
| `plugins.ts` | Lazy loading of Leaflet.markercluster, esri-leaflet, Proj4Leaflet, GoogleMutant and of the Google Maps API |
| `registry.ts` | Layer factories registry, normalisation of the legacy PyAMS layer configurations |
| `builtinLayers.ts` | Built-in factories: `tile`, `wms`, `geoportal`, `esri-*`, `google`, `geojson`, `markers` |
| `markers.ts` | Markers, icons, tooltips, clusters and navigation actions |
| `layers.ts` | `createLayer()` (loads the extension of an unknown type), `setLayerOpacity()` |
| `crs.ts` | Projections: Leaflet built-ins, predefined Lambert projections, proj4 definitions |
| `api.ts` | Global API `window.__pyams_gis__` |

Plugins and remote scripts are loaded **only when a layer needs them**: a map only made of tiles
layers never downloads esri-leaflet, Proj4 nor the Google Maps API.

### External layer types

A layer type unknown to the built-in factories is looked up in the global registry
`window.__pyams_gis_layer_factories__`, which any MyAMS extension can feed **without depending on
`@pyams/gis`**. When the type is still unknown and the layer declares an `extension`, that extension
is loaded through `ExtensionLoader.loadExtension()` (its module registers the factory as a side
effect) and the lookup is retried. A factory receives the layer configuration and a context
(`L`, extension `settings`, `commonOptions()`, `resolveCRS()`), so the common properties (zoom
limits, bounds, opacity, attribution) are handled consistently by every layer type.

## Components

| Registry key | Role | Status |
| --- | --- | --- |
| `pyams_gis.map` | Leaflet map | ✅ |
| `form.geo-point` | Geographic point form field | ✅ |
| `form.geo-area` | Geographic area form field | ✅ |

Internal helper components are **not** registered:

| Component | Role |
| --- | --- |
| `LayersControl` | Base layers / overlays selector, with opacity sliders |
| `FullscreenButton` | Full screen toggle (Fullscreen API or pseudo full screen) |
| `GeoMapModal` | Map modal frame shared by the geographic fields (portal, focus, overlay, locate event) |
| `GeoPointMapModal` | Position selection modal of `form.geo-point` |
| `GeoAreaMapModal` | Area selection modal of `form.geo-area` |

### `pyams_gis.map`

#### Build cycle

The map is built in an effect keyed on the **serialized configuration** (presentation props such as
`height` or `className` excluded): an unchanged configuration never rebuilds the map, a new one
removes the previous Leaflet map and builds a new one. The asynchronous build is guarded by a
`cancelled` flag, so a map unmounted (or reconfigured) while its layers are loading is never
completed.

Layers are created **in parallel**; a failing layer is collected and reported in a dismissible
warning instead of aborting the whole map.

#### Custom controls rendered by React

The layers selector and the full screen button are React components rendered over the map
(`pyams-gis-map__controls`), not Leaflet controls: they use the MyAMS icons, i18n and the Bootstrap
styles, and their state (visible layers, opacities) is React state applied to the Leaflet layers.

#### Opacity of every layer type

`setLayerOpacity()` uses `setOpacity()` (tiles, markers) or `setStyle()` (vectors). Clusters are
re-created by Leaflet.markercluster on every zoom / move and animation, so the opacity of a
markers layer is remembered and re-applied after each of those events.

#### Size changes

Leaflet computes its size once: a map displayed in a hidden tab, a collapsed fieldset or a modal
being opened would keep a zero size. A `ResizeObserver` calls `invalidateSize()` whenever the
container is resized.

### `form.geo-point`

See [docs/components/geo-point.md](docs/components/geo-point.md).

#### Submission

The value `{longitude, latitude, projection}` is expanded by the static `getSubmittedValues()`
serializer into the inputs of the PyAMS `ObjectWidget` sub-widgets
(`{name}.widgets.longitude|latitude|projection`), plus the `{name}-empty-marker` input without
which `ObjectWidget.extract()` ignores the submitted value. The serializer is also called for a
field which never entered the form state, so the default projection is always submitted.

#### Validation

`required` applies to the whole field (latitude, longitude and projection must all be set): the
static `isEmptyValue()` hook replaces the core emptiness check, which considers any object as filled.
The static `validateValue()` hook rejects a partial point, even when the field is optional.

#### Server-side transformations

Every coordinates transformation is made by the server (`POST /api/gis/rest/transform/point`),
which knows every offered coordinates system: on projection change (the value is only changed on
success), when opening the map (to WGS84) and when accepting a position (from WGS84). A request
counter ignores the responses of outdated requests.

#### Map overlay and locate event

Dynamic components given by `mapOverlay` (e.g. a search form provided by another extension) are
rendered by the `DynamicRenderer` in a portal inside a Leaflet control, so that they are laid out
with the map controls and their clicks/scrolls don't reach the map. They receive a `geoPoint` prop
(field name, event name, Leaflet map). The modal listens to the `gis:geo-point:locate` Event Bus
event (filtered on its optional `target`), usually emitted by the server through `@myams.events`,
to fit the map on a position or an extent and optionally place the selection marker. The event
may also carry a GeoJSON result (`geojson`, or `geojsonUrl` loaded with `fetchJson()`), drawn as a
non-interactive `L.geoJSON` layer: each event replaces the previous result, and a request counter
ignores outdated `geojsonUrl` responses.

#### A modal above a modal

The MyAMS `ModalContainer` only renders JSON content: the selection modal is rendered by the field
in a portal, with a z-index above every displayed `.modal`, and handles Escape in the capture phase
of `window` (with `stopPropagation()`) so that the `ModalContainer` listener of `document` never
closes the form modal. The map is reached through the `onMapReady` prop of `MapView`.

### `form.geo-area`

See [docs/components/geo-area.md](docs/components/geo-area.md).

Built on the same parts as `form.geo-point`: `fields/geoCommon.ts` (parsing, formatting, object
widget submission), `components/fields/geoFieldParts.tsx` (fieldset, rows, projection selector and
buttons, requests state) and `GeoMapModal` (modal frame, overlay, locate event). The value
`{x1, y1, x2, y2, projection}` is submitted as `{name}.widgets.x1|y1|x2|y2|projection` and
transformed by `POST /api/gis/rest/transform/area` (each corner is transformed, then the corners
are reordered so that `(x1, y1)` stays the west/south one). In the modal, two clicks draw the
rectangle (`L.rectangle`, not interactive) whose corners are then draggable markers; a locate event
selects its `bounds`, else the extent of its GeoJSON result.

## Known technical pitfalls and solutions

### Leaflet plugins extend the global `L`

Leaflet.markercluster and GoogleMutant are scripts extending `window.L`; `setupLeaflet()` publishes
the bundled Leaflet instance as `window.L` **before** importing them dynamically. GoogleMutant only
declares a `module` field, unresolvable in a CommonJS / test context: its `dist/` IIFE bundle is
imported explicitly.

### Stylesheets of a remote are not injected by the host

The Leaflet, markercluster and extension stylesheets are imported with `?inline` and injected once
in a `<style id="pyams-gis-styles">` element.

### The package entry point is not evaluated by the host

The host only evaluates the **exposed** modules (`container.get('./MapView')`): every exposed module
calls `registerTranslations()` itself. `components/tests/extension-entry.test.tsx` guards this rule.

### A props interface must be exported and imported

The Module Federation DTS plugin (currently disabled, `dts: false`) only compiles the exposed entry points and their imports: every
type of `components/package/types/map.ts` is exported.

### An error message must never be stored translated

Errors are stored as translation keys and data, and translated at render time, so `t` never becomes
a dependency of the build effect.

## Conventions

### Registry keys

Components are registered under `pyams_gis.{name}` (form fields under `form.{name}`), with
`@pyams/gis` as their `source`.

### i18n

Translations (`components/package/locales/{lang}.json`, one top-level key per component) are registered in the
8 languages of the MyAMS core; `components/tests/i18n.test.tsx` enforces the parity of the keys and of the
interpolation placeholders. Only English is bundled: the other languages are lazy-loaded (one chunk per
locale, `components/shims/extensionRuntime.mjs`) when i18next switches to them, so `registerTranslations()`
returns a promise.

### Tests

- Vitest + React Testing Library, jsdom environment
- `@myams/core/all` and `react-i18next` are replaced by the light mocks of `components/tests/mocks/`

### Commands

| Command | Role |
| --- | --- |
| `npm run build` | Development **and** production builds |
| `npm run build:dev` / `npm run build:prod` | A single build |
| `npm run typecheck` | `tsc --noEmit` over the whole `components/package/` directory |
| `npm run test` | Unit tests |
| `npm run test:ci` | Unit tests with coverage |
