/*
 * mxn Yandex Maps implementation -- JavaScript API v3 (ymaps3: vector map, tilt and rotation). Needs a key restricted
 * by HTTP Referer: mxn.keys.set('yandex', '...'). mxn waits for ymaps3.ready before drawing (mxn.libs.js).
 * Coordinates are WGS-84 ([lon, lat] in ymaps3) and zoom levels the usual ones. Camera angles are radians in ymaps3,
 * degrees in mxn. Markers, labels and bubbles are YMapMarker DOM elements; lines and polygons are YMapFeature.
 * Replaces the 2.1 implementation (yandexv2, still loadable as 'yandex@2.1').
 * Status: written against the v3 reference; not exercised by the automated tests (Yandex refuses unknown keys).
 */
(function () {

var RAD = Math.PI / 180;
function rgba(c, a) { return mxn.util.parseColor(c || '#3388ff', a).rgba; }

/** shared with the Yandex modules */
mxn.yandex3 = { rgba: rgba, RAD: RAD };

function pinElement(ms, html, anchor) {
	var d = document.createElement('div');
	d.style.cssText = 'position:absolute;transform:' + (anchor || 'translate(-50%,-100%)') + ';cursor:pointer';
	d.innerHTML = html;
	return d;
}

var PIN = '<svg xmlns="http://www.w3.org/2000/svg" width="25" height="41" viewBox="0 0 25 41"><path d="M12.5 0C5.6 0 0 5.6 0 12.5 0 21.9 12.5 41 12.5 41S25 21.9 25 12.5C25 5.6 19.4 0 12.5 0z" fill="#ff3333" stroke="#b00"/><circle cx="12.5" cy="12.5" r="5" fill="#fff"/></svg>';

mxn.register('yandexv3', {

Mapstraction: {

	init: function (element, api, properties) {
		if (typeof ymaps3 === 'undefined' || !ymaps3.YMap) {
			throw new Error(api + ' map script not imported');
		}
		var me = this, Y = ymaps3;
		this.currentMap = { type: mxn.Mapstraction.ROAD, name: 'streets' };
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: 'streets', nativeType: true },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'streets', nativeType: true },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: 'streets', nativeType: true },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: 'streets', nativeType: true }
		];
		var view = this.providerHook('defaultView', [], { lat: 55.7539, lon: 37.6208, zoom: 12 });
		var center = { lat: view.lat, lon: view.lon }, zoom = view.zoom;
		if (properties) {
			if (properties.center) { center = properties.center; }
			if (typeof properties.zoom === 'number') { zoom = properties.zoom; }
		}
		var map = this.maps[api] = new Y.YMap(element, { location: { center: [center.lon, center.lat], zoom: zoom }, mode: 'vector',
			behaviors: ['drag', 'pinchZoom', 'scrollZoom', 'dblClick', 'mouseRotate', 'mouseTilt', 'pinchRotate', 'panTilt'] });
		map.addChild(new Y.YMapDefaultSchemeLayer({}));
		map.addChild(new Y.YMapDefaultFeaturesLayer({}));
		this.yandexFeatures = new WeakMap();
		var lastZoom = zoom;
		map.addChild(new Y.YMapListener({
			layer: 'any',
			onClick: function (object, event) {
				var f = object && object.entity && me.yandexFeatures.get(object.entity);
				if (f) { f(event && event.coordinates); return; }
				if (event && event.coordinates) { me.click.fire({ location: new mxn.LatLonPoint(event.coordinates[1], event.coordinates[0]) }); }
			},
			onActionEnd: function () {
				if (Math.abs(map.zoom - lastZoom) > 0.01) { lastZoom = map.zoom; me.changeZoom.fire(); }
				me.endPan.fire();
			}
		}));
		this.loaded[api] = true;
		setTimeout(function () { me.load.fire(); }, 0);
	},

	getVersion: function () { return '3'; },

	enableScrollWheelZoom: function () { }, disableScrollWheelZoom: function () { },
	enableDragging: function () { }, disableDragging: function () { },
	enableDoubleClickZoom: function () { }, disableDoubleClickZoom: function () { },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
	},

	addSmallControls: function () { }, removeSmallControls: function () { },
	addLargeControls: function () { }, removeLargeControls: function () { },
	addMapTypeControls: function () { }, removeMapTypeControls: function () { },
	addScaleControls: function () {
		if (!this.yandexScale && ymaps3.YMapControls && ymaps3.YMapScaleControl) {
			this.yandexScale = new ymaps3.YMapControls({ position: 'bottom left' });
			this.yandexScale.addChild(new ymaps3.YMapScaleControl({}));
			this.maps[this.api].addChild(this.yandexScale);
		}
		this.controls.scale = 'scale';
	},
	removeScaleControls: function () { if (this.yandexScale) { this.maps[this.api].removeChild(this.yandexScale); this.yandexScale = null; } this.controls.scale = null; },
	addPanControls: function () { }, removePanControls: function () { },
	addOverviewControls: function () { }, removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) { this.maps[this.api].setLocation({ center: [point.lon, point.lat], zoom: zoom }); },

	addMarker: function (marker) { var m = marker.toProprietary(this.api); this.maps[this.api].addChild(m); return m; },
	removeMarker: function (marker) { this.maps[this.api].removeChild(marker.proprietary_marker); },
	declutterMarkers: function () { },

	addPolyline: function (polyline) { var p = polyline.toProprietary(this.api); this.maps[this.api].addChild(p); return p; },
	removePolyline: function (polyline) { this.maps[this.api].removeChild(polyline.proprietary_polyline); },

	getCenter: function () { var c = this.maps[this.api].center; return new mxn.LatLonPoint(c[1], c[0]); },
	setCenter: function (point, options) { this.maps[this.api].setLocation({ center: [point.lon, point.lat], duration: options && options.pan ? 400 : 0 }); },
	setZoom: function (zoom) { this.maps[this.api].setLocation({ zoom: zoom }); },
	getZoom: function () { return Math.round(this.maps[this.api].zoom * 100) / 100; },

	getZoomLevelForBoundingBox: function (bbox) {
		var w = this.currentElement.clientWidth || 800;
		return Math.floor(mxn.util.getGoogleZoomLevelFromDegrees(w, bbox.toSpan().lon || 360));
	},

	setMapType: function (mapType) { this.currentMap.type = mapType; },
	getMapType: function () { return this.currentMap.type; },
	yandexTheme: function (name) {
		var t = { streets: 'light', light: 'light', dark: 'dark' }[String(name).toLowerCase()];
		if (!t) { return false; }
		this.maps[this.api].update({ theme: t });
		this.currentMap.name = name;
		return true;
	},

	getBounds: function () {
		var b = this.maps[this.api].bounds;   // [[west, north], [east, south]]
		var lats = [b[0][1], b[1][1]], lons = [b[0][0], b[1][0]];
		return new mxn.BoundingBox(Math.min.apply(null, lats), Math.min.apply(null, lons), Math.max.apply(null, lats), Math.max.apply(null, lons));
	},

	setBounds: function (bounds) {
		this.maps[this.api].setLocation({ bounds: [[bounds.sw.lon, bounds.ne.lat], [bounds.ne.lon, bounds.sw.lat]] });
	},

	addImageOverlay: function () { throw new Error(this.api + ' has no image overlays'); },
	setImagePosition: function () { },
	addOverlay: function () { throw new Error('Mapstraction.addOverlay: use map.addData() on ' + this.api); },
	addTileMap: function (tileMap) { return tileMap.toProprietary(this.api); },
	getPixelRatio: function () { return window.devicePixelRatio || 1; },

	mousePosition: function () { },

	openBubble: function (point, content) {
		this.closeBubble();
		var me = this;
		var el = pinElement(this, '<div style="background:#fff;color:#111;border-radius:8px;padding:8px 26px 8px 10px;max-width:300px;font:13px system-ui,sans-serif;' +
			'box-shadow:0 4px 16px rgba(0,0,0,.3);position:relative;cursor:auto"><span data-close style="position:absolute;right:7px;top:3px;cursor:pointer;font-size:16px">×</span>' + content + '</div>',
			'translate(-50%,calc(-100% - 14px))');
		el.querySelector('[data-close]').onclick = function () { me.closeBubble(); };
		this.yandexBubble = new ymaps3.YMapMarker({ coordinates: [point.lon, point.lat], zIndex: 3000 }, el);
		this.maps[this.api].addChild(this.yandexBubble);
	},
	closeBubble: function () { if (this.yandexBubble) { this.maps[this.api].removeChild(this.yandexBubble); this.yandexBubble = null; } }
},

LatLonPoint: {
	toProprietary: function () { return [this.lon, this.lat]; },
	fromProprietary: function (p) { this.lon = p[0]; this.lat = p[1]; this.lng = this.lon; }
},

Marker: {
	toProprietary: function () {
		var me = this, html, anchor;
		if (this.htmlContent) { html = this.htmlContent; anchor = 'translate(-50%,-50%)'; }
		else if (this.iconUrl) {
			var size = this.iconSize || [32, 32], a = this.iconAnchor || [size[0] / 2, size[1]];
			html = '<img src="' + mxn.util.escapeHTML(this.iconUrl) + '" width="' + size[0] + '" height="' + size[1] + '" alt="">';
			anchor = 'translate(' + (-a[0]) + 'px,' + (-a[1]) + 'px)';
		}
		else { html = PIN; anchor = 'translate(-50%,-100%)'; }
		if (this.labelText) { html += '<span style="position:absolute;left:100%;top:0;margin-left:4px;white-space:nowrap;background:#fff;border:1px solid #cbd5e1;border-radius:4px;padding:1px 5px;font:12px system-ui,sans-serif">' + mxn.util.escapeHTML(this.labelText) + '</span>'; }
		var el = pinElement(null, html, anchor);
		el.addEventListener('click', function (e) { e.stopPropagation(); if (me.infoBubble) { me.openBubble(); } me.click.fire(); });
		var m = new ymaps3.YMapMarker({ coordinates: [this.location.lon, this.location.lat], draggable: !!this.draggable,
			onDragEnd: function (c) { me.location = new mxn.LatLonPoint(c[1], c[0]); me.dragend.fire({ location: me.location }); } }, el);
		m.mxnElement = el;
		m.mxnMarker = this;
		return m;
	},
	openBubble: function () { if (this.infoBubble) { this.mapstraction.openBubble(this.location, this.infoBubble); this.openInfoBubble.fire({}); } },
	closeBubble: function () { this.mapstraction.closeBubble(); this.closeInfoBubble.fire({}); },
	hide: function () { this.proprietary_marker.mxnElement.style.display = 'none'; },
	show: function () { this.proprietary_marker.mxnElement.style.display = ''; },
	isHidden: function () { return this.proprietary_marker.mxnElement.style.display === 'none'; },
	update: function () { this.proprietary_marker.update({ coordinates: [this.location.lon, this.location.lat] }); }
},

Polyline: {
	toProprietary: function () {
		var coords = this.points.map(function (p) { return [p.lon, p.lat]; });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) { this.closed = true; }
		var stroke = { color: rgba(this.color, typeof this.opacity === 'number' ? this.opacity : 1), width: this.width || 3 };
		if (this.dashArray) { stroke.dash = String(this.dashArray).split(/[ ,]+/).map(Number); }
		var style = { stroke: [stroke] };
		var geometry = { type: 'LineString', coordinates: coords };
		if (this.closed) {
			geometry = { type: 'Polygon', coordinates: [coords] };
			style.fill = rgba(this.fillColor || this.color, typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2);
		}
		var obj = new ymaps3.YMapFeature({ geometry: geometry, style: style });
		obj.mxnPolyline = this;
		this.proprietary_polyline = obj;
		this._style = style;
		return obj;
	},
	show: function () { this.proprietary_polyline.update({ style: this._style }); this._hidden = false; },
	hide: function () { this.proprietary_polyline.update({ style: { stroke: [{ color: 'rgba(0,0,0,0)', width: 0 }], fill: 'rgba(0,0,0,0)' } }); this._hidden = true; },
	isHidden: function () { return !!this._hidden; }
},

TileMap: {
	addToMapTypeControl: function () { }, removeFromMapTypeControl: function () { },
	hide: function () { var t = this.prop_tilemap, map = this.mxn.maps[this.api]; if (t.on) { map.removeChild(t.layer); map.removeChild(t.source); t.on = false; } },
	show: function () { var t = this.prop_tilemap, map = this.mxn.maps[this.api]; if (!t.on) { map.addChild(t.source); map.addChild(t.layer); t.on = true; } },
	toProprietary: function () {
		var o = this.properties.options, url = mxn.util.sanitizeTileURL(this.properties.url);
		var subs = o.subdomains ? (typeof o.subdomains === 'string' ? o.subdomains.split('') : o.subdomains) : null;
		var id = 'mxn-tiles-' + String(this.properties.name || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '');
		var source = new ymaps3.YMapTileDataSource({ id: id, raster: { type: id, transparent: true,
			fetchTile: function (x, y, z) { var s = subs ? subs[(x + y) % subs.length] : ''; return url.replace('{s}', s).replace('{z}', z).replace('{x}', x).replace('{y}', y); } },
			zoomRange: { min: o.minZoom || 0, max: o.maxZoom || 19 }, clampMapZoom: true });
		var layer = new ymaps3.YMapLayer({ source: id, type: id, zIndex: 1600 });
		return { source: source, layer: layer, on: false };
	}
}
});

})();
