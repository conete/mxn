/*
 * mxn Tencent Maps implementation -- JavaScript API GL (TMap, WebGL engine: tilt, rotation, 3D buildings).
 * Needs a key: mxn.keys.set('tencent', '...') (the "WebServiceAPI" / JS API key of your Tencent Location Service app).
 * Coordinates: Tencent draws in GCJ-02; mxn converts WGS-84 at the edge (mxn.util.china).
 * Zoom: Tencent uses the usual Web Mercator levels (3-20), no conversion.
 * Markers and lines are TMap "Multi" overlays (MultiMarker, MultiPolyline, MultiPolygon) holding one geometry each.
 */
(function () {

function toTX(lat, lon) { var p = mxn.util.china.to('gcj02', lat, lon); return new TMap.LatLng(p.lat, p.lon); }
function fromTX(ll) { var p = mxn.util.china.from('gcj02', ll.lat, ll.lng); return new mxn.LatLonPoint(p.lat, p.lon); }
function rgba(c, a) { return mxn.util.parseColor(c || '#3388ff', a).rgba; }

/** an HTML element on the map (TMap.DOMOverlay subclass): markers with htmlContent, data labels */
var HtmlOverlay = null;
function htmlOverlay(opts) {
	if (!HtmlOverlay) {
		HtmlOverlay = function (o) { TMap.DOMOverlay.call(this, o); };
		HtmlOverlay.prototype = new TMap.DOMOverlay();
		HtmlOverlay.prototype.onInit = function (o) { this.position = o.position; this.html = o.html; this.anchor = o.anchor || 'translate(-50%,-50%)'; };
		HtmlOverlay.prototype.createDOM = function () {
			var d = document.createElement('div');
			d.style.cssText = 'position:absolute;top:0;left:0';
			d.innerHTML = this.html;
			return d;
		};
		HtmlOverlay.prototype.updateDOM = function () {
			if (!this.map || !this.dom) { return; }
			var p = this.map.projectToContainer(this.position);
			this.dom.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) ' + this.anchor;
		};
	}
	return new HtmlOverlay(opts);
}

/** shared with the Tencent modules */
mxn.tencentgl = { toTX: toTX, fromTX: fromTX, rgba: rgba, html: htmlOverlay };

var BASE = {
	streets: function () { return { type: 'vector' }; },
	satellite: function () { return { type: 'satellite' }; },
	hybrid: function () { return [{ type: 'satellite' }, { type: 'vector', features: ['point', 'label', 'arrow'] }]; }
};

mxn.register('tencentglv1', {

Mapstraction: {

	init: function (element, api, properties) {
		if (typeof TMap === 'undefined' || !TMap.Map) {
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
		var map = this.maps[api] = new TMap.Map(element, { center: toTX(center.lat, center.lon), zoom: zoom, viewMode: '3D', pitch: 0, rotation: 0, showControl: true });
		var lastZoom = map.getZoom();
		map.on('idle', function () {
			var z = map.getZoom();
			if (z !== lastZoom) { lastZoom = z; me.changeZoom.fire(); }
			me.endPan.fire();
		});
		map.on('click', function (e) { if (e && e.latLng && !e.geometry) { me.click.fire({ location: fromTX(e.latLng) }); } });
		this.loaded[api] = true;
		setTimeout(function () { me.load.fire(); }, 0);
	},

	getVersion: function () { return (window.TMap && TMap.CONFIG && TMap.CONFIG.dataVersion) || 'gl-1'; },

	enableScrollWheelZoom: function () { this.maps[this.api].setScrollable(true); },
	disableScrollWheelZoom: function () { this.maps[this.api].setScrollable(false); },
	enableDragging: function () { this.maps[this.api].setDraggable(true); },
	disableDragging: function () { this.maps[this.api].setDraggable(false); },
	enableDoubleClickZoom: function () { this.maps[this.api].setDoubleClickZoom(true); },
	disableDoubleClickZoom: function () { this.maps[this.api].setDoubleClickZoom(false); },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
		this.maps[this.api].resize && this.maps[this.api].resize();
	},

	addSmallControls: function () { }, removeSmallControls: function () { },
	addLargeControls: function () { }, removeLargeControls: function () { },
	addMapTypeControls: function () { }, removeMapTypeControls: function () { },
	addScaleControls: function () { }, removeScaleControls: function () { },
	addPanControls: function () { }, removePanControls: function () { },
	addOverviewControls: function () { }, removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) {
		var map = this.maps[this.api];
		map.setCenter(toTX(point.lat, point.lon));
		map.setZoom(zoom);
	},

	addMarker: function (marker) { return marker.toProprietary(this.api); },
	removeMarker: function (marker) { var m = marker.proprietary_marker; if (m) { m.setMap(null); } },
	declutterMarkers: function () { },

	addPolyline: function (polyline) { return polyline.toProprietary(this.api); },
	removePolyline: function (polyline) { var p = polyline.proprietary_polyline; if (p) { p.setMap(null); } },

	getCenter: function () { return fromTX(this.maps[this.api].getCenter()); },
	setCenter: function (point, options) {
		var map = this.maps[this.api];
		if (options && options.pan && map.panTo) { map.panTo(toTX(point.lat, point.lon)); } else { map.setCenter(toTX(point.lat, point.lon)); }
	},
	setZoom: function (zoom) { this.maps[this.api].setZoom(zoom); },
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
		var b = BASE[String(name).toLowerCase()];
		if (!b) { throw new Error(this.api + ': unable to find definition for map type ' + mapType); }
		this.maps[this.api].setBaseMap(b());
		this.currentMap.type = mapType;
		this.currentMap.name = name;
	},
	getMapType: function () { return this.currentMap.type; },
	tencentBaseMap: function (name) { var b = BASE[String(name).toLowerCase()]; return b ? b() : null; },

	getBounds: function () {
		var b = this.maps[this.api].getBounds();
		var sw = fromTX(b.getSouthWest()), ne = fromTX(b.getNorthEast());
		return new mxn.BoundingBox(sw.lat, sw.lon, ne.lat, ne.lon);
	},

	setBounds: function (bounds) {
		this.maps[this.api].fitBounds(new TMap.LatLngBounds(toTX(bounds.sw.lat, bounds.sw.lon), toTX(bounds.ne.lat, bounds.ne.lon)), { padding: 10 });
	},

	addImageOverlay: function (id, src, opacity, west, south, east, north) {
		new TMap.ImageGroundLayer({ bounds: new TMap.LatLngBounds(toTX(south, west), toTX(north, east)), src: src, map: this.maps[this.api], opacity: opacity / 100 });
	},
	setImagePosition: function () { },
	addOverlay: function () { throw new Error('Mapstraction.addOverlay: use map.addData() on ' + this.api); },
	addTileMap: function (tileMap) { return tileMap.toProprietary(this.api); },
	getPixelRatio: function () { return window.devicePixelRatio || 1; },

	mousePosition: function (element) {
		var map = this.maps[this.api], locDisp = document.getElementById(element);
		if (locDisp) {
			map.on('mousemove', function (e) { if (e.latLng) { var p = fromTX(e.latLng); locDisp.innerHTML = p.lat.toFixed(4) + ' / ' + p.lon.toFixed(4); } });
		}
	},

	openBubble: function (point, content) {
		var map = this.maps[this.api];
		if (!this.tencentInfo) { this.tencentInfo = new TMap.InfoWindow({ map: map, position: toTX(point.lat, point.lon), content: content, offset: { x: 0, y: -16 } }); }
		else { this.tencentInfo.setPosition(toTX(point.lat, point.lon)); this.tencentInfo.setContent(content); }
		this.tencentInfo.open();
	},
	closeBubble: function () { if (this.tencentInfo) { this.tencentInfo.close(); } }
},

LatLonPoint: {
	toProprietary: function () { return toTX(this.lat, this.lon); },
	fromProprietary: function (p) { var w = fromTX(p); this.lat = w.lat; this.lon = w.lon; this.lng = this.lon; }
},

Marker: {
	toProprietary: function () {
		var me = this, ms = this.mapstraction, map = ms.maps[ms.api], pos = toTX(this.location.lat, this.location.lon), m;
		if (this.htmlContent) {
			m = htmlOverlay({ map: map, position: pos, html: this.htmlContent });
			m.setVisible = function (on) { if (m.dom) { m.dom.style.display = on ? '' : 'none'; } };
		}
		else {
			var styles = {}, geo = { id: 'm', position: pos, properties: {} };
			if (this.iconUrl) {
				var size = this.iconSize || [32, 32], anchor = this.iconAnchor || [size[0] / 2, size[1]];
				styles.s = new TMap.MarkerStyle({ width: size[0], height: size[1], src: this.iconUrl, anchor: { x: anchor[0], y: anchor[1] }, color: '#1f2937', size: 13, offset: { x: 0, y: 12 } });
				geo.styleId = 's';
			}
			else {
				styles.s = new TMap.MarkerStyle({ width: 25, height: 35, anchor: { x: 12.5, y: 35 }, color: '#1f2937', size: 13, offset: { x: 0, y: 12 } });
				geo.styleId = 's';
			}
			if (this.labelText) { geo.content = String(this.labelText); }
			m = new TMap.MultiMarker({ map: map, styles: styles, geometries: [geo] });
			m.on('click', function () { if (me.infoBubble) { me.openBubble(); } me.click.fire(); });
		}
		m.mxnMarker = this;
		this.proprietary_marker = m;
		return m;
	},
	openBubble: function () {
		if (this.infoBubble) {
			this.mapstraction.openBubble(this.location, this.infoBubble);
			this.openInfoBubble.fire({});
		}
	},
	closeBubble: function () { this.mapstraction.closeBubble(); this.closeInfoBubble.fire({}); },
	hide: function () { this.proprietary_marker.setVisible(false); this._hidden = true; },
	show: function () { this.proprietary_marker.setVisible(true); this._hidden = false; },
	isHidden: function () { return !!this._hidden; },
	update: function () {
		var m = this.proprietary_marker, pos = toTX(this.location.lat, this.location.lon);
		if (m.updateGeometries) { m.updateGeometries([{ id: 'm', styleId: 's', position: pos }]); } else { m.position = pos; m.updateDOM && m.updateDOM(); }
	}
},

Polyline: {
	toProprietary: function () {
		var ms = this.mapstraction, map = ms.maps[ms.api];
		var path = this.points.map(function (p) { return toTX(p.lat, p.lon); });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) { this.closed = true; }
		var op = typeof this.opacity === 'number' ? this.opacity : 1, obj;
		if (this.closed) {
			obj = new TMap.MultiPolygon({ map: map, styles: { s: new TMap.PolygonStyle({ color: rgba(this.fillColor || this.color, typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2),
				showBorder: true, borderColor: rgba(this.color, op), borderWidth: this.width || 2 }) }, geometries: [{ id: 'p', styleId: 's', paths: path }] });
		}
		else {
			var st = { color: rgba(this.color, op), width: this.width || 3, borderWidth: 0, lineCap: 'round' };
			if (this.dashArray) { st.dashArray = String(this.dashArray).split(/[ ,]+/).map(Number); }
			obj = new TMap.MultiPolyline({ map: map, styles: { s: new TMap.PolylineStyle(st) }, geometries: [{ id: 'p', styleId: 's', paths: path }] });
		}
		obj.mxnPolyline = this;
		this.proprietary_polyline = obj;
		return obj;
	},
	show: function () { this.proprietary_polyline.setVisible(true); this._hidden = false; },
	hide: function () { this.proprietary_polyline.setVisible(false); this._hidden = true; },
	isHidden: function () { return !!this._hidden; }
},

TileMap: {
	addToMapTypeControl: function () { }, removeFromMapTypeControl: function () { },
	hide: function () { this.prop_tilemap.setVisible(false); },
	show: function () { this.prop_tilemap.setVisible(true); },
	toProprietary: function () {
		var o = this.properties.options, url = mxn.util.sanitizeTileURL(this.properties.url);
		var subs = o.subdomains ? (typeof o.subdomains === 'string' ? o.subdomains.split('') : o.subdomains) : null;
		return new TMap.ImageTileLayer({
			map: this.mxn.maps[this.api], zIndex: 2, opacity: typeof o.opacity === 'number' ? o.opacity : 1, visible: false,
			minZoom: o.minZoom || 3, maxZoom: o.maxZoom || 20,
			getTileUrl: function (x, y, z) { var s = subs ? subs[(x + y) % subs.length] : ''; return url.replace('{s}', s).replace('{z}', z).replace('{x}', x).replace('{y}', y); }
		});
	}
}
});

})();
