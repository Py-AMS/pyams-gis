# `form.geo-point` — Geographic point field

|              |                                                         |
|--------------|---------------------------------------------------------|
| Registry key | `form.geo-point`                                        |
| Source       | `components/package/components/fields/GeoPointField.tsx`           |
| Exposed as   | `./GeoPointField`                                       |
| Category     | Form field                                              |
| Package      | `@pyams/gis`                                            |

## Description

Input of a geographic position (longitude, latitude) expressed in a coordinates system (projection)
selected by the user.

The field is rendered with the same markup as the core `FormFieldset` (like an object widget
rendered with `subFormType: "fieldset"`), whose legend is the field label (`legend`): the latitude,
the longitude and the projection are stacked as horizontal rows (label + input), the projection
selector taking all the available width, followed by the two action buttons. The server therefore
sends no top-level `label` (`FieldRow` would display it) and a full-width `fieldCols` (`col-12`).

- **Projection selector**: the coordinates systems are provided by the server (`projections`) and
  displayed in a [`form.react-select`](https://gitlab.com/pyams/myams_js) field (resolved through
  the `ComponentRegistry`, then `ExtensionLoader.resolve()`); a native `<select>` is displayed when
  the ReactSelect extension is not available.
- **Projection change**: when both coordinates are valid, the previous coordinates and the previous
  projection are sent to the server transformation service, and the field receives the transformed
  coordinates with the new projection. If the transformation fails, the value is not changed (the
  previous projection stays selected) and a warning is displayed.
- **Clear button**: empties the longitude and the latitude; the projection is kept. This is not a
  reset: the default value is not restored.
- **Map button**: opens an almost full screen modal displaying a map. If coordinates are set, they
  are transformed into WGS84 by the server and the map is centered on them, with a marker, at the
  `markerZoom` level; otherwise the map uses the initial view of its configuration. A click on the
  map (or a drag of the marker, or the *Use map center* button) selects a position; **Accept**
  transforms it into the current projection (WGS84 if none) and fills the field, **Cancel** (or
  Escape) closes the modal without change. In read-only mode, the map is displayed without
  selection.
- Typed coordinates accept a decimal comma; they are submitted with a decimal point.

Coordinates transformations are always made by the server (`POST /api/gis/rest/transform/point`,
see `pyams_gis.api`), except identity transformations.

### Submission

The field defines a static `getSubmittedValues()` serializer (MyAMS form contract), which submits
the inputs of the PyAMS object widget sub-widgets:

| Input | Value |
| --- | --- |
| `{name}.widgets.longitude` | Longitude (decimal point), empty if not set |
| `{name}.widgets.latitude` | Latitude (decimal point), empty if not set |
| `{name}.widgets.projection` | SRID of the projection (`defaultProjection` if not set) |
| `{name}-empty-marker` | `1`, required by the PyAMS `ObjectWidget` to extract its value (see `emptyMarker`) |

These inputs are submitted even if the field was never changed.

### Validation

`required` applies to the whole field: when set, the latitude, longitude and projection inputs are
all marked as required, and the field is only considered filled when the three values are set.
The field exposes the static validation hooks of the MyAMS form contract (requires a core
providing `FieldComponentWithValidation`):

- `isEmptyValue` (`isGeoPointEmpty()`): the point is empty unless latitude, longitude and projection
  are all set;
- `validateValue` (`validateGeoPointValue()`): even when the field is optional, a partial point (a
  single coordinate, or coordinates without projection) is rejected (`geoPoint.incomplete`), as are
  coordinates which are not numbers (`geoPoint.invalidCoordinates`).

### The selection modal

The MyAMS `ModalContainer` only renders server-driven JSON content, so the modal is rendered by the
field in a portal, above the modals already displayed (z-index of the highest `.modal` + 20). Its
Escape key handling is registered in the capture phase of `window`, so that closing the map never
closes the form modal behind it. It sets the `modal-open` class of the body (removed only if it was
not set before), traps the focus and restores it on close.

### Map overlay and locate event

Dynamic components (e.g. a search form, developed elsewhere) can be displayed over the map of the
modal with the `mapOverlay` prop:

```json
"mapOverlay": {
  "components": [ { "component": "my.geo-search", "props": { "url": "/api/my/search" } } ],
  "position": "topright",
  "className": "w-50"
}
```

- the components are rendered by the MyAMS `DynamicRenderer` in a Leaflet control placed in the
  given map corner (default `topright`); clicks and scrolls inside it don't reach the map (no
  position selection, no zoom);
- each component receives a `geoPoint` prop (`GeoOverlayContext`): `field` (the field name),
  `locateEvent` (`gis:geo-point:locate`) and `map` (the Leaflet map, e.g. to restrict a search to
  the displayed extent).

The map is moved by the **`gis:geo-point:locate`** Event Bus event (`GEO_POINT_LOCATE_EVENT`),
typically emitted by the server in the `@myams.events` of the search response (processed by the
`ApiClient`), or by the component itself:

```json
{
  "status": "success",
  "@myams.events": [{
    "type": "gis:geo-point:locate",
    "payload": {
      "target": "form.widgets.position",
      "position": { "lat": 48.8566, "lon": 2.3522 },
      "zoom": 16,
      "geojson": { "type": "Polygon", "coordinates": [[[2.35, 48.85], [2.36, 48.85], [2.36, 48.86], [2.35, 48.85]]] }
    }
  }]
}
```

| Payload | Description |
| --- | --- |
| `target` | Field name (`geoPoint.field`); when set, the modals of other fields ignore the event |
| `position` | WGS84 position (`{lat, lon}`, `{lat, lng}` or `[lat, lng]`) to center the map on |
| `bounds` | WGS84 extent to display (`[corner, corner]` or `{south, west, north, east}`); takes precedence over `position` for the view |
| `zoom` | Zoom level used with `position` (default: `markerZoom`, else the current zoom) |
| `select` | Places the selection marker on `position` (default `true`, ignored in read-only mode); the user still has to accept it |
| `geojson` | GeoJSON object (WGS84 geometry, feature or feature collection) displayed over the map to show the result, e.g. a polygon |
| `geojsonUrl` | URL (`GET`; `ApiClient` for the application origin) of the GeoJSON object, when `geojson` is not set |
| `style` | Leaflet path options of the result (default `DEFAULT_RESULT_STYLE`, a pink highlight); points are drawn as circles |
| `fit` | Fits the map on the result when neither `bounds` nor `position` is set (default `true`) |

Each locate event **replaces** the result of the previous one (an event without `geojson` nor
`geojsonUrl` just removes it; a pending `geojsonUrl` request is ignored when a newer event is
received). The result is not interactive: clicking on it still selects a position.

An event received before the map is ready is applied as soon as it is.

The modal frame (portal, focus, Escape, configuration loading, overlay, locate event and result) is
shared with the [`form.geo-area`](geo-area.md) field (`GeoMapModal`), as are the field building
blocks (`geoFieldParts.tsx`) and the coordinates helpers (`fields/geoCommon.ts`).

## Styling

| Class | Element |
| --- | --- |
| `pyams-gis-geopoint` | Root fieldset of the field |
| `pyams-gis-geopoint__projection` | Container of the projection selector |
| `pyams-gis-geopoint-modal` | Selection modal (dialog sized to `100vw - 2rem` × `100vh - 2rem`) |
| `pyams-gis-geopoint-modal__overlay` | Leaflet control containing the `mapOverlay` components |

## Props

Receives the common `BaseFieldProps` (`name`, `value`, `onChange`, `disabled`, `readOnly`,
`required`, `error`, `aria`) plus:

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `legend` | `string` | — | Legend of the fieldset (the field label); required marker and `description` tooltip included |
| `labels` | `{longitude?, latitude?, projection?}` | i18n | Labels of the sub-fields (the server sends the sub-widgets labels) |
| `description` | `string` | — | Help text, displayed as a tooltip of the legend |
| `labelCols` | `string` | `col-md-3` | Column classes of the sub-fields labels |
| `coordinateCols` | `string` | `col-md-4` | Column classes of the latitude and longitude inputs |
| `fieldCols` | `string` | `col-md-9` | Column classes of the projection selector and action buttons |
| `projections` | `{value: string｜number, label: string}[]` | `[]` | Coordinates systems offered in the selector (`value` is the SRID) |
| `defaultProjection` | `string｜number` | — | Projection used when the value has none |
| `coordinatesReadOnly` | `boolean` | `false` | Forbids typing the coordinates: they can only be selected on the map |
| `transformUrl` | `string` | `/api/gis/rest/transform/point` | Transformation service URL (`POST`, through the `ApiClient`) |
| `map` | `MapViewProps` | — | Configuration of the selection map (see [map.md](map.md)) |
| `mapConfigUrl` | `string` | — | URL (`GET`, `ApiClient`) of the map configuration, when `map` is not set |
| `markerZoom` | `number` | `map.zoom`, else `13` | Zoom level used to display an existing position |
| `mapTitle` | `string` | i18n | Title of the selection modal |
| `mapOverlay` | `GeoMapOverlay` | — | Dynamic components displayed over the map (`components`, `position`, `className`) |
| `emptyMarker` | `boolean` | `true` | Submits the `{name}-empty-marker` input |
| `emptyMarkerSuffix` | `string` | `-empty-marker` | Suffix of the empty-marker input name |
| `emptyMarkerValue` | `string` | `1` | Value of the empty-marker input |
| `inputClassName` | `string` | — | Extra CSS class of the coordinates inputs |
| `projectionSelectProps` | `object` | — | Extra props of the `form.react-select` selector |

The value is `{longitude: string, latitude: string, projection: string}`.

## JSON configuration

Generated by the `GeoPointWidgetUIConfiguration` adapter (`pyams_gis.zmi.widget.point`) for
`GeoPointField` schema fields (the `GeoPointZField` widget keeps the object widget fieldset):

```json
{
  "type": "form.geo-point",
  "name": "form.widgets.position",
  "fieldCols": "col-12",
  "defaultValue": { "longitude": "2.3522", "latitude": "48.8566", "projection": "4326" },
  "props": {
    "legend": "Position",
    "projections": [
      { "value": "4326", "label": "WGS84 (GPS)" },
      { "value": "2154", "label": "Lambert 93 (Metropolitan France)" }
    ],
    "map": { "layers": [ … ], "center": { "lat": 45, "lon": 5 }, "zoom": 6 },
    "markerZoom": 15,
    "emptyMarker": true
  }
}
```

The `mapOverlay` prop is sent when the `map_overlay` attribute of the `GeoPointWidget` is set
(a dict with `components`, and optional `position` and `class_name` keys).

## Accessibility

- The fieldset is labelled by its legend; every input has its own label. The latitude input has the
  `field-{name}` id (focused on validation error).
- The action buttons have accessible names (`geoPoint.selectOnMap`, `geoPoint.clear`), grouped in a
  `role="group"`.
- The modal is a `role="dialog"` with `aria-modal="true"`, labelled by its title; Tab cycles inside
  it and Escape closes it. The *Use map center* button selects a position without a pointer (move
  the map with the keyboard arrows first); the selected position is announced (`aria-live`).

## i18n

`geoPoint.*`: `longitude`, `latitude`, `projection`, `actions`, `selectOnMap`, `clear`, `mapTitle`,
`mapLabel`, `accept`, `cancel`, `close`, `mapHint`, `useCenter`, `selection` (`{{latitude}}`, `{{longitude}}`; never `lng`, which is the i18next language option),
`transformError`, `transforming`, `mapConfigError`, `marker`, `incomplete`, `invalidCoordinates`.
