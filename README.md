<h1 align="center">mxn — Mapstraction 4</h1>

<p align="center">
  <b>One JavaScript API for every web map.</b><br>
  Write your map code once and run it on Leaflet, OpenLayers, MapLibre, ArcGIS, Google Maps, Azure Maps, HERE,
  Apple MapKit, Cesium, Baidu, AMap, Tencent, NAVER, Kakao, Yandex, 2GIS and 30+ other providers — switch between them
  by changing one word. In 2D and in 3D.<br>
  One file, plain browser JavaScript, no dependencies, no build step.
</p>

<p align="center">
  <a href="https://mxn.surge.sh"><b>🌐 mxn.surge.sh</b></a> ·
  <a href="https://mxn.surge.sh/examples/quickstart.html"><b>Demo</b></a> ·
  <a href="https://mxn.surge.sh/studio/index.html"><b>Studio</b></a> ·
  <a href="https://mxn.surge.sh/functions/index.html"><b>Functions</b></a> ·
  <a href="https://mxn.surge.sh/data/index.html"><b>Data</b></a> ·
  <a href="https://mxn.surge.sh/#mapstraction"><b>The Mapstraction story</b></a> ·
  <a href="https://github.com/mapstraction/mxn">Original Mapstraction</a>
</p>

<p align="center">
  <img alt="BSD 3-Clause license" src="https://img.shields.io/badge/license-BSD--3--Clause-4f46e5">
  <img alt="version" src="https://img.shields.io/badge/version-4.0.0-06b6d4">
  <img alt="providers" src="https://img.shields.io/badge/providers-42%20loadable-22c55e">
  <img alt="no dependencies" src="https://img.shields.io/badge/dependencies-0-0f766e">
</p>

---

```js
mxn.load('esri').then(function () {            // or 'leaflet', 'openlayers', 'maplibre', 'google', 'cesium' ...
  var map = new mxn.Mapstraction('map', 'esri', { center: new mxn.LatLonPoint(1.2839, 103.8607), zoom: 14 });
  map.addMarker(new mxn.Marker(map.getCenter()));
  map.addData({ type: 'geojson', url: 'cities.geojson' }).ready.then(function (l) { l.select('pop_max > 10000000'); });
  map.route('Marina Bay Sands', 'Changi Airport');
});
```

Same code, any map. mxn loads the right SDK version for you, keeps markers, shapes, events, basemaps, controls, data
layers and view state working the same on every provider, and tells you when a provider has been shut down and what
replaced it.

## Links

| | |
|---|---|
| Website — features, providers, versions, discontinued services | https://mxn.surge.sh |
| Demo — pick a provider, every map command as a button | https://mxn.surge.sh/examples/quickstart.html |
| Studio — try every provider live, run the test suite, save API keys (encrypted) | https://mxn.surge.sh/studio/index.html |
| Functions — every function × every engine: own, inherited, extended or generic; code to copy; the Mapstraction 2 API | https://mxn.surge.sh/functions/index.html |
| Data — GeoServer, MapServer, QGIS Server, OGC API, ArcGIS, files: live samples with code | https://mxn.surge.sh/data/index.html |
| The library (latest) | https://mxn.surge.sh/dist/mxn.min.js |
| The library (this repository) | [`dist/mxn.min.js`](dist/mxn.min.js) |
| Classic examples (2013) and ideLab demos | https://mxn.surge.sh/examples/index.html |
| The original Mapstraction | https://github.com/mapstraction/mxn · [mapstraction.com (archived)](https://web.archive.org/web/20140115023835/http://mapstraction.com/) |

## Quick start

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
Pin a version with `mxn.load('leaflet@2.0.0-beta.6')` or `mxn.load('esri@4.34')`.
The page works opened from disk (`file://`), from any web server and from the CDN.

**Old pages keep working** — the 2012 syntax still loads:
`<script src="source/mxn.js?(googlev3,leafletv1,[autoload])"></script>`.

## What's new in mxn 4

Mapstraction's last stable release was **2.0.18**; the **3.0** branch reached release candidates in 2013 and
development stopped in 2014. mxn 4 is the next major version: it keeps the 2.x/3.0 API and adds:

| | Mapstraction 2.0 / 3.0 (2011–2013) | mxn 4 (2026) |
|---|---|---|
| Providers | 11–16, hard-coded | 76 in a registry, 42 loadable, 93 versions with status, end-of-life, licence, offline rights and keys |
| Engines | Google v2/v3, Bing 6/7, OpenLayers 2, Leaflet 0.x, Yahoo, CloudMade … | Leaflet 1.9 & 2.0, OpenLayers 10, MapLibre 5 & 6, Mapbox GL 3, MapTiler, TomTom, ArcGIS 4.x & 5.x, Google, Azure Maps, HERE 3.2, Apple MapKit 5 & 6, CesiumJS, OneMap; Baidu GL, AMap 2.0, Tencent GL, Tianditu, NAVER, Kakao, Yandex v3, 2GIS MapGL; the national maps of Japan, Switzerland, France, Austria, the Netherlands, Norway and the USA; plus the legacy ones |
| 3D | — | `toggle3D`, `setCamera`, `setTerrain`, `setBuildings`; extruded polygons and 3D columns from any data layer; OGC 3D Tiles, I3S scene layers, glTF models — on ArcGIS, Cesium, MapLibre, Google (photorealistic), Azure, HERE, Baidu, AMap, Tencent, 2GIS, and a CesiumJS globe for Leaflet and OpenLayers |
| Versions | one implementation per provider | versioned implementations `<engine>v<major>` that inherit each other (`esriv5` → `esriv4`, `leafletv2` → `leafletv1`): a version holds only what changed, missing functions come up the chain — the 2016–2018 design |
| Loading | script tags you add yourself | `mxn.load()` fetches the SDK (classic, ES-module or callback), CSS and keys; offline bundles |
| Data | markers, polylines, KML/GeoRSS | data layers: GeoJSON, WFS 1.0–2.0 (GeoJSON or GML), OGC API – Features, ArcGIS feature services, OpenStreetMap (Overpass), CSV, WMS, XYZ, KML — SQL `where` queries, select, filter, style, label, classify, heat maps, buffers, spatial queries |
| Services | geocoder per provider | geocoding, reverse geocoding and routing with each provider's own services, or Nominatim / OSRM on open maps |
| Tools | — | 65 map commands (navigation, basemaps, controls, drawing & measuring, selection tools, animations, bookmarks, PNG/PDF export, rotation & 3D) with JSON schemas and LLM tool definitions |
| Animation | `animateMarker` | animated data layers on every map, 2D, tilted or 3D: wind, ocean currents, waves, traffic, ripples, thunderstorms, rain, snow, fire, hurricanes, flow arcs, 3D columns — on points, lines and polygons, driven by your fields |
| Keys | in your page source | `mxn.keys` — saved **encrypted** (AES-GCM-256, non-extractable key) in the browser, or a git-ignored `mxn.keys.js` |
| Licensing | — | vendor services stay on the maps whose terms allow them; mxn explains when it refuses |
| Pages | web server needed | `file://`, any web server or a CDN; OSM tiles fall back to a Referer-free server on `file://` |
| Defaults | scroll-wheel zoom off | scroll-wheel zoom on, like every current SDK (`{ enableScrollWheelZoom: false }` to turn it off) |
| China | — | WGS-84 data lands in the right place on Baidu (BD-09), AMap and Tencent (GCJ-02): mxn converts at the edge (`mxn.util.china`) |
| Also merged | — | ideLab (Universidad de Valladolid) editing, WFS and 3D; KolorMap labels; community fixes (thegecko, cincodenada, gilesc50 …) |
| Discontinued services | silently broken | kept for reference: Google v2, Bing v6, Nokia/Ovi, Yahoo, CloudMade, Mapzen, OpenSpace, MapQuest Open … — mxn says since when and what replaced them |

Full list: [the website](https://mxn.surge.sh/#new).

## Your data, any server

`map.addData()` loads open standards from any server, not only Esri's — and the result can be queried with SQL,
selected, filtered, styled, labelled and classified the same way on every map:

| Source | Servers | `type` |
|---|---|---|
| OGC WFS 1.0 / 1.1 / 2.0 (GeoJSON or GML 2/3/3.2, axis order handled) | GeoServer, MapServer, QGIS Server, deegree, ArcGIS Server, GeoNode | `wfs` (`server: 'geoserver' \| 'mapserver' \| 'qgis' \| 'deegree'`) |
| OGC API – Features | GeoServer, pygeoapi, QGIS Server `/wfs3`, MapServer 8, ldproxy | `ogcapi` |
| OGC WMS 1.1 / 1.3 (vendor params such as `CQL_FILTER`, `TIME`) | any WMS; as an overlay or an opaque basemap | `wms` |
| XYZ / WMTS REST tiles | GeoWebCache, MapProxy, TileServer GL … | `xyz` |
| GeoJSON, CSV, GML, KML files and feeds | any web server, S3, a CDN, `file://` | `geojson`, `csv`, `gml`, `kml` |
| ArcGIS feature / map services | ArcGIS Server, ArcGIS Online | `featureservice`, `mapservice` |
| OpenStreetMap | Overpass API | `overpass` |

```js
map.addData({ type: 'wfs', url: 'https://example.org/geoserver/wfs', typeName: 'topp:states', server: 'geoserver' })
   .ready.then(function (l) { l.select('PERSONS > 10000000'); l.setLabel('STATE_ABBR'); });
map.addData({ type: 'ogcapi', url: 'https://demo.pygeoapi.io/master/collections/lakes' });
map.addData({ type: 'wms', url: 'https://example.org/cgi-bin/mapserv?map=/maps/world.map', layers: 'countries' });
```

**Editing:** `layer.addFeature()`, `moveFeature()`, `shiftFeature()`, `deleteFeature()` on any map; `layer.save()` writes ArcGIS
feature services (applyEdits) and WFS layers (WFS-T Transaction, `{ dryRun: true }` to see it first).
`layer.startEditing({ widget: true, add: 'point' })` adds click-to-add points everywhere plus the SDK's own tools: the ArcGIS
Editor widget, the Leaflet-Geoman toolbar, OpenLayers' Modify / Translate interactions.

Intranet servers work offline too: copy `dist/` and `vendor/` (the open-source SDKs) to your server, set
`mxn.config.vendorBase`, load with `{ offline: true }` and use `map.setBasemap('offline')` or your own WMS as the base.
Live samples for every server, with copy buttons: <https://mxn.surge.sh/data/index.html>.

## 3D

```js
map.toggle3D(true);                                   // ArcGIS SceneView, Cesium, tilted GL map, Google photorealistic 3D ...
map.setBuildings(true);                               // the map's 3D buildings, or OpenStreetMap 3D buildings
map.setTerrain(true, { exaggeration: 1.3 });          // ArcGIS / Esri World Elevation, AWS Terrain Tiles, Cesium terrain
map.setCamera({ lat: 45.98, lon: 7.66, zoom: 13, pitch: 70, heading: 200 });

countries.extrude('POP_EST', { scale: 0.001 });       // any data layer: polygons stand up, points become columns
quakes.setSymbol3D('cylinder', { height: 'mag', scale: 60000, radius: 40000 });   // cylinder, cone, sphere, cube
map.addData({ type: 'scene', url: '.../SceneServer' });              // I3S scene layers (ArcGIS, Cesium)
map.addData({ type: '3dtiles', url: '.../tileset.json' });           // OGC 3D Tiles (Cesium, ArcGIS meshes, Tencent); url: 'google' for Google's photorealistic tiles
var plane = map.addModel({ url: 'plane.glb', lat: 47.37, lon: 8.54, altitude: 300, heading: 90, scale: 2 });   // glTF objects
plane.moveModel({ lat: 47.38, lon: 8.55, heading: 45 });                          // animate them
parked.setModel({ url: 'plane.glb', heading: '{course}' });                        // every point of a layer as an object
park.setModel({ webStyle: 'EsriRecreationStyle', name: '{kind}' });               // ArcGIS: Esri's 3D library (swings, trees, cars, planes ...)
map.capabilities3D();                                  // what this map can do
```

Leaflet and OpenLayers draw in 2D only (OpenLayers' ol-cesium add-on needs a bundler), so on them `toggle3D(true)` and the
3D calls open a CesiumJS globe over the map with the same basemap, camera and data layers, and `toggle3D(false)` returns.
glTF objects work on ArcGIS, Cesium, MapLibre / Mapbox (drawn with three.js, loaded on first use), Google 3D, Tencent and the
globe; the same `heading` (degrees clockwise from north), `scale` and `size` (metres) give the same result on each.

## Animated layers

```js
wind.animate('wind', { speedField: 'speed_ms' });                 // particles on streamlines, coloured and paced by speed
roads.animate('traffic', { speedField: 'speed_kmh' });            // dashes at the speed of each road, slow red -> fast green
quakes.animate('ripple', { sizeField: 'mag', palette: 'heat' });   // rings as wide and frequent as the magnitude
cells.animate('lightning', { speedField: 'strikes_min' });        // flashes in storm cells, strikes on points
swell.animate('waves', { sizeField: 'wave_height_m' });           // travelling waves on lines, moving crests in areas
flights.animate('arcs', { sizeField: 'passengers' });             // origin-destination arcs, lifted when the map is tilted
layer.stopAnimation();                                             // mxn.animations lists the types and their fields
```

Types: `flow`, `traffic`, `wind`, `currents`, `waves`, `ripple`, `lightning`, `rain`, `snow`, `fire`, `pulse`, `hurricane`,
`arcs`, `columns`, `march` — each draws points, lines and polygons. Parameters: `speedField`, `sizeField`, `colorField`
(categories or numbers), `directionField`, `palette` (`wind`, `ocean`, `traffic`, `heat`, `fire`, `storm` …), `color`,
`speed`, `density`, `width`, `trail`, `direction`, `opacity`, `layerOpacity`. Wind, currents and waves draw like a
weather map — the features become one field, with a coloured background and particles or wave crests everywhere:
`background: false` keeps only the motion on your basemap, `backgroundOpacity` lightens it, `mask: landLayer` stops the
field at the coast. One canvas over the map draws every animated
layer through the engine's own projection (`map.latLonToPixel`), so it works on 2D, rotated, tilted and 3D views (Cesium's
globe, ArcGIS's scene) alike, with no WebGL. Sample data for every type is in `examples/data/anim-*.geojson`
(`tools/gen-anim-data.mjs`: synthetic weather, USGS earthquakes, OpenStreetMap roads of Singapore).

Selection tools: `map.startSelection(layer, 'rectangle' | 'polygon' | 'lasso' | 'click')` — Ctrl adds, Shift removes, the
shape turns green / red; `map.dataSelected` reports `{ count, added, removed, mode }` for every change.

## Local maps

China: **Baidu GL, AMap (Gaode) 2.0, Tencent GL, Tianditu** — your WGS-84 data (GPS, GeoJSON, OpenStreetMap) is converted
to GCJ-02 / BD-09 for you. Korea: **NAVER, Kakao**. Russia and Central Asia: **Yandex v3, 2GIS**. National mapping agencies,
no key: **GSI Japan, swisstopo, IGN France, basemap.at, PDOK, Kartverket, USGS** — also as basemap names on any raster engine:
`map.setBasemap('gsi' | 'swisstopo-photo' | 'ign' | 'pdok' …)`.

## Providers

Keyless and tested on every build: **ArcGIS 4.34 & 5.2, Leaflet 1.9 & 2.0, OpenLayers 10, MapLibre 5 & 6, CesiumJS,
OneMap, Esri Leaflet, Protomaps, GSI Japan, swisstopo, IGN, basemap.at, PDOK, Kartverket, USGS**, plus Modest Maps,
Polymaps, OpenSeadragon and d3-tile. Tested with a placeholder key (the SDK draws, the vendor's tiles refuse the key):
**Tencent GL, 2GIS**. Implemented and needing your key to try: Google, Azure Maps, HERE, Apple MapKit, Mapbox, MapTiler,
TomTom, OS Maps, Stadia, CARTO, MapQuest.js, Bing (retiring 2028), Baidu, AMap, Tianditu, NAVER, Kakao, Yandex.
Live tables with every version and every discontinued service: <https://mxn.surge.sh/#providers>.

## API keys

`mxn.keys.set('google', '…')` for the page, `window.mxnKeys = { google: '…' }` (for example in a git-ignored
`source/mxn.keys.js`, see `source/mxn.keys.example.js`), or `mxn.keys.save({ google: '…' })` — saved encrypted in the
browser with AES-GCM-256; the encryption key is a non-extractable `CryptoKey` kept in IndexedDB, `localStorage` holds
only ciphertext. Keys are only sent to the provider they belong to. The code is `mxn.keys` in
[`source/mxn.js`](source/mxn.js).

## AI agents

```js
var tools = mxn.commands.toolDefinitions('anthropic', map);       // only what this provider supports
mxn.commands.execute(map, { name: 'panBy', input: { distance: 2, direction: 'north', unit: 'km' } });
mxn.commands.execute(map, 'setBasemap("satellite")');               // parsed, never evaluated
```

## Repository

```
dist/mxn.min.js     the library in one file: loader, registry, core, data layers, commands, geocoding, routing and the
                    13 modern engine implementations (373 KB, 96 KB gzip); legacy providers load from source/ on demand
source/             the sources
  mxn.js            namespace, invoker, events, loader, encrypted keys
  mxn.libs.js       provider & version registry (mxn.libs.json is generated from it)
  mxn.core.js       Mapstraction, LatLonPoint, BoundingBox, Marker, Polyline, TileMap
  mxn.data.js       data layers, SQL where engine, geometry, licensing policy
  mxn.commands.js   the 65 map commands + dispatcher; mxn.geocoder.js, mxn.directions.js, mxn.basemap.js
  core/ commands/ data/ geocoder/ route/   one file per engine and module: mxn.<engine>v<major>.<module>.js
  interactive/ 3D/ label/                  ideLab editing & 3D, KolorMap labels
examples/           quickstart.html + tools-panel.js, the classic 2013 examples, ideLab demos, old test pages, data/
```

## The original Mapstraction

> “Mapstraction is a library that provides a common API for various javascript mapping APIs to enable switching from
> one to another as smoothly as possible. Developers can code their applications once, and then easily switch mapping
> provider based on project needs, terms and conditions, and new functionality.”
> — the Mapstraction README

Mapstraction was started in 2006 by Tom Carden, Steve Coast, Mikel Maron, Andrew Turner, Henri Bergius, Rob Moran,
Derek Fowler and Gary Gale, and built by more than forty contributors until 2014. It was used by Nestoria, GeoPress,
Reuters, the Los Angeles Times, GeoNames and IDELab, among others. The original repository is
[mapstraction/mxn](https://github.com/mapstraction/mxn) and its website lives on in the
[Internet Archive](https://web.archive.org/web/20140115023835/http://mapstraction.com/). If you used Mapstraction 2,
your code still runs here — thank you to everyone who built it. The full story, timeline and credits are on the
[Mapstraction page](https://mxn.surge.sh/#mapstraction).

## Credits

- Mapstraction authors and contributors (2006–2014) — see above and the history of
  [mapstraction/mxn](https://github.com/mapstraction/mxn).
- ideLab, Universidad de Valladolid — editing, WFS, 3D objects and CartoCiudad (2010–2016).
- Community forks: KolorMap (labels), thegecko, cincodenada, gilesc50, jpyrat and others.
- Extended 2016–2018 by [conete](https://github.com/conete): the version registry (each SDK version its own implementation,
  with state, aliases and keys), version inheritance (a version implements only what changed; missing functions are
  called up the chain on the version it inherits from), registry-driven autoload of SDK scripts, styles and keys,
  about 60 providers and a folder per module — and revived in 2026.
- Sample data: [Natural Earth](https://www.naturalearthdata.com) (public domain). Pages use
  [Variants Bootstrap](https://github.com/conete/Variants_Bootstrap) (MIT) for their UI.

## License

BSD 3-Clause, the licence Mapstraction has always used ([`LICENSE`](LICENSE)). Map SDKs, tiles and services are ©
their owners and used under their own terms — mxn only loads them.
