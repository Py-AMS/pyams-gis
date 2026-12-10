# Copilot instructions — pyams_gis

`pyams_gis` is a PyAMS (Pyramid/ZODB) Python package for GIS (points, areas, map layers,
coordinates transforms with GDAL) that **also ships a TypeScript MyAMS.js v3 extension**,
`@pyams/gis` (Leaflet maps). `SPEC.md` is the authoritative technical spec of the JS extension;
`docs/components/` is its per-component API reference. Keep both up to date when changing the JS
side, and add an entry to `docs/HISTORY.rst` for user-visible changes.

## Commands

JavaScript extension (run from the package root):

```bash
npm run typecheck                         # tsc --noEmit over components/package/
npm run test                              # vitest run (jsdom)
npx vitest run components/tests/registry.test.ts     # a single test file
npx vitest run -t "opacity"               # tests matching a name
npm run build                             # dev + prod builds → src/pyams_gis/zmi/resources/{dev,prod}
npm run build:dev / npm run build:prod    # a single build
npm run build:legacy                      # gulp: minifies the legacy resources/js/pyams_gis.js
```

Python package (zc.buildout, sibling PyAMS packages are `develop` eggs from `../`; GDAL must be installed):

```bash
buildout
./bin/test                     # zope.testrunner; tests are doctests in src/pyams_gis/doctests/*.rst
./bin/test -t README           # filter by test name
./bin/pylint src/pyams_gis     # uses .pylintrc
```

## Architecture

Two generations of front-end code coexist:

- **Legacy (PyAMS v2 / MyAMS jQuery)**: Fanstatic library `pyams_gis` (`pyams_gis/__init__.py`,
  `resources/js/` with vendored Leaflet + plugins, `pyams_gis.js`). Python layer classes
  (`layer.py`) expose `get_configuration()` dicts whose `factory` is a `MyAMS.gis.factory.*` name.
- **MyAMS v3 extension** (`components/package/` → built into `src/pyams_gis/zmi/resources/{dev,prod}`):
  - Fanstatic library `pyams_gis_zmi` and utility `PyAMSGisComponentsRegistration`
    (`IComponentRegistration`) in `src/pyams_gis/zmi/component.py`, which publishes the remote in
    `GET /api/app-config`. Its `Resource` must point to `dev|prod/remoteEntry.js`, never to the
    `pyams-gis-<version>.js` library bundle.
  - `components/package/leaflet/` is a framework-agnostic Leaflet engine (layer factories registry, built-in
    layer types, markers/clusters, CRS/proj4, lazy plugin loading, global API
    `window.__pyams_gis__`); `components/package/components/map/MapView.tsx` (`pyams_gis.map`) builds on it.
  - `components/package/components/fields/GeoPointField.tsx` (`form.geo-point`) is a form field: its static
    `getSubmittedValues()` expands the value into the `ObjectWidget` inputs
    (`{name}.widgets.*` + `{name}-empty-marker`); coordinates transformations are made by the
    server (`/api/gis/rest/transform/point`). Its Python UI configuration adapter is in
    `src/pyams_gis/zmi/widget/point.py`. `GeoAreaField.tsx` (`form.geo-area`, transformations by
    `/api/gis/rest/transform/area`, adapter in `zmi/widget/area.py`) shares with it
    `fields/geoCommon.ts`, `components/fields/geoFieldParts.tsx`, `GeoMapModal.tsx` and the Python
    `BaseGeoWidgetUIConfiguration` (`zmi/widget/__init__.py`).
  - `registry.ts` normalises the legacy `MyAMS.gis.factory.*` configurations, so Python layers
    keep working with the v3 component.
  - Unknown layer types are looked up in `window.__pyams_gis_layer_factories__` (fed by other
    extensions without depending on `@pyams/gis`); if a layer declares `extension`, it is loaded
    via `ExtensionLoader.loadExtension()` and the lookup is retried.

`include.py` scans the whole package when `pyams_zmi` is installed (otherwise `*.zmi.*` modules
are skipped), so new ZMI modules are registered automatically.

## Conventions (JS extension)

- **Import the MyAMS core only from `@myams/core/all`**, and only members present in
  `components/shims/myams-core-shim.mjs` (verbatim copy of `myams_js/packages/extensions/_shared`).
  `components/package/types/myams-core.d.ts` is a hand-written subset of `myams_js/packages/core/src/shared.ts`
  and must be kept in sync. React, i18next and react-i18next are shared through shims too; Leaflet
  and its plugins are bundled.
- **Every exposed module calls `registerTranslations()` itself**: the host never evaluates
  `components/package/index.ts` (guarded by `components/tests/extension-entry.test.tsx`).
- Every type in `components/package/types/map.ts` must be exported (Module Federation DTS only follows
  exposed entries).
- Adding a component (e.g. a form field) requires 4 coordinated edits: component under
  `components/package/components/{area}/`, `exposes` in `vite.config.ts`, `COMPONENTS` in `components/package/index.ts`,
  and `components` in `PyAMSGisComponentsRegistration`. Registry keys: `pyams_gis.{name}` for UI
  components, `form.{name}` for fields; `source` is `@pyams/gis`.
- Translations: `components/package/locales/{lang}.json` in the 8 core languages, one top-level key per
  component; `components/tests/i18n.test.tsx` enforces key and placeholder parity. Store errors as
  translation keys, translate at render time.
- Styles are imported with `?inline` and injected once into `<style id="pyams-gis-styles">`
  (a remote's CSS is not injected by the host).
- `setupLeaflet()` must publish `window.L` before dynamically importing plugins
  (markercluster, GoogleMutant — imported from its `dist/` IIFE file). Plugins and remote scripts
  (esri-leaflet, proj4, Google Maps API) load only when a layer needs them.
- Tests: Vitest + React Testing Library; `@myams/core/all` and `react-i18next` are replaced by
  `components/tests/mocks/`. TypeScript is strict, no `any`.

## Conventions (Python)

- Standard PyAMS layout: `interfaces/` (zope.interface + zope.schema), implementations with
  `@factory_config`, ZMI views/forms under `zmi/`, i18n domain `pyams_gis` (`locales/`, use `_`
  from `pyams_gis`).
- Files start with the ZPL copyright header and a module docstring; `__docformat__ = 'restructuredtext'`.
