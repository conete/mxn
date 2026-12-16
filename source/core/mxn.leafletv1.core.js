/*
 * mxn Leaflet implementation -- Leaflet 1.x and 2.x (global build).
 * Also drives the Leaflet-based providers: OneMap, OS Maps, Stadia, MapQuest.js and Esri Leaflet.
 * Only class constructors are used (new L.Map, new L.TileLayer ...) because Leaflet 2 removed the factory functions.
 */
/** Leaflet 1.x / 2.x name compatibility (Leaflet 2 flattened L.Control.Zoom -> L.ZoomControl, L.Icon.Default -> L.DefaultIcon ...). */
mxn.leafletCompat = {
	control: function (name) { return (L.Control && L.Control[name]) || L[name + 'Control']; },
	defaultIcon: function () { return L.DefaultIcon || L.Icon.Default; },
	wms: function () { return (L.TileLayer && L.TileLayer.WMS) || L.WMSTileLayer; },
	geoJSON: function (data, opts) { return L.GeoJSON ? new L.GeoJSON(data, opts) : L.geoJSON(data, opts); }
};

mxn.register('leafletv1', {

Mapstraction: {

	init: function(element, api, properties) {
		if (typeof L === 'undefined' || typeof L.Map === 'undefined') {
			throw new Error(api + ' map script not imported');
		}

		var self = this;
		this.layers = {};
		this.overlays = {};
		this.features = [];
		this.currentMap = {};
		this.currentMap.type = mxn.Mapstraction.ROAD;

		var defaultName = this.providerHook('defaultBasemapName', [], 'osm');
		if (api === 'mapquest' && L.mapquest) {
			L.mapquest.key = mxn.keys.get('mapquest');
		}
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: mxn.Basemaps.raster[defaultName] || mxn.Basemaps.raster.osm, nativeType: false },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'mxn.BaseMapProviders.Esri.WorldImagery', nativeType: false },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: 'mxn.BaseMapProviders.Esri.WorldTopoMap', nativeType: false },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: 'mxn.BaseMapProviders.Esri.WorldPhysical', nativeType: false }
		];

		var view = this.providerHook('defaultView', [], { lat: 20, lon: 0, zoom: 2 });
		var options = {
			zoomControl: false,
			center: new L.LatLng(view.lat, view.lon),
			zoom: view.zoom
		};

		var hasOptions = (typeof properties !== 'undefined' && properties !== null);
		if (hasOptions) {
			if (properties.center) {
				options.center = properties.center.toProprietary(this.api);
			}
			if (properties.map_type) {
				this.currentMap.type = properties.map_type;
			}
			if (typeof properties.zoom === 'number') {
				options.zoom = properties.zoom;
			}
		}

		var map = this.maps[api] = new L.Map(element, options);
		// the basemaps are TileMaps managed by mxn.core (initBaseMaps needs this.maps[api])
		this.initBaseMaps();
		for (var i = 0; i < this.customBaseMaps.length; i++) {
			this.layers[this.customBaseMaps[i].label] = this.customBaseMaps[i].tileMap.prop_tilemap;
		}
		var current = this.getDefaultBaseMap(this.currentMap.type);
		this.currentMap.baselayer = this.getCustomBaseMap(current.providerType);
		if (api === 'mapquest' && L.mapquest) {
			this.currentMap.native = L.mapquest.tileLayer('map').addTo(map);
		}
		else if (this.currentMap.baselayer) {
			map.addLayer(this.currentMap.baselayer.tileMap.prop_tilemap);
		}

		if (hasOptions && properties.controls) {
			self.addControls(properties.controls);
		}

		map.on('moveend', function() {
			self.endPan.fire();
		});
		map.on('click', function(e) {
			self.click.fire({ 'location': new mxn.LatLonPoint(e.latlng.lat, e.latlng.lng) });
		});
		map.on('popupopen', function(e) {
			var src = e.popup._source;
			if (src && src.mxnMarker) {
				src.mxnMarker.openInfoBubble.fire({ 'bubbleContainer': e.popup._container });
			}
		});
		map.on('popupclose', function(e) {
			var src = e.popup._source;
			if (src && src.mxnMarker) {
				src.mxnMarker.closeInfoBubble.fire({ 'bubbleContainer': e.popup._container });
			}
		});
		map.on('zoomend', function() {
			self.changeZoom.fire();
		});

		this.loaded[api] = true;
		// leaflet's own load event fires before mxn has finished wiring up; fire ours asynchronously
		setTimeout(function () { self.load.fire(); }, 0);
	},

	getVersion: function() {
		return L.version;
	},

	enableScrollWheelZoom: function () {
		this.maps[this.api].scrollWheelZoom.enable();
	},

	disableScrollWheelZoom: function () {
		this.maps[this.api].scrollWheelZoom.disable();
	},

	enableDragging: function() {
		this.maps[this.api].dragging.enable();
	},

	disableDragging: function() {
		this.maps[this.api].dragging.disable();
	},

	enableDoubleClickZoom: function () {
		this.maps[this.api].doubleClickZoom.enable();
	},

	disableDoubleClickZoom: function () {
		this.maps[this.api].doubleClickZoom.disable();
	},

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
		this.maps[this.api].invalidateSize();
	},

	addControl: function (control) {
		var map = this.maps[this.api];
		if (control !== null && typeof control !== 'undefined' && !control._map) {
			map.addControl(control);
		}
		return control;
	},

	removeControl: function (control) {
		var map = this.maps[this.api];
		if (control !== null && typeof control !== 'undefined' && !!control._map) {
			map.removeControl(control);
		}
	},

	addSmallControls: function () {
		this.removeControl(this.controls.zoom);
		this.controls.zoom = this.addControl(new (mxn.leafletCompat.control('Zoom'))());
	},

	removeSmallControls: function() {
		this.removeControl(this.controls.zoom);
	},

	addLargeControls: function () {
		this.removeControl(this.controls.zoom);
		this.controls.zoom = this.addControl(L.Control.Zoomslider ? new L.Control.Zoomslider() : new (mxn.leafletCompat.control('Zoom'))());
	},

	removeLargeControls: function () {
		this.removeControl(this.controls.zoom);
	},

	addMapTypeControls: function () {
		this.removeControl(this.controls.map_type);
		this.controls.map_type = this.addControl(new (mxn.leafletCompat.control('Layers'))(this.layers, this.overlays, { autoZIndex: false }));
	},

	removeMapTypeControls: function() {
		this.removeControl(this.controls.map_type);
	},

	addScaleControls: function () {
		this.removeControl(this.controls.scale);
		this.controls.scale = this.addControl(new (mxn.leafletCompat.control('Scale'))());
	},

	removeScaleControls: function () {
		this.removeControl(this.controls.scale);
	},

	addPanControls: function () {
		if (L.Control.Pan) {
			this.controls.pan = this.addControl(new L.Control.Pan());
		}
	},

	removePanControls: function () {
		this.removeControl(this.controls.pan);
	},

	addOverviewControls: function (zoomOffset) {
		if (L.Control.MiniMap && this.currentMap.baselayer) {
			var bmOptions = this.currentMap.baselayer.tileMap.properties.options;
			if (zoomOffset > bmOptions.maxZoom - bmOptions.minZoom) {
				zoomOffset = bmOptions.maxZoom - bmOptions.minZoom;
			}
			var minimapOpts = { minZoom: bmOptions.minZoom, maxZoom: bmOptions.maxZoom - zoomOffset };
			if (bmOptions.subdomains) {
				minimapOpts.subdomains = bmOptions.subdomains;
			}
			var minimapLayer = new L.TileLayer(mxn.util.sanitizeTileURL(this.currentMap.baselayer.tileMap.properties.url), minimapOpts);
			this.controls.overview = this.addControl(new L.Control.MiniMap(minimapLayer, { toggleDisplay: true, zoomLevelOffset: -zoomOffset }));
		}
	},

	removeOverviewControls: function () {
		this.removeControl(this.controls.overview);
	},

	setCenterAndZoom: function(point, zoom) {
		// not animated: mxn setters are immediate (an animation in progress would swallow the next call)
		this.maps[this.api].setView(point.toProprietary(this.api), zoom, { animate: false });
	},

	addMarker: function(marker, old) {
		var map = this.maps[this.api];
		var pin = marker.toProprietary(this.api);
		map.addLayer(pin);
		this.features.push(pin);
		return pin;
	},

	removeMarker: function(marker) {
		this.maps[this.api].removeLayer(marker.proprietary_marker);
	},

	declutterMarkers: function(opts) {
		throw new Error('Mapstraction.declutterMarkers is not currently supported by provider ' + this.api);
	},

	addPolyline: function(polyline, old) {
		var map = this.maps[this.api];
		var line = polyline.toProprietary(this.api);
		map.addLayer(line);
		this.features.push(line);
		return line;
	},

	removePolyline: function(polyline) {
		this.maps[this.api].removeLayer(polyline.proprietary_polyline);
	},

	getCenter: function() {
		var pt = this.maps[this.api].getCenter();
		return new mxn.LatLonPoint(pt.lat, pt.lng);
	},

	setCenter: function(point, options) {
		var map = this.maps[this.api];
		var pt = point.toProprietary(this.api);
		if (options && options.pan) {
			map.panTo(pt, { animate: true });
		}
		else {
			map.setView(pt, map.getZoom(), { animate: false });
		}
	},

	setZoom: function(zoom) {
		this.maps[this.api].setZoom(zoom, { animate: false });
	},

	getZoom: function() {
		return this.maps[this.api].getZoom();
	},

	getZoomLevelForBoundingBox: function(bbox) {
		var bounds = new L.LatLngBounds(
			bbox.getSouthWest().toProprietary(this.api),
			bbox.getNorthEast().toProprietary(this.api));
		return this.maps[this.api].getBoundsZoom(bounds);
	},

	setMapType: function(mapType) {
		var i;
		var name = null;
		var baselayer = null;

		if (this.currentMap.type === mapType) {
			return;
		}
		for (i = 0; i < this.defaultBaseMaps.length; i++) {
			if (this.defaultBaseMaps[i].mxnType === mapType) {
				name = this.defaultBaseMaps[i].providerType;
				break;
			}
		}
		if (name === null) {
			name = mapType;
		}

		var map = this.maps[this.api];
		var found = null;
		var others = [];
		for (i = 0; i < this.customBaseMaps.length; i++) {
			if (this.customBaseMaps[i].name === name) {
				found = this.customBaseMaps[i];
			}
			else if (map.hasLayer(this.customBaseMaps[i].tileMap.prop_tilemap)) {
				others.push(this.customBaseMaps[i].tileMap.prop_tilemap);
			}
		}
		if (!found) {
			throw new Error(this.api + ': unable to find definition for map type ' + mapType);
		}
		if (this.currentMap.native) {
			map.removeLayer(this.currentMap.native);
			this.currentMap.native = null;
		}
		map.addLayer(found.tileMap.prop_tilemap);
		found.tileMap.prop_tilemap.bringToBack();
		for (i = 0; i < others.length; i++) {
			map.removeLayer(others[i]);
		}
		this.currentMap.type = mapType;
		this.currentMap.baselayer = found;
		if (this.controls.overview) {
			var zoomOffset = -this.controls.overview.options.zoomLevelOffset;
			this.removeOverviewControls();
			this.addOverviewControls(zoomOffset);
		}
	},

	getMapType: function() {
		return this.currentMap.type;
	},

	getBounds: function () {
		var box = this.maps[this.api].getBounds();
		var sw = box.getSouthWest();
		var ne = box.getNorthEast();
		return new mxn.BoundingBox(sw.lat, sw.lng, ne.lat, ne.lng);
	},

	setBounds: function(bounds){
		var sw = bounds.getSouthWest().toProprietary(this.api);
		var ne = bounds.getNorthEast().toProprietary(this.api);
		this.maps[this.api].fitBounds(new L.LatLngBounds(sw, ne));
	},

	addImageOverlay: function(id, src, opacity, west, south, east, north) {
		var overlay = new L.ImageOverlay(src, [[south, west], [north, east]], { opacity: opacity / 100 });
		overlay.addTo(this.maps[this.api]);
		this.overlays[id] = overlay;
	},

	setImagePosition: function(id, oContext) {
		// Leaflet positions image overlays itself
	},

	addOverlay: function(url, autoCenterAndZoom) {
		throw new Error('Mapstraction.addOverlay is not supported by ' + this.api + ' -- use map.addData({type: "geojson", url: ...})');
	},

	addTileMap: function(tileMap) {
		return tileMap.toProprietary(this.api);
	},

	getPixelRatio: function() {
		return window.devicePixelRatio || 1;
	},

	mousePosition: function(element) {
		var map = this.maps[this.api];
		var locDisp = document.getElementById(element);
		if (locDisp !== null) {
			map.on('mousemove', function(e) {
				locDisp.innerHTML = e.latlng.lat.toFixed(4) + ' / ' + e.latlng.lng.toFixed(4);
			});
			locDisp.innerHTML = '0.0000 / 0.0000';
		}
	},

	openBubble: function(point, content) {
		var popup = new L.Popup().setLatLng(point.toProprietary(this.api)).setContent(content);
		popup.openOn(this.maps[this.api]);
	},

	closeBubble: function() {
		this.maps[this.api].closePopup();
	}
},

LatLonPoint: {

	toProprietary: function() {
		return new L.LatLng(this.lat, this.lon);
	},

	fromProprietary: function(point) {
		this.lat = point.lat;
		this.lon = point.lng;
		this.lng = this.lon;
	}
},

Marker: {

	toProprietary: function() {
		var self = this;
		var iconObj = null;

		if (self.htmlContent) {
			var options = { html: self.htmlContent, className: 'mxn-html-marker' };
			if (self.iconAnchor) {
				options.iconAnchor = new L.Point(self.iconAnchor[0], self.iconAnchor[1]);
			}
			if (self.iconSize) {
				options.iconSize = new L.Point(self.iconSize[0], self.iconSize[1]);
			}
			iconObj = new L.DivIcon(options);
		}
		else if (self.iconUrl) {
			var iconOpts = { iconUrl: self.iconUrl };
			iconOpts.iconSize = self.iconSize ? new L.Point(self.iconSize[0], self.iconSize[1]) : null;
			if (self.iconAnchor) { iconOpts.iconAnchor = new L.Point(self.iconAnchor[0], self.iconAnchor[1]); }
			else if (self.iconSize) { iconOpts.iconAnchor = new L.Point(self.iconSize[0] / 2, self.iconSize[1]); }
			if (self.iconShadowUrl) { iconOpts.shadowUrl = self.iconShadowUrl; }
			if (self.iconShadowSize) { iconOpts.shadowSize = new L.Point(self.iconShadowSize[0], self.iconShadowSize[1]); }
			iconOpts.popupAnchor = new L.Point(0, -(self.iconSize ? self.iconSize[1] : 30));
			iconObj = new L.Icon(iconOpts);
		}
		else {
			iconObj = new (mxn.leafletCompat.defaultIcon())();
		}

		var markerOpts = { icon: iconObj, draggable: !!self.draggable };
		if (self.labelText) { markerOpts.title = self.labelText; }
		if (typeof self.zIndex === 'number') { markerOpts.zIndexOffset = self.zIndex; }
		var marker = new L.Marker(this.location.toProprietary(this.api), markerOpts);
		marker.mxnMarker = self;
		if (self.infoBubble) {
			marker.bindPopup(self.infoBubble);
		}
		if (self.tooltipText && marker.bindTooltip) {
			marker.bindTooltip(self.tooltipText);
		}
		marker.on('click', function () {
			self.click.fire();
		});
		marker.on('dragend', function (e) {
			var ll = e.target.getLatLng();
			self.location = new mxn.LatLonPoint(ll.lat, ll.lng);
			self.dragend.fire({ location: self.location });
		});
		return marker;
	},

	openBubble: function() {
		var pin = this.proprietary_marker;
		if (this.infoBubble) {
			pin.mxnMarker = this;
			if (!pin.getPopup()) { pin.bindPopup(this.infoBubble); }
			else { pin.setPopupContent(this.infoBubble); }
			pin.openPopup();
		}
	},

	closeBubble: function() {
		this.proprietary_marker.closePopup();
	},

	hide: function() {
		this.mapstraction.maps[this.api].removeLayer(this.proprietary_marker);
	},

	show: function() {
		this.mapstraction.maps[this.api].addLayer(this.proprietary_marker);
	},

	isHidden: function() {
		return !this.mapstraction.maps[this.api].hasLayer(this.proprietary_marker);
	},

	update: function() {
		this.proprietary_marker.setLatLng(this.location.toProprietary(this.api));
	}
},

Polyline: {

	toProprietary: function() {
		var coords = [];
		for (var i = 0, length = this.points.length; i < length; i++) {
			coords.push(this.points[i].toProprietary(this.api));
		}

		var polyOptions = {
			color: this.color,
			opacity: this.opacity,
			weight: this.width,
			fillColor: this.fillColor || this.color,
			fillOpacity: typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2
		};
		if (this.dashArray) { polyOptions.dashArray = this.dashArray; }

		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) {
			this.closed = true;
		}
		this.proprietary_polyline = this.closed ? new L.Polygon(coords, polyOptions) : new L.Polyline(coords, polyOptions);
		return this.proprietary_polyline;
	},

	show: function() {
		this.map.addLayer(this.proprietary_polyline);
	},

	hide: function() {
		this.map.removeLayer(this.proprietary_polyline);
	},

	isHidden: function() {
		return !this.map.hasLayer(this.proprietary_polyline);
	}
},

TileMap: {
	addToMapTypeControl: function() {
		if (this.prop_tilemap === null) {
			throw new Error(this.api + ': A TileMap must be added to the map before calling addToMapTypeControl()');
		}
		var tileCache = null;
		var propCache = null;
		switch (this.properties.type) {
			case mxn.Mapstraction.TileType.BASE:
				tileCache = this.mxn.customBaseMaps;
				propCache = this.mxn.layers;
				break;
			case mxn.Mapstraction.TileType.OVERLAY:
				tileCache = this.mxn.overlayMaps;
				propCache = this.mxn.overlays;
				break;
			default:
				throw new Error('Invalid tile type supplied');
		}
		if (!tileCache[this.index].inControl) {
			tileCache[this.index].inControl = true;
			propCache[this.properties.options.label] = this.prop_tilemap;
			if (this.mxn.controls.map_type) {
				if (this.properties.type === mxn.Mapstraction.TileType.BASE) {
					this.mxn.controls.map_type.addBaseLayer(this.prop_tilemap, this.properties.options.label);
				}
				else {
					this.mxn.controls.map_type.addOverlay(this.prop_tilemap, this.properties.options.label);
				}
			}
		}
	},

	hide: function() {
		if (this.prop_tilemap === null) {
			throw new Error(this.api + ': A TileMap must be added to the map before calling hide()');
		}
		if (this.properties.type === mxn.Mapstraction.TileType.OVERLAY) {
			var tileCache = this.mxn.overlayMaps;
			if (tileCache[this.index].visible) {
				tileCache[this.index].visible = false;
				if (this.map.hasLayer(this.prop_tilemap)) {
					this.map.removeLayer(this.prop_tilemap);
				}
			}
		}
	},

	removeFromMapTypeControl: function() {
		if (this.prop_tilemap === null) {
			throw new Error(this.api + ': A TileMap must be added to the map before calling removeFromMapTypeControl()');
		}
		var tileCache = this.properties.type === mxn.Mapstraction.TileType.BASE ? this.mxn.customBaseMaps : this.mxn.overlayMaps;
		var propCache = this.properties.type === mxn.Mapstraction.TileType.BASE ? this.mxn.layers : this.mxn.overlays;
		if (tileCache[this.index].inControl) {
			tileCache[this.index].inControl = false;
			delete propCache[this.properties.options.label];
			if (this.mxn.controls.map_type) {
				this.mxn.controls.map_type.removeLayer(this.prop_tilemap);
			}
		}
	},

	show: function() {
		if (this.prop_tilemap === null) {
			throw new Error(this.api + ': A TileMap must be added to the map before calling show()');
		}
		if (this.properties.type === mxn.Mapstraction.TileType.OVERLAY) {
			var tileCache = this.mxn.overlayMaps;
			if (!tileCache[this.index].visible) {
				tileCache[this.index].visible = true;
				if (this.map.hasLayer(this.prop_tilemap)) {
					this.prop_tilemap.bringToFront();
				}
				else {
					this.map.addLayer(this.prop_tilemap);
				}
			}
		}
	},

	toProprietary: function() {
		var o = this.properties.options;
		var options = {
			minZoom: o.minZoom,
			maxZoom: o.maxZoom,
			attribution: o.attribution,
			opacity: o.opacity,
			zIndex: this.index,
			crossOrigin: true   // lets map.exportImage() read the tiles (tile servers send CORS headers)
		};
		if (o.subdomains !== null) {
			options.subdomains = o.subdomains;
		}
		return new L.TileLayer(mxn.util.sanitizeTileURL(this.properties.url), options);
	}
}
});
