/*
 * mxn GL implementation -- MapLibre GL JS 5/6, and the GL-compatible SDKs that reuse it:
 * Mapbox GL JS 3 (mapboxgl), MapTiler SDK 5 (maptilersdk), TomTom Maps SDK 6 (tt) and Protomaps/PMTiles.
 *
 * Zoom: GL maps use 512px tiles, so their zoom is one less than the classic 256px zoom that mxn uses
 * everywhere else; this implementation converts (ZOOM_OFFSET) so setZoom(12) shows the same area on every provider.
 * Overlays (polylines, data layers) are kept in a registry and re-added after a style change (basemap switch).
 */
(function () {

var ZOOM_OFFSET = 1;
var uid = 0;

var OSM_RASTER = {
	version: 8,
	glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
	sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19,
		attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' } },
	layers: [{ id: 'osm', type: 'raster', source: 'osm' }]
};

function rasterStyle(name) {
	var t = mxn.Basemaps.tile(name);
	if (!t) { return null; }
	return {
		version: 8,
		glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
		sources: { base: { type: 'raster', tiles: mxn.Basemaps.expandSubdomains(t.url, t.subdomains), tileSize: 256, maxzoom: t.maxZoom, attribution: t.attribution } },
		layers: [{ id: 'base', type: 'raster', source: 'base' }]
	};
}

/** Offline basemap: Natural Earth countries (public domain) served with mxn; no glyphs, so no labels. */
function offlineStyle() {
	return {
		version: 8,
		sources: { countries: { type: 'geojson', data: (window.mxnData && window.mxnData['world-countries.geojson']) || mxn.config.offlineBasemap || (mxn.config.base + '../examples/data/world-countries.geojson'),
			attribution: 'Made with Natural Earth (public domain)' } },
		layers: [
			{ id: 'sea', type: 'background', paint: { 'background-color': '#cfe3f3' } },
			{ id: 'land', type: 'fill', source: 'countries', paint: { 'fill-color': '#f4f1ea' } },
			{ id: 'borders', type: 'line', source: 'countries', paint: { 'line-color': '#9a8f7d', 'line-width': 0.6 } }
		]
	};
}

function protomapsStyle(flavor) {
	var url = mxn.config.pmtiles;
	if (!url || typeof pmtiles === 'undefined' || typeof basemaps === 'undefined') { return offlineStyle(); }
	return {
		version: 8,
		glyphs: mxn.config.glyphs || 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
		sprite: 'https://protomaps.github.io/basemaps-assets/sprites/v4/' + (flavor || 'light'),
		sources: { protomaps: { type: 'vector', url: 'pmtiles://' + url, attribution: '<a href="https://protomaps.com">Protomaps</a> &copy; <a href="https://openstreetmap.org">OpenStreetMap</a>' } },
		layers: basemaps.layers('protomaps', basemaps.namedFlavor(flavor || 'light'), { lang: 'en' })
	};
}

/** Style for a canonical basemap name, per GL flavour. */
function styleFor(kind, name) {
	name = String(name || '').toLowerCase();
	if (name === 'offline') { return offlineStyle(); }
	if (kind === 'mapbox') {
		var mb = { streets: 'streets-v12', outdoors: 'outdoors-v12', light: 'light-v11', dark: 'dark-v11', satellite: 'satellite-v9',
			hybrid: 'satellite-streets-v12', navigation: 'navigation-day-v1', night: 'navigation-night-v1', standard: 'standard' }[name];
		return mb ? 'mapbox://styles/mapbox/' + mb : null;
	}
	if (kind === 'maptiler') {
		var ms = window.maptilersdk && maptilersdk.MapStyle;
		var key = { streets: 'STREETS', outdoor: 'OUTDOOR', satellite: 'SATELLITE', hybrid: 'HYBRID', topo: 'TOPO', light: 'DATAVIZ.LIGHT', dark: 'DATAVIZ.DARK', winter: 'WINTER' }[name];
		if (!ms || !key) { return null; }
		return key.split('.').reduce(function (o, k) { return o && o[k]; }, ms);
	}
	if (kind === 'tomtom') {
		return null; // the TomTom SDK applies its own default style; mxn does not hard-code TomTom style urls
	}
	if (kind === 'protomaps') {
		return protomapsStyle({ dark: 'dark', light: 'light', pmtiles: 'light' }[name] || 'light');
	}
	// MapLibre: free, keyless styles (OpenFreeMap vector styles, OSM/Esri/CARTO raster)
	var free = {
		streets: 'https://tiles.openfreemap.org/styles/liberty',
		liberty: 'https://tiles.openfreemap.org/styles/liberty',
		bright: 'https://tiles.openfreemap.org/styles/bright',
		positron: 'https://tiles.openfreemap.org/styles/positron',
		demo: 'https://demotiles.maplibre.org/style.json'
	};
	if (free[name]) { return free[name]; }
	if (name === 'osm' && !mxn.Basemaps.osmBlocked()) { return OSM_RASTER; }
	return rasterStyle(name);
}

function glNS(api) {
	var r = mxn.libs && mxn.libs.loaded[api];
	var name = (r && r.provider.gl) || 'maplibregl';
	return window[name] || window.maplibregl;
}

function glKind(api) {
	var r = mxn.libs && mxn.libs.loaded[api];
	return (r && r.providerId) || api;
}

/** adds (or re-adds) one overlay {id, source, layers} to a GL map once its style is ready */
function glAdd(ms, ov) {
	var map = ms.maps[ms.api];
	var doAdd = function () {
		if (ov.removed || ov.added) { return; }
		if (!map.getSource(ov.id)) { map.addSource(ov.id, ov.source); }
		ov.layers.forEach(function (l) {
			if (!map.getLayer(l.id)) { map.addLayer(l); }
			if (ov.hidden) { map.setLayoutProperty(l.id, 'visibility', 'none'); }
		});
		ov.added = true;
		if (ov.onAdd) { ov.onAdd(map); }
	};
	ms.glOverlays[ov.id] = ov;
	// sources and layers can be added as soon as the style document is parsed -- isStyleLoaded() also waits for every
	// tile, which never settles while a tilted or animated map keeps loading tiles
	var styleReady = function () { return !!(map.style && (map.style._loaded || map.isStyleLoaded())); };
	if (styleReady()) {
		try { doAdd(); return ov; } catch (e) { /* style still loading: wait */ }
	}
	var retry = function () {
		if (ov.added || ov.removed) { map.off('idle', retry); map.off('styledata', retry); return; }
		if (styleReady()) {
			try { doAdd(); } catch (e) { return; }
			map.off('idle', retry);
			map.off('styledata', retry);
		}
	};
	map.on('idle', retry);
	map.on('styledata', retry);
	return ov;
}

function glRemove(ms, ov) {
	var map = ms.maps[ms.api];
	ov.removed = true;
	ov.layers.forEach(function (l) { if (map.getLayer(l.id)) { map.removeLayer(l.id); } });
	if (map.getSource(ov.id)) { map.removeSource(ov.id); }
	delete ms.glOverlays[ov.id];
}

/** shared with the commands/data modules */
mxn.glUtil = { add: glAdd, remove: glRemove, styleFor: styleFor, ZOOM_OFFSET: ZOOM_OFFSET,
	uid: function (prefix) { uid += 1; return 'mxn-' + (prefix || 'ov') + '-' + uid; } };

mxn.register('maplibrev5', {

Mapstraction: {

	init: function (element, api, properties) {
		var gl = glNS(api);
		if (!gl || !(gl.Map || gl.map)) {
			throw new Error(api + ' map script not imported');
		}
		var me = this;
		var kind = glKind(api);
		this.glKind = kind;
		this.gl = gl;
		this.glOverlays = {};
		this.currentMap = { type: mxn.Mapstraction.ROAD };
		var defaults = {
			maplibre: 'streets', mapbox: 'streets', maptiler: 'streets', tomtom: 'streets', protomaps: 'light'
		};
		var defaultName = this.providerHook('defaultBasemapName', [], defaults[kind] || 'streets');
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: defaultName, nativeType: true },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'satellite', nativeType: true },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: kind === 'maplibre' ? 'hybrid' : 'hybrid', nativeType: true },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: kind === 'maplibre' ? 'terrain' : 'outdoors', nativeType: true }
		];

		var view = this.providerHook('defaultView', [], { lat: 20, lon: 0, zoom: 2 });
		var center = [view.lon, view.lat], zoom = view.zoom;
		if (properties) {
			if (properties.center) { center = [properties.center.lon, properties.center.lat]; }
			if (typeof properties.zoom === 'number') { zoom = properties.zoom; }
			if (properties.map_type) { this.currentMap.type = properties.map_type; }
		}
		this.currentMap.name = this.getDefaultBaseMap(this.currentMap.type).providerType;
		// offline: start on the bundled Natural Earth style (a remote style would block the map's load event)
		if (mxn.config.offline) { this.currentMap.name = 'offline'; }

		if (kind === 'protomaps' && typeof pmtiles !== 'undefined' && !mxn._pmtilesProtocol) {
			mxn._pmtilesProtocol = new pmtiles.Protocol();
			gl.addProtocol('pmtiles', mxn._pmtilesProtocol.tile);
		}
		if (kind === 'mapbox') { gl.accessToken = mxn.keys.get('mapbox'); }
		if (kind === 'maptiler' && gl.config) { gl.config.apiKey = mxn.keys.get('maptiler'); }

		var opts = {
			container: element,
			style: kind === 'tomtom' ? undefined : (styleFor(kind, this.currentMap.name) || (mxn.Basemaps.osmBlocked() ? rasterStyle('osm') : OSM_RASTER)),
			center: center,
			zoom: Math.max(0, zoom - ZOOM_OFFSET),
			attributionControl: kind === 'tomtom' ? undefined : { compact: true },
			preserveDrawingBuffer: true    // so exportImage() can read the canvas
		};
		var map;
		if (kind === 'tomtom') {
			opts.key = mxn.keys.get('tomtom');
			map = gl.map(opts);
		}
		else {
			map = new gl.Map(opts);
		}
		this.maps[api] = map;
		this.loaded[api] = false;

		map.on('load', function () {
			me.loaded[api] = true;
			me.runDeferred();
			me.load.fire();
		});
		map.on('style.load', function () {
			// re-add overlays lost by setStyle()
			for (var id in me.glOverlays) {
				if (me.glOverlays.hasOwnProperty(id)) { me.glOverlays[id].added = false; glAdd(me, me.glOverlays[id]); }
			}
		});
		map.on('moveend', function () { me.endPan.fire(); });
		map.on('zoomend', function () { me.changeZoom.fire(); });
		map.on('click', function (e) {
			me.click.fire({ location: new mxn.LatLonPoint(e.lngLat.lat, e.lngLat.lng) });
		});
		if (properties && properties.controls) {
			this.addControls(properties.controls);
		}
	},

	getVersion: function () {
		return this.gl.version || this.gl.VERSION || (this.gl.getVersion && this.gl.getVersion()) || 'unknown';
	},

	enableScrollWheelZoom: function () { this.maps[this.api].scrollZoom.enable(); },
	disableScrollWheelZoom: function () { this.maps[this.api].scrollZoom.disable(); },
	enableDragging: function () { this.maps[this.api].dragPan.enable(); },
	disableDragging: function () { this.maps[this.api].dragPan.disable(); },
	enableDoubleClickZoom: function () { this.maps[this.api].doubleClickZoom.enable(); },
	disableDoubleClickZoom: function () { this.maps[this.api].doubleClickZoom.disable(); },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
		this.maps[this.api].resize();
	},

	addControl: function (control, position) {
		if (control) { this.maps[this.api].addControl(control, position); }
		return control;
	},

	removeControl: function (control) {
		if (control) {
			try { this.maps[this.api].removeControl(control); } catch (e) { /* not on the map */ }
		}
	},

	addSmallControls: function () {
		this.removeControl(this.controls.zoom);
		this.controls.zoom = this.addControl(new this.gl.NavigationControl({ showCompass: false }), 'top-left');
	},
	removeSmallControls: function () { this.removeControl(this.controls.zoom); this.controls.zoom = null; },

	addLargeControls: function () {
		this.removeControl(this.controls.zoom);
		this.controls.zoom = this.addControl(new this.gl.NavigationControl({ showCompass: true, visualizePitch: true }), 'top-left');
	},
	removeLargeControls: function () { this.removeControl(this.controls.zoom); this.controls.zoom = null; },

	addMapTypeControls: function () {
		var me = this;
		this.removeMapTypeControls();
		var el = document.createElement('div');
		el.className = 'maplibregl-ctrl mapboxgl-ctrl maplibregl-ctrl-group mapboxgl-ctrl-group';
		var sel = document.createElement('select');
		sel.setAttribute('aria-label', 'Base map');
		sel.style.cssText = 'border:0;padding:4px;font:12px system-ui;background:#fff';
		this.defaultBaseMaps.forEach(function (b) {
			var o = document.createElement('option');
			o.value = b.mxnType;
			o.textContent = { 1: 'Road', 2: 'Satellite', 3: 'Hybrid', 4: 'Physical' }[b.mxnType];
			if (me.currentMap.type === b.mxnType) { o.selected = true; }
			sel.appendChild(o);
		});
		sel.onchange = function () { me.setMapType(Number(sel.value)); };
		el.appendChild(sel);
		this.controls.map_type = this.addControl({ onAdd: function () { return el; }, onRemove: function () { el.remove(); } }, 'top-right');
	},
	removeMapTypeControls: function () { this.removeControl(this.controls.map_type); this.controls.map_type = null; },

	addScaleControls: function () {
		this.removeControl(this.controls.scale);
		this.controls.scale = this.addControl(new this.gl.ScaleControl(), 'bottom-left');
	},
	removeScaleControls: function () { this.removeControl(this.controls.scale); this.controls.scale = null; },

	addPanControls: function () { },
	removePanControls: function () { },
	addOverviewControls: function () { },
	removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) {
		this.maps[this.api].jumpTo({ center: [point.lon, point.lat], zoom: Math.max(0, zoom - ZOOM_OFFSET) });
	},

	addMarker: function (marker, old) {
		var m = marker.toProprietary(this.api);
		m.addTo(this.maps[this.api]);
		return m;
	},

	removeMarker: function (marker) {
		if (marker.proprietary_marker) { marker.proprietary_marker.remove(); }
	},

	declutterMarkers: function () { },

	addPolyline: function (polyline, old) {
		var ov = polyline.toProprietary(this.api);
		return glAdd(this, ov);
	},

	removePolyline: function (polyline) {
		if (polyline.proprietary_polyline) { glRemove(this, polyline.proprietary_polyline); }
	},

	getCenter: function () {
		var c = this.maps[this.api].getCenter();
		return new mxn.LatLonPoint(c.lat, c.lng);
	},

	setCenter: function (point, options) {
		var map = this.maps[this.api];
		if (options && options.pan) { map.easeTo({ center: [point.lon, point.lat] }); }
		else { map.jumpTo({ center: [point.lon, point.lat] }); }
	},

	setZoom: function (zoom) {
		this.maps[this.api].jumpTo({ zoom: Math.max(0, zoom - ZOOM_OFFSET) });
	},

	getZoom: function () {
		return Math.round((this.maps[this.api].getZoom() + ZOOM_OFFSET) * 100) / 100;
	},

	getZoomLevelForBoundingBox: function (bbox) {
		var cam = this.maps[this.api].cameraForBounds([[bbox.sw.lon, bbox.sw.lat], [bbox.ne.lon, bbox.ne.lat]]);
		return cam ? Math.floor(cam.zoom + ZOOM_OFFSET) : this.getZoom();
	},

	setMapType: function (mapType) {
		var name = mapType;
		for (var i = 0; i < this.defaultBaseMaps.length; i++) {
			if (this.defaultBaseMaps[i].mxnType === mapType) { name = this.defaultBaseMaps[i].providerType; }
		}
		var style = styleFor(this.glKind, name);
		if (!style) {
			throw new Error(this.api + ': no style for basemap "' + name + '"');
		}
		this.maps[this.api].setStyle(style);
		this.currentMap.type = mapType;
		this.currentMap.name = name;
	},

	getMapType: function () {
		return this.currentMap.type;
	},

	/** used by the commands module: style for a canonical name, or null */
	glStyleFor: function (name) {
		return styleFor(this.glKind, name);
	},

	getBounds: function () {
		var b = this.maps[this.api].getBounds();
		return new mxn.BoundingBox(b.getSouth(), b.getWest(), b.getNorth(), b.getEast());
	},

	setBounds: function (bounds) {
		this.maps[this.api].fitBounds([[bounds.sw.lon, bounds.sw.lat], [bounds.ne.lon, bounds.ne.lat]], { animate: false });
	},

	addImageOverlay: function (id, src, opacity, west, south, east, north) {
		glAdd(this, {
			id: 'mxn-img-' + id,
			source: { type: 'image', url: src, coordinates: [[west, north], [east, north], [east, south], [west, south]] },
			layers: [{ id: 'mxn-img-' + id, type: 'raster', source: 'mxn-img-' + id, paint: { 'raster-opacity': opacity / 100 } }]
		});
	},

	setImagePosition: function () { },

	addOverlay: function (url, autoCenterAndZoom) {
		var id = 'mxn-overlay-' + url;
		glAdd(this, {
			id: id,
			source: { type: 'geojson', data: url },
			layers: [
				{ id: id + '-fill', type: 'fill', source: id, filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': '#3388ff', 'fill-opacity': 0.25 } },
				{ id: id + '-line', type: 'line', source: id, paint: { 'line-color': '#3388ff', 'line-width': 2 } },
				{ id: id + '-pt', type: 'circle', source: id, filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': '#3388ff', 'circle-radius': 5 } }
			]
		});
	},

	removeOverlay: function (url) {
		var ov = this.glOverlays['mxn-overlay-' + url];
		if (ov) { glRemove(this, ov); }
	},

	addTileMap: function (tileMap) {
		return tileMap.toProprietary(this.api);
	},

	getPixelRatio: function () {
		return window.devicePixelRatio || 1;
	},

	mousePosition: function (element) {
		var locDisp = document.getElementById(element);
		if (locDisp !== null) {
			this.maps[this.api].on('mousemove', function (e) {
				locDisp.innerHTML = e.lngLat.lat.toFixed(4) + ' / ' + e.lngLat.lng.toFixed(4);
			});
		}
	},

	openBubble: function (point, content) {
		if (this._bubble) { this._bubble.remove(); }
		this._bubble = new this.gl.Popup().setLngLat([point.lon, point.lat]).setHTML(content).addTo(this.maps[this.api]);
	},

	closeBubble: function () {
		if (this._bubble) { this._bubble.remove(); this._bubble = null; }
	}
},

LatLonPoint: {
	toProprietary: function () {
		return [this.lon, this.lat];
	},
	fromProprietary: function (ll) {
		if (Array.isArray(ll)) { this.lon = ll[0]; this.lat = ll[1]; }
		else { this.lat = ll.lat; this.lon = ll.lng; }
		this.lng = this.lon;
	}
},

Marker: {
	toProprietary: function () {
		var self = this;
		var gl = this.mapstraction.gl;
		var opts = {};
		if (this.htmlContent || this.iconUrl) {
			var el = document.createElement('div');
			el.className = 'mxn-gl-marker';
			if (this.htmlContent) { el.innerHTML = this.htmlContent; }
			else {
				var img = document.createElement('img');
				img.src = this.iconUrl;
				img.alt = this.labelText || '';
				if (this.iconSize) { img.width = this.iconSize[0]; img.height = this.iconSize[1]; }
				el.appendChild(img);
			}
			opts.element = el;
			opts.anchor = 'bottom';
		}
		if (this.draggable) { opts.draggable = true; }
		var m = new gl.Marker(opts).setLngLat([this.location.lon, this.location.lat]);
		if (this.labelText) { m.getElement().title = this.labelText; }
		if (this.infoBubble) {
			m.setPopup(new gl.Popup({ offset: 25 }).setHTML(this.infoBubble));
		}
		m.getElement().addEventListener('click', function () { self.click.fire(); });
		m.on('dragend', function () {
			var ll = m.getLngLat();
			self.location = new mxn.LatLonPoint(ll.lat, ll.lng);
			self.dragend.fire({ location: self.location });
		});
		return m;
	},

	openBubble: function () {
		var m = this.proprietary_marker;
		if (this.infoBubble) {
			if (!m.getPopup()) { m.setPopup(new this.mapstraction.gl.Popup({ offset: 25 }).setHTML(this.infoBubble)); }
			if (!m.getPopup().isOpen()) { m.togglePopup(); }
			this.openInfoBubble.fire({ bubbleContainer: m.getPopup().getElement() });
		}
	},

	closeBubble: function () {
		var p = this.proprietary_marker.getPopup();
		if (p && p.isOpen()) { p.remove(); }
		this.closeInfoBubble.fire({});
	},

	hide: function () { this.proprietary_marker.getElement().style.display = 'none'; },
	show: function () { this.proprietary_marker.getElement().style.display = ''; },
	isHidden: function () { return this.proprietary_marker.getElement().style.display === 'none'; },

	update: function () {
		this.proprietary_marker.setLngLat([this.location.lon, this.location.lat]);
	}
},

Polyline: {
	toProprietary: function () {
		var coords = this.points.map(function (p) { return [p.lon, p.lat]; });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) {
			this.closed = true;
		}
		if (this.closed && !this.points[0].equals(this.points[this.points.length - 1])) { coords.push(coords[0]); }
		uid += 1;
		var id = 'mxn-line-' + uid;
		var geom = this.closed ? { type: 'Polygon', coordinates: [coords] } : { type: 'LineString', coordinates: coords };
		var layers = [];
		if (this.closed) {
			layers.push({ id: id + '-fill', type: 'fill', source: id,
				paint: { 'fill-color': this.fillColor || this.color || '#3388ff', 'fill-opacity': typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2 } });
		}
		var linePaint = { 'line-color': this.color || '#3388ff', 'line-width': this.width || 3, 'line-opacity': typeof this.opacity === 'number' ? this.opacity : 1 };
		if (this.dashArray) { linePaint['line-dasharray'] = String(this.dashArray).split(/[ ,]+/).map(function (n) { return Number(n) / (this.width || 3); }, this); }
		layers.push({ id: id + '-line', type: 'line', source: id, layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: linePaint });
		this.proprietary_polyline = { id: id, source: { type: 'geojson', data: { type: 'Feature', geometry: geom, properties: {} } }, layers: layers };
		return this.proprietary_polyline;
	},

	show: function () {
		var ov = this.proprietary_polyline, map = this.mapstraction.maps[this.api];
		ov.hidden = false;
		ov.layers.forEach(function (l) { if (map.getLayer(l.id)) { map.setLayoutProperty(l.id, 'visibility', 'visible'); } });
	},

	hide: function () {
		var ov = this.proprietary_polyline, map = this.mapstraction.maps[this.api];
		ov.hidden = true;
		ov.layers.forEach(function (l) { if (map.getLayer(l.id)) { map.setLayoutProperty(l.id, 'visibility', 'none'); } });
	},

	isHidden: function () {
		return !!this.proprietary_polyline.hidden;
	}
},

TileMap: {
	addToMapTypeControl: function () { },
	removeFromMapTypeControl: function () { },

	hide: function () {
		var ov = this.prop_tilemap, map = this.map;
		ov.hidden = true;
		if (map.getLayer(ov.id)) { map.setLayoutProperty(ov.id, 'visibility', 'none'); }
		this.tileMapHidden.fire({ tileMap: this });
	},

	show: function () {
		var ov = this.prop_tilemap, map = this.map;
		ov.hidden = false;
		if (map.getLayer(ov.id)) { map.setLayoutProperty(ov.id, 'visibility', 'visible'); }
		this.tileMapShown.fire({ tileMap: this });
	},

	toProprietary: function () {
		var o = this.properties.options;
		uid += 1;
		var id = 'mxn-tiles-' + uid;
		var ov = {
			id: id,
			hidden: this.properties.type === mxn.Mapstraction.TileType.BASE,
			source: { type: 'raster', tiles: mxn.Basemaps.expandSubdomains(mxn.util.sanitizeTileURL(this.properties.url), o.subdomains), tileSize: 256,
				minzoom: o.minZoom, maxzoom: o.maxZoom, attribution: o.attribution || undefined },
			layers: [{ id: id, type: 'raster', source: id, paint: { 'raster-opacity': o.opacity } }]
		};
		return glAdd(this.mxn, ov);
	}
}
});

})();
