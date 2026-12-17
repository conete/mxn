/*
 * mxn AMap (Gaode) implementation -- AMap JS API 2.0 (WebGL; the map is created in 3D view mode so it can tilt).
 * Needs a key: mxn.keys.set('amap', 'key') -- or 'key:securitycode' for keys created since 2021, which mxn hands to
 * the SDK as window._AMapSecurityConfig before it loads (mxn.libs.js, provider "amap").
 * Coordinates: AMap draws in GCJ-02; mxn converts WGS-84 at the edge (mxn.util.china). Zoom levels are the usual ones.
 * Status: written against the AMap 2.0 reference; not exercised by the automated tests (AMap refuses unknown keys).
 */
(function () {

function toA(lat, lon) { var p = mxn.util.china.to('gcj02', lat, lon); return [p.lon, p.lat]; }
function fromA(ll) {
	var lng = typeof ll.getLng === 'function' ? ll.getLng() : (ll.lng !== undefined ? ll.lng : ll[0]);
	var lat = typeof ll.getLat === 'function' ? ll.getLat() : (ll.lat !== undefined ? ll.lat : ll[1]);
	var p = mxn.util.china.from('gcj02', lat, lng);
	return new mxn.LatLonPoint(p.lat, p.lon);
}
function hex(c) { return mxn.util.parseColor(c || '#3388ff').hex; }

mxn.amap = { toA: toA, fromA: fromA, hex: hex };

var STYLES = { light: 'amap://styles/light', dark: 'amap://styles/dark', grey: 'amap://styles/grey', streets: 'amap://styles/normal' };

function layersFor(name) {
	switch (String(name).toLowerCase()) {
		case 'satellite': return [new AMap.TileLayer.Satellite()];
		case 'hybrid': return [new AMap.TileLayer.Satellite(), new AMap.TileLayer.RoadNet()];
		default: return STYLES[String(name).toLowerCase()] ? [AMap.createDefaultLayer()] : null;
	}
}

mxn.register('amapv2', {

Mapstraction: {

	init: function (element, api, properties) {
		if (typeof AMap === 'undefined' || !AMap.Map) {
			throw new Error(api + ' map script not imported');
		}
		var me = this;
		this.currentMap = { type: mxn.Mapstraction.ROAD, name: 'streets' };
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: 'streets', nativeType: true },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'satellite', nativeType: true },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: 'hybrid', nativeType: true },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: 'streets', nativeType: true }
		];
		var view = this.providerHook('defaultView', [], { lat: 39.9087, lon: 116.3975, zoom: 11 });
		var center = { lat: view.lat, lon: view.lon }, zoom = view.zoom;
		if (properties) {
			if (properties.center) { center = properties.center; }
			if (typeof properties.zoom === 'number') { zoom = properties.zoom; }
		}
		var map = this.maps[api] = new AMap.Map(element, { center: toA(center.lat, center.lon), zoom: zoom, viewMode: '3D', pitch: 0, rotation: 0, resizeEnable: true });
		this.amapControls = {};
		map.on('zoomend', function () { me.changeZoom.fire(); });
		map.on('moveend', function () { me.endPan.fire(); });
		map.on('click', function (e) { if (e.lnglat) { me.click.fire({ location: fromA(e.lnglat) }); } });
		this.loaded[api] = true;
		setTimeout(function () { me.load.fire(); }, 0);
	},

	getVersion: function () { return (window.AMap && AMap.version) || '2.0'; },

	enableScrollWheelZoom: function () { this.maps[this.api].setStatus({ scrollWheel: true }); },
	disableScrollWheelZoom: function () { this.maps[this.api].setStatus({ scrollWheel: false }); },
	enableDragging: function () { this.maps[this.api].setStatus({ dragEnable: true }); },
	disableDragging: function () { this.maps[this.api].setStatus({ dragEnable: false }); },
	enableDoubleClickZoom: function () { this.maps[this.api].setStatus({ doubleClickZoom: true }); },
	disableDoubleClickZoom: function () { this.maps[this.api].setStatus({ doubleClickZoom: false }); },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
	},

	amapControl: function (name, make, on) {
		var map = this.maps[this.api], c = this.amapControls;
		if (on && !c[name] && make) { c[name] = make(); if (c[name]) { map.addControl(c[name]); } }
		if (!on && c[name]) { map.removeControl(c[name]); delete c[name]; }
		return on ? name : null;
	},
	addSmallControls: function () { this.controls.zoom = this.amapControl('zoom', function () { return AMap.ToolBar ? new AMap.ToolBar() : null; }, true); },
	removeSmallControls: function () { this.controls.zoom = this.amapControl('zoom', null, false); },
	addLargeControls: function () {
		this.addSmallControls();
		this.amapControl('compass', function () { return AMap.ControlBar ? new AMap.ControlBar() : null; }, true);
	},
	removeLargeControls: function () { this.removeSmallControls(); this.amapControl('compass', null, false); },
	addMapTypeControls: function () { }, removeMapTypeControls: function () { },
	addScaleControls: function () { this.controls.scale = this.amapControl('scale', function () { return AMap.Scale ? new AMap.Scale() : null; }, true); },
	removeScaleControls: function () { this.controls.scale = this.amapControl('scale', null, false); },
	addPanControls: function () { }, removePanControls: function () { },
	addOverviewControls: function () { }, removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) { this.maps[this.api].setZoomAndCenter(zoom, toA(point.lat, point.lon), true); },

	addMarker: function (marker) {
		var m = marker.toProprietary(this.api);
		this.maps[this.api].add(m);
		return m;
	},
	removeMarker: function (marker) { this.maps[this.api].remove(marker.proprietary_marker); },
	declutterMarkers: function () { },

	addPolyline: function (polyline) {
		var p = polyline.toProprietary(this.api);
		this.maps[this.api].add(p);
		return p;
	},
	removePolyline: function (polyline) { this.maps[this.api].remove(polyline.proprietary_polyline); },

	getCenter: function () { return fromA(this.maps[this.api].getCenter()); },
	setCenter: function (point, options) {
		var map = this.maps[this.api];
		if (options && options.pan) { map.panTo(toA(point.lat, point.lon)); } else { map.setCenter(toA(point.lat, point.lon), true); }
	},
	setZoom: function (zoom) { this.maps[this.api].setZoom(zoom, true); },
	getZoom: function () { return Math.round(this.maps[this.api].getZoom() * 100) / 100; },

	getZoomLevelForBoundingBox: function (bbox) {
		var w = this.currentElement.clientWidth || 800;
		return Math.floor(mxn.util.getGoogleZoomLevelFromDegrees(w, bbox.toSpan().lon || 360));
	},

	setMapType: function (mapType) {
		var name = mapType;
		for (var i = 0; i < this.defaultBaseMaps.length; i++) {
			if (this.defaultBaseMaps[i].mxnType === mapType) { name = this.defaultBaseMaps[i].providerType; }
		}
		if (!this.amapBasemap(name)) { throw new Error(this.api + ': unable to find definition for map type ' + mapType); }
		this.currentMap.type = mapType;
	},
	getMapType: function () { return this.currentMap.type; },

	/** streets, satellite, hybrid, light, dark, grey */
	amapBasemap: function (name) {
		var map = this.maps[this.api], layers = layersFor(name);
		if (!layers) { return false; }
		map.setLayers(layers);
		if (STYLES[String(name).toLowerCase()]) { map.setMapStyle(STYLES[String(name).toLowerCase()]); }
		this.currentMap.name = name;
		return true;
	},

	getBounds: function () {
		var b = this.maps[this.api].getBounds();
		var sw = fromA(b.getSouthWest()), ne = fromA(b.getNorthEast());
		return new mxn.BoundingBox(sw.lat, sw.lon, ne.lat, ne.lon);
	},

	setBounds: function (bounds) {
		this.maps[this.api].setBounds(new AMap.Bounds(toA(bounds.sw.lat, bounds.sw.lon), toA(bounds.ne.lat, bounds.ne.lon)), true, [10, 10, 10, 10]);
	},

	addImageOverlay: function (id, src, opacity, west, south, east, north) {
		this.maps[this.api].add(new AMap.ImageLayer({ url: src, bounds: new AMap.Bounds(toA(south, west), toA(north, east)), opacity: opacity / 100 }));
	},
	setImagePosition: function () { },
	addOverlay: function () { throw new Error('Mapstraction.addOverlay: use map.addData() on ' + this.api); },
	addTileMap: function (tileMap) { return tileMap.toProprietary(this.api); },
	getPixelRatio: function () { return window.devicePixelRatio || 1; },

	mousePosition: function (element) {
		var map = this.maps[this.api], locDisp = document.getElementById(element);
		if (locDisp) { map.on('mousemove', function (e) { var p = fromA(e.lnglat); locDisp.innerHTML = p.lat.toFixed(4) + ' / ' + p.lon.toFixed(4); }); }
	},

	openBubble: function (point, content) {
		this.amapInfo = this.amapInfo || new AMap.InfoWindow({ offset: new AMap.Pixel(0, -18) });
		this.amapInfo.setContent(content);
		this.amapInfo.open(this.maps[this.api], toA(point.lat, point.lon));
	},
	closeBubble: function () { if (this.amapInfo) { this.amapInfo.close(); } }
},

LatLonPoint: {
	toProprietary: function () { var a = toA(this.lat, this.lon); return new AMap.LngLat(a[0], a[1]); },
	fromProprietary: function (p) { var w = fromA(p); this.lat = w.lat; this.lon = w.lon; this.lng = this.lon; }
},

Marker: {
	toProprietary: function () {
		var me = this, o = { position: toA(this.location.lat, this.location.lon) };
		if (this.htmlContent) { o.content = this.htmlContent; o.anchor = 'center'; }
		else if (this.iconUrl) {
			var size = this.iconSize || [32, 32], anchor = this.iconAnchor || [size[0] / 2, size[1]];
			o.icon = new AMap.Icon({ image: this.iconUrl, size: new AMap.Size(size[0], size[1]), imageSize: new AMap.Size(size[0], size[1]) });
			o.anchor = 'top-left';
			o.offset = new AMap.Pixel(-anchor[0], -anchor[1]);
		}
		if (this.labelText) { o.label = { content: mxn.util.escapeHTML(this.labelText), direction: 'right' }; }
		if (this.draggable) { o.draggable = true; }
		var m = new AMap.Marker(o);
		m.on('click', function () { if (me.infoBubble) { me.openBubble(); } me.click.fire(); });
		m.on('dragend', function () { me.location = fromA(m.getPosition()); me.dragend.fire({ location: me.location }); });
		m.mxnMarker = this;
		return m;
	},
	openBubble: function () {
		if (this.infoBubble) { this.mapstraction.openBubble(this.location, this.infoBubble); this.openInfoBubble.fire({}); }
	},
	closeBubble: function () { this.mapstraction.closeBubble(); this.closeInfoBubble.fire({}); },
	hide: function () { this.proprietary_marker.hide(); this._hidden = true; },
	show: function () { this.proprietary_marker.show(); this._hidden = false; },
	isHidden: function () { return !!this._hidden; },
	update: function () { this.proprietary_marker.setPosition(toA(this.location.lat, this.location.lon)); }
},

Polyline: {
	toProprietary: function () {
		var path = this.points.map(function (p) { return toA(p.lat, p.lon); });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) { this.closed = true; }
		var o = { path: path, strokeColor: hex(this.color), strokeOpacity: typeof this.opacity === 'number' ? this.opacity : 1, strokeWeight: this.width || 3,
			strokeStyle: this.dashArray ? 'dashed' : 'solid' };
		if (this.dashArray) { o.strokeDasharray = String(this.dashArray).split(/[ ,]+/).map(Number); }
		var obj;
		if (this.closed) {
			o.fillColor = hex(this.fillColor || this.color);
			o.fillOpacity = typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2;
			obj = new AMap.Polygon(o);
		}
		else { obj = new AMap.Polyline(o); }
		obj.mxnPolyline = this;
		this.proprietary_polyline = obj;
		return obj;
	},
	show: function () { this.proprietary_polyline.show(); this._hidden = false; },
	hide: function () { this.proprietary_polyline.hide(); this._hidden = true; },
	isHidden: function () { return !!this._hidden; }
},

TileMap: {
	addToMapTypeControl: function () { }, removeFromMapTypeControl: function () { },
	hide: function () { this.prop_tilemap.hide(); },
	show: function () { this.prop_tilemap.show(); },
	toProprietary: function () {
		var o = this.properties.options;
		var subs = o.subdomains ? (typeof o.subdomains === 'string' ? o.subdomains.split('') : o.subdomains) : null;
		var url = mxn.util.sanitizeTileURL(this.properties.url).replace('{s}', subs ? subs[0] : '').replace('{z}', '[z]').replace('{x}', '[x]').replace('{y}', '[y]');
		var l = new AMap.TileLayer({ tileUrl: url, zIndex: 10, opacity: typeof o.opacity === 'number' ? o.opacity : 1 });
		this.mxn.maps[this.api].add(l);
		l.hide();
		return l;
	}
}
});

})();
