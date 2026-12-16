/*
 * mxn CesiumJS implementation (3D globe) -- CesiumJS 1.104+ (uses the baseLayer option).
 * Runs without a Cesium ion token (OpenStreetMap / Esri / CARTO imagery from the mxn basemap catalogue,
 * WGS84 ellipsoid terrain). With mxn.keys.set('cesium', token) ion assets can be used too.
 * Zoom levels are converted to/from camera height so the mxn zoom API behaves like on 2D maps.
 * (The 2016 experimental file is in archive/variants/mxn.cesium.2016.core.js.)
 */
(function () {

var PIN = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" width="25" height="41" viewBox="0 0 25 41">' +
	'<path d="M12.5 0C5.6 0 0 5.6 0 12.5 0 21.9 12.5 41 12.5 41S25 21.9 25 12.5C25 5.6 19.4 0 12.5 0z" fill="#2A81CB" stroke="#1d5f99"/>' +
	'<circle cx="12.5" cy="12.5" r="5" fill="#fff"/></svg>');

function provider(name) {
	var t = mxn.Basemaps.tile(name) || mxn.Basemaps.tile('osm');
	return new Cesium.UrlTemplateImageryProvider({
		url: mxn.util.sanitizeTileURL(t.url),
		subdomains: t.subdomains || undefined,
		maximumLevel: t.maxZoom,
		credit: new Cesium.Credit(t.attribution || '', true)
	});
}

/** camera height (m) that shows about the same ground as a 256px web map at `zoom` */
function zoomToHeight(viewer, zoom, lat) {
	var h = viewer.canvas.clientHeight || 600;
	var mPerPx = 156543.03392 * Math.cos((lat || 0) * Math.PI / 180) / Math.pow(2, zoom);
	var fovy = (viewer.camera.frustum.fovy || Math.PI / 3);
	return mPerPx * h / (2 * Math.tan(fovy / 2));
}

function heightToZoom(viewer, height, lat) {
	var h = viewer.canvas.clientHeight || 600;
	var fovy = (viewer.camera.frustum.fovy || Math.PI / 3);
	var mPerPx = height * 2 * Math.tan(fovy / 2) / h;
	var z = Math.log(156543.03392 * Math.cos((lat || 0) * Math.PI / 180) / mPerPx) / Math.LN2;
	return Math.max(0, Math.min(22, Math.round(z)));
}

function cssColor(c, a) {
	var p = mxn.util.parseColor(c || '#3388ff', a);
	return new Cesium.Color(p.r / 255, p.g / 255, p.b / 255, p.a);
}

mxn.register('cesiumv1', {

Mapstraction: {

	init: function (element, api, properties) {
		if (typeof Cesium === 'undefined' || !Cesium.Viewer) {
			throw new Error(api + ' map script not imported');
		}
		var me = this;
		var token = mxn.keys.get('cesium');
		if (token) { Cesium.Ion.defaultAccessToken = token; }
		this.currentMap = { type: mxn.Mapstraction.ROAD, name: 'osm' };
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: 'osm', nativeType: true },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'satellite', nativeType: true },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: 'hybrid', nativeType: true },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: 'terrain', nativeType: true }
		];
		var viewer = this.maps[api] = new Cesium.Viewer(element, {
			baseLayer: new Cesium.ImageryLayer(provider('osm')),
			baseLayerPicker: false,
			geocoder: false,
			animation: false,
			timeline: false,
			homeButton: false,
			sceneModePicker: true,
			navigationHelpButton: false,
			fullscreenButton: false,
			infoBox: location.protocol !== 'file:',   // Cesium's InfoBox uses a sandboxed iframe that file:// pages cannot reach
			selectionIndicator: true,
			terrainProvider: new Cesium.EllipsoidTerrainProvider(),
			contextOptions: { webgl: { preserveDrawingBuffer: true } }
		});
		var view = this.providerHook('defaultView', [], { lat: 20, lon: 0, zoom: 2 });
		var lat = view.lat, lon = view.lon, zoom = view.zoom;
		if (properties) {
			if (properties.center) { lat = properties.center.lat; lon = properties.center.lon; }
			if (typeof properties.zoom === 'number') { zoom = properties.zoom; }
		}
		viewer.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(lon, lat, zoomToHeight(viewer, zoom, lat)) });

		var lastZoom = zoom;
		viewer.camera.moveEnd.addEventListener(function () {
			var z = me.getZoom();
			if (z !== lastZoom) { lastZoom = z; me.changeZoom.fire(); }
			me.endPan.fire();
		});
		var handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
		handler.setInputAction(function (click) {
			var picked = viewer.scene.pick(click.position);
			if (picked && picked.id && picked.id.mxnMarker) {
				picked.id.mxnMarker.click.fire();
			}
			var cart = viewer.camera.pickEllipsoid(click.position, viewer.scene.globe.ellipsoid);
			if (cart) {
				var c = Cesium.Cartographic.fromCartesian(cart);
				me.click.fire({ location: new mxn.LatLonPoint(Cesium.Math.toDegrees(c.latitude), Cesium.Math.toDegrees(c.longitude)) });
			}
		}, Cesium.ScreenSpaceEventType.LEFT_CLICK);
		this.cesiumHandler = handler;

		this.loaded[api] = true;
		setTimeout(function () { me.load.fire(); }, 0);
	},

	getVersion: function () {
		return Cesium.VERSION;
	},

	enableScrollWheelZoom: function () { this.maps[this.api].scene.screenSpaceCameraController.enableZoom = true; },
	disableScrollWheelZoom: function () { this.maps[this.api].scene.screenSpaceCameraController.enableZoom = false; },
	enableDragging: function () { this.maps[this.api].scene.screenSpaceCameraController.enableRotate = true; this.maps[this.api].scene.screenSpaceCameraController.enableTranslate = true; },
	disableDragging: function () { this.maps[this.api].scene.screenSpaceCameraController.enableRotate = false; this.maps[this.api].scene.screenSpaceCameraController.enableTranslate = false; },
	enableDoubleClickZoom: function () { },
	disableDoubleClickZoom: function () { },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
		this.maps[this.api].resize();
	},

	addControl: function (c) { return c; },
	removeControl: function () { },
	addSmallControls: function () { }, removeSmallControls: function () { },
	addLargeControls: function () { }, removeLargeControls: function () { },
	addMapTypeControls: function () { }, removeMapTypeControls: function () { },
	addScaleControls: function () { }, removeScaleControls: function () { },
	addPanControls: function () { }, removePanControls: function () { },
	addOverviewControls: function () { }, removeOverviewControls: function () { },

	setCenterAndZoom: function (point, zoom) {
		var v = this.maps[this.api];
		v.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(point.lon, point.lat, zoomToHeight(v, zoom, point.lat)) });
	},

	addMarker: function (marker) {
		return this.maps[this.api].entities.add(marker.toProprietary(this.api));
	},

	removeMarker: function (marker) {
		this.maps[this.api].entities.remove(marker.proprietary_marker);
	},

	declutterMarkers: function () { },

	addPolyline: function (polyline) {
		return this.maps[this.api].entities.add(polyline.toProprietary(this.api));
	},

	removePolyline: function (polyline) {
		this.maps[this.api].entities.remove(polyline.proprietary_polyline);
	},

	getCenter: function () {
		var v = this.maps[this.api];
		var canvas = v.scene.canvas;
		var cart = v.camera.pickEllipsoid(new Cesium.Cartesian2(canvas.clientWidth / 2, canvas.clientHeight / 2), v.scene.globe.ellipsoid);
		var c = cart ? Cesium.Cartographic.fromCartesian(cart) : v.camera.positionCartographic;
		return new mxn.LatLonPoint(Cesium.Math.toDegrees(c.latitude), Cesium.Math.toDegrees(c.longitude));
	},

	setCenter: function (point, options) {
		var v = this.maps[this.api];
		var h = v.camera.positionCartographic.height;
		var dest = Cesium.Cartesian3.fromDegrees(point.lon, point.lat, h);
		if (options && options.pan) { v.camera.flyTo({ destination: dest, duration: 0.8 }); }
		else { v.camera.setView({ destination: dest }); }
	},

	setZoom: function (zoom) {
		var c = this.getCenter();
		this.setCenterAndZoom(c, zoom);
	},

	getZoom: function () {
		var v = this.maps[this.api];
		return heightToZoom(v, v.camera.positionCartographic.height, Cesium.Math.toDegrees(v.camera.positionCartographic.latitude));
	},

	getZoomLevelForBoundingBox: function (bbox) {
		var span = bbox.toSpan();
		var w = this.currentElement.clientWidth || 800;
		return Math.max(0, Math.floor(mxn.util.getGoogleZoomLevelFromDegrees(w, span.lon || 360)));
	},

	setMapType: function (mapType) {
		var name = mapType;
		for (var i = 0; i < this.defaultBaseMaps.length; i++) {
			if (this.defaultBaseMaps[i].mxnType === mapType) { name = this.defaultBaseMaps[i].providerType; }
		}
		if (!mxn.Basemaps.tile(name)) {
			throw new Error(this.api + ': unable to find definition for map type ' + mapType);
		}
		var layers = this.maps[this.api].imageryLayers;
		layers.remove(layers.get(0), true);
		layers.add(new Cesium.ImageryLayer(provider(name)), 0);
		this.currentMap.type = mapType;
		this.currentMap.name = name;
	},

	getMapType: function () {
		return this.currentMap.type;
	},

	getBounds: function () {
		var r = this.maps[this.api].camera.computeViewRectangle();
		if (!r) { return new mxn.BoundingBox(-90, -180, 90, 180); }
		return new mxn.BoundingBox(Cesium.Math.toDegrees(r.south), Cesium.Math.toDegrees(r.west), Cesium.Math.toDegrees(r.north), Cesium.Math.toDegrees(r.east));
	},

	setBounds: function (bounds) {
		this.maps[this.api].camera.setView({ destination: Cesium.Rectangle.fromDegrees(bounds.sw.lon, bounds.sw.lat, bounds.ne.lon, bounds.ne.lat) });
	},

	addImageOverlay: function (id, src, opacity, west, south, east, north) {
		var layer = this.maps[this.api].imageryLayers.addImageryProvider(new Cesium.SingleTileImageryProvider({
			url: src, rectangle: Cesium.Rectangle.fromDegrees(west, south, east, north), tileWidth: 256, tileHeight: 256 }));
		layer.alpha = opacity / 100;
	},

	setImagePosition: function () { },

	addOverlay: function (url, autoCenterAndZoom) {
		var v = this.maps[this.api];
		var ds = /\.kmz?(\?|$)/i.test(url) ? Cesium.KmlDataSource.load(url, { camera: v.scene.camera, canvas: v.scene.canvas }) :
			(/\.czml(\?|$)/i.test(url) ? Cesium.CzmlDataSource.load(url) : Cesium.GeoJsonDataSource.load(url, { clampToGround: false }));
		v.dataSources.add(ds);
		if (autoCenterAndZoom) { v.flyTo(ds); }
		this.cesiumOverlays = this.cesiumOverlays || {};
		this.cesiumOverlays[url] = ds;
	},

	removeOverlay: function (url) {
		var v = this.maps[this.api];
		if (this.cesiumOverlays && this.cesiumOverlays[url]) {
			var me = this;
			Promise.resolve(this.cesiumOverlays[url]).then(function (ds) { v.dataSources.remove(ds, true); delete me.cesiumOverlays[url]; });
		}
	},

	addTileMap: function (tileMap) {
		return tileMap.toProprietary(this.api);
	},

	getPixelRatio: function () { return window.devicePixelRatio || 1; },

	mousePosition: function (element) {
		var v = this.maps[this.api];
		var locDisp = document.getElementById(element);
		if (!locDisp) { return; }
		new Cesium.ScreenSpaceEventHandler(v.scene.canvas).setInputAction(function (m) {
			var cart = v.camera.pickEllipsoid(m.endPosition, v.scene.globe.ellipsoid);
			if (cart) {
				var c = Cesium.Cartographic.fromCartesian(cart);
				locDisp.innerHTML = Cesium.Math.toDegrees(c.latitude).toFixed(4) + ' / ' + Cesium.Math.toDegrees(c.longitude).toFixed(4);
			}
		}, Cesium.ScreenSpaceEventType.MOUSE_MOVE);
	},

	openBubble: function (point, content) {
		var v = this.maps[this.api];
		var e = v.entities.add({ position: Cesium.Cartesian3.fromDegrees(point.lon, point.lat), description: content, point: { pixelSize: 1 } });
		v.selectedEntity = e;
	},

	closeBubble: function () {
		this.maps[this.api].selectedEntity = undefined;
	}
},

LatLonPoint: {
	toProprietary: function () {
		return Cesium.Cartesian3.fromDegrees(this.lon, this.lat);
	},
	fromProprietary: function (cart) {
		var c = Cesium.Cartographic.fromCartesian(cart);
		this.lat = Cesium.Math.toDegrees(c.latitude);
		this.lon = Cesium.Math.toDegrees(c.longitude);
		this.lng = this.lon;
	}
},

Marker: {
	toProprietary: function () {
		var size = this.iconSize || [25, 41];
		var e = new Cesium.Entity({
			position: this.location.toProprietary(this.api),
			name: this.labelText || '',
			description: this.infoBubble || undefined,
			billboard: { image: this.iconUrl || PIN, width: size[0], height: size[1], verticalOrigin: Cesium.VerticalOrigin.BOTTOM }
		});
		e.mxnMarker = this;
		return e;
	},
	openBubble: function () {
		this.mapstraction.maps[this.api].selectedEntity = this.proprietary_marker;
		this.openInfoBubble.fire({});
	},
	closeBubble: function () {
		this.mapstraction.maps[this.api].selectedEntity = undefined;
		this.closeInfoBubble.fire({});
	},
	hide: function () { this.proprietary_marker.show = false; },
	show: function () { this.proprietary_marker.show = true; },
	isHidden: function () { return !this.proprietary_marker.show; },
	update: function () { this.proprietary_marker.position = this.location.toProprietary(this.api); }
},

Polyline: {
	toProprietary: function () {
		var flat = [];
		this.points.forEach(function (p) { flat.push(p.lon, p.lat); });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) {
			this.closed = true;
		}
		var stroke = cssColor(this.color, typeof this.opacity === 'number' ? this.opacity : 1);
		var e;
		if (this.closed) {
			e = new Cesium.Entity({ polygon: {
				hierarchy: Cesium.Cartesian3.fromDegreesArray(flat),
				material: cssColor(this.fillColor || this.color, typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2),
				outline: true, outlineColor: stroke, height: 0
			}, polyline: { positions: Cesium.Cartesian3.fromDegreesArray(flat.concat(flat.slice(0, 2))), width: this.width || 3, material: stroke, clampToGround: false } });
		}
		else {
			e = new Cesium.Entity({ polyline: { positions: Cesium.Cartesian3.fromDegreesArray(flat), width: this.width || 3, material: stroke } });
		}
		e.mxnPolyline = this;
		this.proprietary_polyline = e;
		return e;
	},
	show: function () { this.proprietary_polyline.show = true; },
	hide: function () { this.proprietary_polyline.show = false; },
	isHidden: function () { return !this.proprietary_polyline.show; }
},

TileMap: {
	addToMapTypeControl: function () { },
	removeFromMapTypeControl: function () { },
	hide: function () { this.prop_tilemap.show = false; },
	show: function () { this.prop_tilemap.show = true; },
	toProprietary: function () {
		var o = this.properties.options;
		var layer = this.mxn.maps[this.api].imageryLayers.addImageryProvider(new Cesium.UrlTemplateImageryProvider({
			url: mxn.util.sanitizeTileURL(this.properties.url), subdomains: o.subdomains || undefined, maximumLevel: o.maxZoom,
			credit: new Cesium.Credit(o.attribution || '', true) }));
		layer.alpha = o.opacity;
		layer.show = this.properties.type !== mxn.Mapstraction.TileType.BASE;
		return layer;
	}
}
});

mxn.cesiumZoom = { toHeight: zoomToHeight, fromHeight: heightToZoom };

})();
