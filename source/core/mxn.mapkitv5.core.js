/*
 * mxn Apple MapKit JS implementation -- MapKit JS 5.x and 6.x (replaces the unfinished 2018 applev3 draft).
 * Needs a MapKit JS token (JWT): mxn.keys.set('apple', '...'). mapkit.init() is called by the loader (mxn.libs.js).
 * MapKit has no zoom levels: mxn converts zoom <-> region span (256px web-map zoom).
 * Status: written against the 5.x API reference; not exercised by the automated tests (no token in CI).
 */
(function () {

function spanForZoom(el, zoom, lat) {
	var w = el.clientWidth || 800, h = el.clientHeight || 600;
	var lonDelta = 360 * w / (256 * Math.pow(2, zoom));
	var latDelta = lonDelta * (h / w) * Math.cos((lat || 0) * Math.PI / 180);
	return new mapkit.CoordinateSpan(Math.min(latDelta, 170), Math.min(lonDelta, 360));
}

function zoomForSpan(el, lonDelta) {
	var w = el.clientWidth || 800;
	return Math.max(0, Math.min(22, Math.round(Math.log(360 * w / (256 * lonDelta)) / Math.LN2)));
}

function on(obj, type, fn) {
	if (obj.addEventListener) { obj.addEventListener(type, fn); }
}

var TYPES = function () {
	var T = mapkit.Map.MapTypes;
	return { streets: T.Standard, satellite: T.Satellite, hybrid: T.Hybrid, muted: T.MutedStandard || T.Standard };
};

mxn.register('mapkitv5', {

Mapstraction: {

	init: function (element, api, properties) {
		if (typeof mapkit === 'undefined' || !mapkit.Map) {
			throw new Error(api + ' map script not imported');
		}
		var me = this;
		this.currentMap = { type: mxn.Mapstraction.ROAD, name: 'streets' };
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: 'streets', nativeType: true },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'satellite', nativeType: true },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: 'hybrid', nativeType: true },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: 'muted', nativeType: true }
		];
		var view = this.providerHook('defaultView', [], { lat: 20, lon: 0, zoom: 2 });
		var lat = view.lat, lon = view.lon, zoom = view.zoom;
		if (properties) {
			if (properties.center) { lat = properties.center.lat; lon = properties.center.lon; }
			if (typeof properties.zoom === 'number') { zoom = properties.zoom; }
		}
		var map = this.maps[api] = new mapkit.Map(element, { showsZoomControl: false, showsMapTypeControl: false });
		map.region = new mapkit.CoordinateRegion(new mapkit.Coordinate(lat, lon), spanForZoom(element, zoom, lat));

		var lastZoom = zoom;
		on(map, 'region-change-end', function () {
			var z = me.getZoom();
			if (z !== lastZoom) { lastZoom = z; me.changeZoom.fire(); }
			me.endPan.fire();
		});
		on(map, 'single-tap', function (evt) {
			var p = evt.pointOnPage && map.convertPointOnPageToCoordinate(evt.pointOnPage);
			if (p) { me.click.fire({ location: new mxn.LatLonPoint(p.latitude, p.longitude) }); }
		});
		on(map, 'select', function (evt) {
			var a = evt.annotation;
			if (a && a.mxnMarker) { a.mxnMarker.click.fire(); }
		});
		this.loaded[api] = true;
		setTimeout(function () { me.load.fire(); }, 0);
	},

	getVersion: function () { return mapkit.version || mapkit.build || '5'; },

	enableScrollWheelZoom: function () { this.maps[this.api].isZoomEnabled = true; },
	disableScrollWheelZoom: function () { this.maps[this.api].isZoomEnabled = false; },
	enableDragging: function () { this.maps[this.api].isScrollEnabled = true; },
	disableDragging: function () { this.maps[this.api].isScrollEnabled = false; },
	enableDoubleClickZoom: function () { }, disableDoubleClickZoom: function () { },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
	},

	addControl: function (c) { return c; }, removeControl: function () { },
	addSmallControls: function () { this.maps[this.api].showsZoomControl = true; this.controls.zoom = true; },
	removeSmallControls: function () { this.maps[this.api].showsZoomControl = false; this.controls.zoom = null; },
	addLargeControls: function () { this.maps[this.api].showsZoomControl = true; this.maps[this.api].showsCompass = mapkit.FeatureVisibility.Visible; this.controls.zoom = true; },
	removeLargeControls: function () { this.maps[this.api].showsZoomControl = false; this.controls.zoom = null; },
	addMapTypeControls: function () { this.maps[this.api].showsMapTypeControl = true; this.controls.map_type = true; },
	removeMapTypeControls: function () { this.maps[this.api].showsMapTypeControl = false; this.controls.map_type = null; },
	addScaleControls: function () { this.maps[this.api].showsScale = mapkit.FeatureVisibility.Visible; this.controls.scale = true; },
	removeScaleControls: function () { this.maps[this.api].showsScale = mapkit.FeatureVisibility.Hidden; this.controls.scale = null; },
	addPanControls: function () { }, removePanControls: function () { },
	addOverviewControls: function () { }, removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) {
		this.maps[this.api].region = new mapkit.CoordinateRegion(new mapkit.Coordinate(point.lat, point.lon), spanForZoom(this.currentElement, zoom, point.lat));
	},

	addMarker: function (marker) { var a = marker.toProprietary(this.api); this.maps[this.api].addAnnotation(a); return a; },
	removeMarker: function (marker) { this.maps[this.api].removeAnnotation(marker.proprietary_marker); },
	declutterMarkers: function () { },

	addPolyline: function (polyline) { var o = polyline.toProprietary(this.api); this.maps[this.api].addOverlay(o); return o; },
	removePolyline: function (polyline) { this.maps[this.api].removeOverlay(polyline.proprietary_polyline); },

	getCenter: function () { var c = this.maps[this.api].center; return new mxn.LatLonPoint(c.latitude, c.longitude); },
	setCenter: function (point, options) { this.maps[this.api].setCenterAnimated(new mapkit.Coordinate(point.lat, point.lon), !!(options && options.pan)); },
	setZoom: function (zoom) { this.setCenterAndZoom(this.getCenter(), zoom); },
	getZoom: function () { return zoomForSpan(this.currentElement, this.maps[this.api].region.span.longitudeDelta); },

	getZoomLevelForBoundingBox: function (bbox) { return zoomForSpan(this.currentElement, bbox.toSpan().lon || 360); },

	setMapType: function (mapType) {
		var name = mapType;
		for (var i = 0; i < this.defaultBaseMaps.length; i++) {
			if (this.defaultBaseMaps[i].mxnType === mapType) { name = this.defaultBaseMaps[i].providerType; }
		}
		var t = TYPES()[name];
		if (!t) { throw new Error(this.api + ': unable to find definition for map type ' + mapType); }
		this.maps[this.api].mapType = t;
		this.currentMap.type = mapType;
		this.currentMap.name = name;
	},
	getMapType: function () { return this.currentMap.type; },
	mapkitTypeFor: function (name) { return TYPES()[String(name).toLowerCase()] || null; },

	getBounds: function () {
		var r = this.maps[this.api].region.toBoundingRegion();
		return new mxn.BoundingBox(r.southLatitude, r.westLongitude, r.northLatitude, r.eastLongitude);
	},

	setBounds: function (bounds) {
		this.maps[this.api].region = new mapkit.BoundingRegion(bounds.ne.lat, bounds.ne.lon, bounds.sw.lat, bounds.sw.lon).toCoordinateRegion();
	},

	addImageOverlay: function () { throw new Error('Mapstraction.addImageOverlay is not supported by ' + this.api); },
	setImagePosition: function () { },
	addOverlay: function () { throw new Error('Mapstraction.addOverlay: use map.addData() on ' + this.api); },

	addTileMap: function (tileMap) { return tileMap.toProprietary(this.api); },
	getPixelRatio: function () { return window.devicePixelRatio || 1; },
	mousePosition: function () { },

	openBubble: function (point, content) {
		var a = new mapkit.MarkerAnnotation(new mapkit.Coordinate(point.lat, point.lon), { title: String(content).replace(/<[^>]+>/g, ' ') });
		this.maps[this.api].addAnnotation(a);
		a.selected = true;
	},
	closeBubble: function () { this.maps[this.api].selectedAnnotation = null; }
},

LatLonPoint: {
	toProprietary: function () { return new mapkit.Coordinate(this.lat, this.lon); },
	fromProprietary: function (c) { this.lat = c.latitude; this.lon = c.longitude; this.lng = this.lon; }
},

Marker: {
	toProprietary: function () {
		var self = this;
		var coord = this.location.toProprietary(this.api);
		var opts = { title: this.labelText || '', draggable: !!this.draggable };
		if (this.infoBubble) {
			opts.callout = { calloutContentForAnnotation: function () {
				var d = document.createElement('div');
				d.style.cssText = 'padding:8px;max-width:260px;font:13px system-ui';
				d.innerHTML = self.infoBubble;
				return d;
			} };
		}
		var a;
		if (this.iconUrl) {
			opts.url = { 1: this.iconUrl };
			if (this.iconSize) { opts.size = { width: this.iconSize[0], height: this.iconSize[1] }; }
			a = new mapkit.ImageAnnotation(coord, opts);
		}
		else {
			a = new mapkit.MarkerAnnotation(coord, opts);
		}
		a.mxnMarker = this;
		return a;
	},
	openBubble: function () { this.proprietary_marker.selected = true; this.openInfoBubble.fire({}); },
	closeBubble: function () { this.proprietary_marker.selected = false; this.closeInfoBubble.fire({}); },
	hide: function () { this.proprietary_marker.visible = false; },
	show: function () { this.proprietary_marker.visible = true; },
	isHidden: function () { return this.proprietary_marker.visible === false; },
	update: function () { this.proprietary_marker.coordinate = this.location.toProprietary(this.api); }
},

Polyline: {
	toProprietary: function () {
		var coords = this.points.map(function (p) { return new mapkit.Coordinate(p.lat, p.lon); });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) { this.closed = true; }
		var style = new mapkit.Style({
			strokeColor: this.color || '#3388ff',
			strokeOpacity: typeof this.opacity === 'number' ? this.opacity : 1,
			lineWidth: this.width || 3,
			lineDash: this.dashArray ? String(this.dashArray).split(/[ ,]+/).map(Number) : [],
			fillColor: this.fillColor || this.color || '#3388ff',
			fillOpacity: typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2
		});
		var o = this.closed ? new mapkit.PolygonOverlay(coords, { style: style }) : new mapkit.PolylineOverlay(coords, { style: style });
		o.mxnPolyline = this;
		this.proprietary_polyline = o;
		return o;
	},
	show: function () { this.proprietary_polyline.visible = true; },
	hide: function () { this.proprietary_polyline.visible = false; },
	isHidden: function () { return this.proprietary_polyline.visible === false; }
},

TileMap: {
	addToMapTypeControl: function () { }, removeFromMapTypeControl: function () { },
	hide: function () { this.prop_tilemap.visible = false; },
	show: function () { this.prop_tilemap.visible = true; },
	toProprietary: function () {
		var o = this.properties.options;
		var url = mxn.Basemaps.expandSubdomains(mxn.util.sanitizeTileURL(this.properties.url), o.subdomains)[0];
		var overlay = new mapkit.TileOverlay(url.replace('{z}', '{z}').replace('{x}', '{x}').replace('{y}', '{y}'), { opacity: o.opacity, minimumZ: o.minZoom, maximumZ: o.maxZoom });
		overlay.visible = this.properties.type !== mxn.Mapstraction.TileType.BASE;
		this.mxn.maps[this.api].addTileOverlay(overlay);
		return overlay;
	}
}
});

})();
