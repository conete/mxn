/*
 * mxn.libs.js -- the provider & version registry (single source of truth).
 *
 * Every map provider mxn knows about, with:
 *   versions   SDK assets per version (css / js; type 'module' for ES-module-only builds, 'callback' for SDKs
 *              that signal readiness through a callback parameter) and the mxn implementation that drives it
 *   status     active | preview | legacy | retiring | regional | unknown | discontinued | planned
 *   offline    bundle   open-source SDK: may be copied into /vendor and served from your own site (tools/vendor.mjs)
 *              selfhost SDK may be self-hosted (npm), but its maps/services still need the vendor's servers + key
 *              online   SDK must be loaded from the vendor (terms of service); no offline use
 *   data       data sources mxn.data may use on this provider without breaking the provider's terms
 *              (see docs/LICENSING.md -- e.g. ArcGIS feature services only on ArcGIS-based maps, Google services only on Google maps)
 *   key        { name, label, url, required } -- read through mxn.keys.get(name), never stored in the repo
 *   ids        old 2010-2018 api ids that map to this provider (googlev3, leafletv1 ...), id -> version
 *
 * Checked: 2026-12-16 (npm registry for open-source versions; vendor sites for the rest). Re-check with
 * `npm run check-versions`, which compares this file to the npm registry.
 */
(function () {

'use strict';

var JSD = 'https://cdn.jsdelivr.net/npm/';

function npm(pkg, ver, file, extra) {
	var a = { url: JSD + pkg + '@' + ver + '/' + file };
	if (extra) { for (var k in extra) { if (extra.hasOwnProperty(k)) { a[k] = extra[k]; } } }
	return a;
}

/** ArcGIS: load the AMD modules mxn.esri needs once, after the SDK (4.x script or 5.x module) is in. */
function esriReady() {
	var names = ['esri/Map', 'esri/views/MapView', 'esri/views/SceneView', 'esri/Graphic', 'esri/layers/GraphicsLayer',
		'esri/layers/FeatureLayer', 'esri/layers/GeoJSONLayer', 'esri/layers/WebTileLayer', 'esri/layers/WMSLayer',
		'esri/layers/WFSLayer', 'esri/layers/KMLLayer', 'esri/layers/CSVLayer', 'esri/layers/TileLayer', 'esri/Basemap',
		'esri/geometry/Point', 'esri/geometry/Extent', 'esri/geometry/support/webMercatorUtils', 'esri/rest/locator',
		'esri/config', 'esri/core/reactiveUtils'];
	var keys = ['Map', 'MapView', 'SceneView', 'Graphic', 'GraphicsLayer', 'FeatureLayer', 'GeoJSONLayer', 'WebTileLayer',
		'WMSLayer', 'WFSLayer', 'KMLLayer', 'CSVLayer', 'TileLayer', 'Basemap', 'Point', 'Extent', 'webMercatorUtils', 'locator', 'config', 'reactiveUtils'];
	var waitFor = function (test, ms) {
		return new Promise(function (resolve, reject) {
			var t0 = Date.now();
			(function poll() {
				if (test()) { return resolve(); }
				if (Date.now() - t0 > ms) { return reject(new Error('ArcGIS SDK did not initialise')); }
				setTimeout(poll, 25);
			})();
		});
	};
	return waitFor(function () { return window.$arcgis || typeof window.require === 'function'; }, 20000).then(function () {
		var p = window.$arcgis && window.$arcgis.import ?
			window.$arcgis.import(names) :
			new Promise(function (resolve, reject) { window.require(names, function () { resolve(Array.prototype.slice.call(arguments)); }, reject); });
		return p.then(function (mods) {
			var ns = mxn.esri = mxn.esri || {};
			mods.forEach(function (m, i) { ns[keys[i]] = (m && m['default']) || m; });
			var key = mxn.keys.get('esri');
			if (key) { ns.config.apiKey = key; }
		});
	});
}

var providers = {

	// ----------------------------------------------------------------- open-source 2D / WebGL libraries
	leaflet: {
		name: 'Leaflet', vendor: 'Leaflet (open source)', category: 'open', region: 'global',
		homepage: 'https://leafletjs.com', license: 'BSD-2-Clause',
		status: 'active', offline: 'bundle',
		data: ['geojson', 'wfs', 'wms', 'xyz', 'overpass', 'csv', 'kml-text', '3dtiles', 'scene', 'model'],
		basemaps: ['osm', 'streets', 'topo', 'light', 'dark', 'satellite', 'hybrid', 'terrain', 'offline'],
		latest: '1.9.4',
		ids: { leafletv2: '2.0.0-beta.6', leafletv1: '1.9.4', leafletv0: '0.7.7' },
		versions: {
			'2.0.0-beta.6': { impl: 'leafletv2', status: 'preview', note: 'Leaflet 2 (ESM first, no factory functions); mxn uses the global build',
				css: [npm('leaflet', '2.0.0-beta.6', 'dist/leaflet.css')], js: [npm('leaflet', '2.0.0-beta.6', 'dist/leaflet-global.js')] },
			'1.9.4': { impl: 'leafletv1', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] },
			'0.7.7': { impl: 'leafletv0', status: 'legacy', css: [npm('leaflet', '0.7.7', 'dist/leaflet.css')], js: [npm('leaflet', '0.7.7', 'dist/leaflet.js')] }
		}
	},

	openlayers: {
		name: 'OpenLayers', vendor: 'OpenLayers (open source)', category: 'open', region: 'global',
		homepage: 'https://openlayers.org', license: 'BSD-2-Clause',
		status: 'active', offline: 'bundle',
		data: ['geojson', 'wfs', 'wms', 'wmts', 'xyz', 'overpass', 'csv', 'kml', 'gpx', 'mvt', '3dtiles', 'scene', 'model'],
		basemaps: ['osm', 'streets', 'topo', 'light', 'dark', 'satellite', 'hybrid', 'terrain', 'offline'],
		latest: '10.11.0',
		ids: { openlayersv10: '10.11.0', openlayersv4: '4.6.5', openlayersv3: '3.20.1', openlayersv2: '2.13.1' },
		versions: {
			'10.11.0': { impl: 'openlayersv10', css: [npm('ol', '10.11.0', 'ol.css')], js: [npm('ol', '10.11.0', 'dist/ol.js')] },
			'4.6.5': { impl: 'openlayersv3', status: 'legacy', css: [npm('openlayers', '4.6.5', 'dist/ol.css')], js: [npm('openlayers', '4.6.5', 'dist/ol.js')] },
			'3.20.1': { impl: 'openlayersv3', status: 'legacy', css: [npm('openlayers', '3.20.1', 'dist/ol.css')], js: [npm('openlayers', '3.20.1', 'dist/ol.js')] },
			'2.13.1': { impl: 'openlayersv2', status: 'legacy', css: [], js: [{ url: 'https://cdnjs.cloudflare.com/ajax/libs/openlayers/2.13.1/OpenLayers.js' }] }
		}
	},

	maplibre: {
		name: 'MapLibre GL JS', vendor: 'MapLibre (open source)', category: 'open', region: 'global',
		homepage: 'https://maplibre.org', license: 'BSD-3-Clause',
		status: 'active', offline: 'bundle', gl: 'maplibregl',
		data: ['geojson', 'xyz', 'mvt', 'overpass', 'wms', 'csv', 'model'],
		basemaps: ['osm', 'streets', 'liberty', 'bright', 'positron', 'light', 'dark', 'satellite', 'offline', 'demo'],
		latest: '6.22.0',
		versions: {
			'6.22.0': { impl: 'maplibrev6', note: 'ES-module build (MapLibre 6 ships no UMD bundle)',
				css: [npm('maplibre-gl', '6.22.0', 'dist/maplibre-gl.css')], js: [npm('maplibre-gl', '6.22.0', 'dist/maplibre-gl.mjs', { type: 'module', global: 'maplibregl' })] },
			'5.24.2': { impl: 'maplibrev5', css: [npm('maplibre-gl', '5.24.2', 'dist/maplibre-gl.css')], js: [npm('maplibre-gl', '5.24.2', 'dist/maplibre-gl.js')] }
		}
	},

	openseadragon: {
		name: 'OpenSeadragon (deep-zoom images)', vendor: 'OpenSeadragon (open source)', category: 'open', region: 'global',
		homepage: 'https://openseadragon.github.io', license: 'BSD-3-Clause',
		status: 'active', implStatus: 'experimental', offline: 'bundle', data: ['geojson', 'csv', 'overpass'],
		latest: '6.1.1',
		versions: {
			'6.1.1': { impl: 'openseadragon', css: [], js: [npm('openseadragon', '6.1.1', 'build/openseadragon/openseadragon.min.js')] }
		}
	},

	d3tile: {
		name: 'd3-tile', vendor: 'Observable (open source)', category: 'open', region: 'global',
		homepage: 'https://github.com/d3/d3-tile', license: 'ISC', status: 'legacy', implStatus: 'experimental', offline: 'bundle', data: ['geojson', 'csv', 'overpass'],
		statusNote: 'd3-tile 1.0 is stable but no longer developed.',
		latest: '1.0.0', ids: { 'd3-tile': '1.0.0' },
		versions: { '1.0.0': { impl: 'd3-tile', css: [], js: [npm('d3', '7.9.2', 'dist/d3.min.js'), npm('d3-tile', '1.0.0', 'dist/d3-tile.min.js')] } }
	},

	modestmaps: {
		name: 'Modest Maps', vendor: 'Stamen (open source)', category: 'open', region: 'global', license: 'BSD',
		homepage: 'https://github.com/modestmaps/modestmaps-js', status: 'legacy', implStatus: 'experimental', offline: 'bundle', data: ['geojson', 'csv', 'overpass'],
		statusNote: 'Unmaintained since ~2014; still loads.',
		latest: '3.3.5',
		versions: { '3.3.5': { impl: 'modestmaps', css: [], js: [{ url: 'https://cdnjs.cloudflare.com/ajax/libs/modestmaps/3.3.5/modestmaps.min.js' }] } }
	},

	polymaps: {
		name: 'Polymaps', vendor: 'SimpleGeo / Stamen (open source)', category: 'open', region: 'global', license: 'BSD',
		homepage: 'http://polymaps.org', status: 'legacy', implStatus: 'experimental', offline: 'bundle', data: ['geojson', 'csv', 'overpass'],
		statusNote: 'Unmaintained since 2011; the library still loads from cdnjs.',
		latest: '2.5.1',
		versions: { '2.5.1': { impl: 'polymaps', css: [], js: [{ url: 'https://cdnjs.cloudflare.com/ajax/libs/polymaps/2.5.1/polymaps.min.js' }] } }
	},

	// ----------------------------------------------------------------- MapLibre / Mapbox GL family
	mapbox: {
		name: 'Mapbox GL JS', vendor: 'Mapbox', category: 'commercial', region: 'global',
		homepage: 'https://www.mapbox.com/mapbox-gljs', license: 'Mapbox Terms of Service (v2+ is not open source)',
		terms: 'https://www.mapbox.com/legal/tos',
		status: 'active', offline: 'selfhost', gl: 'mapboxgl',
		key: { name: 'mapbox', label: 'Access token (pk.…)', url: 'https://account.mapbox.com/access-tokens/', required: true },
		data: ['geojson', 'xyz', 'mvt', 'overpass', 'csv', 'model'],
		basemaps: ['streets', 'outdoors', 'light', 'dark', 'satellite', 'hybrid', 'navigation', 'standard'],
		latest: '3.37.1',
		ids: { mapboxv2: '3.3.1-mapbox.js', mapbox: '3.37.1' },
		versions: {
			'3.37.1': { impl: 'maplibrev5', css: [npm('mapbox-gl', '3.37.1', 'dist/mapbox-gl.css')], js: [npm('mapbox-gl', '3.37.1', 'dist/mapbox-gl.js')] },
			'3.3.1-mapbox.js': { impl: 'mapboxv2', status: 'legacy', note: 'mapbox.js (Leaflet based) -- Mapbox recommends GL JS',
				css: [{ url: 'https://api.mapbox.com/mapbox.js/v3.3.1/mapbox.css' }], js: [{ url: 'https://api.mapbox.com/mapbox.js/v3.3.1/mapbox.js' }] }
		}
	},

	maptiler: {
		name: 'MapTiler SDK JS', vendor: 'MapTiler', category: 'commercial', region: 'global',
		homepage: 'https://docs.maptiler.com/sdk-js/', license: 'BSD-3-Clause SDK; MapTiler Cloud terms for maps',
		status: 'active', offline: 'selfhost', gl: 'maptilersdk',
		key: { name: 'maptiler', label: 'API key', url: 'https://cloud.maptiler.com/account/keys/', required: true },
		data: ['geojson', 'xyz', 'mvt', 'overpass', 'csv'],
		basemaps: ['streets', 'outdoor', 'satellite', 'hybrid', 'topo', 'light', 'dark', 'winter'],
		latest: '5.0.0',
		versions: {
			'5.0.0': { impl: 'maplibrev5', css: [npm('@maptiler/sdk', '5.0.0', 'dist/maptiler-sdk.css')],
				js: [npm('@maptiler/sdk', '5.0.0', 'dist/maptiler-sdk.mjs', { type: 'module', global: 'maptilersdk' })] }
		}
	},

	tomtom: {
		name: 'TomTom Maps SDK for Web', vendor: 'TomTom', category: 'commercial', region: 'global',
		homepage: 'https://developer.tomtom.com/maps-sdk-web-js', license: 'TomTom terms',
		status: 'active', offline: 'selfhost', gl: 'tt',
		key: { name: 'tomtom', label: 'API key', url: 'https://developer.tomtom.com/user/me/apps', required: true },
		data: ['geojson', 'xyz', 'overpass', 'csv'],
		basemaps: ['streets', 'light', 'dark', 'satellite', 'hybrid'],
		latest: '6.25.0',
		versions: {
			'6.25.0': { impl: 'maplibrev5', css: [npm('@tomtom-international/web-sdk-maps', '6.25.0', 'dist/maps.css')],
				js: [npm('@tomtom-international/web-sdk-maps', '6.25.0', 'dist/maps-web.min.js')] },
			'3.1.0': { impl: 'tomtom', status: 'discontinued', css: [], js: [] }
		}
	},

	protomaps: {
		name: 'Protomaps / PMTiles (self-hosted, offline basemaps)', vendor: 'Protomaps (open source)', category: 'open', region: 'global',
		homepage: 'https://protomaps.com', license: 'BSD-3-Clause; basemap data ODbL (OpenStreetMap)',
		status: 'active', offline: 'bundle', gl: 'maplibregl',
		data: ['geojson', 'xyz', 'mvt', 'csv'],
		basemaps: ['offline', 'light', 'dark', 'pmtiles'],
		statusNote: 'Point mxn.config.pmtiles at a .pmtiles file you host (pmtiles extract) for a fully offline vector basemap.',
		latest: '4.5.0',
		versions: {
			'4.5.0': { impl: 'maplibrev5', css: [npm('maplibre-gl', '5.24.2', 'dist/maplibre-gl.css')],
				js: [npm('maplibre-gl', '5.24.2', 'dist/maplibre-gl.js'), npm('pmtiles', '4.5.0', 'dist/pmtiles.js'), npm('@protomaps/basemaps', '5.7.2', 'dist/basemaps.js')] }
		}
	},

	// ----------------------------------------------------------------- ArcGIS
	esri: {
		name: 'ArcGIS Maps SDK for JavaScript', vendor: 'Esri', category: 'commercial', region: 'global',
		homepage: 'https://developers.arcgis.com/javascript/latest/', license: 'Esri Master License Agreement / ArcGIS terms',
		terms: 'https://www.esri.com/en-us/legal/terms/full-master-agreement',
		status: 'active', offline: 'selfhost',
		key: { name: 'esri', label: 'ArcGIS API key (optional for the classic basemaps)', url: 'https://developers.arcgis.com/', required: false },
		data: ['featureservice', 'mapservice', 'geojson', 'wfs', 'wms', 'wmts', 'kml', 'csv', 'xyz', 'overpass', '3dtiles', 'scene', 'model'],
		basemaps: ['streets', 'satellite', 'hybrid', 'topo', 'terrain', 'light', 'dark', 'oceans', 'osm', 'navigation', 'night'],
		latest: '5.2',
		ids: { arcgis: '5.2', esriv5: '5.2', esriv4: '4.34', esriv3: '3.46' },
		ready: esriReady,
		versions: {
			'5.2': { impl: 'esriv5', note: 'ES-module CDN (core.js installs the AMD loader used by mxn)',
				css: [{ url: 'https://js.arcgis.com/5.2/esri/themes/light/main.css' }],
				js: [{ url: 'https://js.arcgis.com/5.2/core.js', type: 'module' }] },
			'4.34': { impl: 'esriv4', css: [{ url: 'https://js.arcgis.com/4.34/esri/themes/light/main.css' }], js: [{ url: 'https://js.arcgis.com/4.34/' }] },
			'3.46': { impl: 'esriv3', status: 'retiring', note: 'ArcGIS API for JavaScript 3.x is retired (July 2024): no fixes, CDN still serves it',
				css: [{ url: 'https://js.arcgis.com/3.46/esri/css/esri.css' }], js: [{ url: 'https://js.arcgis.com/3.46/' }] }
		}
	},

	esrileaflet: {
		name: 'Esri Leaflet (ArcGIS services on Leaflet)', vendor: 'Esri (open source plugin)', category: 'commercial', region: 'global',
		homepage: 'https://developers.arcgis.com/esri-leaflet/', license: 'Apache-2.0 plugin; ArcGIS terms for the services',
		status: 'active', offline: 'selfhost',
		key: { name: 'esri', label: 'ArcGIS API key (optional for the classic tiles)', url: 'https://developers.arcgis.com/', required: false },
		data: ['featureservice', 'mapservice', 'geojson', 'wms', 'xyz', 'csv'],
		basemaps: ['streets', 'satellite', 'topo', 'light', 'dark', 'oceans', 'terrain'],
		latest: '3.0.19',
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'esri-streets'; } } }; },
		versions: {
			'3.0.19': { impl: 'leafletv1', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')],
				js: [npm('leaflet', '1.9.4', 'dist/leaflet.js'), npm('esri-leaflet', '3.0.19', 'dist/esri-leaflet.js')] }
		}
	},

	// ----------------------------------------------------------------- Google
	google: {
		name: 'Google Maps JavaScript API', vendor: 'Google', category: 'commercial', region: 'global',
		homepage: 'https://developers.google.com/maps/documentation/javascript', license: 'Google Maps Platform Terms of Service',
		terms: 'https://cloud.google.com/maps-platform/terms',
		status: 'active', offline: 'online',
		statusNote: 'google.maps.Marker is deprecated (Feb 2024) but not scheduled for removal; mxn uses AdvancedMarkerElement when a Map ID is set.',
		key: { name: 'google', label: 'API key', url: 'https://console.cloud.google.com/google/maps-apis/credentials', required: true },
		data: ['geojson', 'kml', 'xyz', 'overpass', 'csv', 'model', '3dtiles'],
		basemaps: ['streets', 'satellite', 'hybrid', 'terrain'],
		latest: 'weekly',
		ids: { googlev3: 'weekly', google: 'weekly' },
		versions: {
			'weekly': { impl: 'googlev3', css: [], js: [{ url: 'https://maps.googleapis.com/maps/api/js?key={key}&v=weekly&loading=async&libraries=marker,geometry&callback={callback}', type: 'callback' }] },
			'quarterly': { impl: 'googlev3', css: [], js: [{ url: 'https://maps.googleapis.com/maps/api/js?key={key}&v=quarterly&loading=async&libraries=marker,geometry&callback={callback}', type: 'callback' }] },
			'beta': { impl: 'googlev3', status: 'preview', css: [], js: [{ url: 'https://maps.googleapis.com/maps/api/js?key={key}&v=beta&loading=async&libraries=marker,geometry&callback={callback}', type: 'callback' }] }
		}
	},
	googlev2: {
		name: 'Google Maps API v2', vendor: 'Google', category: 'commercial', region: 'global', license: 'Google terms',
		status: 'discontinued', eol: '2013-11-19', replacement: 'google', offline: 'online', data: [],
		statusNote: 'Shut down; v2 requests were served by v3 until 2021.', latest: '2', versions: { '2': { impl: 'googlev2', css: [], js: [] } }
	},
	googleearth: {
		name: 'Google Earth Plugin', vendor: 'Google', category: '3d', region: 'global', license: 'Google terms',
		status: 'discontinued', eol: '2015-12-12', replacement: 'cesium', offline: 'online', data: [],
		statusNote: 'Browser plugin (NPAPI) retired.', latest: '1', ids: { google3d: '1' }, versions: { '1': { impl: 'googleearth', css: [], js: [] } }
	},

	// ----------------------------------------------------------------- Microsoft
	azuremaps: {
		name: 'Azure Maps Web SDK', vendor: 'Microsoft', category: 'commercial', region: 'global',
		homepage: 'https://learn.microsoft.com/azure/azure-maps/', license: 'Microsoft Online Services terms',
		status: 'active', offline: 'selfhost',
		statusNote: 'Successor of Bing Maps.',
		key: { name: 'azure', label: 'Subscription key', url: 'https://portal.azure.com/', required: true },
		data: ['geojson', 'xyz', 'overpass', 'csv', 'wms'],
		basemaps: ['streets', 'satellite', 'hybrid', 'light', 'dark', 'night', 'terrain'],
		latest: '3.7.4',
		versions: {
			'3.7.4': { impl: 'azuremapsv3', css: [npm('azure-maps-control', '3.7.4', 'dist/atlas.min.css')], js: [npm('azure-maps-control', '3.7.4', 'dist/atlas.min.js')] }
		}
	},
	bing: {
		name: 'Bing Maps V8 (Bing Maps for Enterprise)', vendor: 'Microsoft', category: 'commercial', region: 'global', license: 'Bing Maps terms',
		status: 'retiring', eol: '2028-06-30', replacement: 'azuremaps', offline: 'online',
		statusNote: 'Free/Basic accounts stopped working on 2025-06-30; Enterprise accounts until 2028-06-30. No new customers since mid-2024.',
		key: { name: 'microsoftv7', label: 'Bing Maps key', url: 'https://www.bingmapsportal.com/', required: true },
		data: ['geojson', 'xyz', 'csv'], basemaps: ['streets', 'satellite', 'hybrid'],
		latest: '8', ids: { microsoftv7: '8', microsoft: '8', microsoft7: '8' },
		versions: { '8': { impl: 'microsoftv7', css: [], js: [{ url: 'https://www.bing.com/api/maps/mapcontrol?key={key}&callback={callback}', type: 'callback' }] } }
	},
	microsoftv6: {
		name: 'Virtual Earth / Bing Maps v6', vendor: 'Microsoft', category: 'commercial', region: 'global', license: '',
		status: 'discontinued', eol: '2017-06-30', replacement: 'azuremaps', offline: 'online', data: [], latest: '6.3',
		versions: { '6.3': { impl: 'microsoftv6', css: [], js: [] } }
	},

	// ----------------------------------------------------------------- HERE / Nokia
	here: {
		name: 'HERE Maps API for JavaScript', vendor: 'HERE Technologies', category: 'commercial', region: 'global',
		homepage: 'https://www.here.com/docs/bundle/maps-api-for-javascript-developer-guide/', license: 'HERE terms',
		status: 'active', offline: 'online',
		statusNote: '3.2 is current (major release Oct 2025); 3.1 is deprecated, bug fixes ended Oct 2026.',
		key: { name: 'here', label: 'API key', url: 'https://platform.here.com/admin/apps', required: true },
		data: ['geojson', 'xyz', 'overpass', 'csv', 'kml'],
		basemaps: ['streets', 'satellite', 'hybrid', 'terrain', 'night'],
		latest: '3.2',
		versions: {
			'3.2': { impl: 'herev3', css: [{ url: 'https://js.api.here.com/v3/3.2/mapsjs-ui.css' }],
				// classic scripts (mapsjs.bundle.js ends with "export default H": an ES module); these also work from file://
				js: [{ url: 'https://js.api.here.com/v3/3.2/mapsjs-core.js' }, { url: 'https://js.api.here.com/v3/3.2/mapsjs-service.js' },
					{ url: 'https://js.api.here.com/v3/3.2/mapsjs-ui.js' }, { url: 'https://js.api.here.com/v3/3.2/mapsjs-mapevents.js' }] },
			'3.1': { impl: 'herev3', status: 'retiring', css: [{ url: 'https://js.api.here.com/v3/3.1/mapsjs-ui.css' }],
				js: [{ url: 'https://js.api.here.com/v3/3.1/mapsjs-core.js' }, { url: 'https://js.api.here.com/v3/3.1/mapsjs-service.js' },
					{ url: 'https://js.api.here.com/v3/3.1/mapsjs-ui.js' }, { url: 'https://js.api.here.com/v3/3.1/mapsjs-mapevents.js' }] }
		}
	},
	herev2: {
		name: 'HERE / Nokia Maps 2.5', vendor: 'HERE (Nokia)', category: 'commercial', region: 'global', license: '',
		status: 'discontinued', eol: '2019-12-31', replacement: 'here', offline: 'online', data: [],
		statusNote: 'Nokia Maps / HERE 2.x API (also known as ovi / nokia) replaced by HERE Maps API 3.x.',
		latest: '2.5.4', ids: { nokia: '2.5.4', ovi: '2.5.4', jhere: '2.5.4' }, versions: { '2.5.4': { impl: 'herev2', css: [], js: [] } }
	},

	// ----------------------------------------------------------------- Apple
	mapkit: {
		name: 'Apple MapKit JS', vendor: 'Apple', category: 'commercial', region: 'global',
		homepage: 'https://developer.apple.com/documentation/mapkitjs', license: 'Apple Developer Program terms',
		status: 'active', offline: 'online',
		statusNote: 'MapKit JS 6 replaces the custom event system with DOM events; 5.80 is the last 5.x.',
		key: { name: 'apple', label: 'MapKit JS token (JWT)', url: 'https://developer.apple.com/documentation/mapkitjs/creating-a-maps-token', required: true },
		data: ['geojson', 'overpass', 'csv'],
		basemaps: ['streets', 'satellite', 'hybrid', 'muted'],
		latest: '6', ids: { mapkitv6: '6', mapkitv5: '5', applev3: '5', apple: '6' },
		ready: function () {
			if (!mxn._mapkitInit) {
				mxn._mapkitInit = true;
				mapkit.init({ authorizationCallback: function (done) { done(mxn.keys.get('apple')); } });
			}
		},
		versions: {
			'6': { impl: 'mapkitv6', css: [], js: [{ url: 'https://cdn.apple-mapkit.com/mk/6.x.x/mapkit.js' }] },
			'5': { impl: 'mapkitv5', status: 'legacy', css: [], js: [{ url: 'https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.js' }] }
		}
	},

	// ----------------------------------------------------------------- 3D globes
	cesium: {
		name: 'CesiumJS', vendor: 'Cesium (open source)', category: '3d', region: 'global',
		homepage: 'https://cesium.com/platform/cesiumjs/', license: 'Apache-2.0 (Cesium ion content has its own terms)',
		status: 'active', offline: 'bundle',
		key: { name: 'cesium', label: 'Cesium ion token (optional)', url: 'https://ion.cesium.com/tokens', required: false },
		data: ['geojson', 'kml', 'czml', 'xyz', 'wms', 'overpass', 'csv', '3dtiles', 'scene', 'model'],
		basemaps: ['osm', 'satellite', 'streets', 'offline'],
		latest: '1.148.1',
		versions: {
			'1.148.1': { impl: 'cesiumv1', css: [npm('cesium', '1.148.1', 'Build/Cesium/Widgets/widgets.css')], js: [npm('cesium', '1.148.1', 'Build/Cesium/Cesium.js')] }
		}
	},
	worldwind: {
		name: 'NASA Web WorldWind', vendor: 'NASA / ESA (open source)', category: '3d', region: 'global', license: 'Apache-2.0',
		homepage: 'https://worldwind.arc.nasa.gov/web/', status: 'legacy', implStatus: 'planned', offline: 'bundle', data: [],
		statusNote: 'NASA suspended development in 2019 (0.11 on npm). The 2010 ideLab implementation used the Java applet, which no browser runs any more.',
		latest: '0.11.1',
		versions: { '0.11.1': { impl: 'worldwind', css: [], js: [npm('@nasaworldwind/worldwind', '0.11.1', 'build/dist/worldwind.min.js')] } }
	},
	openglobus: {
		name: 'OpenGlobus', vendor: 'OpenGlobus (open source)', category: '3d', region: 'global', license: 'MIT',
		homepage: 'https://www.openglobus.org', status: 'active', implStatus: 'planned', offline: 'bundle', data: [], latest: '0.28.7', versions: {}
	},
	itowns: {
		name: 'iTowns', vendor: 'IGN France (open source)', category: '3d', region: 'global', license: 'CeCILL-B / MIT',
		homepage: 'https://www.itowns-project.org', status: 'active', implStatus: 'planned', offline: 'bundle', data: [], latest: '2.47.0', versions: {}
	},
	osmbuildings: {
		name: 'OSM Buildings', vendor: 'OSM Buildings', category: '3d', region: 'global', license: 'BSD-2-Clause; data ODbL',
		homepage: 'https://osmbuildings.org', status: 'active', implStatus: 'experimental', offline: 'selfhost', data: ['geojson'],
		statusNote: 'OSM Buildings GL 4.x; the hosted building tiles need a key for production use.',
		latest: '4.1.1', ids: { 'osmbuildings.glmap': '4.1.1', 'osmbuildings.leaflet': '0.2.0-b', 'osmbuildings.ol2': '0.2.0-b' },
		versions: {
			'4.1.1': { impl: 'osmbuildings.glmap', css: [{ url: 'https://cdn.osmbuildings.org/4.1.1/OSMBuildings.css' }], js: [{ url: 'https://cdn.osmbuildings.org/4.1.1/OSMBuildings.js' }] },
			'0.2.0-b': { impl: 'osmbuildings.leaflet', status: 'legacy', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')],
				js: [npm('leaflet', '1.9.4', 'dist/leaflet.js'), npm('osmbuildings', '0.2.0-b', 'dist/OSMBuildings-Leaflet.js')] }
		}
	},

	// ----------------------------------------------------------------- regional providers
	onemap: {
		name: 'OneMap Singapore (SLA)', vendor: 'Singapore Land Authority', category: 'regional', region: 'sg',
		homepage: 'https://www.onemap.gov.sg/apidocs/', license: 'OneMap terms of use (attribution required)',
		status: 'active', offline: 'online',
		key: { name: 'onemap', label: 'OneMap API access token (optional: search; tiles need none)', url: 'https://www.onemap.gov.sg/apidocs/register', required: false },
		statusNote: 'Raster basemaps (Default, Night, Grey, Original, LandLot) on Leaflet; tiles only cover Singapore (zoom 11-19). OneMap search needs a token since 2024; without one mxn uses Nominatim.',
		data: ['geojson', 'wms', 'overpass', 'csv'],
		basemaps: ['onemap', 'onemap-night', 'onemap-grey', 'onemap-original', 'onemap-landlot'],
		latest: '3', ids: { onemapv2: '3', onemapv1: '1' },
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'onemap'; }, defaultView: function () { return { lat: 1.3521, lon: 103.8198, zoom: 12 }; } } }; },
		versions: {
			'3': { impl: 'leafletv1', note: 'OneMap 3 raster tiles on Leaflet 1.9.4', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] },
			'1': { impl: 'onemapv1', status: 'discontinued', note: 'OneMap 1 (ArcGIS JS 3.x based)', css: [], js: [] }
		}
	},
	osmaps: {
		name: 'OS Maps API (Ordnance Survey, OS Data Hub)', vendor: 'Ordnance Survey', category: 'regional', region: 'uk',
		homepage: 'https://osdatahub.os.uk/', license: 'OS Data Hub terms (OpenData plan is free)',
		status: 'active', offline: 'online',
		key: { name: 'osmaps', label: 'OS Data Hub project API key', url: 'https://osdatahub.os.uk/projects', required: true },
		data: ['geojson', 'wfs', 'wms', 'overpass', 'csv'],
		basemaps: ['os-road', 'os-outdoor', 'os-light'],
		statusNote: 'Successor of OS OpenSpace.',
		latest: '1',
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'os-road'; }, defaultView: function () { return { lat: 51.5074, lon: -0.1278, zoom: 12 }; } } }; },
		versions: { '1': { impl: 'leafletv1', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] } }
	},
	openspace: {
		name: 'OS OpenSpace', vendor: 'Ordnance Survey', category: 'regional', region: 'uk', license: '',
		status: 'discontinued', eol: '2021-08-31', replacement: 'osmaps', offline: 'online', data: [],
		latest: '4', ids: { openspacev4: '4' }, versions: { '4': { impl: 'openspacev4', css: [], js: [] } }
	},
	stadia: {
		name: 'Stadia Maps (incl. Stamen styles)', vendor: 'Stadia Maps', category: 'commercial', region: 'global',
		homepage: 'https://stadiamaps.com', license: 'Stadia Maps terms; Stamen styles CC BY 4.0',
		status: 'active', offline: 'online',
		key: { name: 'stadia', label: 'API key (not needed on localhost)', url: 'https://client.stadiamaps.com/', required: false },
		data: ['geojson', 'wms', 'overpass', 'csv'],
		basemaps: ['stamen-toner', 'stamen-terrain', 'stamen-watercolor', 'alidade-smooth', 'alidade-smooth-dark', 'osm-bright'],
		statusNote: 'Stamen tiles moved from tile.stamen.com to Stadia Maps on 2023-07-31.',
		latest: '1', ids: { stamen: '1' },
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'stamen-toner'; } } }; },
		versions: { '1': { impl: 'leafletv1', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] } }
	},
	carto: {
		name: 'CARTO basemaps (Voyager, Positron, Dark Matter)', vendor: 'CARTO', category: 'commercial', region: 'global',
		homepage: 'https://carto.com/basemaps', license: 'CARTO basemap terms (free tier with a key); data (c) OpenStreetMap',
		status: 'active', offline: 'online',
		key: { name: 'carto', label: 'Basemaps API key (free)', url: 'https://www.carto.com/basemaps/apikey/', required: true },
		data: ['geojson', 'wms', 'overpass', 'csv'],
		basemaps: ['voyager', 'light', 'dark'],
		statusNote: 'basemaps.cartocdn.com now needs a free API key; without one every tile says "API KEY REQUIRED".',
		latest: '1',
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'voyager'; } } }; },
		versions: { '1': { impl: 'leafletv1', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] } }
	},
	mapquest: {
		name: 'MapQuest.js', vendor: 'MapQuest (System1)', category: 'commercial', region: 'us',
		homepage: 'https://developer.mapquest.com/documentation/mapquest-js/v1.3/', license: 'MapQuest terms',
		status: 'active', implStatus: 'experimental', offline: 'online',
		key: { name: 'mapquest', label: 'API key', url: 'https://developer.mapquest.com/', required: true },
		data: ['geojson', 'overpass', 'csv'], basemaps: ['streets', 'satellite', 'hybrid', 'light', 'dark'],
		statusNote: 'The 2010 JavaScript Maps API (v7) was retired on 2018-06-05; MapQuest.js (Leaflet based) is the replacement.',
		latest: '1.3.2', ids: { mapquestv7: '7', mapquest: '1.3.2' },
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'mapquest-streets'; } } }; },
		versions: {
			'1.3.2': { impl: 'leafletv1', css: [{ url: 'https://api.mqcdn.com/sdk/mapquest-js/v1.3.2/mapquest.css' }], js: [{ url: 'https://api.mqcdn.com/sdk/mapquest-js/v1.3.2/mapquest.js' }] },
			'7': { impl: 'mapquestv7', status: 'discontinued', css: [], js: [] }
		}
	},
	openmapquest: {
		name: 'MapQuest Open (OSM tiles)', vendor: 'MapQuest', category: 'open', region: 'global', license: '',
		status: 'discontinued', eol: '2016-07-11', replacement: 'leaflet', offline: 'online', data: [],
		statusNote: 'Direct tile access ended 2016-07-11.', latest: '7', ids: { openmq: '7', openmapquestv7: '7' }, versions: { '7': { impl: 'openmapquestv7', css: [], js: [] } }
	},
	// China: AMap and Tencent draw in GCJ-02, Baidu in BD-09; mxn converts from/to WGS-84 (mxn.util.china)
	baidu: {
		name: 'Baidu Maps JavaScript API GL (百度地图)', vendor: 'Baidu', category: 'regional', region: 'cn',
		homepage: 'https://lbsyun.baidu.com/faq/api?title=webapi', license: 'Baidu LBS terms', status: 'active', offline: 'online',
		statusNote: 'The largest Chinese web map. Coordinates are BD-09: mxn converts WGS-84 for you. WebGL engine with tilt, rotation and 3D prisms.',
		key: { name: 'baidu', label: 'AK (browser key)', url: 'https://lbsyun.baidu.com/apiconsole/key', required: true },
		data: ['geojson', 'csv', 'xyz', 'wms', 'overpass'], basemaps: ['streets', 'satellite', 'hybrid', 'earth'],
		latest: 'gl-1.0', ids: { baidugl: 'gl-1.0', baiduglv1: 'gl-1.0' },
		overrides: function () { return { Mapstraction: { defaultView: function () { return { lat: 39.9087, lon: 116.3975, zoom: 11 }; } } }; },
		versions: {
			'gl-1.0': { impl: 'baiduglv1', css: [], js: [{ url: 'https://api.map.baidu.com/api?type=webgl&v=1.0&ak={key}&callback={callback}', type: 'callback' }] },
			'3.0': { impl: 'baidu', status: 'legacy', css: [], js: [{ url: 'https://api.map.baidu.com/api?v=3.0&ak={key}&callback={callback}', type: 'callback' }] }
		}
	},
	amap: {
		name: 'AMap / Gaode JS API 2.0 (高德地图)', vendor: 'Alibaba / AutoNavi', category: 'regional', region: 'cn', license: 'AMap terms',
		homepage: 'https://lbs.amap.com/api/javascript-api-v2/summary', status: 'active', offline: 'online',
		statusNote: 'GCJ-02 coordinates (mxn converts WGS-84). Keys created since 2021 also need their security code: save the key as "key:securitycode".',
		key: { name: 'amap', label: 'Web key (or key:securitycode)', url: 'https://console.amap.com/dev/key/app', required: true, split: ':' },
		data: ['geojson', 'csv', 'xyz', 'wms', 'overpass'], basemaps: ['streets', 'satellite', 'hybrid', 'light', 'dark', 'grey'],
		latest: '2.0', ids: { amapv2: '2.0', gaode: '2.0' },
		prepare: function () {
			var k = mxn.keys.get('amap') || '', i = k.indexOf(':');
			if (i > 0) { window._AMapSecurityConfig = { securityJsCode: k.slice(i + 1) }; }
		},
		overrides: function () { return { Mapstraction: { defaultView: function () { return { lat: 39.9087, lon: 116.3975, zoom: 11 }; } } }; },
		versions: { '2.0': { impl: 'amapv2', css: [], js: [{ url: 'https://webapi.amap.com/maps?v=2.0&key={key}&plugin=AMap.Scale,AMap.ToolBar,AMap.ControlBar,AMap.Geocoder,AMap.Driving,AMap.Walking,AMap.Riding&callback={callback}', type: 'callback' }] } }
	},
	tencent: {
		name: 'Tencent Maps JavaScript API GL (腾讯地图)', vendor: 'Tencent', category: 'regional', region: 'cn', license: 'Tencent Location Service terms',
		homepage: 'https://lbs.qq.com/webApi/javascriptGL/glGuide/glOverview', status: 'active', offline: 'online',
		statusNote: 'GCJ-02 coordinates (mxn converts WGS-84). WebGL engine: tilt, rotation, extruded polygons, glTF models and 3D Tiles.',
		key: { name: 'tencent', label: 'Key', url: 'https://lbs.qq.com/dev/console/application/mine', required: true },
		data: ['geojson', 'csv', 'xyz', 'wms', 'overpass', 'model', '3dtiles'], basemaps: ['streets', 'satellite', 'hybrid'],
		latest: '1.exp', ids: { tencentgl: '1.exp', tencentglv1: '1.exp', qq: '1.exp' },
		overrides: function () { return { Mapstraction: { defaultView: function () { return { lat: 39.9087, lon: 116.3975, zoom: 11 }; } } }; },
		versions: { '1.exp': { impl: 'tencentglv1', css: [], js: [{ url: 'https://map.qq.com/api/gljs?v=1.exp&key={key}&libraries=service,model' }] } }
	},
	tianditu: {
		name: 'Tianditu (天地图, National Platform for Common Geospatial Information Services)', vendor: 'National Geomatics Center of China', category: 'regional', region: 'cn',
		homepage: 'https://www.tianditu.gov.cn/', license: 'Tianditu terms (free key; attribution required)', status: 'active', offline: 'online',
		statusNote: 'China\'s official map, CGCS2000 (= WGS-84 for web maps, no offset). mxn shows its WMTS tiles with their annotation layer on Leaflet; the tile names (tianditu, tianditu-img, tianditu-ter) also work on OpenLayers, MapLibre and Cesium.',
		key: { name: 'tianditu', label: 'tk (browser key)', url: 'https://console.tianditu.gov.cn/api/key', required: true },
		data: ['geojson', 'csv', 'wms', 'wfs', 'xyz', 'overpass', '3dtiles', 'scene', 'model'], basemaps: ['tianditu', 'tianditu-img', 'tianditu-ter'],
		latest: '1', ids: { tianditu4: '1' },
		overrides: function () {
			return { Mapstraction: { defaultBasemapName: function () { return 'tianditu'; }, defaultView: function () { return { lat: 39.9087, lon: 116.3975, zoom: 11 }; },
				// the base tiles have no names: Tianditu publishes them as a separate annotation layer
				afterInit: function () {
					var t = mxn.Basemaps.tile('tianditu-labels');
					this.tiandituLabels = this.addTileMap(new mxn.TileMap({ url: t.url, name: 'tianditu-labels', type: mxn.Mapstraction.TileType.OVERLAY,
						options: { label: t.label, attribution: '', subdomains: t.subdomains, maxZoom: t.maxZoom, opacity: 1 } }));
					this.tiandituLabels.show();
				} } };
		},
		versions: { '1': { impl: 'leafletv1', note: 'Tianditu WMTS (vec_w + cva_w) on Leaflet 1.9.4', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] } }
	},
	kakao: {
		name: 'Kakao Maps (카카오맵)', vendor: 'Kakao', category: 'regional', region: 'kr', license: 'Kakao terms',
		homepage: 'https://apis.map.kakao.com/web/guide/', status: 'active', offline: 'online',
		statusNote: 'South Korea. Kakao uses zoom "levels" 1 (street) to 14 (country); mxn converts them to the usual zoom numbers. Register your site domain for the JavaScript key.',
		key: { name: 'kakao', label: 'JavaScript key', url: 'https://developers.kakao.com/console/app', required: true },
		data: ['geojson', 'csv', 'overpass'], basemaps: ['streets', 'satellite', 'hybrid', 'terrain'],
		latest: '2', ids: { kakaov2: '2', daum: '2' },
		ready: function () { return new Promise(function (resolve) { kakao.maps.load(resolve); }); },
		overrides: function () { return { Mapstraction: { defaultView: function () { return { lat: 37.5665, lon: 126.978, zoom: 12 }; } } }; },
		versions: { '2': { impl: 'kakaov2', css: [], js: [{ url: 'https://dapi.kakao.com/v2/maps/sdk.js?appkey={key}&autoload=false&libraries=services' }] } }
	},
	naver: {
		name: 'NAVER Maps JavaScript API v3 (네이버 지도)', vendor: 'NAVER Cloud', category: 'regional', region: 'kr', license: 'NAVER Cloud Platform terms',
		homepage: 'https://navermaps.github.io/maps.js.ncp/', status: 'active', offline: 'online',
		statusNote: 'South Korea. Since 2025 the script takes ncpKeyId (the Client ID of an NCP "Maps" application). GL mode adds tilt and rotation.',
		key: { name: 'naver', label: 'Client ID (ncpKeyId)', url: 'https://console.ncloud.com/maps/application', required: true },
		data: ['geojson', 'csv', 'xyz', 'overpass'], basemaps: ['streets', 'satellite', 'hybrid', 'terrain'],
		latest: '3', ids: { naverv3: '3' },
		overrides: function () { return { Mapstraction: { defaultView: function () { return { lat: 37.5665, lon: 126.978, zoom: 12 }; } } }; },
		versions: { '3': { impl: 'naverv3', css: [], js: [{ url: 'https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId={key}&submodules=geocoder' }] } }
	},
	yandex: {
		name: 'Yandex Maps JS API (Яндекс Карты)', vendor: 'Yandex', category: 'regional', region: 'ru',
		homepage: 'https://yandex.com/maps-api/docs/js-api/', license: 'Yandex Maps API terms',
		status: 'active', offline: 'online',
		statusNote: 'v3 (ymaps3) is current: vector map with tilt and rotation; the key must be restricted by HTTP Referer. 2.1 is still maintained (older API).',
		key: { name: 'yandex', label: 'JavaScript API key', url: 'https://developer.tech.yandex.ru/', required: true },
		data: ['geojson', 'overpass', 'csv', 'xyz'], basemaps: ['streets', 'dark'],
		latest: '3', ids: { yandexv3: '3', ymaps3: '3', yandexv2: '2.1', yandexv1: '1' },
		versions: {
			'3': { impl: 'yandexv3', css: [], js: [{ url: 'https://api-maps.yandex.ru/v3/?apikey={key}&lang=en_US' }], ready: function () { return ymaps3.ready; } },
			'2.1': { impl: 'yandexv2', status: 'legacy', css: [], js: [{ url: 'https://api-maps.yandex.ru/2.1/?apikey={key}&lang=en_US' }] },
			'1': { impl: 'yandexv1', status: 'discontinued', css: [], js: [] }
		}
	},
	twogis: {
		name: '2GIS MapGL JS API', vendor: '2GIS', category: 'regional', region: 'ru', license: '2GIS terms',
		homepage: 'https://docs.2gis.com/en/mapgl/overview', status: 'active', offline: 'online',
		statusNote: 'Russia, Central Asia, the Gulf: detailed city maps with 3D buildings, tilt and glTF models (WebGL). Geocoding uses the 2GIS Catalog API (same key if it is enabled for it).',
		key: { name: 'twogis', label: 'MapGL API key', url: 'https://platform.2gis.ru/', required: true },
		data: ['geojson', 'csv', 'xyz', 'overpass'], basemaps: ['streets', 'dark'],
		latest: '1', ids: { twogisv1: '1', '2gis': '1', mapgl: '1' },
		overrides: function () { return { Mapstraction: { defaultView: function () { return { lat: 55.7539, lon: 37.6208, zoom: 13 }; } } }; },
		versions: { '1': { impl: 'twogisv1', css: [], js: [{ url: 'https://mapgl.2gis.com/api/js/v1' }] } }
	},

	// ----------------------------------------------------------------- national mapping agencies: free tiles, no key (on Leaflet;
	// the basemap names work on every raster-capable map: map.setBasemap('gsi'))
	gsi: {
		name: 'GSI Maps (地理院タイル, Japan)', vendor: 'Geospatial Information Authority of Japan', category: 'regional', region: 'jp',
		homepage: 'https://maps.gsi.go.jp/development/ichiran.html', license: 'GSI terms (free, attribution "地理院タイル")', status: 'active', offline: 'online',
		statusNote: 'Japan\'s official map tiles: standard, pale, aerial photos and shaded relief; no key. Elevation tiles (dem_png) too.',
		data: ['geojson', 'csv', 'wms', 'wfs', 'xyz', 'overpass', '3dtiles', 'scene', 'model'], basemaps: ['gsi', 'gsi-pale', 'gsi-photo', 'gsi-relief'],
		latest: '1',
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'gsi'; }, defaultView: function () { return { lat: 35.6812, lon: 139.7671, zoom: 12 }; } } }; },
		versions: { '1': { impl: 'leafletv1', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] } }
	},
	swisstopo: {
		name: 'swisstopo (map.geo.admin.ch, Switzerland)', vendor: 'Federal Office of Topography swisstopo', category: 'regional', region: 'ch',
		homepage: 'https://www.geo.admin.ch/en/general-terms-of-use-fsdi', license: 'swisstopo open data (free, attribution)', status: 'active', offline: 'online',
		statusNote: 'Swiss national maps and SWISSIMAGE aerial photos (WMTS), no key. swisstopo also publishes 3D Tiles.',
		data: ['geojson', 'csv', 'wms', 'wfs', 'xyz', 'overpass', '3dtiles', 'scene', 'model'], basemaps: ['swisstopo', 'swisstopo-grey', 'swisstopo-photo'],
		latest: '1',
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'swisstopo'; }, defaultView: function () { return { lat: 46.948, lon: 7.4474, zoom: 13 }; } } }; },
		versions: { '1': { impl: 'leafletv1', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] } }
	},
	ign: {
		name: 'IGN Géoplateforme (France)', vendor: 'Institut national de l\'information géographique et forestière', category: 'regional', region: 'fr',
		homepage: 'https://geoservices.ign.fr/services-geoplateforme-diffusion', license: 'Licence Ouverte / Etalab 2.0', status: 'active', offline: 'online',
		statusNote: 'Plan IGN v2 and the orthophotos (WMTS), no key; the same platform serves open WMS and WFS (data.geopf.fr).',
		data: ['geojson', 'csv', 'wms', 'wfs', 'xyz', 'overpass', '3dtiles', 'scene', 'model'], basemaps: ['ign', 'ign-photo'],
		latest: '1',
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'ign'; }, defaultView: function () { return { lat: 48.8566, lon: 2.3522, zoom: 12 }; } } }; },
		versions: { '1': { impl: 'leafletv1', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] } }
	},
	basemapat: {
		name: 'basemap.at (Austria)', vendor: 'Austrian federal states and partners', category: 'regional', region: 'at',
		homepage: 'https://basemap.at/', license: 'CC BY 4.0 (basemap.at)', status: 'active', offline: 'online',
		statusNote: 'Austria\'s administrative basemap (standard, grey, orthophoto), no key.',
		data: ['geojson', 'csv', 'wms', 'wfs', 'xyz', 'overpass', '3dtiles', 'scene', 'model'], basemaps: ['basemapat', 'basemapat-grey', 'basemapat-photo'],
		latest: '1',
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'basemapat'; }, defaultView: function () { return { lat: 48.2082, lon: 16.3738, zoom: 13 }; } } }; },
		versions: { '1': { impl: 'leafletv1', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] } }
	},
	pdok: {
		name: 'PDOK BRT Achtergrondkaart (Netherlands)', vendor: 'Kadaster / PDOK', category: 'regional', region: 'nl',
		homepage: 'https://www.pdok.nl/', license: 'CC BY 4.0 (Kadaster)', status: 'active', offline: 'online',
		statusNote: 'The Dutch national background map (standard, grey, aerial), no key; PDOK also serves open WMS/WFS/OGC API.',
		data: ['geojson', 'csv', 'wms', 'wfs', 'ogcapi', 'xyz', 'overpass', '3dtiles', 'scene', 'model'], basemaps: ['pdok', 'pdok-grey', 'pdok-photo'],
		latest: '1',
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'pdok'; }, defaultView: function () { return { lat: 52.3676, lon: 4.9041, zoom: 13 }; } } }; },
		versions: { '1': { impl: 'leafletv1', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] } }
	},
	kartverket: {
		name: 'Kartverket (Norway)', vendor: 'Norwegian Mapping Authority', category: 'regional', region: 'no',
		homepage: 'https://www.kartverket.no/api-og-data', license: 'CC BY 4.0 (Kartverket)', status: 'active', offline: 'online',
		statusNote: 'Norway\'s topographic and grey maps (cache.kartverket.no WMTS), no key.',
		data: ['geojson', 'csv', 'wms', 'wfs', 'xyz', 'overpass', '3dtiles', 'scene', 'model'], basemaps: ['kartverket', 'kartverket-grey'],
		latest: '1',
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'kartverket'; }, defaultView: function () { return { lat: 59.9139, lon: 10.7522, zoom: 12 }; } } }; },
		versions: { '1': { impl: 'leafletv1', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] } }
	},
	usgs: {
		name: 'USGS The National Map (USA)', vendor: 'U.S. Geological Survey', category: 'regional', region: 'us',
		homepage: 'https://www.usgs.gov/programs/national-geospatial-program/national-map', license: 'Public domain (USGS)', status: 'active', offline: 'online',
		statusNote: 'US topographic maps, imagery and shaded relief (public domain), no key.',
		data: ['geojson', 'csv', 'wms', 'wfs', 'xyz', 'overpass', '3dtiles', 'scene', 'model'], basemaps: ['usgs', 'usgs-imagery', 'usgs-relief'],
		latest: '1',
		overrides: function () { return { Mapstraction: { defaultBasemapName: function () { return 'usgs'; }, defaultView: function () { return { lat: 38.8977, lon: -77.0365, zoom: 12 }; } } }; },
		versions: { '1': { impl: 'leafletv1', css: [npm('leaflet', '1.9.4', 'dist/leaflet.css')], js: [npm('leaflet', '1.9.4', 'dist/leaflet.js')] } }
	},
	cartociudad: {
		name: 'CartoCiudad (IGN Spain)', vendor: 'Instituto Geográfico Nacional', category: 'regional', region: 'es',
		homepage: 'https://www.cartociudad.es/', license: 'CC BY 4.0 (scne.es)', status: 'active', implStatus: 'experimental', offline: 'online',
		statusNote: 'ideLab implementation (OpenLayers 2 based) for the IGN WMS + CartoCiudad geocoder/router; the geocoder REST API still answers.',
		data: ['wms', 'wfs', 'geojson'], latest: '2',
		versions: { '2': { impl: 'cartociudad', css: [], js: [{ url: 'https://cdnjs.cloudflare.com/ajax/libs/openlayers/2.13.1/OpenLayers.js' }] } }
	},
	yahoojapan: {
		name: 'Yahoo! JAPAN YOLP map API', vendor: 'LY Corporation', category: 'regional', region: 'jp', license: '',
		status: 'regional', offline: 'online', data: [],
		statusNote: 'The US Yahoo! Maps API ended in 2011. Yahoo! JAPAN kept YOLP longer but ended part of its Web APIs/SDKs on 2020-10-31; the JS map endpoint (map.yahooapis.jp/js/V1) answered 404 when checked on 2026-12-16. Kept so you can try a Japanese appid.',
		key: { name: 'yahoojapan', label: 'Yahoo! JAPAN appid', url: 'https://e.developer.yahoo.co.jp/', required: true },
		latest: 'V1', ids: { yahooj: 'V1', 'yahoo-j': 'V1' },
		versions: { 'V1': { impl: 'yahoo-j', css: [], js: [{ url: 'https://map.yahooapis.jp/js/V1/jsapi?appid={key}' }] } }
	},
	yahoo: {
		name: 'Yahoo! Maps AJAX API (US)', vendor: 'Yahoo', category: 'commercial', region: 'global', license: '',
		status: 'discontinued', eol: '2011-09-13', replacement: 'leaflet', offline: 'online', data: [], latest: '3.8',
		ids: { yahoo0: '3.8' }, versions: { '3.8': { impl: 'yahoo', css: [], js: [] } }
	},

	// ----------------------------------------------------------------- discontinued services (code kept, not loadable)
	cloudmade: { name: 'CloudMade Web Maps', vendor: 'CloudMade', category: 'commercial', region: 'global', license: '', status: 'discontinued', eol: '2014-05-01', replacement: 'maplibre', offline: 'online', data: [], latest: '0.4', versions: { '0.4': { impl: 'cloudmade', css: [], js: [] } } },
	geocommons: { name: 'GeoCommons', vendor: 'GeoIQ / Esri', category: 'commercial', region: 'global', license: '', status: 'discontinued', eol: '2015-12-31', replacement: 'esri', offline: 'online', data: [], latest: '1', versions: { '1': { impl: 'geocommons', css: [], js: [] } } },
	multimap: { name: 'Multimap', vendor: 'Microsoft', category: 'commercial', region: 'uk', license: '', status: 'discontinued', eol: '2010-12-31', replacement: 'azuremaps', offline: 'online', data: [], latest: '1.2', versions: { '1.2': { impl: 'multimap', css: [], js: [] } } },
	mapzen: { name: 'Mapzen (Tangram)', vendor: 'Mapzen', category: 'open', region: 'global', license: '', status: 'discontinued', eol: '2018-01-31', replacement: 'maplibre', offline: 'online', data: [], statusNote: 'Company shut down; Tangram/Pelias live on under the Linux Foundation.', latest: '1', versions: { '1': { impl: 'mapzen', css: [], js: [] } } },
	decarta: { name: 'deCarta', vendor: 'deCarta (Uber)', category: 'commercial', region: 'global', license: '', status: 'discontinued', eol: '2015-12-31', replacement: 'maplibre', offline: 'online', data: [], latest: '5', versions: { '5': { impl: 'decarta', css: [], js: [] } } },
	cartodb: { name: 'CARTO.js (CartoDB)', vendor: 'CARTO', category: 'commercial', region: 'global', license: '', status: 'discontinued', eol: '2021-12-31', replacement: 'maplibre', offline: 'online', data: [], statusNote: 'CARTO.js v4 is deprecated; CARTO now targets deck.gl.', latest: '4', versions: { '4': { impl: 'cartodb', css: [], js: [] } } },
	michelin: { name: 'ViaMichelin JS API', vendor: 'Michelin', category: 'commercial', region: 'eu', license: '', status: 'unknown', offline: 'online', data: [], statusNote: 'The 2010 JS API is not documented any more; Michelin now sells REST Location APIs.', latest: '1', versions: { '1': { impl: 'michelin', css: [], js: [] } } },
	gothere: { name: 'gothere.sg', vendor: 'gothere.sg', category: 'regional', region: 'sg', license: '', status: 'discontinued', replacement: 'onemap', offline: 'online', data: [], statusNote: 'Site no longer answers (checked 2026-12-16).', latest: '1', versions: { '1': { impl: 'gothere', css: [], js: [] } } },
	streetdirectory: { name: 'StreetDirectory.com', vendor: 'StreetDirectory', category: 'regional', region: 'sg', license: '', status: 'unknown', offline: 'online', data: [], statusNote: 'Site is up; the 2016 JS API is not published any more.', latest: '1', versions: { '1': { impl: 'streetdirectory', css: [], js: [] } } },
	khtml: { name: 'khtml.maplib', vendor: 'khtml', category: 'open', region: 'global', license: '', status: 'discontinued', replacement: 'leaflet', offline: 'online', data: [], latest: '1', versions: { '1': { impl: 'khtml', css: [], js: [] } } },
	mapiator: { name: 'Mapiator', vendor: 'Mapiator', category: 'open', region: 'global', license: '', status: 'discontinued', replacement: 'leaflet', offline: 'online', data: [], latest: '1', versions: { '1': { impl: 'mapiator', css: [], js: [] } } },
	jquerygeo: { name: 'jQuery Geo', vendor: 'jQuery Geo', category: 'open', region: 'global', license: '', status: 'discontinued', replacement: 'leaflet', offline: 'online', data: [], latest: '1.0', versions: { '1.0': { impl: 'jquerygeo', css: [], js: [] } } },
	jump: { name: 'Jump (jump.min.js)', vendor: '', category: 'open', region: 'global', license: '', status: 'discontinued', replacement: 'leaflet', statusNote: 'Small 2016 map library; no longer published.', offline: 'online', data: [], latest: '1', versions: { '1': { impl: 'jump', css: [], js: [] } } },
	glosm: { name: 'glosm', vendor: '', category: '3d', region: 'global', license: '', status: 'discontinued', replacement: 'maplibre', statusNote: 'OpenGL OSM renderer experiment; unmaintained.', offline: 'online', data: [], latest: '1', versions: { '1': { impl: 'glosm', css: [], js: [] } } },
	osm2world: { name: 'OSM2World', vendor: 'OSM2World', category: '3d', region: 'global', license: '', status: 'unknown', offline: 'online', data: [], latest: '1', versions: { '1': { impl: 'osm2world', css: [], js: [] } } },
	f4map: { name: 'F4map (iframe)', vendor: 'F4', category: '3d', region: 'global', license: 'F4map terms', status: 'active', implStatus: 'experimental', offline: 'online', data: [], statusNote: 'Embed only (iframe) -- no API to drive.', latest: 'demo', versions: { 'demo': { impl: 'f4map', css: [], js: [] } } },
	wikiminiatlas: { name: 'WikiMiniAtlas (iframe)', vendor: 'Wikimedia', category: 'open', region: 'global', license: 'CC BY-SA', status: 'unknown', implStatus: 'experimental', offline: 'online', data: [], latest: '1', versions: { '1': { impl: 'wikiminiatlas', css: [], js: [] } } },
	melown: { name: 'Melown / VTS Browser', vendor: 'Melown (Hexagon)', category: '3d', region: 'global', license: 'BSD-2-Clause', status: 'legacy', implStatus: 'experimental', offline: 'online', data: [], statusNote: 'Melown was acquired by Hexagon (2019); vts-browser-js is open source but quiet.', latest: '2', versions: { '2': { impl: 'melown', css: [], js: [] } } },
	nucleovisualizador: { name: 'Nucleo Visualizador (IGN Spain)', vendor: 'IGN España', category: 'regional', region: 'es', license: '', status: 'unknown', offline: 'online', data: [], latest: '1', versions: { '1': { impl: 'nucleovisualizador', css: [], js: [] } } },
	openearthview: { name: 'OpenEarthView', vendor: '', category: '3d', region: 'global', license: '', status: 'legacy', implStatus: 'experimental', offline: 'online', data: [], latest: '1', versions: { '1': { impl: 'openearthview', css: [], js: [] } } },
	webglglobe: { name: 'WebGL Globe (Chrome Experiment)', vendor: 'Google Data Arts', category: '3d', region: 'global', license: 'Apache-2.0', status: 'legacy', implStatus: 'experimental', offline: 'bundle', data: [], latest: '1', versions: { '1': { impl: 'webglglobe', css: [], js: [] } } },
	webglsystem: { name: 'WebGL solar system', vendor: '', category: '3d', region: 'global', license: '', status: 'legacy', implStatus: 'experimental', offline: 'bundle', data: [], latest: '1', versions: { '1': { impl: 'webglsystem', css: [], js: [] } } },
	openscience: { name: 'OpenScience map', vendor: '', category: 'open', region: 'global', license: '', status: 'unknown', offline: 'online', data: [], latest: '1', versions: { '1': { impl: 'openscience', css: [], js: [] } } },
	deckgl: { name: 'deck.gl (overlay)', vendor: 'OpenJS Foundation', category: 'open', region: 'global', license: 'MIT', homepage: 'https://deck.gl', status: 'active', implStatus: 'planned', offline: 'bundle', data: [], latest: '9.4.2', versions: {} }
};

/**
 * mxn implementations (files in source/core, plus optional per-module files) and which modules they implement.
 */
var implementations = {
	// <family>v<major>: the SDK major version the file targets. "inherit": loads that implementation first and copies
	// its functions (all modules), so a version file only holds what changed (your 2016 provider inheritance).
	leafletv2: { label: 'Leaflet 2.x', inherit: 'leafletv1', modules: [], support: 'full' },
	leafletv1: { label: 'Leaflet 1.x', modules: ['commands', 'data', 'geocoder', 'directions', '3d'], support: 'full' },
	leafletv0: { label: 'Leaflet 0.7', modules: [], support: 'legacy' },
	openlayersv10: { label: 'OpenLayers 6-10', modules: ['commands', 'data', 'geocoder', 'directions', '3d'], support: 'full' },
	openlayersv3: { label: 'OpenLayers 3-4', modules: [], support: 'legacy' },
	openlayersv2: { label: 'OpenLayers 2', modules: ['geocoder', 'interactive'], support: 'legacy' },
	maplibrev6: { label: 'MapLibre GL JS 6', inherit: 'maplibrev5', modules: [], support: 'full' },
	maplibrev5: { label: 'MapLibre 5 / Mapbox GL 3 / MapTiler / TomTom', modules: ['commands', 'data', 'geocoder', 'directions', '3d'], support: 'full' },
	esriv5: { label: 'ArcGIS Maps SDK 5.x', inherit: 'esriv4', modules: [], support: 'full' },
	esriv4: { label: 'ArcGIS Maps SDK 4.x', modules: ['commands', 'data', 'geocoder', 'directions', '3d'], support: 'full' },
	esriv3: { label: 'ArcGIS API 3.x', modules: [], support: 'legacy' },
	googlev3: { tested: false, label: 'Google Maps JS v3 (+ photorealistic 3D maps)', modules: ['commands', 'data', 'geocoder', 'directions', 'label', '3d'], support: 'full' },
	azuremapsv3: { tested: false, label: 'Azure Maps v3', modules: ['commands', 'data', 'geocoder', 'directions', '3d'], support: 'full' },
	herev3: { tested: false, label: 'HERE 3.1 / 3.2', modules: ['commands', 'data', 'geocoder', 'directions', '3d'], support: 'full' },
	mapkitv6: { tested: false, label: 'MapKit JS 6', inherit: 'mapkitv5', modules: [], support: 'full' },
	mapkitv5: { tested: false, label: 'MapKit JS 5', modules: ['commands', 'data', 'geocoder', 'directions'], support: 'full' },
	cesiumv1: { label: 'CesiumJS 1.x', modules: ['commands', 'data', 'geocoder', 'directions', '3d'], support: 'full' },
	// regional engines (in mxn.min.js too). tested: 'placeholder' = exercised by the tests with a placeholder key (the SDK
	// loads and draws, the vendor's tiles answer "invalid key"); false = written from the vendor's reference only
	baiduglv1: { tested: false, label: 'Baidu Maps JS API GL 1.0', region: 'cn', modules: ['commands', 'data', 'geocoder', 'directions', '3d'], support: 'full' },
	amapv2: { tested: false, label: 'AMap (Gaode) JS API 2.0', region: 'cn', modules: ['commands', 'data', 'geocoder', 'directions', '3d'], support: 'full' },
	tencentglv1: { tested: 'placeholder', label: 'Tencent Maps JS API GL', region: 'cn', modules: ['commands', 'data', 'geocoder', 'directions', '3d'], support: 'full' },
	naverv3: { tested: false, label: 'NAVER Maps JS v3', region: 'kr', modules: ['commands', 'data', 'geocoder'], support: 'full' },
	kakaov2: { tested: false, label: 'Kakao Maps JS v2', region: 'kr', modules: ['commands', 'data', 'geocoder'], support: 'full' },
	yandexv3: { tested: false, label: 'Yandex Maps JS API v3', region: 'ru', modules: ['commands', 'data', 'geocoder', 'directions'], support: 'full' },
	twogisv1: { tested: 'placeholder', label: '2GIS MapGL JS 1.x', region: 'ru', modules: ['commands', 'data', 'geocoder', '3d'], support: 'full' },
	microsoftv7: { label: 'Bing Maps V8', modules: ['geocoder'], support: 'legacy' },
	yandexv2: { label: 'Yandex 2.1', modules: ['geocoder'], support: 'legacy' },
	mapboxv2: { label: 'mapbox.js', modules: [], support: 'legacy' },
	cartociudad: { label: 'CartoCiudad', modules: ['geocoder'], support: 'legacy' },
	// small tile engines without marker/vector APIs: the shared tileview file draws markers, bubbles and lines for them
	tileview: { label: 'Shared code for the small tile engines (not a map on its own)', modules: [], support: 'base' },
	modestmaps: { label: 'Modest Maps 3', inherit: 'tileview', modules: [], support: 'legacy' },
	polymaps: { label: 'Polymaps 2.5', inherit: 'tileview', modules: [], support: 'legacy' },
	openseadragon: { label: 'OpenSeadragon 6 (web map tiles as a deep-zoom image)', inherit: 'tileview', modules: [], support: 'legacy' },
	'd3-tile': { label: 'd3 7 + d3-tile 1.0', inherit: 'tileview', modules: [], support: 'legacy' }
};

/**
 * Generic modules: the file loaded once for each requested module.
 */
var modules = {
	core: { file: null },
	commands: { file: 'mxn.commands.js', present: function () { return !!mxn.commands; }, label: 'Navigation, basemaps, controls, export, bookmarks, drawing + command dispatcher (AI tool calls)' },
	data: { file: 'mxn.data.js', present: function () { return !!mxn.DataLayer; }, label: 'Data layers: GeoJSON, WFS, ArcGIS feature services, OSM Overpass, CSV, WMS -- query/select/filter/style/label' },
	geocoder: { file: 'mxn.geocoder.js', present: function () { return !!(mxn.services && mxn.services.geocode); }, label: 'Geocoding: mxn.Geocoder + provider services (Nominatim for open maps)' },
	interactive: { file: 'mxn.interactive.impl.js', present: function () { return !!mxn.MapstractionInteractive; }, label: 'ideLab interactive editing (WKT/GeoJSON, edit mode)' },
	directions: { file: 'mxn.directions.js', folder: 'route', present: function () { return !!(mxn.services && mxn.services.route); }, label: 'Routing / directions (provider services, OSRM for open maps)' },
	label: { file: null, suffix: 'core.labels', label: 'Marker labels (KolorMap, Google)' },
	'3d': { file: 'mxn.3d.js', present: function () { return !!mxn.Mapstraction.prototype.setTerrain; }, label: '3D: 2D/3D view, camera, terrain, buildings, extrusion, 3D symbols, 3D Tiles, scene layers (I3S), glTF models' },
	'3d-legacy': { file: 'mxn.3d.legacy.js', present: function () { return !!mxn.Mapstraction3D; }, label: 'Mapstraction3D (2010 globe plugins: Google Earth, Bing 3D, WorldWind Java)' },
	basemap: { file: 'mxn.basemap.js', present: function () { return !!mxn.BaseMapProviders; }, label: 'Tile basemap catalogue' },
	animate: { file: 'mxn.animate.js', present: function () { return !!mxn.animations; }, label: 'Animated data layers: wind, currents, waves, traffic, ripples, storms, rain, snow, fire, hurricanes, flow arcs, 3D columns -- on every map' }
};

var STATUS = {
	active: 'Active -- supported by its vendor and by mxn',
	preview: 'Preview / beta release',
	legacy: 'Old version or unmaintained library -- still loads',
	retiring: 'Works today; end-of-life announced',
	regional: 'Partly shut down -- may still work in some regions',
	unknown: 'Status could not be verified',
	discontinued: 'Service shut down -- the code is kept for reference but the map cannot load',
	planned: 'Listed in the catalogue; no mxn implementation yet'
};

var libs = mxn.libs = {
	schema: 2,
	updated: '2026-12-16',
	providers: providers,
	implementations: implementations,
	modules: modules,
	statuses: STATUS,
	loaded: {},

	/**
	 * Resolves 'leaflet', 'leaflet@1.9.4', 'leafletv1', 'googlev3', 'onemap@3' ... to
	 * { apiId, providerId, provider, version, entry, impl, status }.
	 */
	resolve: function (spec, version, quiet) {
		var s = String(spec).trim();
		var at = s.indexOf('@');
		var id = (at >= 0 ? s.slice(0, at) : s).toLowerCase();
		var ver = version || (at >= 0 ? s.slice(at + 1) : null);
		var pid = null, apiId = null;
		if (providers.hasOwnProperty(id)) {
			pid = id;
		}
		else {
			for (var p in providers) {
				if (providers.hasOwnProperty(p) && providers[p].ids && providers[p].ids.hasOwnProperty(id)) {
					pid = p;
					ver = ver || providers[p].ids[id];
					apiId = id;
					break;
				}
			}
		}
		if (!pid) {
			if (quiet) { return null; }
			throw mxn.ProviderError('Unknown mxn provider "' + spec + '"', 'unknown');
		}
		var provider = providers[pid];
		ver = ver || provider.latest;
		var entry = provider.versions[ver];
		if (!entry) {
			if (quiet) { return null; }
			throw mxn.ProviderError(provider.name + ' has no version "' + ver + '" (known: ' + Object.keys(provider.versions).join(', ') + ')', 'version');
		}
		entry.css = entry.css || [];
		entry.js = entry.js || [];
		// legacy ids keep their own api id when it is exactly the implementation name (old pages call
		// new mxn.Mapstraction('map', 'googlev3')); everything else registers under the provider id.
		if (!apiId || apiId !== entry.impl) { apiId = pid; }
		return {
			apiId: apiId,
			providerId: pid,
			provider: provider,
			version: ver,
			entry: entry,
			impl: entry.impl,
			status: entry.status || provider.status,
			implStatus: provider.implStatus || (implementations[entry.impl] ? implementations[entry.impl].support : 'experimental')
		};
	},

	/**
	 * Returns a mxn.ProviderError when a resolved provider cannot be loaded (discontinued, planned, missing key), else null.
	 */
	check: function (r) {
		var p = r.provider;
		if (r.status === 'discontinued') {
			return mxn.ProviderError(p.name + ' is discontinued' + (p.eol ? ' (since ' + p.eol + ')' : '') + '. ' +
				(p.statusNote ? p.statusNote + ' ' : '') +
				(p.replacement && providers[p.replacement] ? 'Use ' + providers[p.replacement].name + ' instead.' : ''), 'discontinued', r);
		}
		if (r.status === 'planned' || p.implStatus === 'planned' || !r.entry.js.length) {
			return mxn.ProviderError(p.name + (r.entry.js.length ? ' is listed but has no mxn implementation yet.' : ' cannot be loaded (no SDK published).'), 'planned', r);
		}
		if (p.key && p.key.required && !mxn.keys.get(p.key.name)) {
			return mxn.ProviderError(p.name + ' needs a ' + p.key.label + ' -- add it in the Keys panel or mxn.keys.set("' + p.key.name + '", "...")' +
				(p.key.url ? ' (get one at ' + p.key.url + ')' : ''), 'key', r);
		}
		return null;
	},

	/** implementation chain, base first: esriv5 -> ['esriv4', 'esriv5'] */
	implChain: function (impl) {
		var chain = [impl], seen = {};
		while (implementations[chain[0]] && implementations[chain[0]].inherit && !seen[chain[0]]) {
			seen[chain[0]] = true;
			chain.unshift(implementations[chain[0]].inherit);
		}
		return chain;
	},

	/** modules an implementation offers, including inherited ones */
	implModules: function (impl) {
		var out = [];
		libs.implChain(impl).forEach(function (i) { ((implementations[i] || {}).modules || []).forEach(function (m) { if (out.indexOf(m) < 0) { out.push(m); } }); });
		return out;
	},

	/** provider file of a module: directions -> route/mxn.<impl>.directions.js, label -> label/mxn.<impl>.core.labels.js */
	moduleFile: function (mod, impl) {
		var m = modules[mod] || {};
		return (m.folder || mod) + '/mxn.' + impl + '.' + (m.suffix || mod) + '.js';
	},

	/** Path under /vendor for an npm-CDN url (jsDelivr / unpkg), else null. */
	vendorPath: function (url) {
		var m = String(url).match(/^https:\/\/(?:cdn\.jsdelivr\.net\/npm|unpkg\.com)\/(.+)$/);
		if (m) { return m[1]; }
		m = String(url).match(/^https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/(.+)$/);
		return m ? 'cdnjs/' + m[1] : null;
	},

	offlineText: function (p) {
		return {
			bundle: 'open-source SDK -- may be copied to /vendor (npm run vendor) and served offline; basemap tiles still need a source you are allowed to cache (your own tiles, PMTiles, the bundled Natural Earth layer).',
			selfhost: 'SDK may be self-hosted, but the vendor\'s maps and services need its servers and a key; caching their tiles is not allowed.',
			online: 'SDK must be loaded from the vendor\'s servers (terms of service); no offline use.'
		}[p.offline] || '';
	},

	/** Flat list for UIs: [{id, name, status, latest, versions[], category, ...}] */
	list: function () {
		return Object.keys(providers).map(function (id) {
			var p = providers[id];
			return {
				id: id, name: p.name, vendor: p.vendor, category: p.category, region: p.region, status: p.status,
				implStatus: p.implStatus || (p.versions[p.latest] && implementations[p.versions[p.latest].impl] ? implementations[p.versions[p.latest].impl].support : 'experimental'),
				latest: p.latest, versions: Object.keys(p.versions), offline: p.offline, key: p.key || null,
				data: p.data || [], basemaps: p.basemaps || [], license: p.license, homepage: p.homepage,
				statusNote: p.statusNote || '', eol: p.eol || null, replacement: p.replacement || null
			};
		});
	}
};

/**
 * mxn.Providers -- the 2013-2018 registry shape ({type, state, style[], script[]}), derived for old code.
 */
mxn.Providers = {};
Object.keys(providers).forEach(function (pid) {
	var p = providers[pid];
	var add = function (id, ver) {
		var e = p.versions[ver];
		if (!e) { return; }
		mxn.Providers[id] = {
			type: 'master',
			state: (e.status || p.status) === 'discontinued' ? 'obsolete' : 'active',
			meta: null,
			style: (e.css || []).map(function (a) { return { src: typeof a === 'string' ? a : a.url, conditional: null }; }),
			script: (e.js || []).map(function (a) { return { src: typeof a === 'string' ? a : a.url, auth: !!p.key, authType: p.key ? 'url' : null }; })
		};
	};
	add(pid, p.latest);
	if (p.ids) { Object.keys(p.ids).forEach(function (id) { add(id, p.ids[id]); }); }
});

// legacy synchronous autoload requested on the mxn.js script tag
if (mxn._autoloadRequest && !mxn._autoloadDone) {
	mxn._autoloadDone = true;
	mxn._legacyAutoload(mxn._autoloadRequest.providers, mxn._autoloadRequest.modules);
}

})();
