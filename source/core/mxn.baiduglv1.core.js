/*
 * mxn Baidu Maps implementation -- JavaScript API GL 1.0 (BMapGL, WebGL engine with tilt and rotation).
 * Needs an AK: mxn.keys.set('baidu', '...'). Replaces the 2016 Baidu v2/v3 code (impl 'baidu', kept for the 3.0 API).
 *
 * Coordinates: Baidu draws in BD-09, which is offset from WGS-84 by up to ~700 m in mainland China. mxn keeps WGS-84
 * everywhere (GPS, GeoJSON, OSM) and converts at the edge (mxn.util.china), so data lands on the right street.
 * Zoom: a Baidu level shows 2^(18-z) metres per pixel, ~0.74 level more than the usual web zoom; mxn converts it so
 * setZoom(12) frames the same area as on the other maps.
 */
(function () {

var ZOFF = 0.74;

function toBD(lat, lon) { var p = mxn.util.china.to('bd09', lat, lon); return new BMapGL.Point(p.lon, p.lat); }
function fromBD(pt) { var p = mxn.util.china.from('bd09', pt.lat, pt.lng); return new mxn.LatLonPoint(p.lat, p.lon); }
function color(c) { return mxn.util.parseColor(c || '#3388ff').hex; }

/** shared with the Baidu modules (data, commands, 3D) */
mxn.baidugl = { toBD: toBD, fromBD: fromBD, color: color, ZOFF: ZOFF };

var TYPES = { streets: 'BMAP_NORMAL_MAP', satellite: 'BMAP_SATELLITE_MAP', hybrid: 'BMAP_EARTH_MAP', earth: 'BMAP_EARTH_MAP' };

mxn.register('baiduglv1', {

Mapstraction: {

	init: function (element, api, properties) {
		if (typeof BMapGL === 'undefined' || !BMapGL.Map) {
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
		var map = this.maps[api] = new BMapGL.Map(element, { enableRotate: true, enableTilt: true, minZoom: 3, maxZoom: 21 });
		map.centerAndZoom(toBD(center.lat, center.lon), zoom + ZOFF);
		map.enableScrollWheelZoom(true);
		this.baiduControls = {};
		map.addEventListener('zoomend', function () { me.changeZoom.fire(); });
		map.addEventListener('moveend', function () { me.endPan.fire(); });
		map.addEventListener('click', function (e) {
			var ll = e.latlng || e.point;
			if (ll && !e.overlay) { me.click.fire({ location: fromBD(ll) }); }
		});
		this.loaded[api] = true;
		setTimeout(function () { me.load.fire(); }, 0);
	},

	getVersion: function () { return (window.BMapGL && BMapGL.version) || 'gl-1.0'; },

	enableScrollWheelZoom: function () { this.maps[this.api].enableScrollWheelZoom(true); },
	disableScrollWheelZoom: function () { this.maps[this.api].disableScrollWheelZoom(); },
	enableDragging: function () { this.maps[this.api].enableDragging(); },
	disableDragging: function () { this.maps[this.api].disableDragging(); },
	enableDoubleClickZoom: function () { this.maps[this.api].enableDoubleClickZoom(); },
	disableDoubleClickZoom: function () { this.maps[this.api].disableDoubleClickZoom(); },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
		this.maps[this.api].checkResize && this.maps[this.api].checkResize();
	},

	baiduControl: function (name, make, on) {
		var map = this.maps[this.api], c = this.baiduControls;
		if (on && !c[name]) { c[name] = make(); map.addControl(c[name]); }
		if (!on && c[name]) { map.removeControl(c[name]); delete c[name]; }
		return on ? name : null;
	},
	addSmallControls: function () { this.controls.zoom = this.baiduControl('zoom', function () { return new BMapGL.ZoomControl(); }, true); },
	removeSmallControls: function () { this.controls.zoom = this.baiduControl('zoom', null, false); },
	addLargeControls: function () {
		this.controls.zoom = this.baiduControl('zoom', function () { return new BMapGL.ZoomControl(); }, true);
		this.baiduControl('nav3d', function () { return new BMapGL.NavigationControl3D(); }, true);
	},
	removeLargeControls: function () { this.controls.zoom = this.baiduControl('zoom', null, false); this.baiduControl('nav3d', null, false); },
	addMapTypeControls: function () { this.controls.map_type = this.baiduControl('maptype', function () { return new BMapGL.MapTypeControl(); }, true); },
	removeMapTypeControls: function () { this.controls.map_type = this.baiduControl('maptype', null, false); },
	addScaleControls: function () { this.controls.scale = this.baiduControl('scale', function () { return new BMapGL.ScaleControl(); }, true); },
	removeScaleControls: function () { this.controls.scale = this.baiduControl('scale', null, false); },
	addPanControls: function () { }, removePanControls: function () { },
	addOverviewControls: function () { }, removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) { this.maps[this.api].centerAndZoom(toBD(point.lat, point.lon), zoom + ZOFF); },

	addMarker: function (marker) {
		var m = marker.toProprietary(this.api);
		this.maps[this.api].addOverlay(m);
		return m;
	},
	removeMarker: function (marker) { this.maps[this.api].removeOverlay(marker.proprietary_marker); },
	declutterMarkers: function () { },

	addPolyline: function (polyline) {
		var p = polyline.toProprietary(this.api);
		this.maps[this.api].addOverlay(p);
		return p;
	},
	removePolyline: function (polyline) { this.maps[this.api].removeOverlay(polyline.proprietary_polyline); },

	getCenter: function () { return fromBD(this.maps[this.api].getCenter()); },
	setCenter: function (point, options) {
		var map = this.maps[this.api];
		if (options && options.pan) { map.panTo(toBD(point.lat, point.lon)); } else { map.setCenter(toBD(point.lat, point.lon)); }
	},
	setZoom: function (zoom) { this.maps[this.api].setZoom(zoom + ZOFF); },
	getZoom: function () { return Math.round((this.maps[this.api].getZoom() - ZOFF) * 100) / 100; },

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
		this.maps[this.api].setMapType(window[t]);
		this.currentMap.type = mapType;
		this.currentMap.name = name;
	},
	getMapType: function () { return this.currentMap.type; },

	getBounds: function () {
		var b = this.maps[this.api].getBounds();
		var sw = fromBD(b.getSouthWest()), ne = fromBD(b.getNorthEast());
		return new mxn.BoundingBox(sw.lat, sw.lon, ne.lat, ne.lon);
	},

	setBounds: function (bounds) {
		this.maps[this.api].setViewport([toBD(bounds.sw.lat, bounds.sw.lon), toBD(bounds.ne.lat, bounds.ne.lon)], { margins: [10, 10, 10, 10] });
	},

	addImageOverlay: function (id, src, opacity, west, south, east, north) {
		var sw = toBD(south, west), ne = toBD(north, east);
		var ov = new BMapGL.GroundOverlay(new BMapGL.Bounds(sw, ne), { type: 'image', url: src, opacity: opacity / 100 });
		this.maps[this.api].addOverlay(ov);
	},
	setImagePosition: function () { },
	addOverlay: function () { throw new Error('Mapstraction.addOverlay: use map.addData() on ' + this.api); },
	addTileMap: function (tileMap) { return tileMap.toProprietary(this.api); },
	getPixelRatio: function () { return window.devicePixelRatio || 1; },

	mousePosition: function (element) {
		var map = this.maps[this.api], locDisp = document.getElementById(element);
		if (locDisp) {
			map.addEventListener('mousemove', function (e) {
				var p = fromBD(e.latlng || e.point);
				locDisp.innerHTML = p.lat.toFixed(4) + ' / ' + p.lon.toFixed(4);
			});
		}
	},

	openBubble: function (point, content) {
		this.maps[this.api].openInfoWindow(new BMapGL.InfoWindow(content, { width: 0, height: 0 }), toBD(point.lat, point.lon));
	},
	closeBubble: function () { this.maps[this.api].closeInfoWindow(); }
},

LatLonPoint: {
	toProprietary: function () { return toBD(this.lat, this.lon); },
	fromProprietary: function (p) { var w = fromBD(p); this.lat = w.lat; this.lon = w.lon; this.lng = this.lon; }
},

Marker: {
	toProprietary: function () {
		var me = this, pt = toBD(this.location.lat, this.location.lon), m;
		if (this.htmlContent) {
			m = new BMapGL.Label(this.htmlContent, { position: pt, offset: new BMapGL.Size(0, 0) });
			m.setStyle({ border: 'none', background: 'transparent', padding: '0' });
		}
		else {
			var opts = {};
			if (this.iconUrl) {
				var size = this.iconSize || [32, 32], anchor = this.iconAnchor || [size[0] / 2, size[1]];
				opts.icon = new BMapGL.Icon(this.iconUrl, new BMapGL.Size(size[0], size[1]), { anchor: new BMapGL.Size(anchor[0], anchor[1]), imageSize: new BMapGL.Size(size[0], size[1]) });
			}
			m = new BMapGL.Marker(pt, opts);
			if (this.labelText) {
				var lb = new BMapGL.Label(mxn.util.escapeHTML(this.labelText), { offset: new BMapGL.Size(12, -22) });
				lb.setStyle({ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '1px 5px', font: '12px system-ui, sans-serif' });
				m.setLabel(lb);
			}
			if (this.draggable) { m.enableDragging(); }
			m.addEventListener('dragend', function () {
				me.location = fromBD(m.getPosition());
				me.dragend.fire({ location: me.location });
			});
		}
		m.addEventListener('click', function (e) {
			if (e && e.domEvent && e.domEvent.stopPropagation) { e.domEvent.stopPropagation(); }
			if (me.infoBubble) { me.openBubble(); }
			me.click.fire();
		});
		m.mxnMarker = this;
		return m;
	},
	openBubble: function () {
		var ms = this.mapstraction;
		if (this.infoBubble) {
			ms.maps[ms.api].openInfoWindow(new BMapGL.InfoWindow(this.infoBubble, { width: 0, height: 0 }), toBD(this.location.lat, this.location.lon));
			this.openInfoBubble.fire({});
		}
	},
	closeBubble: function () { var ms = this.mapstraction; ms.maps[ms.api].closeInfoWindow(); this.closeInfoBubble.fire({}); },
	hide: function () { this.proprietary_marker.hide(); },
	show: function () { this.proprietary_marker.show(); },
	isHidden: function () { return this.proprietary_marker.isVisible ? !this.proprietary_marker.isVisible() : false; },
	update: function () { this.proprietary_marker.setPosition(toBD(this.location.lat, this.location.lon)); }
},

Polyline: {
	toProprietary: function () {
		var pts = this.points.map(function (p) { return toBD(p.lat, p.lon); });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) { this.closed = true; }
		var o = { strokeColor: color(this.color), strokeWeight: this.width || 3, strokeOpacity: typeof this.opacity === 'number' ? this.opacity : 1,
			strokeStyle: this.dashArray ? 'dashed' : 'solid' };
		var obj;
		if (this.closed) {
			o.fillColor = color(this.fillColor || this.color);
			o.fillOpacity = typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2;
			obj = new BMapGL.Polygon(pts, o);
		}
		else {
			obj = new BMapGL.Polyline(pts, o);
		}
		obj.mxnPolyline = this;
		this.proprietary_polyline = obj;
		return obj;
	},
	show: function () { this.proprietary_polyline.show(); },
	hide: function () { this.proprietary_polyline.hide(); },
	isHidden: function () { return this.proprietary_polyline.isVisible ? !this.proprietary_polyline.isVisible() : false; }
},

TileMap: {
	addToMapTypeControl: function () { }, removeFromMapTypeControl: function () { },
	hide: function () { var m = this.mxn.maps[this.api]; if (this.prop_tilemap && this.prop_tilemap._on) { m.removeTileLayer(this.prop_tilemap); this.prop_tilemap._on = false; } },
	show: function () { var m = this.mxn.maps[this.api]; if (this.prop_tilemap && !this.prop_tilemap._on) { m.addTileLayer(this.prop_tilemap); this.prop_tilemap._on = true; } },
	toProprietary: function () {
		var o = this.properties.options;
		var subs = o.subdomains ? (typeof o.subdomains === 'string' ? o.subdomains.split('') : o.subdomains) : null;
		// Baidu's XYZLayer takes [x] [y] [z] placeholders and reprojects Web Mercator tiles onto its BD-09 map
		var url = mxn.util.sanitizeTileURL(this.properties.url).replace('{s}', subs ? subs[0] : '').replace('{z}', '[z]').replace('{x}', '[x]').replace('{y}', '[y]');
		var layer = new BMapGL.XYZLayer({ tileUrlTemplate: url, minZoom: o.minZoom, maxZoom: o.maxZoom, opacity: typeof o.opacity === 'number' ? o.opacity : 1 });
		layer._on = false;
		return layer;
	}
}
});

})();
