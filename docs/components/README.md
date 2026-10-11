# PyAMS GIS components — API reference

Per-component reference of the JavaScript components shipped with the `pyams_gis` package and
loaded into the [MyAMS.js](https://gitlab.com/pyams/myams_js) framework as a Module Federation
extension (`@pyams/gis`).

The architecture and the non-obvious behaviours are described in [`SPEC.md`](../../SPEC.md); this
directory is the exhaustive API reference (registry keys, props, JSON configuration examples).

| Registry key | Component | Documentation |
| --- | --- | --- |
| `pyams_gis.map` | Leaflet map (tiles, WMS, Géoportail, ESRI, Google, GeoJSON, markers layers) | [map.md](map.md) |
| `form.geo-point` | Geographic point form field (coordinates, projection, selection on a map) | [geo-point.md](geo-point.md) |
| `form.geo-area` | Geographic area form field (corners coordinates, projection, selection on a map) | [geo-area.md](geo-area.md) |

## Reading a component page

Every page follows the same layout:

- **Description** — what the component does and the behaviours worth knowing.
- **Styling** — the CSS hooks it exposes.
- **Props** — the exhaustive table of its properties, with their type and their default value.
- **JSON configuration** — ready-to-use server-driven configuration examples.
- **Accessibility** — the ARIA contract and the keyboard interactions.
- **i18n** — the translation keys it uses.
