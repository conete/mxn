/*
 * mxn OpenLayers implementation -- OpenLayers 6 to 10 (full build, global `ol`).
 * OpenLayers 3/4 keep using mxn.openlayersv3.core.js, OpenLayers 2 mxn.openlayersv2.core.js.
 *
 * Markers are vector features in one marker layer (so they can be hit-tested, styled and exported),
 * info bubbles are a single ol.Overlay, basemaps are mxn TileMaps (ol.layer.Tile with an XYZ source).
 */
(function () {

var PIN = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
	'<svg xmlns="http://www.w3.org/2000/svg" width="25" height="41" viewBox="0 0 25 41">' +
	'<path d="M12.5 0C5.6 0 0 5.6 0 12.5 0 21.9 12.5 41 12.5 41S25 21.9 25 12.5C25 5.6 19.4 0 12.5 0z" fill="#2A81CB" stroke="#1d5f99"/>' +
	'<circle cx="12.5" cy="12.5" r="5" fill="#fff"/></svg>');

function setInteraction(map, Type, on) {
	map.getInteractions().forEach(function (i) {
		if (i instanceof Type) { i.setActive(on); }
	});
}

function injectCss() {
	if (document.getElementById('mxn-ol-css')) { return; }
	var st = document.createElement('style');
	st.id = 'mxn-ol-css';
	st.textContent = '.mxn-ol-popup{position:absolute;background:#fff;border-radius:8px;box-shadow:0 2px 12px rgba(0,0,0,.3);padding:10px 26px 10px 12px;' +
		'min-width:120px;max-width:320px;bottom:14px;left:-50px;font:13px/1.4 system-ui,sans-serif;color:#222}' +
		'.mxn-ol-popup:after{content:"";position:absolute;bottom:-9px;left:42px;border:9px solid transparent;border-bottom:0;border-top-color:#fff}' +
		'.mxn-ol-popup-close{position:absolute;top:4px;right:6px;border:0;background:none;font-size:16px;cursor:pointer;color:#666}';
	document.head.appendChild(st);
}

function xyzUrl(url, subdomains) {
	url = mxn.util.sanitizeTileURL(url);
	if (url.indexOf('{s}') !== -1) {
		var list = typeof subdomains === 'string' ? subdomains : (subdomains || ['a', 'b', 'c']).join('');
		if (/^[a-z]+$/.test(list) && list.length > 1) {
			return { url: url.replace('{s}', '{' + list.charAt(0) + '-' + list.charAt(list.length - 1) + '}') };
		}
		return { urls: mxn.Basemaps.expandSubdomains(url, subdomains || 'abc') };
	}
	return { url: url };
}

mxn.register('openlayersv10', {

Mapstraction: {

	init: function (element, api, properties) {
		if (typeof ol === 'undefined' || !ol.Map) {
			throw new Error(api + ' map script not imported');
		}
		injectCss();
		var me = this;
		this.layers = {};
		this.currentMap = { type: mxn.Mapstraction.ROAD };
		var defaultName = this.providerHook('defaultBasemapName', [], 'osm');
		this.defaultBaseMaps = [
			{ mxnType: mxn.Mapstraction.ROAD, providerType: mxn.Basemaps.raster[defaultName] || mxn.Basemaps.raster.osm, nativeType: false },
			{ mxnType: mxn.Mapstraction.SATELLITE, providerType: 'mxn.BaseMapProviders.Esri.WorldImagery', nativeType: false },
			{ mxnType: mxn.Mapstraction.HYBRID, providerType: 'mxn.BaseMapProviders.Esri.WorldTopoMap', nativeType: false },
			{ mxnType: mxn.Mapstraction.PHYSICAL, providerType: 'mxn.BaseMapProviders.Esri.WorldPhysical', nativeType: false }
		];

		var view = this.providerHook('defaultView', [], { lat: 20, lon: 0, zoom: 2 });
		var center = [view.lon, view.lat], zoom = view.zoom;
		if (properties) {
			if (properties.center) { center = [properties.center.lon, properties.center.lat]; }
			if (typeof properties.zoom === 'number') { zoom = properties.zoom; }
			if (properties.map_type) { this.currentMap.type = properties.map_type; }
		}

		this.markerSource = new ol.source.Vector();
		this.markerLayer = new ol.layer.Vector({ source: this.markerSource, zIndex: 1000 });
		this.lineSource = new ol.source.Vector();
		this.lineLayer = new ol.layer.Vector({ source: this.lineSource, zIndex: 900 });

		var popupEl = document.createElement('div');
		popupEl.className = 'mxn-ol-popup';
		popupEl.innerHTML = '<button class="mxn-ol-popup-close" aria-label="Close">&times;</button><div class="mxn-ol-popup-content"></div>';
		this.popup = new ol.Overlay({ element: popupEl, autoPan: { animation: { duration: 250 } }, positioning: 'bottom-center', stopEvent: true });
		popupEl.firstChild.onclick = function () { me.closeBubble(); };

		var map = this.maps[api] = new ol.Map({
			target: element,
			layers: [this.lineLayer, this.markerLayer],
			overlays: [this.popup],
			controls: [new ol.control.Attribution({ collapsible: true })],
			view: new ol.View({ center: ol.proj.fromLonLat(center), zoom: zoom, maxZoom: 22, constrainResolution: true })
		});

		this.initBaseMaps();
		var current = this.getDefaultBaseMap(this.currentMap.type);
		this.currentMap.baselayer = this.getCustomBaseMap(current.providerType);
		if (this.currentMap.baselayer) {
			this.currentMap.baselayer.tileMap.prop_tilemap.setVisible(true);
		}

		if (properties && properties.controls) {
			this.addControls(properties.controls);
		}

		var lastZoom = map.getView().getZoom();
		map.on('moveend', function () {
			var z = map.getView().getZoom();
			if (z !== lastZoom) {
				lastZoom = z;
				me.changeZoom.fire();
			}
			me.endPan.fire();
		});
		map.on('singleclick', function (evt) {
			var hit = map.forEachFeatureAtPixel(evt.pixel, function (f) { return f; }, { layerFilter: function (l) { return l === me.markerLayer || l === me.lineLayer; } });
			if (hit && hit.mxnMarker) {
				var mk = hit.mxnMarker;
				if (mk.infoBubble) { mk.openBubble(); }
				mk.click.fire();
				return;
			}
			if (hit && hit.mxnPolyline && hit.mxnPolyline.click) {
				hit.mxnPolyline.click.fire();
			}
			var ll = ol.proj.toLonLat(evt.coordinate);
			me.click.fire({ location: new mxn.LatLonPoint(ll[1], ll[0]) });
		});

		this.loaded[api] = true;
		setTimeout(function () { me.load.fire(); }, 0);
	},

	getVersion: function () {
		return ol.VERSION || (ol.util && ol.util.VERSION) || 'unknown';
	},

	enableScrollWheelZoom: function () { setInteraction(this.maps[this.api], ol.interaction.MouseWheelZoom, true); },
	disableScrollWheelZoom: function () { setInteraction(this.maps[this.api], ol.interaction.MouseWheelZoom, false); },
	enableDragging: function () { setInteraction(this.maps[this.api], ol.interaction.DragPan, true); },
	disableDragging: function () { setInteraction(this.maps[this.api], ol.interaction.DragPan, false); },
	enableDoubleClickZoom: function () { setInteraction(this.maps[this.api], ol.interaction.DoubleClickZoom, true); },
	disableDoubleClickZoom: function () { setInteraction(this.maps[this.api], ol.interaction.DoubleClickZoom, false); },

	resizeTo: function (width, height) {
		this.currentElement.style.width = width;
		this.currentElement.style.height = height;
		this.maps[this.api].updateSize();
	},

	addControl: function (control) {
		if (control) { this.maps[this.api].addControl(control); }
		return control;
	},

	removeControl: function (control) {
		if (control) { this.maps[this.api].removeControl(control); }
	},

	addSmallControls: function () {
		this.removeControl(this.controls.zoom);
		this.controls.zoom = this.addControl(new ol.control.Zoom());
	},
	removeSmallControls: function () { this.removeControl(this.controls.zoom); this.controls.zoom = null; },

	addLargeControls: function () {
		this.removeControl(this.controls.zoom);
		this.controls.zoom = this.addControl(new ol.control.ZoomSlider());
		this.controls.zoomButtons = this.addControl(new ol.control.Zoom());
	},
	removeLargeControls: function () {
		this.removeControl(this.controls.zoom);
		this.removeControl(this.controls.zoomButtons);
		this.controls.zoom = this.controls.zoomButtons = null;
	},

	addMapTypeControls: function () {
		// OpenLayers has no built-in layer switcher; mxn renders a small select box
		var me = this;
		this.removeMapTypeControls();
		var el = document.createElement('div');
		el.className = 'ol-unselectable ol-control';
		el.style.cssText = 'top:.5em;right:.5em;padding:2px';
		var sel = document.createElement('select');
		sel.setAttribute('aria-label', 'Base map');
		this.customBaseMaps.forEach(function (b) {
			var o = document.createElement('option');
			o.value = b.name; o.textContent = b.label;
			if (me.currentMap.baselayer === b) { o.selected = true; }
			sel.appendChild(o);
		});
		sel.onchange = function () { me.setMapType(sel.value); };
		el.appendChild(sel);
		this.controls.map_type = this.addControl(new ol.control.Control({ element: el }));
	},
	removeMapTypeControls: function () { this.removeControl(this.controls.map_type); this.controls.map_type = null; },

	addScaleControls: function () {
		this.removeControl(this.controls.scale);
		this.controls.scale = this.addControl(new ol.control.ScaleLine());
	},
	removeScaleControls: function () { this.removeControl(this.controls.scale); this.controls.scale = null; },

	addPanControls: function () { /* OpenLayers 6+ has no pan control */ },
	removePanControls: function () { },

	addOverviewControls: function (zoomOffset) {
		this.removeOverviewControls();
		var base = this.currentMap.baselayer;
		var src = base ? new ol.source.XYZ(xyzUrl(base.tileMap.properties.url, base.tileMap.properties.options.subdomains)) : new ol.source.OSM();
		this.controls.overview = this.addControl(new ol.control.OverviewMap({ layers: [new ol.layer.Tile({ source: src })], collapsed: false }));
	},
	removeOverviewControls: function () { this.removeControl(this.controls.overview); this.controls.overview = null; },

	setCenterAndZoom: function (point, zoom) {
		var view = this.maps[this.api].getView();
		view.setCenter(point.toProprietary(this.api));
		view.setZoom(zoom);
	},

	addMarker: function (marker, old) {
		var f = marker.toProprietary(this.api);
		this.markerSource.addFeature(f);
		return f;
	},

	removeMarker: function (marker) {
		if (marker.proprietary_marker && this.markerSource.hasFeature(marker.proprietary_marker)) {
			this.markerSource.removeFeature(marker.proprietary_marker);
		}
	},

	declutterMarkers: function (opts) {
		this.markerLayer.setDeclutter && this.markerLayer.setDeclutter(true);
	},

	addPolyline: function (polyline, old) {
		var f = polyline.toProprietary(this.api);
		this.lineSource.addFeature(f);
		polyline.mxnSource = this.lineSource;
		return f;
	},

	removePolyline: function (polyline) {
		if (polyline.proprietary_polyline && this.lineSource.hasFeature(polyline.proprietary_polyline)) {
			this.lineSource.removeFeature(polyline.proprietary_polyline);
		}
	},

	getCenter: function () {
		var ll = ol.proj.toLonLat(this.maps[this.api].getView().getCenter());
		return new mxn.LatLonPoint(ll[1], ll[0]);
	},

	setCenter: function (point, options) {
		var view = this.maps[this.api].getView();
		if (options && options.pan) {
			view.animate({ center: point.toProprietary(this.api), duration: 400 });
		}
		else {
			view.setCenter(point.toProprietary(this.api));
		}
	},

	setZoom: function (zoom) {
		this.maps[this.api].getView().setZoom(zoom);
	},

	getZoom: function () {
		return Math.round(this.maps[this.api].getView().getZoom() * 100) / 100;
	},

	getZoomLevelForBoundingBox: function (bbox) {
		var map = this.maps[this.api];
		var ext = ol.proj.transformExtent([bbox.sw.lon, bbox.sw.lat, bbox.ne.lon, bbox.ne.lat], 'EPSG:4326', 'EPSG:3857');
		var res = map.getView().getResolutionForExtent(ext, map.getSize());
		return Math.floor(map.getView().getZoomForResolution(res));
	},

	setMapType: function (mapType) {
		var name = null, i;
		for (i = 0; i < this.defaultBaseMaps.length; i++) {
			if (this.defaultBaseMaps[i].mxnType === mapType) { name = this.defaultBaseMaps[i].providerType; break; }
		}
		if (name === null) { name = mapType; }
		var found = null;
		for (i = 0; i < this.customBaseMaps.length; i++) {
			if (this.customBaseMaps[i].name === name) { found = this.customBaseMaps[i]; }
		}
		if (!found) {
			throw new Error(this.api + ': unable to find definition for map type ' + mapType);
		}
		for (i = 0; i < this.customBaseMaps.length; i++) {
			this.customBaseMaps[i].tileMap.prop_tilemap.setVisible(this.customBaseMaps[i] === found);
		}
		this.currentMap.type = mapType;
		this.currentMap.baselayer = found;
	},

	getMapType: function () {
		return this.currentMap.type;
	},

	getBounds: function () {
		var map = this.maps[this.api];
		var ext = ol.proj.transformExtent(map.getView().calculateExtent(map.getSize()), 'EPSG:3857', 'EPSG:4326');
		return new mxn.BoundingBox(ext[1], ext[0], ext[3], ext[2]);
	},

	setBounds: function (bounds) {
		var map = this.maps[this.api];
		var ext = ol.proj.transformExtent([bounds.sw.lon, bounds.sw.lat, bounds.ne.lon, bounds.ne.lat], 'EPSG:4326', 'EPSG:3857');
		map.getView().fit(ext, { size: map.getSize() });
	},

	addImageOverlay: function (id, src, opacity, west, south, east, north) {
		var layer = new ol.layer.Image({
			opacity: opacity / 100,
			source: new ol.source.ImageStatic({
				url: src,
				imageExtent: ol.proj.transformExtent([west, south, east, north], 'EPSG:4326', 'EPSG:3857')
			})
		});
		this.maps[this.api].addLayer(layer);
		this.layers[id] = layer;
	},

	setImagePosition: function (id, oContext) { },

	addOverlay: function (url, autoCenterAndZoom) {
		var map = this.maps[this.api];
		var fmt = /\.kml(\?|$)/i.test(url) ? new ol.format.KML() : (/\.gpx(\?|$)/i.test(url) ? new ol.format.GPX() : new ol.format.GeoJSON());
		var src = new ol.source.Vector({ url: url, format: fmt });
		var layer = new ol.layer.Vector({ source: src });
		map.addLayer(layer);
		this.layers[url] = layer;
		if (autoCenterAndZoom) {
			src.once('featuresloadend', function () { map.getView().fit(src.getExtent(), { padding: [30, 30, 30, 30] }); });
		}
	},

	removeOverlay: function (url) {
		if (this.layers[url]) {
			this.maps[this.api].removeLayer(this.layers[url]);
			delete this.layers[url];
		}
	},

	addTileMap: function (tileMap) {
		var layer = tileMap.toProprietary(this.api);
		this.maps[this.api].getLayers().insertAt(tileMap.properties.type === mxn.Mapstraction.TileType.BASE ? 0 : this.maps[this.api].getLayers().getLength() - 2, layer);
		return layer;
	},

	getPixelRatio: function () {
		return window.devicePixelRatio || 1;
	},

	mousePosition: function (element) {
		var locDisp = document.getElementById(element);
		if (locDisp !== null) {
			this.maps[this.api].on('pointermove', function (evt) {
				var ll = ol.proj.toLonLat(evt.coordinate);
				locDisp.innerHTML = ll[1].toFixed(4) + ' / ' + ll[0].toFixed(4);
			});
			locDisp.innerHTML = '0.0000 / 0.0000';
		}
	},

	openBubble: function (point, content) {
		this.popup.getElement().lastChild.innerHTML = content;
		this.popup.setPosition(point.toProprietary(this.api));
	},

	closeBubble: function () {
		this.popup.setPosition(undefined);
	}
},

LatLonPoint: {
	toProprietary: function () {
		return ol.proj.fromLonLat([this.lon, this.lat]);
	},
	fromProprietary: function (coord) {
		var ll = ol.proj.toLonLat(coord);
		this.lat = ll[1];
		this.lon = ll[0];
		this.lng = this.lon;
	}
},

Marker: {
	toProprietary: function () {
		var f = new ol.Feature({ geometry: new ol.geom.Point(this.location.toProprietary(this.api)) });
		f.mxnMarker = this;
		var size = this.iconSize || (this.iconUrl ? null : [25, 41]);
		var anchor = this.iconAnchor && size ? [this.iconAnchor[0] / size[0], this.iconAnchor[1] / size[1]] : [0.5, 1];
		var styleOpts = {
			image: new ol.style.Icon({
				src: this.iconUrl || PIN,
				anchor: anchor,
				width: size ? size[0] : undefined,
				height: size ? size[1] : undefined
			})
		};
		if (this.labelText) {
			styleOpts.text = new ol.style.Text({ text: String(this.labelText), offsetY: 12, font: '12px system-ui,sans-serif',
				fill: new ol.style.Fill({ color: '#222' }), stroke: new ol.style.Stroke({ color: '#fff', width: 3 }) });
		}
		if (typeof this.zIndex === 'number') { styleOpts.zIndex = this.zIndex; }
		f.setStyle(new ol.style.Style(styleOpts));
		return f;
	},

	openBubble: function () {
		if (this.infoBubble) {
			var ms = this.mapstraction;
			ms.popup.getElement().lastChild.innerHTML = this.infoBubble;
			ms.popup.setPosition(this.location.toProprietary(this.api));
			this.openInfoBubble.fire({ 'bubbleContainer': ms.popup.getElement() });
		}
	},

	closeBubble: function () {
		this.mapstraction.popup.setPosition(undefined);
		this.closeInfoBubble.fire({ 'bubbleContainer': this.mapstraction.popup.getElement() });
	},

	hide: function () {
		this.proprietary_marker.setStyle(new ol.style.Style({}));
		this.hidden = true;
	},

	show: function () {
		this.proprietary_marker.setStyle(this.toProprietary(this.api).getStyle());
		this.hidden = false;
	},

	isHidden: function () {
		return !!this.hidden;
	},

	update: function () {
		this.proprietary_marker.getGeometry().setCoordinates(this.location.toProprietary(this.api));
	}
},

Polyline: {
	toProprietary: function () {
		var coords = this.points.map(function (p) { return ol.proj.fromLonLat([p.lon, p.lat]); });
		if (!this.closed && this.points.length > 2 && this.points[0].equals(this.points[this.points.length - 1])) {
			this.closed = true;
		}
		var geom;
		if (this.closed) {
			if (!this.points[0].equals(this.points[this.points.length - 1])) { coords.push(coords[0]); }
			geom = new ol.geom.Polygon([coords]);
		}
		else {
			geom = new ol.geom.LineString(coords);
		}
		var stroke = mxn.util.parseColor(this.color || '#3388ff', typeof this.opacity === 'number' ? this.opacity : 1);
		var fill = mxn.util.parseColor(this.fillColor || this.color || '#3388ff', typeof this.fillOpacity === 'number' ? this.fillOpacity : 0.2);
		var f = new ol.Feature({ geometry: geom });
		f.mxnPolyline = this;
		f.setStyle(new ol.style.Style({
			stroke: new ol.style.Stroke({ color: stroke.rgba, width: this.width || 3, lineDash: this.dashArray ? String(this.dashArray).split(/[ ,]+/).map(Number) : undefined }),
			fill: this.closed ? new ol.style.Fill({ color: fill.rgba }) : undefined
		}));
		this.proprietary_polyline = f;
		return f;
	},

	show: function () {
		var src = this.mapstraction ? this.mapstraction.lineSource : this.mxnSource;
		if (src && !src.hasFeature(this.proprietary_polyline)) { src.addFeature(this.proprietary_polyline); }
	},

	hide: function () {
		var src = this.mapstraction ? this.mapstraction.lineSource : this.mxnSource;
		if (src && src.hasFeature(this.proprietary_polyline)) { src.removeFeature(this.proprietary_polyline); }
	},

	isHidden: function () {
		var src = this.mapstraction ? this.mapstraction.lineSource : this.mxnSource;
		return !(src && src.hasFeature(this.proprietary_polyline));
	}
},

TileMap: {
	addToMapTypeControl: function () {
		var tileCache = this.properties.type === mxn.Mapstraction.TileType.BASE ? this.mxn.customBaseMaps : this.mxn.overlayMaps;
		tileCache[this.index].inControl = true;
	},

	hide: function () {
		this.prop_tilemap.setVisible(false);
		var tileCache = this.properties.type === mxn.Mapstraction.TileType.BASE ? this.mxn.customBaseMaps : this.mxn.overlayMaps;
		tileCache[this.index].visible = false;
		this.tileMapHidden.fire({ 'tileMap': this });
	},

	removeFromMapTypeControl: function () {
		var tileCache = this.properties.type === mxn.Mapstraction.TileType.BASE ? this.mxn.customBaseMaps : this.mxn.overlayMaps;
		tileCache[this.index].inControl = false;
	},

	show: function () {
		this.prop_tilemap.setVisible(true);
		var tileCache = this.properties.type === mxn.Mapstraction.TileType.BASE ? this.mxn.customBaseMaps : this.mxn.overlayMaps;
		tileCache[this.index].visible = true;
		this.tileMapShown.fire({ 'tileMap': this });
	},

	toProprietary: function () {
		var o = this.properties.options;
		var srcOpts = xyzUrl(this.properties.url, o.subdomains);
		srcOpts.attributions = o.attribution || undefined;
		srcOpts.maxZoom = o.maxZoom;
		srcOpts.minZoom = o.minZoom;
		srcOpts.crossOrigin = 'anonymous';
		return new ol.layer.Tile({
			source: new ol.source.XYZ(srcOpts),
			opacity: o.opacity,
			visible: this.properties.type !== mxn.Mapstraction.TileType.BASE,
			zIndex: this.properties.type === mxn.Mapstraction.TileType.BASE ? 0 : 100 + this.index
		});
	}
}
});

})();
