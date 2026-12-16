# mxn — one JavaScript API for every web map

**mxn** (Mapstraction) lets you write map code once and run it on Leaflet, OpenLayers, MapLibre, ArcGIS, Google Maps,
Azure Maps, HERE, Apple MapKit, Cesium and 60+ other providers and versions — and switch between them with one word.

**Website & live Studio:** <https://mxn.surge.sh> · **Original project:** [mapstraction/mxn](https://github.com/mapstraction/mxn)
([archived site](https://web.archive.org/web/20140115023835/http://mapstraction.com/))

mxn 4 revives Mapstraction (2006–2014) and its 2016–2018 extended fork for 2026:

- **Every provider and version managed** — 67 providers, 80 versions with status (active, retiring, discontinued …),
  licence, offline rights and API keys: `mxn.load('leaflet@2.0.0-beta.6')`, `mxn.load('esri@4.34')`.
- **Modern engines** — Leaflet 1.9 & 2.0, OpenLayers 10, MapLibre 5 & 6 (also Mapbox GL 3, MapTiler, TomTom), ArcGIS
  Maps SDK 4.x & 5.x, Google Maps, Azure Maps, HERE 3.x, Apple MapKit 5 & 6, CesiumJS.
- **Data layers** — GeoJSON, WFS, ArcGIS feature services, OpenStreetMap (Overpass), CSV, WMS, XYZ, KML: query with SQL,
  select, filter, style, label, classify, heat maps, buffers, spatial queries.
- **Geocoding & routing** with each provider's own services, or OpenStreetMap (Nominatim / OSRM) on open maps.
- **AI-ready commands** — 60 map commands with JSON schemas and LLM tool definitions; calls are parsed, never evaluated.
- **Licensing-aware** — vendor services stay on the maps whose terms allow them.
- **Offline & file://** — open-source SDKs can be bundled; every page works from disk, a web server or a CDN.
- **Plain browser JavaScript** — one file, no npm, no bundler, no build step for users.

## Use it

```html
<div id="map" style="height:400px"></div>
<script src="https://mxn.surge.sh/dist/mxn.min.js"></script>   <!-- or dist/mxn.min.js from this repository -->
<script>
  mxn.load('maplibre').then(function () {
    var map = new mxn.Mapstraction('map', 'maplibre', { center: new mxn.LatLonPoint(1.2839, 103.8607), zoom: 14 });
    map.addMarker(new mxn.Marker(map.getCenter()));

    var cities = map.addData({ type: 'geojson', url: 'examples/data/world-cities.geojson', name: 'Cities' });
    cities.ready.then(function () { cities.select('pop_max > 10000000'); cities.setLabel('name'); });

    map.route('Marina Bay Sands', 'Changi Airport');
  });
</script>
```

Change `'maplibre'` to `'leaflet'`, `'openlayers'`, `'esri'`, `'cesium'`, `'google'` … and nothing else changes.
`examples/quickstart.html` is a complete page.

**API keys** (Google, Azure, HERE, Apple, Mapbox …): `mxn.keys.set('google', '…')` for the page, `window.mxnKeys`
(e.g. a git-ignored `source/mxn.keys.js`, see `source/mxn.keys.example.js`), or `mxn.keys.save({google: '…'})` —
stored encrypted in the browser (AES-GCM with a non-extractable key).

**Old pages** keep working: `<script src="source/mxn.js?(googlev3,leafletv1,[autoload])"></script>`.

**AI agents:**

```js
var tools = mxn.commands.toolDefinitions('anthropic', map);       // only what this provider supports
mxn.commands.execute(map, { name: 'panBy', input: { distance: 2, direction: 'north', unit: 'km' } });
mxn.commands.execute(map, 'setBasemap("satellite")');
```

## Repository

```
dist/mxn.min.js     the library in one file (loader, registry, core, data layers, commands, geocoding, routing and
                    the modern engines); legacy providers load on demand from source/
source/             the sources
  mxn.js            namespace, invoker, events, loader, keys
  mxn.libs.js       provider & version registry (mxn.libs.json generated)
  mxn.core.js       Mapstraction, LatLonPoint, BoundingBox, Marker, Polyline, TileMap
  mxn.data.js       data layers, SQL where engine, geometry, licensing policy
  mxn.commands.js   navigation, basemaps, controls, export, bookmarks, drawing, routing + command dispatcher
  mxn.geocoder.js / mxn.directions.js / mxn.basemap.js
  core/ commands/ data/ geocoder/ route/   one file per engine and module: mxn.<engine>v<major>.<module>.js
                    (esriv3/esriv4/esriv5, leafletv0/v1/v2, openlayersv2/v3/v10, googlev2/v3, herev2/v3 ...)
  interactive/ 3D/ label/   the 2010–2018 modules (ideLab editing & 3D, KolorMap labels)
examples/           quickstart.html, the classic 2013 examples, ideLab demos, the old test pages; data/ (Natural Earth)
```

Implementations are named after the SDK major version they target. A newer version that differs only a little
*inherits* the previous one (`esriv5` → `esriv4`): the loader loads the base first and the version file holds only the
differences.

## Providers

Live tables on <https://mxn.surge.sh/#providers> (generated from `source/mxn.libs.js`). Keyless and tested on every
build: Leaflet 1.9 & 2.0, OpenLayers 10, MapLibre 5 & 6, ArcGIS 4.34 & 5.2, CesiumJS, OneMap, Esri Leaflet, Protomaps.
Implemented, need your key: Google, Azure Maps, HERE, Apple MapKit, Mapbox, MapTiler, TomTom, OS Maps, Stadia,
MapQuest.js, Bing (retiring 2028), Yandex, Baidu. Discontinued services (Google v2, Bing v6, Nokia, Yahoo, CloudMade,
Mapzen, OpenSpace, MapQuest Open …) are kept for reference and explain what replaced them.

## Licence

BSD 3-Clause (`LICENSE`). Map SDKs, tiles and services are © their owners and used under their own terms — mxn only
loads them. Sample data: Natural Earth (public domain).

Mapstraction was created by Tom Carden, Steve Coast, Mikel Maron, Andrew Turner, Henri Bergius, Rob Moran, Derek Fowler
and Gary Gale; extended 2016–2018 and revived in 2026 by [conete](https://github.com/conete), with code from the ideLab
team (Universidad de Valladolid) and community forks (KolorMap, thegecko, cincodenada, gilesc50 and others).
