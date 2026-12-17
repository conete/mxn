/*
 * mxn NAVER Maps implementation -- NAVER Maps JavaScript API v3 (naver.maps). Needs the Client ID of an NCP "Maps"
 * application: mxn.keys.set('naver', '...') (sent as ncpKeyId; register your site's domain in the NCP console).
 * Coordinates are WGS-84 and zoom levels the usual web ones, so no conversion. Tilt and rotation in GL mode.
 * Status: written against the v3 reference; the automated tests load the SDK but cannot draw without a registered key.
 */
(function () {

function LL(lat, lon) { return new naver.maps.LatLng(lat, lon); }
function fromN(ll) { return new mxn.LatLonPoint(typeof ll.lat === 'function' ? ll.lat() : ll.y, typeof ll.lng === 'function' ? ll.lng() : ll.x); }
function hex(c) { return mxn.util.parseColor(c || '#3388ff').hex; }

mxn.naver = { LL: LL, fromN: fromN, hex: hex };

var TYPES = { streets: 'NORMAL', satellite: 'SATELLITE', hybrid: 'HYBRID', terrain: 'TERRAIN' };

mxn.register('naverv3', {

Mapstraction: {

	init: function (element, api, properties) {
		if (typeof naver === 'undefined' || !naver.maps || !naver.maps.Map) {
			throw new Error(api + ' map script not imported');
		}
		var me = this, E = naver.maps.Event;
		this.currentMap = { type: mxn.Mapstraction.ROAD, name: 'streets' };
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: 'streets', nativeType: true },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'satellite', nativeType: true },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: 'hybrid', nativeType: true },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: 'terrain', nativeType: true }
		];
		var view = this.providerHook('defaultView', [], { lat: 37.5665, lon: 126.978, zoom: 12 });
		var center = { lat: view.lat, lon: view.lon }, zoom = view.zoom;
		if (properties) {
			if (properties.center) { center = properties.center; }
			if (typeof properties.zoom === 'number') { zoom = properties.zoom; }
		}
		var map = this.maps[api] = new naver.maps.Map(element, { center: LL(center.lat, center.lon), zoom: zoom, zoomControl: false, scaleControl: true,
			logoControl: true, mapDataControl: false, mapTypeControl: false });
		E.addListener(map, 'zoom_changed', function () { me.changeZoom.fire(); });
		E.addListener(map, 'idle', function () { me.endPan.fire(); });
		E.addListener(map, 'click', function (e) { if (e.coord) { me.click.fire({ location: fromN(e.coord) }); } });
		this.loaded[api] = true;
		setTimeout(function () { me.load.fire(); }, 0);
	},

	getVersion: function () { return (naver.maps && naver.maps.VERSION) || '3'; },

	enableScrollWheelZoom: function () { this.maps[this.api].setOptions({ scrollWheel: true }); },
	disableScrollWheelZoom: function () { this.maps[this.api].setOptions({ scrollWheel: false }); },
	enableDragging: function () { this.maps[this.api].setOptions({ draggable: true }); },
	disableDragging: function () { this.maps[this.api].setOptions({ draggable: false }); },
	enableDoubleClickZoom: function () { this.maps[this.api].setOptions({ disableDoubleClickZoom: false }); },
	disableDoubleClickZoom: function () { this.maps[this.api].setOptions({ disableDoubleClickZoom: true }); },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
		this.maps[this.api].setSize(new naver.maps.Size(this.currentElement.clientWidth, this.currentElement.clientHeight));
	},

	addSmallControls: function () { this.maps[this.api].setOptions({ zoomControl: true }); this.controls.zoom = 'zoom'; },
	removeSmallControls: function () { this.maps[this.api].setOptions({ zoomControl: false }); this.controls.zoom = null; },
	addLargeControls: function () { this.addSmallControls(); },
	removeLargeControls: function () { this.removeSmallControls(); },
	addMapTypeControls: function () { this.maps[this.api].setOptions({ mapTypeControl: true }); this.controls.map_type = 'map_type'; },
	removeMapTypeControls: function () { this.maps[this.api].setOptions({ mapTypeControl: false }); this.controls.map_type = null; },
	addScaleControls: function () { this.maps[this.api].setOptions({ scaleControl: true }); this.controls.scale = 'scale'; },
	removeScaleControls: function () { this.maps[this.api].setOptions({ scaleControl: false }); this.controls.scale = null; },
	addPanControls: function () { }, removePanControls: function () { },
	addOverviewControls: function () { }, removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) {
		var map = this.maps[this.api];
		map.setCenter(LL(point.lat, point.lon));
		map.setZoom(zoom, false);
	},

	addMarker: function (marker) { var m = marker.toProprietary(this.api); m.setMap(this.maps[this.api]); return m; },
	removeMarker: function (marker) { marker.proprietary_marker.setMap(null); },
	declutterMarkers: function () { },

	addPolyline: function (polyline) { var p = polyline.toProprietary(this.api); p.setMap(this.maps[this.api]); return p; },
	removePolyline: function (polyline) { polyline.proprietary_polyline.setMap(null); },

	getCenter: function () { return fromN(this.maps[this.api].getCenter()); },
	setCenter: function (point, options) {
		var map = this.maps[this.api];
		if (options && options.pan) { map.panTo(LL(point.lat, point.lon)); } else { map.setCenter(LL(point.lat, point.lon)); }
	},
	setZoom: function (zoom) { this.maps[this.api].setZoom(zoom, false); },
	getZoom: function () { return this.maps[this.api].getZoom(); },

	getZoomLevelForBoundingBox: function (bbox) {
		var w = this.currentElement.clientWidth || 800;
		return Math.floor(mxn.util.getGoogleZoomLevelFromDegrees(w, bbox.toSpan().lon || 360));
	},

	setMapType: function (mapType) {
		var name = mapType;
		for (var i = 0; i < this.defaultBaseMaps.length; i++) {
			if (this.defaultBaseMaps[i].mxnType === mapType) { name = this.defaultBaseMaps[i].providerType; }
		}
		var t = TYPES[String(name).toLowerCase()];
		if (!t) { throw new Error(this.api + ': unable to find definition for map type ' + mapType); }
		this.maps[this.api].setMapTypeId(naver.maps.MapTypeId[t]);
		this.currentMap.type = mapType;
		this.currentMap.name = name;
	},
	getMapType: function () { return this.currentMap.type; },

	getBounds: function () {
		var b = this.maps[this.api].getBounds();
		var sw = fromN(b.getSW()), ne = fromN(b.getNE());
		return new mxn.BoundingBox(sw.lat, sw.lon, ne.lat, ne.lon);
	},

	setBounds: function (bounds) {
		this.maps[this.api].fitBounds(new naver.maps.LatLngBounds(LL(bounds.sw.lat, bounds.sw.lon), LL(bounds.ne.lat, bounds.ne.lon)), { top: 10, right: 10, bottom: 10, left: 10 });
	},

	addImageOverlay: function (id, src, opacity, west, south, east, north) {
		new naver.maps.GroundOverlay(src, new naver.maps.LatLngBounds(LL(south, west), LL(north, east)), { opacity: opacity / 100, map: this.maps[this.api] });
	},
	setImagePosition: function () { },
	addOverlay: function () { throw new Error('Mapstraction.addOverlay: use map.addData() on ' + this.api); },
	addTileMap: function (tileMap) { return tileMap.toProprietary(this.api); },
	getPixelRatio: function () { return window.devicePixelRatio || 1; },

	mousePosition: function (element) {
		var map = this.maps[this.api], locDisp = document.getElementById(element);
		if (locDisp) { naver.maps.Event.addListener(map, 'mousemove', function (e) { var p = fromN(e.coord); locDisp.innerHTML = p.lat.toFixed(4) + ' / ' + p.lon.toFixed(4); }); }
	},

	openBubble: function (point, content) {
		this.naverInfo = this.naverInfo || new naver.maps.InfoWindow({ content: '', borderWidth: 1, anchorSize: new naver.maps.Size(10, 10) });
		this.naverInfo.setContent('<div style="padding:8px 10px;max-width:320px">' + content + '</div>');
		this.naverInfo.open(this.maps[this.api], LL(point.lat, point.lon));
	},
	closeBubble: function () { if (this.naverInfo) { this.naverInfo.close(); } }
},

LatLonPoint: {
	toProprietary: function () { return LL(this.lat, this.lon); },
	fromProprietary: function (p) { var w = fromN(p); this.lat = w.lat; this.lon = w.lon; this.lng = this.lon; }
},

Marker: {
	toProprietary: function () {
		var me = this, o = { position: LL(this.location.lat, this.location.lon), draggable: !!this.draggable, title: this.labelText || '' };
		if (this.htmlContent) { o.icon = { content: this.htmlContent, anchor: new naver.maps.Point(0, 0) }; }
		else if (this.iconUrl) {
			var size = this.iconSize || [32, 32], anchor = this.iconAnchor || [size[0] / 2, size[1]];
			o.icon = { url: this.iconUrl, size: new naver.maps.Size(size[0], size[1]), scaledSize: new naver.maps.Size(size[0], size[1]), anchor: new naver.maps.Point(anchor[0], anchor[1]) };
		}
		var m = new naver.maps.Marker(o);
		naver.maps.Event.addListener(m, 'click', function () { if (me.infoBubble) { me.openBubble(); } me.click.fire(); });
		naver.maps.Event.addListener(m, 'dragend', function () { me.location = fromN(m.getPosition()); me.dragend.fire({ location: me.location }); });
		m.mxnMarker = this;
		return m;
	},
	openBubble: function () { if (this.infoBubble) { this.mapstraction.openBubble(this.location, this.infoBubble); this.openInfoBubble.fire({}); } },
	closeBubble: function () { this.mapstraction.closeBubble(); this.closeInfoBubble.fire({}); },
	hide: function () { this.proprietary_marker.setVisible(false); },
	show: function () { this.proprietary_marker.setVisible(true); },
	isHidden: function () { return !this.proprietary_marker.getVisible(); },
	update: function () { this.proprietary_marker.setPosition(LL(this.location.lat, this.location.lon)); }
},

Polyline: {
	toProprietary: function () {
		var path = this.points.map(function (p) { return LL(p.lat, p.lon); });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) { this.closed = true; }
		var o = { strokeColor: hex(this.color), strokeOpacity: typeof this.opacity === 'number' ? this.opacity : 1, strokeWeight: this.width || 3,
			strokeStyle: this.dashArray ? 'shortdash' : 'solid' };
		var obj;
		if (this.closed) {
			o.paths = [path];
			o.fillColor = hex(this.fillColor || this.color);
			o.fillOpacity = typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2;
			obj = new naver.maps.Polygon(o);
		}
		else { o.path = path; obj = new naver.maps.Polyline(o); }
		obj.mxnPolyline = this;
		this.proprietary_polyline = obj;
		return obj;
	},
	show: function () { this.proprietary_polyline.setVisible(true); },
	hide: function () { this.proprietary_polyline.setVisible(false); },
	isHidden: function () { return !this.proprietary_polyline.getVisible(); }
},

TileMap: {
	addToMapTypeControl: function () { }, removeFromMapTypeControl: function () { },
	hide: function () { this.prop_tilemap.setMap(null); },
	show: function () { this.prop_tilemap.setMap(this.mxn.maps[this.api]); },
	toProprietary: function () {
		var o = this.properties.options, url = mxn.util.sanitizeTileURL(this.properties.url);
		var subs = o.subdomains ? (typeof o.subdomains === 'string' ? o.subdomains.split('') : o.subdomains) : null;
		var type = new naver.maps.ImageMapType({ name: this.properties.name || 'mxn', tileSize: new naver.maps.Size(256, 256), minZoom: o.minZoom || 0, maxZoom: o.maxZoom || 19,
			projection: naver.maps.EPSG3857, repeatX: true,
			getTileUrl: function (x, y, z) { var s = subs ? subs[Math.abs(x + y) % subs.length] : ''; return url.replace('{s}', s).replace('{z}', z).replace('{x}', x).replace('{y}', y); } });
		var layer = new naver.maps.Layer('mxn-tiles-' + (this.properties.name || Date.now()), type, { overlayMap: true, zIndex: 50 });
		if (typeof o.opacity === 'number' && layer.setOpacity) { layer.setOpacity(o.opacity); }
		return layer;
	}
}
});

})();
