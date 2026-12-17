/*
 * mxn 2GIS implementation -- MapGL JS API 1.x (mapgl, WebGL: 3D buildings, tilt, rotation). Needs a key:
 * mxn.keys.set('twogis', '...'). Coordinates are WGS-84 and zoom levels the usual web ones.
 * 2GIS has no info-window class: bubbles are HtmlMarkers. Lines and polygons can only be destroyed, so hiding one
 * destroys it and showing it builds it again from the same options.
 */
(function () {

function hex8(c, a) {
	var p = mxn.util.parseColor(c || '#3388ff', a);
	var h = Math.round(Math.max(0, Math.min(1, p.a)) * 255).toString(16);
	return p.hex + (h.length < 2 ? '0' + h : h);
}

/** an overlay that can be hidden by destroying it and shown again by building it from the same options */
function Shape(map, Ctor, opts) { this.map = map; this.Ctor = Ctor; this.opts = opts; this.handlers = []; this.obj = null; this.visible = false; }
Shape.prototype.show = function () {
	if (this.obj) { return; }
	this.obj = new this.Ctor(this.map, this.opts);
	var o = this.obj;
	this.handlers.forEach(function (h) { o.on(h[0], h[1]); });
	this.visible = true;
};
Shape.prototype.hide = function () { if (this.obj) { this.obj.destroy(); this.obj = null; } this.visible = false; };
Shape.prototype.on = function (ev, fn) { this.handlers.push([ev, fn]); if (this.obj) { this.obj.on(ev, fn); } };
Shape.prototype.destroy = function () { this.hide(); };

mxn.twogis = { hex8: hex8, Shape: Shape };

var STYLES = { streets: 'c080bb6a-8134-4993-93a1-5b4d8c36a59b', dark: 'e05ac437-fcc2-4845-ad74-b1de9ce07555' };

mxn.register('twogisv1', {

Mapstraction: {

	init: function (element, api, properties) {
		if (typeof mapgl === 'undefined' || !mapgl.Map) {
			throw new Error(api + ' map script not imported');
		}
		var me = this;
		this.currentMap = { type: mxn.Mapstraction.ROAD, name: 'streets' };
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: 'streets', nativeType: true },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'streets', nativeType: true },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: 'streets', nativeType: true },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: 'streets', nativeType: true }
		];
		var view = this.providerHook('defaultView', [], { lat: 55.7539, lon: 37.6208, zoom: 13 });
		var center = { lat: view.lat, lon: view.lon }, zoom = view.zoom;
		if (properties) {
			if (properties.center) { center = properties.center; }
			if (typeof properties.zoom === 'number') { zoom = properties.zoom; }
		}
		var map = this.maps[api] = new mapgl.Map(element, { center: [center.lon, center.lat], zoom: zoom, key: mxn.keys.get('twogis'), zoomControl: 'topRight', pitch: 0, rotation: 0 });
		var lastZoom = zoom;
		map.on('moveend', function () {
			var z = map.getZoom();
			if (Math.abs(z - lastZoom) > 0.01) { lastZoom = z; me.changeZoom.fire(); }
			me.endPan.fire();
		});
		map.on('click', function (e) { if (e && e.lngLat && !e.targetData) { me.click.fire({ location: new mxn.LatLonPoint(e.lngLat[1], e.lngLat[0]) }); } });
		this.loaded[api] = true;
		setTimeout(function () { me.load.fire(); }, 0);
	},

	getVersion: function () { return (window.mapgl && mapgl.API_VERSION) || '1'; },

	enableScrollWheelZoom: function () { }, disableScrollWheelZoom: function () { },
	enableDragging: function () { this.maps[this.api].unblockInteraction && this.maps[this.api].unblockInteraction(); },
	disableDragging: function () { this.maps[this.api].blockInteraction && this.maps[this.api].blockInteraction(); },
	enableDoubleClickZoom: function () { }, disableDoubleClickZoom: function () { },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
		this.maps[this.api].invalidateSize();
	},

	addSmallControls: function () { }, removeSmallControls: function () { },
	addLargeControls: function () { }, removeLargeControls: function () { },
	addMapTypeControls: function () { }, removeMapTypeControls: function () { },
	addScaleControls: function () { }, removeScaleControls: function () { },
	addPanControls: function () { }, removePanControls: function () { },
	addOverviewControls: function () { }, removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) {
		var map = this.maps[this.api];
		map.setCenter([point.lon, point.lat], { animate: false });
		map.setZoom(zoom, { animate: false });
	},

	addMarker: function (marker) { return marker.toProprietary(this.api); },
	removeMarker: function (marker) { marker.proprietary_marker.destroy(); },
	declutterMarkers: function () { },

	addPolyline: function (polyline) { var p = polyline.toProprietary(this.api); p.show(); return p; },
	removePolyline: function (polyline) { polyline.proprietary_polyline.destroy(); },

	getCenter: function () { var c = this.maps[this.api].getCenter(); return new mxn.LatLonPoint(c[1], c[0]); },
	setCenter: function (point, options) { this.maps[this.api].setCenter([point.lon, point.lat], { animate: !!(options && options.pan) }); },
	setZoom: function (zoom) { this.maps[this.api].setZoom(zoom, { animate: false }); },
	getZoom: function () { return Math.round(this.maps[this.api].getZoom() * 100) / 100; },

	getZoomLevelForBoundingBox: function (bbox) {
		var w = this.currentElement.clientWidth || 800;
		return Math.floor(mxn.util.getGoogleZoomLevelFromDegrees(w, bbox.toSpan().lon || 360));
	},

	setMapType: function (mapType) {
		this.currentMap.type = mapType;
	},
	getMapType: function () { return this.currentMap.type; },
	twogisStyle: function (name) {
		var id = STYLES[String(name).toLowerCase()];
		if (!id) { return false; }
		this.maps[this.api].setStyleById(id);
		this.currentMap.name = name;
		return true;
	},

	getBounds: function () {
		var b = this.maps[this.api].getBounds();
		return new mxn.BoundingBox(b.southWest[1], b.southWest[0], b.northEast[1], b.northEast[0]);
	},

	setBounds: function (bounds) {
		this.maps[this.api].fitBounds({ southWest: [bounds.sw.lon, bounds.sw.lat], northEast: [bounds.ne.lon, bounds.ne.lat] }, { padding: { top: 10, left: 10, right: 10, bottom: 10 } });
	},

	addImageOverlay: function () { throw new Error(this.api + ' has no image overlays'); },
	setImagePosition: function () { },
	addOverlay: function () { throw new Error('Mapstraction.addOverlay: use map.addData() on ' + this.api); },
	addTileMap: function (tileMap) { return tileMap.toProprietary(this.api); },
	getPixelRatio: function () { return window.devicePixelRatio || 1; },

	mousePosition: function (element) {
		var map = this.maps[this.api], locDisp = document.getElementById(element);
		if (locDisp) { map.on('mousemove', function (e) { if (e.lngLat) { locDisp.innerHTML = e.lngLat[1].toFixed(4) + ' / ' + e.lngLat[0].toFixed(4); } }); }
	},

	openBubble: function (point, content) {
		this.closeBubble();
		var me = this;
		var html = '<div style="transform:translate(-50%,calc(-100% - 14px));background:#fff;color:#111;border-radius:8px;padding:8px 26px 8px 10px;max-width:300px;' +
			'font:13px system-ui,sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.3);position:relative"><span data-close style="position:absolute;right:7px;top:3px;cursor:pointer;font-size:16px">×</span>' + content + '</div>';
		this.twogisBubble = new mapgl.HtmlMarker(this.maps[this.api], { coordinates: [point.lon, point.lat], html: html, zIndex: 1000 });
		var el = this.twogisBubble.getContent && this.twogisBubble.getContent();
		var x = el && el.querySelector && el.querySelector('[data-close]');
		if (x) { x.onclick = function () { me.closeBubble(); }; }
	},
	closeBubble: function () { if (this.twogisBubble) { this.twogisBubble.destroy(); this.twogisBubble = null; } }
},

LatLonPoint: {
	toProprietary: function () { return [this.lon, this.lat]; },
	fromProprietary: function (p) { this.lon = p[0]; this.lat = p[1]; this.lng = this.lon; }
},

Marker: {
	toProprietary: function () {
		var me = this, ms = this.mapstraction, map = ms.maps[ms.api], coords = [this.location.lon, this.location.lat], m;
		if (this.htmlContent) {
			m = new mapgl.HtmlMarker(map, { coordinates: coords, html: this.htmlContent });
			m.hide = function () { var e = m.getContent(); if (e) { e.style.display = 'none'; } };
			m.show = function () { var e = m.getContent(); if (e) { e.style.display = ''; } };
		}
		else {
			var o = { coordinates: coords };
			if (this.iconUrl) {
				var size = this.iconSize || [32, 32], anchor = this.iconAnchor || [size[0] / 2, size[1]];
				o.icon = this.iconUrl; o.size = size; o.anchor = anchor;
			}
			if (this.labelText) { o.label = { text: String(this.labelText), offset: [0, -40], fontSize: 13, haloRadius: 1.5 }; }
			m = new mapgl.Marker(map, o);
			m.on('click', function () { if (me.infoBubble) { me.openBubble(); } me.click.fire(); });
		}
		m.mxnMarker = this;
		return m;
	},
	openBubble: function () { if (this.infoBubble) { this.mapstraction.openBubble(this.location, this.infoBubble); this.openInfoBubble.fire({}); } },
	closeBubble: function () { this.mapstraction.closeBubble(); this.closeInfoBubble.fire({}); },
	hide: function () { this.proprietary_marker.hide(); this._hidden = true; },
	show: function () { this.proprietary_marker.show(); this._hidden = false; },
	isHidden: function () { return !!this._hidden; },
	update: function () { this.proprietary_marker.setCoordinates([this.location.lon, this.location.lat]); }
},

Polyline: {
	toProprietary: function () {
		var ms = this.mapstraction, map = ms.maps[ms.api];
		var coords = this.points.map(function (p) { return [p.lon, p.lat]; });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) { this.closed = true; }
		var op = typeof this.opacity === 'number' ? this.opacity : 1, obj;
		if (this.closed) {
			obj = new Shape(map, mapgl.Polygon, { coordinates: [coords], color: hex8(this.fillColor || this.color, typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2),
				strokeColor: hex8(this.color, op), strokeWidth: this.width || 2 });
		}
		else {
			var o = { coordinates: coords, color: hex8(this.color, op), width: this.width || 3 };
			if (this.dashArray) { var d = String(this.dashArray).split(/[ ,]+/).map(Number); o.dashLength = d[0]; o.gapLength = d[1] || d[0]; }
			obj = new Shape(map, mapgl.Polyline, o);
		}
		obj.mxnPolyline = this;
		this.proprietary_polyline = obj;
		return obj;
	},
	show: function () { this.proprietary_polyline.show(); },
	hide: function () { this.proprietary_polyline.hide(); },
	isHidden: function () { return !this.proprietary_polyline.visible; }
},

TileMap: {
	addToMapTypeControl: function () { }, removeFromMapTypeControl: function () { },
	hide: function () { var map = this.mxn.maps[this.api]; if (map.hasLayer && map.hasLayer(this.prop_tilemap.id)) { map.removeLayer(this.prop_tilemap.id); } },
	show: function () {
		var map = this.mxn.maps[this.api], t = this.prop_tilemap;
		var add = function () {
			if (map.hasLayer && map.hasLayer(t.id)) { return; }
			map.addLayer({ id: t.id, type: 'raster', filter: ['match', ['sourceAttr', 'mxn'], [t.id], true, false], style: { opacity: t.opacity } });
		};
		try { add(); } catch (e) { map.once('styleload', add); }
	},
	toProprietary: function () {
		var o = this.properties.options, url = mxn.util.sanitizeTileURL(this.properties.url), map = this.mxn.maps[this.api];
		var subs = o.subdomains ? (typeof o.subdomains === 'string' ? o.subdomains.split('') : o.subdomains) : null;
		var id = 'mxn-raster-' + String(this.properties.name || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '');
		var src = new mapgl.RasterTileSource(map, { url: function (x, y, z) { var s = subs ? subs[(x + y) % subs.length] : ''; return url.replace('{s}', s).replace('{z}', z).replace('{x}', x).replace('{y}', y); },
			attributes: { mxn: id } });
		return { id: id, source: src, opacity: typeof o.opacity === 'number' ? o.opacity : 1 };
	}
}
});

})();
