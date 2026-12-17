/*
 * mxn HERE implementation -- HERE Maps API for JavaScript 3.1 and 3.2 (H.*). Replaces the 2.x Nokia/HERE code (herev2).
 * Needs an API key: mxn.keys.set('here', '...').
 * Status: written against the 3.1/3.2 API reference; not exercised by the automated tests (no key in CI).
 */
(function () {

function layerFor(ms, name) {
	var L = ms.hereLayers;
	var pick = function () {
		for (var i = 0; i < arguments.length; i++) {
			var v = arguments[i].split('.').reduce(function (o, k) { return o && o[k]; }, L);
			if (v) { return v; }
		}
		return null;
	};
	switch (String(name).toLowerCase()) {
		case 'satellite': return pick('raster.satellite.base', 'raster.satellite.map', 'vector.normal.map');
		case 'hybrid': return pick('raster.satellite.map', 'hybrid.day.raster', 'vector.normal.map');
		case 'terrain': return pick('raster.terrain.map', 'vector.normal.map');
		case 'night': return pick('vector.normal.mapnight', 'raster.normal.mapnight', 'vector.normal.map');
		default: return pick('vector.normal.map', 'raster.normal.map');
	}
}

mxn.register('herev3', {

Mapstraction: {

	init: function (element, api, properties) {
		if (typeof H === 'undefined' || !H.Map || !H.service) {
			throw new Error(api + ' map script not imported');
		}
		var me = this;
		this.currentMap = { type: mxn.Mapstraction.ROAD, name: 'streets' };
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: 'streets', nativeType: true },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'satellite', nativeType: true },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: 'hybrid', nativeType: true },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: 'terrain', nativeType: true }
		];
		var view = this.providerHook('defaultView', [], { lat: 20, lon: 0, zoom: 2 });
		var center = { lat: view.lat, lng: view.lon }, zoom = view.zoom;
		if (properties) {
			if (properties.center) { center = { lat: properties.center.lat, lng: properties.center.lon }; }
			if (typeof properties.zoom === 'number') { zoom = properties.zoom; }
		}
		this.herePlatform = new H.service.Platform({ apikey: mxn.keys.get('here') });
		this.hereLayers = this.herePlatform.createDefaultLayers();
		var map = this.maps[api] = new H.Map(element, layerFor(this, 'streets'), { center: center, zoom: zoom, pixelRatio: window.devicePixelRatio || 1 });
		this.hereBehavior = new H.mapevents.Behavior(new H.mapevents.MapEvents(map));
		this.hereUI = H.ui.UI.createDefault(map, this.hereLayers);
		this.hereGroup = new H.map.Group();
		map.addObject(this.hereGroup);
		window.addEventListener('resize', function () { map.getViewPort().resize(); });

		var lastZoom = zoom;
		map.addEventListener('mapviewchangeend', function () {
			var z = map.getZoom();
			if (z !== lastZoom) { lastZoom = z; me.changeZoom.fire(); }
			me.endPan.fire();
		});
		map.addEventListener('tap', function (evt) {
			var t = evt.target;
			if (t && t.mxnMarker) {
				if (t.mxnMarker.infoBubble) { t.mxnMarker.openBubble(); }
				t.mxnMarker.click.fire();
			}
			var p = evt.currentPointer && map.screenToGeo(evt.currentPointer.viewportX, evt.currentPointer.viewportY);
			if (p) { me.click.fire({ location: new mxn.LatLonPoint(p.lat, p.lng) }); }
		});
		this.loaded[api] = true;
		setTimeout(function () { me.load.fire(); }, 0);
	},

	getVersion: function () { return H.buildInfo ? H.buildInfo().version : '3'; },

	enableScrollWheelZoom: function () { this.hereBehavior && this.hereBehavior.enable(H.mapevents.Behavior.Feature.WHEEL_ZOOM); },
	disableScrollWheelZoom: function () { this.hereBehavior && this.hereBehavior.disable(H.mapevents.Behavior.Feature.WHEEL_ZOOM); },
	enableDragging: function () { this.hereBehavior && this.hereBehavior.enable(H.mapevents.Behavior.Feature.PANNING); },
	disableDragging: function () { this.hereBehavior && this.hereBehavior.disable(H.mapevents.Behavior.Feature.PANNING); },
	enableDoubleClickZoom: function () { this.hereBehavior && this.hereBehavior.enable(H.mapevents.Behavior.Feature.DBL_TAP_ZOOM); },
	disableDoubleClickZoom: function () { this.hereBehavior && this.hereBehavior.disable(H.mapevents.Behavior.Feature.DBL_TAP_ZOOM); },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
		this.maps[this.api].getViewPort().resize();
	},

	addControl: function (name) { var c = this.hereUI.getControl(name); if (c) { c.setVisibility(true); } return name; },
	removeControl: function (name) { var c = name && this.hereUI.getControl(name); if (c) { c.setVisibility(false); } },
	addSmallControls: function () { this.controls.zoom = this.addControl('zoom'); },
	removeSmallControls: function () { this.removeControl('zoom'); this.controls.zoom = null; },
	addLargeControls: function () { this.controls.zoom = this.addControl('zoom'); },
	removeLargeControls: function () { this.removeControl('zoom'); this.controls.zoom = null; },
	addMapTypeControls: function () { this.controls.map_type = this.addControl('mapsettings'); },
	removeMapTypeControls: function () { this.removeControl('mapsettings'); this.controls.map_type = null; },
	addScaleControls: function () { this.controls.scale = this.addControl('scalebar'); },
	removeScaleControls: function () { this.removeControl('scalebar'); this.controls.scale = null; },
	addPanControls: function () { }, removePanControls: function () { },
	addOverviewControls: function () { }, removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) {
		var map = this.maps[this.api];
		map.setCenter({ lat: point.lat, lng: point.lon });
		map.setZoom(zoom);
	},

	addMarker: function (marker) {
		var m = marker.toProprietary(this.api);
		this.hereGroup.addObject(m);
		return m;
	},
	removeMarker: function (marker) { this.hereGroup.removeObject(marker.proprietary_marker); },
	declutterMarkers: function () { },

	addPolyline: function (polyline) {
		var p = polyline.toProprietary(this.api);
		this.hereGroup.addObject(p);
		return p;
	},
	removePolyline: function (polyline) { this.hereGroup.removeObject(polyline.proprietary_polyline); },

	getCenter: function () { var c = this.maps[this.api].getCenter(); return new mxn.LatLonPoint(c.lat, c.lng); },
	setCenter: function (point, options) { this.maps[this.api].setCenter({ lat: point.lat, lng: point.lon }, !!(options && options.pan)); },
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
		var layer = layerFor(this, name);
		if (!layer) { throw new Error(this.api + ': unable to find definition for map type ' + mapType); }
		this.maps[this.api].setBaseLayer(layer);
		this.currentMap.type = mapType;
		this.currentMap.name = name;
	},
	getMapType: function () { return this.currentMap.type; },
	hereLayerFor: function (name) { return layerFor(this, name); },

	getBounds: function () {
		var r = this.maps[this.api].getViewModel().getLookAtData().bounds.getBoundingBox();
		return new mxn.BoundingBox(r.getBottom(), r.getLeft(), r.getTop(), r.getRight());
	},

	setBounds: function (bounds) {
		this.maps[this.api].getViewModel().setLookAtData({ bounds: new H.geo.Rect(bounds.ne.lat, bounds.sw.lon, bounds.sw.lat, bounds.ne.lon) });
	},

	addImageOverlay: function (id, src, opacity, west, south, east, north) {
		var ov = new H.map.Overlay(new H.geo.Rect(north, west, south, east), src, { opacity: opacity / 100 });
		this.maps[this.api].addObject(ov);
	},
	setImagePosition: function () { },
	addOverlay: function () { throw new Error('Mapstraction.addOverlay: use map.addData() on ' + this.api); },
	addTileMap: function (tileMap) { return tileMap.toProprietary(this.api); },
	getPixelRatio: function () { return window.devicePixelRatio || 1; },

	mousePosition: function (element) {
		var map = this.maps[this.api], locDisp = document.getElementById(element);
		if (locDisp) {
			map.addEventListener('pointermove', function (evt) {
				var p = map.screenToGeo(evt.currentPointer.viewportX, evt.currentPointer.viewportY);
				if (p) { locDisp.innerHTML = p.lat.toFixed(4) + ' / ' + p.lng.toFixed(4); }
			});
		}
	},

	openBubble: function (point, content) {
		this.hereUI.getBubbles().forEach(function (b) { b.close(); });
		this.hereUI.addBubble(new H.ui.InfoBubble({ lat: point.lat, lng: point.lon }, { content: content }));
	},
	closeBubble: function () { this.hereUI.getBubbles().forEach(function (b) { b.close(); }); }
},

LatLonPoint: {
	toProprietary: function () { return { lat: this.lat, lng: this.lon }; },
	fromProprietary: function (p) { this.lat = p.lat; this.lon = p.lng; this.lng = this.lon; }
},

Marker: {
	toProprietary: function () {
		var opts = {};
		if (this.iconUrl) {
			var io = {};
			if (this.iconSize) { io.size = { w: this.iconSize[0], h: this.iconSize[1] }; }
			if (this.iconAnchor) { io.anchor = { x: this.iconAnchor[0], y: this.iconAnchor[1] }; }
			opts.icon = new H.map.Icon(this.iconUrl, io);
		}
		var m = (this.htmlContent && H.map.DomMarker) ?
			new H.map.DomMarker({ lat: this.location.lat, lng: this.location.lon }, { icon: new H.map.DomIcon(this.htmlContent) }) :
			new H.map.Marker({ lat: this.location.lat, lng: this.location.lon }, opts);
		if (this.draggable) { m.draggable = true; }
		m.mxnMarker = this;
		return m;
	},
	openBubble: function () {
		var ms = this.mapstraction;
		if (this.infoBubble) {
			ms.hereUI.getBubbles().forEach(function (b) { b.close(); });
			this.hereBubble = new H.ui.InfoBubble({ lat: this.location.lat, lng: this.location.lon }, { content: this.infoBubble });
			ms.hereUI.addBubble(this.hereBubble);
			this.openInfoBubble.fire({});
		}
	},
	closeBubble: function () { if (this.hereBubble) { this.hereBubble.close(); } this.closeInfoBubble.fire({}); },
	hide: function () { this.proprietary_marker.setVisibility(false); },
	show: function () { this.proprietary_marker.setVisibility(true); },
	isHidden: function () { return !this.proprietary_marker.getVisibility(); },
	update: function () { this.proprietary_marker.setGeometry({ lat: this.location.lat, lng: this.location.lon }); }
},

Polyline: {
	toProprietary: function () {
		var ls = new H.geo.LineString();
		this.points.forEach(function (p) { ls.pushPoint({ lat: p.lat, lng: p.lon }); });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) { this.closed = true; }
		var stroke = mxn.util.parseColor(this.color || '#3388ff', typeof this.opacity === 'number' ? this.opacity : 1);
		var fill = mxn.util.parseColor(this.fillColor || this.color || '#3388ff', typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2);
		var style = { strokeColor: stroke.rgba, lineWidth: this.width || 3 };
		if (this.dashArray) { style.lineDash = String(this.dashArray).split(/[ ,]+/).map(Number); }
		var obj;
		if (this.closed) {
			style.fillColor = fill.rgba;
			obj = new H.map.Polygon(new H.geo.Polygon(ls), { style: style });   // HERE 3.2 wants an H.geo.Polygon (3.1 also took a LineString)
		}
		else {
			obj = new H.map.Polyline(ls, { style: style });
		}
		obj.mxnPolyline = this;
		this.proprietary_polyline = obj;
		return obj;
	},
	show: function () { this.proprietary_polyline.setVisibility(true); },
	hide: function () { this.proprietary_polyline.setVisibility(false); },
	isHidden: function () { return !this.proprietary_polyline.getVisibility(); }
},

TileMap: {
	addToMapTypeControl: function () { }, removeFromMapTypeControl: function () { },
	hide: function () { this.prop_tilemap.setOpacity && this.prop_tilemap.setOpacity(0); },
	show: function () { this.prop_tilemap.setOpacity && this.prop_tilemap.setOpacity(this.properties.options.opacity); },
	toProprietary: function () {
		var o = this.properties.options;
		var url = this.properties.url;
		var subs = o.subdomains ? (typeof o.subdomains === 'string' ? o.subdomains.split('') : o.subdomains) : null;
		var provider = new H.map.provider.ImageTileProvider({
			min: o.minZoom, max: o.maxZoom,
			getURL: function (col, row, level) {
				var s = subs ? subs[(col + row) % subs.length] : '';
				return mxn.util.sanitizeTileURL(url).replace('{s}', s).replace('{z}', level).replace('{x}', col).replace('{y}', row);
			}
		});
		var layer = new H.map.layer.TileLayer(provider, { opacity: this.properties.type === mxn.Mapstraction.TileType.BASE ? 0 : o.opacity });
		this.mxn.maps[this.api].addLayer(layer);
		return layer;
	}
}
});

})();
