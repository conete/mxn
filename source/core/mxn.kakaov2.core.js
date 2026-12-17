/*
 * mxn Kakao Maps implementation -- Kakao Maps JavaScript API v2 (kakao.maps). Needs a JavaScript key:
 * mxn.keys.set('kakao', '...') and your site's domain registered in Kakao Developers. The SDK is loaded with
 * autoload=false and started with kakao.maps.load (mxn.libs.js, provider "kakao").
 * Zoom: Kakao uses "levels" from 1 (street) to 14 (country); mxn's zoom = 20 - level, so setZoom(12) frames the same
 * area as on the other maps. Coordinates are WGS-84. Kakao tiles use their own projection, so XYZ/WMS overlays are not offered.
 * Status: written against the v2 reference; not exercised by the automated tests (Kakao refuses unknown keys).
 */
(function () {

function LL(lat, lon) { return new kakao.maps.LatLng(lat, lon); }
function fromK(ll) { return new mxn.LatLonPoint(ll.getLat(), ll.getLng()); }
function hex(c) { return mxn.util.parseColor(c || '#3388ff').hex; }
function level(zoom) { return Math.max(1, Math.min(14, Math.round(20 - zoom))); }
function zoomOf(lvl) { return 20 - lvl; }

mxn.kakao = { LL: LL, fromK: fromK, hex: hex, level: level, zoomOf: zoomOf };

var TYPES = { streets: 'ROADMAP', satellite: 'SKYVIEW', hybrid: 'HYBRID', terrain: 'ROADMAP' };

mxn.register('kakaov2', {

Mapstraction: {

	init: function (element, api, properties) {
		if (typeof kakao === 'undefined' || !kakao.maps || !kakao.maps.Map) {
			throw new Error(api + ' map script not imported');
		}
		var me = this, E = kakao.maps.event;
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
		var map = this.maps[api] = new kakao.maps.Map(element, { center: LL(center.lat, center.lon), level: level(zoom) });
		this.kakaoControls = {};
		E.addListener(map, 'zoom_changed', function () { me.changeZoom.fire(); });
		E.addListener(map, 'idle', function () { me.endPan.fire(); });
		E.addListener(map, 'click', function (e) { if (e && e.latLng) { me.click.fire({ location: fromK(e.latLng) }); } });
		this.loaded[api] = true;
		setTimeout(function () { me.load.fire(); }, 0);
	},

	getVersion: function () { return '2'; },

	enableScrollWheelZoom: function () { this.maps[this.api].setZoomable(true); },
	disableScrollWheelZoom: function () { this.maps[this.api].setZoomable(false); },
	enableDragging: function () { this.maps[this.api].setDraggable(true); },
	disableDragging: function () { this.maps[this.api].setDraggable(false); },
	enableDoubleClickZoom: function () { }, disableDoubleClickZoom: function () { },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
		this.maps[this.api].relayout();
	},

	kakaoControl: function (name, make, on) {
		var map = this.maps[this.api], c = this.kakaoControls;
		if (on && !c[name] && make) { c[name] = make(); map.addControl(c[name], kakao.maps.ControlPosition.TOPRIGHT); }
		if (!on && c[name]) { map.removeControl(c[name]); delete c[name]; }
		return on ? name : null;
	},
	addSmallControls: function () { this.controls.zoom = this.kakaoControl('zoom', function () { return new kakao.maps.ZoomControl(); }, true); },
	removeSmallControls: function () { this.controls.zoom = this.kakaoControl('zoom', null, false); },
	addLargeControls: function () { this.addSmallControls(); },
	removeLargeControls: function () { this.removeSmallControls(); },
	addMapTypeControls: function () { this.controls.map_type = this.kakaoControl('maptype', function () { return new kakao.maps.MapTypeControl(); }, true); },
	removeMapTypeControls: function () { this.controls.map_type = this.kakaoControl('maptype', null, false); },
	addScaleControls: function () { }, removeScaleControls: function () { },
	addPanControls: function () { }, removePanControls: function () { },
	addOverviewControls: function () { }, removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) {
		var map = this.maps[this.api];
		map.setLevel(level(zoom));
		map.setCenter(LL(point.lat, point.lon));
	},

	addMarker: function (marker) { var m = marker.toProprietary(this.api); m.setMap(this.maps[this.api]); return m; },
	removeMarker: function (marker) { marker.proprietary_marker.setMap(null); },
	declutterMarkers: function () { },

	addPolyline: function (polyline) { var p = polyline.toProprietary(this.api); p.setMap(this.maps[this.api]); return p; },
	removePolyline: function (polyline) { polyline.proprietary_polyline.setMap(null); },

	getCenter: function () { return fromK(this.maps[this.api].getCenter()); },
	setCenter: function (point, options) {
		var map = this.maps[this.api];
		if (options && options.pan) { map.panTo(LL(point.lat, point.lon)); } else { map.setCenter(LL(point.lat, point.lon)); }
	},
	setZoom: function (zoom) { this.maps[this.api].setLevel(level(zoom)); },
	getZoom: function () { return zoomOf(this.maps[this.api].getLevel()); },

	getZoomLevelForBoundingBox: function (bbox) {
		var w = this.currentElement.clientWidth || 800;
		return Math.floor(mxn.util.getGoogleZoomLevelFromDegrees(w, bbox.toSpan().lon || 360));
	},

	setMapType: function (mapType) {
		var name = mapType;
		for (var i = 0; i < this.defaultBaseMaps.length; i++) {
			if (this.defaultBaseMaps[i].mxnType === mapType) { name = this.defaultBaseMaps[i].providerType; }
		}
		if (!this.kakaoBasemap(name)) { throw new Error(this.api + ': unable to find definition for map type ' + mapType); }
		this.currentMap.type = mapType;
	},
	getMapType: function () { return this.currentMap.type; },

	kakaoBasemap: function (name) {
		var map = this.maps[this.api], key = String(name).toLowerCase(), t = TYPES[key];
		if (!t) { return false; }
		map.setMapTypeId(kakao.maps.MapTypeId[t]);
		if (key === 'terrain') { map.addOverlayMapTypeId(kakao.maps.MapTypeId.TERRAIN); } else { map.removeOverlayMapTypeId(kakao.maps.MapTypeId.TERRAIN); }
		this.currentMap.name = name;
		return true;
	},

	getBounds: function () {
		var b = this.maps[this.api].getBounds();
		var sw = fromK(b.getSouthWest()), ne = fromK(b.getNorthEast());
		return new mxn.BoundingBox(sw.lat, sw.lon, ne.lat, ne.lon);
	},

	setBounds: function (bounds) {
		this.maps[this.api].setBounds(new kakao.maps.LatLngBounds(LL(bounds.sw.lat, bounds.sw.lon), LL(bounds.ne.lat, bounds.ne.lon)));
	},

	addImageOverlay: function () { throw new Error(this.api + ' has no image overlays'); },
	setImagePosition: function () { },
	addOverlay: function () { throw new Error('Mapstraction.addOverlay: use map.addData() on ' + this.api); },
	addTileMap: function () { throw mxn.ProviderError('Kakao Maps uses its own map projection: XYZ / WMS tile overlays are not supported', 'unsupported'); },
	getPixelRatio: function () { return window.devicePixelRatio || 1; },

	mousePosition: function (element) {
		var map = this.maps[this.api], locDisp = document.getElementById(element);
		if (locDisp) { kakao.maps.event.addListener(map, 'mousemove', function (e) { var p = fromK(e.latLng); locDisp.innerHTML = p.lat.toFixed(4) + ' / ' + p.lon.toFixed(4); }); }
	},

	openBubble: function (point, content) {
		if (this.kakaoInfo) { this.kakaoInfo.close(); }
		this.kakaoInfo = new kakao.maps.InfoWindow({ content: '<div style="padding:8px 10px;max-width:320px">' + content + '</div>', position: LL(point.lat, point.lon), removable: true });
		this.kakaoInfo.open(this.maps[this.api]);
	},
	closeBubble: function () { if (this.kakaoInfo) { this.kakaoInfo.close(); } }
},

LatLonPoint: {
	toProprietary: function () { return LL(this.lat, this.lon); },
	fromProprietary: function (p) { var w = fromK(p); this.lat = w.lat; this.lon = w.lon; this.lng = this.lon; }
},

Marker: {
	toProprietary: function () {
		var me = this, pos = LL(this.location.lat, this.location.lon), m;
		if (this.htmlContent) {
			m = new kakao.maps.CustomOverlay({ position: pos, content: this.htmlContent, xAnchor: 0.5, yAnchor: 0.5, clickable: true });
		}
		else {
			var o = { position: pos, draggable: !!this.draggable, title: this.labelText || '' };
			if (this.iconUrl) {
				var size = this.iconSize || [32, 32], anchor = this.iconAnchor || [size[0] / 2, size[1]];
				o.image = new kakao.maps.MarkerImage(this.iconUrl, new kakao.maps.Size(size[0], size[1]), { offset: new kakao.maps.Point(anchor[0], anchor[1]) });
			}
			m = new kakao.maps.Marker(o);
			kakao.maps.event.addListener(m, 'click', function () { if (me.infoBubble) { me.openBubble(); } me.click.fire(); });
			kakao.maps.event.addListener(m, 'dragend', function () { me.location = fromK(m.getPosition()); me.dragend.fire({ location: me.location }); });
		}
		m.mxnMarker = this;
		return m;
	},
	openBubble: function () { if (this.infoBubble) { this.mapstraction.openBubble(this.location, this.infoBubble); this.openInfoBubble.fire({}); } },
	closeBubble: function () { this.mapstraction.closeBubble(); this.closeInfoBubble.fire({}); },
	hide: function () { this.proprietary_marker.setVisible(false); this._hidden = true; },
	show: function () { this.proprietary_marker.setVisible(true); this._hidden = false; },
	isHidden: function () { return !!this._hidden; },
	update: function () { this.proprietary_marker.setPosition(LL(this.location.lat, this.location.lon)); }
},

Polyline: {
	toProprietary: function () {
		var path = this.points.map(function (p) { return LL(p.lat, p.lon); });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) { this.closed = true; }
		var o = { path: path, strokeColor: hex(this.color), strokeOpacity: typeof this.opacity === 'number' ? this.opacity : 1, strokeWeight: this.width || 3,
			strokeStyle: this.dashArray ? 'shortdash' : 'solid' };
		var obj;
		if (this.closed) {
			o.fillColor = hex(this.fillColor || this.color);
			o.fillOpacity = typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2;
			obj = new kakao.maps.Polygon(o);
		}
		else { obj = new kakao.maps.Polyline(o); }
		obj.mxnPolyline = this;
		this.proprietary_polyline = obj;
		return obj;
	},
	show: function () { this.proprietary_polyline.setMap(this.mapstraction.maps[this.mapstraction.api]); this._hidden = false; },
	hide: function () { this.proprietary_polyline.setMap(null); this._hidden = true; },
	isHidden: function () { return !!this._hidden; }
}
});

})();
