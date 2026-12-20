Changelog
=========

3.0.2
-----
 - updated MyAMS GIS component registration utility name

3.0.1
-----
 - added GDAL install and setup in Gitlab CI

3.0.0
-----
 - updated Python support for versions 3.9 to 3.15
 - migrated to PyAMS v3
 - added MyAMS v3 "@pyams/gis" extension (Leaflet maps, "pyams_gis.map" component), built with
   Vite and Module Federation into "zmi/resources"
 - fixed coordinates transformer axis order with GDAL 3 (points are always given as
   (longitude, latitude) with the traditional GIS axis order)

2.2.1
-----
 - updated doctests

2.2.0
-----
 - updated coordinates transformer to check for GDAL version
 - added support for data attributes to scale map to a minimum area size

2.1.4
-----
 - added type converter for SRID schema type

2.1.3
-----
 - updated point JSON converter

2.1.2
-----
 - updated layer delete request handler
 - corrected doctests

2.1.1
-----
 - corrected doctests

2.1.0
-----
 - added support for overlay vs base layers
 - added support for hidden layers
 - updated coordinates transformation API
 - updated Gitlab CI configuration

2.0.2
-----
 - corrected doctest and Gitlab-CI configuration

2.0.1
-----
 - updated Gitlab-CI configuration

2.0.0
-----
 - initial release
