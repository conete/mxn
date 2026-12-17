/*
 * mxn ArcGIS implementation -- ArcGIS Maps SDK for JavaScript 4.x and 5.x (replaces the 2016 esriv4 draft, now in archive/variants). ArcGIS 5.x: esriv5 inherits this file.
 * The SDK modules are loaded once by mxn.libs.js (esriReady) into mxn.esri.{Map, MapView, Graphic, ...}.
 *
 * Basemaps: with an ArcGIS API key (mxn.keys.set('esri', ...)) the basemap styles service is used
 * ('arcgis/streets' ...); without a key the classic tiled ArcGIS Online map services are used, which need no key.
 * ArcGIS feature services, map services and the World geocoder are used here -- on ArcGIS maps -- as Esri's terms expect.
 */
(function () {

var PIN = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" width="25" height="41" viewBox="0 0 25 41">' +
	'<path d="M12.5 0C5.6 0 0 5.6 0 12.5 0 21.9 12.5 41 12.5 41S25 21.9 25 12.5C25 5.6 19.4 0 12.5 0z" fill="#2A81CB" stroke="#1d5f99"/>' +
	'<circle cx="12.5" cy="12.5" r="5" fill="#fff"/></svg>');

var AGOL = 'https://services.arcgisonline.com/arcgis/rest/services/';

/** canonical name -> [basemap style id (needs key), keyless tiled services] */
var BASEMAPS = {
	streets: ['arcgis/streets', ['World_Street_Map']],
	satellite: ['arcgis/imagery-standard', ['World_Imagery']],
	imagery: ['arcgis/imagery-standard', ['World_Imagery']],
	hybrid: ['arcgis/imagery', ['World_Imagery', 'Reference/World_Boundaries_and_Places']],
	topo: ['arcgis/topographic', ['World_Topo_Map']],
	topographic: ['arcgis/topographic', ['World_Topo_Map']],
	terrain: ['arcgis/terrain', ['World_Terrain_Base', 'Reference/World_Reference_Overlay']],
	light: ['arcgis/light-gray', ['Canvas/World_Light_Gray_Base', 'Canvas/World_Light_Gray_Reference']],
	dark: ['arcgis/dark-gray', ['Canvas/World_Dark_Gray_Base', 'Canvas/World_Dark_Gray_Reference']],
	oceans: ['arcgis/oceans', ['Ocean/World_Ocean_Base', 'Ocean/World_Ocean_Reference']],
	navigation: ['arcgis/navigation', ['World_Street_Map']],
	night: ['arcgis/streets-night', ['Canvas/World_Dark_Gray_Base', 'Canvas/World_Dark_Gray_Reference']],
	osm: ['osm/standard', null]
};

function basemapFor(name) {
	var E = mxn.esri;
	var def = BASEMAPS[String(name).toLowerCase()];
	if (!def) { return null; }
	if (mxn.keys.get('esri') && def[0]) {
		return E.Basemap.fromId ? (E.Basemap.fromId(def[0]) || def[0]) : def[0];
	}
	if (!def[1]) {
		var t = mxn.Basemaps.tile('osm');   // OpenStreetMap, or CARTO Voyager on file:// (see mxn.basemap.js)
		return new E.Basemap({
			baseLayers: [new E.WebTileLayer({ urlTemplate: t.url.replace('{s}', '{subDomain}').replace('{z}', '{level}').replace('{x}', '{col}').replace('{y}', '{row}'),
				subDomains: t.subdomains ? String(t.subdomains).split('') : undefined, copyright: t.attribution.replace(/<[^>]+>/g, '') })],
			title: t.label, id: 'mxn-osm'
		});
	}
	var layers = def[1].map(function (svc) { return new E.TileLayer({ url: AGOL + svc + '/MapServer' }); });
	return new E.Basemap({ baseLayers: [layers[0]], referenceLayers: layers.slice(1), title: name, id: 'mxn-' + name });
}

function esriWheel(view, on) {
	var nav = view.navigation;
	if (!nav) { return; }
	if (nav.actionMap) { nav.actionMap.mouseWheel = on ? 'zoom' : 'none'; }
	else { nav.mouseWheelZoomEnabled = on; }
}

function webTileTemplate(url) {
	return mxn.util.sanitizeTileURL(url).replace('{z}', '{level}').replace('{x}', '{col}').replace('{y}', '{row}').replace('{s}', '{subDomain}');
}

mxn.register('esriv4', {

Mapstraction: {

	init: function (element, api, properties) {
		var E = mxn.esri;
		if (!E || !E.MapView) {
			throw new Error(api + ' map script not imported (ArcGIS modules missing)');
		}
		var me = this;
		this.currentMap = { type: mxn.Mapstraction.ROAD };
		var defaultName = this.providerHook('defaultBasemapName', [], 'streets');
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: defaultName, nativeType: true },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'satellite', nativeType: true },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: 'hybrid', nativeType: true },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: 'terrain', nativeType: true }
		];
		var view = this.providerHook('defaultView', [], { lat: 20, lon: 0, zoom: 2 });
		var center = [view.lon, view.lat], zoom = view.zoom;
		if (properties) {
			if (properties.center) { center = [properties.center.lon, properties.center.lat]; }
			if (typeof properties.zoom === 'number') { zoom = properties.zoom; }
			if (properties.map_type) { this.currentMap.type = properties.map_type; }
		}
		this.currentMap.name = this.getDefaultBaseMap(this.currentMap.type).providerType;

		this.graphics = new E.GraphicsLayer({ title: 'mxn graphics', listMode: 'hide' });
		this.esriMap = new E.Map({ basemap: basemapFor(this.currentMap.name), layers: [this.graphics] });
		var mv = this.maps[api] = new E.MapView({
			container: element,
			map: this.esriMap,
			center: center,
			zoom: zoom,
			constraints: { snapToZoom: true },
			ui: { components: this.providerHook('esriUiComponents', [], ['attribution']) }   // esriv5 overrides this
		});
		this.loaded[api] = false;
		this.esriWatchers = [];

		mv.when(function () {
			me.loaded[api] = true;
			me.runDeferred();
			me.load.fire();
		}, function (err) {
			if (window.console) { console.error('ArcGIS view failed to load', err); }
		});

		this.providerHook('esriWireView', [mv, zoom]);

		if (properties && properties.controls) {
			this.addControls(properties.controls);
		}
	},

	/** pan / zoom / click events of a view (called again when toggle3D swaps MapView <-> SceneView) */
	esriWireView: function (mv, zoom) {
		var me = this, E = mxn.esri;
		(this.esriViewWatchers || []).forEach(function (w) { if (w && w.remove) { w.remove(); } });
		this.esriViewWatchers = [];
		var lastZoom = zoom;
		var onStationary = function (stationary) {
			if (!stationary) { return; }
			var v = me.maps[me.api];
			if (v.zoom !== lastZoom) { lastZoom = v.zoom; me.changeZoom.fire(); }
			me.endPan.fire();
		};
		if (E.reactiveUtils) { this.esriViewWatchers.push(E.reactiveUtils.watch(function () { return mv.stationary; }, onStationary)); }
		else if (mv.watch) { this.esriViewWatchers.push(mv.watch('stationary', onStationary)); }

		this.esriViewWatchers.push(mv.on('click', function (evt) {
			mv.hitTest(evt, { include: [me.graphics] }).then(function (res) {
				var hit = res.results && res.results.length && res.results[0].graphic;
				if (hit && hit.mxnMarker) {
					var mk = hit.mxnMarker;
					if (mk.infoBubble) { mk.openBubble(); }
					mk.click.fire();
				}
				else if (hit && hit.mxnPolyline) {
					hit.mxnPolyline.click && hit.mxnPolyline.click.fire();
				}
			});
			var p = evt.mapPoint;
			if (p) { me.click.fire({ location: new mxn.LatLonPoint(p.latitude, p.longitude) }); }
		}));

	},

	getVersion: function () {
		return (window.esriConfig && window.esriConfig.version) || (mxn.esri.config && mxn.esri.config.version) ||
			(mxn.libs.loaded[this.api] && mxn.libs.loaded[this.api].version) || 'unknown';
	},

	enableScrollWheelZoom: function () { esriWheel(this.maps[this.api], true); },
	disableScrollWheelZoom: function () { esriWheel(this.maps[this.api], false); },
	enableDragging: function () { this.esriNoDrag && this.esriNoDrag.remove(); this.esriNoDrag = null; },
	disableDragging: function () {
		if (!this.esriNoDrag) { this.esriNoDrag = this.maps[this.api].on('drag', function (e) { e.stopPropagation(); }); }
	},
	enableDoubleClickZoom: function () { this.esriNoDbl && this.esriNoDbl.remove(); this.esriNoDbl = null; },
	disableDoubleClickZoom: function () {
		if (!this.esriNoDbl) { this.esriNoDbl = this.maps[this.api].on('double-click', function (e) { e.stopPropagation(); }); }
	},

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
	},

	addControl: function (name, position) {
		this.maps[this.api].ui.add(name, position || 'top-left');
		return name;
	},

	removeControl: function (name) {
		if (name) { this.maps[this.api].ui.remove(name); }
	},

	addSmallControls: function () { this.removeControl(this.controls.zoom); this.controls.zoom = this.addControl('zoom', 'top-left'); },
	removeSmallControls: function () { this.removeControl(this.controls.zoom); this.controls.zoom = null; },
	addLargeControls: function () { this.removeControl(this.controls.zoom); this.controls.zoom = this.addControl('zoom', 'top-left'); this.controls.compass = this.addControl('compass', 'top-left'); },
	removeLargeControls: function () { this.removeControl(this.controls.zoom); this.removeControl(this.controls.compass); this.controls.zoom = this.controls.compass = null; },

	addMapTypeControls: function () {
		var me = this;
		this.removeMapTypeControls();
		var sel = document.createElement('select');
		sel.className = 'esri-widget';
		sel.setAttribute('aria-label', 'Base map');
		sel.style.padding = '4px';
		Object.keys(BASEMAPS).forEach(function (n) {
			var o = document.createElement('option');
			o.value = n; o.textContent = n;
			if (me.currentMap.name === n) { o.selected = true; }
			sel.appendChild(o);
		});
		sel.onchange = function () { me.setMapType(sel.value); };
		this.controls.map_type = this.addControl(sel, 'top-right');
	},
	removeMapTypeControls: function () { this.removeControl(this.controls.map_type); this.controls.map_type = null; },

	addScaleControls: function () {
		var me = this;
		this.removeScaleControls();
		var load = window.$arcgis && window.$arcgis.import ? window.$arcgis.import(['esri/widgets/ScaleBar']) :
			new Promise(function (resolve) { window.require(['esri/widgets/ScaleBar'], function (SB) { resolve([SB]); }); });
		load.then(function (mods) {
			var SB = mods[0]['default'] || mods[0];
			me.controls.scale = new SB({ view: me.maps[me.api], unit: 'dual' });
			me.maps[me.api].ui.add(me.controls.scale, 'bottom-left');
		});
	},
	removeScaleControls: function () {
		if (this.controls.scale) { this.maps[this.api].ui.remove(this.controls.scale); this.controls.scale.destroy && this.controls.scale.destroy(); }
		this.controls.scale = null;
	},

	addPanControls: function () { },
	removePanControls: function () { },
	addOverviewControls: function () { },
	removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) {
		var v = this.maps[this.api];
		v.center = [point.lon, point.lat];
		v.zoom = zoom;
	},

	addMarker: function (marker, old) {
		var g = marker.toProprietary(this.api);
		this.graphics.add(g);
		return g;
	},

	removeMarker: function (marker) {
		this.graphics.remove(marker.proprietary_marker);
	},

	declutterMarkers: function () { },

	addPolyline: function (polyline, old) {
		var g = polyline.toProprietary(this.api);
		this.graphics.add(g);
		return g;
	},

	removePolyline: function (polyline) {
		this.graphics.remove(polyline.proprietary_polyline);
	},

	getCenter: function () {
		var c = this.maps[this.api].center;
		return new mxn.LatLonPoint(c.latitude, c.longitude);
	},

	setCenter: function (point, options) {
		var v = this.maps[this.api];
		if (options && options.pan) { v.goTo({ center: [point.lon, point.lat] }); }
		else { v.center = [point.lon, point.lat]; }
	},

	setZoom: function (zoom) {
		this.maps[this.api].zoom = zoom;
	},

	getZoom: function () {
		return this.maps[this.api].zoom;
	},

	getZoomLevelForBoundingBox: function (bbox) {
		var v = this.maps[this.api];
		var w = v.width || this.currentElement.clientWidth, h = v.height || this.currentElement.clientHeight;
		var span = bbox.toSpan();
		var zx = mxn.util.getGoogleZoomLevelFromDegrees(w, span.lon || 360);
		var zy = mxn.util.getGoogleZoomLevelFromDegrees(h, (span.lat || 180) * 1.4);
		return Math.max(0, Math.floor(Math.min(zx, zy)));
	},

	setMapType: function (mapType) {
		var name = mapType;
		for (var i = 0; i < this.defaultBaseMaps.length; i++) {
			if (this.defaultBaseMaps[i].mxnType === mapType) { name = this.defaultBaseMaps[i].providerType; }
		}
		var bm = basemapFor(name);
		if (!bm) {
			throw new Error(this.api + ': unable to find definition for map type ' + mapType);
		}
		this.esriMap.basemap = bm;
		this.currentMap.type = mapType;
		this.currentMap.name = name;
	},

	getMapType: function () {
		return this.currentMap.type;
	},

	esriBasemapNames: function () {
		return Object.keys(BASEMAPS);
	},

	getBounds: function () {
		var v = this.maps[this.api];
		var ext = v.extent;
		if (!ext) { return new mxn.BoundingBox(-85, -180, 85, 180); }
		var g = mxn.esri.webMercatorUtils.webMercatorToGeographic(ext);
		return new mxn.BoundingBox(g.ymin, g.xmin, g.ymax, g.xmax);
	},

	setBounds: function (bounds) {
		var E = mxn.esri;
		this.maps[this.api].goTo(new E.Extent({ xmin: bounds.sw.lon, ymin: bounds.sw.lat, xmax: bounds.ne.lon, ymax: bounds.ne.lat, spatialReference: { wkid: 4326 } }), { animate: false });
	},

	addImageOverlay: function (id, src, opacity, west, south, east, north) {
		throw new Error('Mapstraction.addImageOverlay is not supported by ' + this.api + ' -- publish the image as a MediaLayer');
	},

	setImagePosition: function () { },

	addOverlay: function (url, autoCenterAndZoom) {
		var E = mxn.esri;
		var layer = /\.kml(\?|$)/i.test(url) ? new E.KMLLayer({ url: url }) : new E.GeoJSONLayer({ url: url });
		this.esriMap.add(layer);
		this.esriOverlays = this.esriOverlays || {};
		this.esriOverlays[url] = layer;
		if (autoCenterAndZoom) {
			var v = this.maps[this.api];
			layer.when(function () { v.goTo(layer.fullExtent); });
		}
	},

	removeOverlay: function (url) {
		if (this.esriOverlays && this.esriOverlays[url]) {
			this.esriMap.remove(this.esriOverlays[url]);
			delete this.esriOverlays[url];
		}
	},

	addTileMap: function (tileMap) {
		return tileMap.toProprietary(this.api);
	},

	getPixelRatio: function () {
		return window.devicePixelRatio || 1;
	},

	mousePosition: function (element) {
		var locDisp = document.getElementById(element);
		var v = this.maps[this.api];
		if (locDisp !== null) {
			v.on('pointer-move', function (evt) {
				var p = v.toMap({ x: evt.x, y: evt.y });
				if (p) { locDisp.innerHTML = p.latitude.toFixed(4) + ' / ' + p.longitude.toFixed(4); }
			});
		}
	},

	openBubble: function (point, content) {
		var v = this.maps[this.api];
		var loc = { type: 'point', longitude: point.lon, latitude: point.lat };
		if (v.openPopup) { v.openPopup({ location: loc, content: content }); }
		else { v.popup.open({ location: loc, content: content }); }
	},

	closeBubble: function () {
		var v = this.maps[this.api];
		if (v.closePopup) { v.closePopup(); } else if (v.popup) { v.popup.close(); }
	}
},

LatLonPoint: {
	toProprietary: function () {
		return { type: 'point', longitude: this.lon, latitude: this.lat };
	},
	fromProprietary: function (p) {
		this.lat = p.latitude;
		this.lon = p.longitude;
		this.lng = this.lon;
	}
},

Marker: {
	toProprietary: function () {
		var E = mxn.esri;
		var size = this.iconSize || [25, 41];
		var symbol;
		if (this.iconUrl || !this.htmlContent) {
			symbol = { type: 'picture-marker', url: this.iconUrl || PIN, width: size[0] + 'px', height: size[1] + 'px',
				yoffset: (this.iconAnchor ? size[1] - this.iconAnchor[1] : size[1] / 2) + 'px' };
		}
		else {
			symbol = { type: 'simple-marker', color: '#2A81CB', size: 12, outline: { color: '#fff', width: 2 } };
		}
		var attrs = { title: this.labelText || '' };
		var g = new E.Graphic({ geometry: this.location.toProprietary(this.api), symbol: symbol, attributes: attrs });
		g.mxnMarker = this;
		return g;
	},

	openBubble: function () {
		if (this.infoBubble) {
			var v = this.mapstraction.maps[this.api];
			var loc = this.location.toProprietary(this.api);
			if (v.openPopup) { v.openPopup({ location: loc, content: this.infoBubble, title: this.labelText || '' }); }
			else { v.popup.open({ location: loc, content: this.infoBubble, title: this.labelText || '' }); }
			this.openInfoBubble.fire({});
		}
	},

	closeBubble: function () {
		var v = this.mapstraction.maps[this.api];
		if (v.closePopup) { v.closePopup(); } else if (v.popup) { v.popup.close(); }
		this.closeInfoBubble.fire({});
	},

	hide: function () { this.proprietary_marker.visible = false; },
	show: function () { this.proprietary_marker.visible = true; },
	isHidden: function () { return this.proprietary_marker.visible === false; },

	update: function () {
		this.proprietary_marker.geometry = this.location.toProprietary(this.api);
	}
},

Polyline: {
	toProprietary: function () {
		var E = mxn.esri;
		var coords = this.points.map(function (p) { return [p.lon, p.lat]; });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) {
			this.closed = true;
		}
		var stroke = mxn.util.parseColor(this.color || '#3388ff', typeof this.opacity === 'number' ? this.opacity : 1);
		var fill = mxn.util.parseColor(this.fillColor || this.color || '#3388ff', typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2);
		var line = { color: [stroke.r, stroke.g, stroke.b, stroke.a], width: (this.width || 3) * 0.75, style: this.dashArray ? 'dash' : 'solid' };
		var g;
		if (this.closed) {
			if (!this.points[0].equals(this.points[this.points.length - 1])) { coords.push(coords[0]); }
			g = new E.Graphic({ geometry: { type: 'polygon', rings: [coords] },
				symbol: { type: 'simple-fill', color: [fill.r, fill.g, fill.b, fill.a], outline: line } });
		}
		else {
			g = new E.Graphic({ geometry: { type: 'polyline', paths: [coords] }, symbol: { type: 'simple-line', color: line.color, width: line.width, style: line.style } });
		}
		g.mxnPolyline = this;
		this.proprietary_polyline = g;
		return g;
	},

	show: function () { this.proprietary_polyline.visible = true; },
	hide: function () { this.proprietary_polyline.visible = false; },
	isHidden: function () { return this.proprietary_polyline.visible === false; }
},

TileMap: {
	addToMapTypeControl: function () { },
	removeFromMapTypeControl: function () { },
	hide: function () { this.prop_tilemap.visible = false; this.tileMapHidden.fire({ tileMap: this }); },
	show: function () { this.prop_tilemap.visible = true; this.tileMapShown.fire({ tileMap: this }); },
	toProprietary: function () {
		var E = mxn.esri;
		var o = this.properties.options;
		var subs = o.subdomains ? (typeof o.subdomains === 'string' ? o.subdomains.split('') : o.subdomains) : undefined;
		var layer = new E.WebTileLayer({ urlTemplate: webTileTemplate(this.properties.url), subDomains: subs, copyright: o.attribution || '',
			opacity: o.opacity, visible: this.properties.type !== mxn.Mapstraction.TileType.BASE, title: o.label });
		this.mxn.esriMap.add(layer, 0);
		return layer;
	}
}
});

mxn.esriBasemapFor = basemapFor;

})();
