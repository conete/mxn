/*
 * mxn Azure Maps implementation -- Azure Maps Web SDK v3 (atlas), the successor of Bing Maps.
 * Needs a subscription key: mxn.keys.set('azure', '...').  Zoom: 512px tiles -> mxn zoom = native + 1.
 * Status: written against the v3 API reference; not exercised by the automated tests (no key in CI).
 */
(function () {

var ZOOM_OFFSET = 1;
var uid = 0;
var STYLES = { streets: 'road', road: 'road', satellite: 'satellite', hybrid: 'satellite_road_labels', light: 'grayscale_light',
	dark: 'grayscale_dark', night: 'night', terrain: 'road_shaded_relief', contrast: 'high_contrast_dark' };

function whenReady(ms, fn) {
	if (ms.loaded[ms.api]) { fn(); } else { ms.onload[ms.api].push(fn); }
}

mxn.register('azuremapsv3', {

Mapstraction: {

	init: function (element, api, properties) {
		if (typeof atlas === 'undefined' || !atlas.Map) {
			throw new Error(api + ' map script not imported');
		}
		var me = this;
		this.currentMap = { type: mxn.Mapstraction.ROAD, name: 'road' };
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: 'road', nativeType: true },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'satellite', nativeType: true },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: 'satellite_road_labels', nativeType: true },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: 'road_shaded_relief', nativeType: true }
		];
		var view = this.providerHook('defaultView', [], { lat: 20, lon: 0, zoom: 2 });
		var center = [view.lon, view.lat], zoom = view.zoom;
		if (properties) {
			if (properties.center) { center = [properties.center.lon, properties.center.lat]; }
			if (typeof properties.zoom === 'number') { zoom = properties.zoom; }
		}
		var map = this.maps[api] = new atlas.Map(element, {
			center: center,
			zoom: Math.max(0, zoom - ZOOM_OFFSET),
			style: 'road',
			preserveDrawingBuffer: true,
			authOptions: { authType: 'subscriptionKey', subscriptionKey: mxn.keys.get('azure') }
		});
		this.loaded[api] = false;
		map.events.add('ready', function () {
			me.azureSource = new atlas.source.DataSource();
			map.sources.add(me.azureSource);
			me.loaded[api] = true;
			me.runDeferred();
			me.load.fire();
		});
		map.events.add('moveend', function () { me.endPan.fire(); });
		map.events.add('zoomend', function () { me.changeZoom.fire(); });
		map.events.add('click', function (e) {
			if (e.position) { me.click.fire({ location: new mxn.LatLonPoint(e.position[1], e.position[0]) }); }
		});
	},

	getVersion: function () { return atlas.getVersion ? atlas.getVersion() : '3'; },

	enableScrollWheelZoom: function () { this.maps[this.api].setUserInteraction({ scrollZoomInteraction: true }); },
	disableScrollWheelZoom: function () { this.maps[this.api].setUserInteraction({ scrollZoomInteraction: false }); },
	enableDragging: function () { this.maps[this.api].setUserInteraction({ dragPanInteraction: true }); },
	disableDragging: function () { this.maps[this.api].setUserInteraction({ dragPanInteraction: false }); },
	enableDoubleClickZoom: function () { this.maps[this.api].setUserInteraction({ dblClickZoomInteraction: true }); },
	disableDoubleClickZoom: function () { this.maps[this.api].setUserInteraction({ dblClickZoomInteraction: false }); },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
		this.maps[this.api].resize();
	},

	addControl: function (control, position) {
		var map = this.maps[this.api];
		whenReady(this, function () { map.controls.add(control, { position: position || 'top-left' }); });
		return control;
	},
	removeControl: function (control) { if (control) { try { this.maps[this.api].controls.remove(control); } catch (e) { /* not added */ } } },

	addSmallControls: function () { this.removeControl(this.controls.zoom); this.controls.zoom = this.addControl(new atlas.control.ZoomControl(), 'top-left'); },
	removeSmallControls: function () { this.removeControl(this.controls.zoom); this.controls.zoom = null; },
	addLargeControls: function () { this.addSmallControls(); this.controls.compass = this.addControl(new atlas.control.CompassControl(), 'top-left'); this.controls.pitch = this.addControl(new atlas.control.PitchControl(), 'top-left'); },
	removeLargeControls: function () { this.removeSmallControls(); this.removeControl(this.controls.compass); this.removeControl(this.controls.pitch); },
	addMapTypeControls: function () { this.removeMapTypeControls(); this.controls.map_type = this.addControl(new atlas.control.StyleControl({ mapStyles: 'all' }), 'top-right'); },
	removeMapTypeControls: function () { this.removeControl(this.controls.map_type); this.controls.map_type = null; },
	addScaleControls: function () { if (atlas.control.ScaleControl) { this.removeScaleControls(); this.controls.scale = this.addControl(new atlas.control.ScaleControl(), 'bottom-left'); } },
	removeScaleControls: function () { this.removeControl(this.controls.scale); this.controls.scale = null; },
	addPanControls: function () { }, removePanControls: function () { },
	addOverviewControls: function () { }, removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) {
		this.maps[this.api].setCamera({ center: [point.lon, point.lat], zoom: Math.max(0, zoom - ZOOM_OFFSET), type: 'jump' });
	},

	addMarker: function (marker) {
		var m = marker.toProprietary(this.api);
		this.maps[this.api].markers.add(m);
		return m;
	},

	removeMarker: function (marker) { this.maps[this.api].markers.remove(marker.proprietary_marker); },
	declutterMarkers: function () { },

	addPolyline: function (polyline) {
		var me = this;
		var p = polyline.toProprietary(this.api);
		whenReady(this, function () {
			p.source = new atlas.source.DataSource();
			me.maps[me.api].sources.add(p.source);
			p.source.add(p.feature);
			p.layers = p.makeLayers(p.source);
			me.maps[me.api].layers.add(p.layers);
		});
		return p;
	},

	removePolyline: function (polyline) {
		var p = polyline.proprietary_polyline, map = this.maps[this.api];
		if (p && p.layers) { map.layers.remove(p.layers); map.sources.remove(p.source); }
	},

	getCenter: function () {
		var c = this.maps[this.api].getCamera().center;
		return new mxn.LatLonPoint(c[1], c[0]);
	},

	setCenter: function (point, options) {
		this.maps[this.api].setCamera({ center: [point.lon, point.lat], type: options && options.pan ? 'ease' : 'jump' });
	},

	setZoom: function (zoom) { this.maps[this.api].setCamera({ zoom: Math.max(0, zoom - ZOOM_OFFSET), type: 'jump' }); },
	getZoom: function () { return Math.round((this.maps[this.api].getCamera().zoom + ZOOM_OFFSET) * 100) / 100; },

	getZoomLevelForBoundingBox: function (bbox) {
		var w = this.currentElement.clientWidth || 800;
		return Math.floor(mxn.util.getGoogleZoomLevelFromDegrees(w, bbox.toSpan().lon || 360));
	},

	setMapType: function (mapType) {
		var name = mapType;
		for (var i = 0; i < this.defaultBaseMaps.length; i++) {
			if (this.defaultBaseMaps[i].mxnType === mapType) { name = this.defaultBaseMaps[i].providerType; }
		}
		name = STYLES[name] || name;
		this.maps[this.api].setStyle({ style: name });
		this.currentMap.type = mapType;
		this.currentMap.name = name;
	},

	getMapType: function () { return this.currentMap.type; },

	azureStyleFor: function (name) { return STYLES[String(name).toLowerCase()] || null; },

	getBounds: function () {
		var b = this.maps[this.api].getCamera().bounds; // [west, south, east, north]
		return new mxn.BoundingBox(b[1], b[0], b[3], b[2]);
	},

	setBounds: function (bounds) {
		this.maps[this.api].setCamera({ bounds: [bounds.sw.lon, bounds.sw.lat, bounds.ne.lon, bounds.ne.lat], type: 'jump' });
	},

	addImageOverlay: function (id, src, opacity, west, south, east, north) {
		var map = this.maps[this.api];
		whenReady(this, function () {
			map.layers.add(new atlas.layer.ImageLayer({ url: src, coordinates: [[west, north], [east, north], [east, south], [west, south]], opacity: opacity / 100 }, 'mxn-img-' + id));
		});
	},
	setImagePosition: function () { },

	addOverlay: function (url, autoCenterAndZoom) {
		var map = this.maps[this.api], me = this;
		whenReady(this, function () {
			var ds = new atlas.source.DataSource();
			map.sources.add(ds);
			ds.importDataFromUrl(url).then(function () {
				map.layers.add([new atlas.layer.PolygonLayer(ds), new atlas.layer.LineLayer(ds), new atlas.layer.BubbleLayer(ds, null, { filter: ['==', ['geometry-type'], 'Point'] })]);
				if (autoCenterAndZoom) { map.setCamera({ bounds: atlas.data.BoundingBox.fromData(ds.toJson()), padding: 40 }); }
			});
			me.azureOverlays = me.azureOverlays || {};
			me.azureOverlays[url] = ds;
		});
	},

	addTileMap: function (tileMap) { return tileMap.toProprietary(this.api); },
	getPixelRatio: function () { return window.devicePixelRatio || 1; },

	mousePosition: function (element) {
		var locDisp = document.getElementById(element);
		if (locDisp) {
			this.maps[this.api].events.add('mousemove', function (e) {
				if (e.position) { locDisp.innerHTML = e.position[1].toFixed(4) + ' / ' + e.position[0].toFixed(4); }
			});
		}
	},

	openBubble: function (point, content) {
		if (this.azurePopup) { this.azurePopup.close(); }
		this.azurePopup = new atlas.Popup({ content: '<div style="padding:10px">' + content + '</div>', position: [point.lon, point.lat] });
		this.azurePopup.open(this.maps[this.api]);
	},

	closeBubble: function () { if (this.azurePopup) { this.azurePopup.close(); } }
},

LatLonPoint: {
	toProprietary: function () { return [this.lon, this.lat]; },
	fromProprietary: function (p) { this.lon = p[0]; this.lat = p[1]; this.lng = this.lon; }
},

Marker: {
	toProprietary: function () {
		var self = this;
		var opts = { position: [this.location.lon, this.location.lat], draggable: !!this.draggable };
		if (this.htmlContent) { opts.htmlContent = this.htmlContent; }
		else if (this.iconUrl) { opts.htmlContent = '<img src="' + mxn.util.escapeHTML(this.iconUrl) + '" alt=""' + (this.iconSize ? ' width="' + this.iconSize[0] + '" height="' + this.iconSize[1] + '"' : '') + '>'; opts.anchor = 'bottom'; }
		if (this.infoBubble) { opts.popup = new atlas.Popup({ content: '<div style="padding:10px">' + this.infoBubble + '</div>', pixelOffset: [0, -30] }); }
		var m = new atlas.HtmlMarker(opts);
		m.mxnMarker = this;
		this.mapstraction.maps[this.api].events.add('click', m, function () {
			if (self.infoBubble) { m.togglePopup(); }
			self.click.fire();
		});
		return m;
	},
	openBubble: function () {
		var m = this.proprietary_marker;
		if (this.infoBubble) { m.getOptions().popup.open(this.mapstraction.maps[this.api]); this.openInfoBubble.fire({}); }
	},
	closeBubble: function () {
		var p = this.proprietary_marker.getOptions().popup;
		if (p) { p.close(); }
		this.closeInfoBubble.fire({});
	},
	hide: function () { this.proprietary_marker.setOptions({ visible: false }); },
	show: function () { this.proprietary_marker.setOptions({ visible: true }); },
	isHidden: function () { return this.proprietary_marker.getOptions().visible === false; },
	update: function () { this.proprietary_marker.setOptions({ position: [this.location.lon, this.location.lat] }); }
},

Polyline: {
	toProprietary: function () {
		var self = this;
		var coords = this.points.map(function (p) { return [p.lon, p.lat]; });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) { this.closed = true; }
		if (this.closed && !this.points[0].equals(this.points[this.points.length - 1])) { coords.push(coords[0]); }
		uid += 1;
		var id = 'mxn-az-' + uid;
		var geom = this.closed ? new atlas.data.Polygon([coords]) : new atlas.data.LineString(coords);
		this.proprietary_polyline = {
			id: id,
			feature: new atlas.data.Feature(geom, {}),
			makeLayers: function (src) {
				var layers = [];
				if (self.closed) {
					layers.push(new atlas.layer.PolygonLayer(src, id + '-fill', { fillColor: self.fillColor || self.color || '#3388ff', fillOpacity: typeof self.fillOpacity === 'number' ? self.fillOpacity : 0.2 }));
				}
				var lo = { strokeColor: self.color || '#3388ff', strokeWidth: self.width || 3, strokeOpacity: typeof self.opacity === 'number' ? self.opacity : 1 };
				if (self.dashArray) { lo.strokeDashArray = String(self.dashArray).split(/[ ,]+/).map(Number); }
				layers.push(new atlas.layer.LineLayer(src, id + '-line', lo));
				return layers;
			}
		};
		return this.proprietary_polyline;
	},
	show: function () { (this.proprietary_polyline.layers || []).forEach(function (l) { l.setOptions({ visible: true }); }); },
	hide: function () { (this.proprietary_polyline.layers || []).forEach(function (l) { l.setOptions({ visible: false }); }); },
	isHidden: function () { var l = (this.proprietary_polyline.layers || [])[0]; return !!l && l.getOptions().visible === false; }
},

TileMap: {
	addToMapTypeControl: function () { }, removeFromMapTypeControl: function () { },
	hide: function () { this.prop_tilemap.setOptions({ visible: false }); },
	show: function () { this.prop_tilemap.setOptions({ visible: true }); },
	toProprietary: function () {
		var o = this.properties.options;
		var url = mxn.Basemaps.expandSubdomains(mxn.util.sanitizeTileURL(this.properties.url), o.subdomains)[0];
		var layer = new atlas.layer.TileLayer({ tileUrl: url, opacity: o.opacity, tileSize: 256, minSourceZoom: o.minZoom, maxSourceZoom: o.maxZoom,
			visible: this.properties.type !== mxn.Mapstraction.TileType.BASE });
		var ms = this.mxn;
		whenReady(ms, function () { ms.maps[ms.api].layers.add(layer, 'labels'); });
		return layer;
	}
}
});

})();
