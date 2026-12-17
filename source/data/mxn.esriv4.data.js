/*
 * mxn data layers on the ArcGIS Maps SDK (4.x / 5.x).
 *
 * ArcGIS feature services stay server-side (FeatureLayer): filter -> definitionExpression, select -> server query +
 * layer-view highlight, style -> renderer, label -> labelingInfo, classify -> unique-value / class-breaks renderer,
 * heatmap -> HeatmapRenderer, zoom range -> min/maxScale. This is the 2026 ArcGIS feature-layer logic (from an earlier AI map assistant), rewritten
 * around mxn.DataLayer so the same calls work on every provider.
 * Client-side data (GeoJSON, WFS, OSM, CSV) is drawn as graphics in its own GraphicsLayer.
 */
(function () {

var ESRI_SYMBOL = { circle: 'circle', square: 'square', diamond: 'diamond', triangle: 'triangle', cross: 'cross', x: 'x' };

function rgba(c, a) { var p = mxn.util.parseColor(c, a); return [p.r, p.g, p.b, p.a]; }

var PRIMITIVE = { cylinder: 'cylinder', column: 'cylinder', cone: 'cone', sphere: 'sphere', cube: 'cube', diamond: 'diamond', tetrahedron: 'tetrahedron' };

/** 3D symbols (SceneView): extruded polygons, 3D objects for points; z = { height, base, symbol, radius } */
function symbol3DFor(geomType, s, opacity, z) {
	var t = geomType.replace('Multi', '');
	var fill = rgba(s.selected ? s.color : s.fillColor, Math.max(0.8, s.fillOpacity) * opacity);
	if (t === 'Polygon') {
		return { type: 'polygon-3d', symbolLayers: [{ type: 'extrude', size: z.height, material: { color: fill }, edges: { type: 'solid', color: [0, 0, 0, 0.35 * opacity], size: 0.6 } }] };
	}
	if (t === 'Point') {
		var r = z.radius || 30;
		return { type: 'point-3d', symbolLayers: [{ type: 'object', resource: { primitive: PRIMITIVE[z.symbol || 'cylinder'] || 'cylinder' }, width: r * 2, depth: r * 2,
			height: z.height, material: { color: fill }, anchor: 'bottom' }] };
	}
	return null;
}

/**
 * 3D objects (SceneView): a glTF / GLB file as an object symbol, or a symbol from one of Esri's 3D web styles
 * (EsriRealisticTransportationStyle, EsriRecreationStyle, EsriRealisticTreesStyle ...), turned and sized after it loads.
 * m = layer.modelFor(feature) or the options of map.addModel.
 */
var webStyles = {};
function modelSymbol(m) {
	if (m.webStyle && m.name) { return { type: 'web-style', styleName: m.webStyle, name: m.name }; }
	// ArcGIS turns a glTF model's +Z (its front) to the south at heading 0: +180 keeps mxn's heading (front to the given bearing)
	var sl = { type: 'object', resource: { href: m.url }, heading: (m.heading || 0) + 180, tilt: m.pitch || 0, anchor: 'bottom' };
	if (m.size) { sl.height = m.size; }
	return { type: 'point-3d', symbolLayers: [sl] };
}
/** glTF objects with a scale (and no size): ArcGIS sizes objects in metres, so read the model's own height */
function fitGltf(g, m) {
	if (m.webStyle || m.size || !m.url || (m.scale || 1) === 1 || !mxn.gltfSize) { return; }
	mxn.gltfSize(m.url).then(function (d) {
		var c = g.symbol.clone(), l0 = c.symbolLayers.getItemAt(0);
		l0.height = d.y * m.scale; l0.width = d.x * m.scale; l0.depth = d.z * m.scale;
		g.symbol = g._mxnBase = c;
	})['catch'](function () { });
}
/** web-style symbols load from ArcGIS Online: fetch once per style + name, then set heading and size on a copy */
function fitWebStyle(g, m) {
	if (!(m.webStyle && m.name) || !g.symbol || !g.symbol.fetchSymbol) { return; }
	var key = m.webStyle + '|' + m.name;
	var p = webStyles[key] || (webStyles[key] = g.symbol.fetchSymbol());
	p.then(function (sym) {
		var c = sym.clone(), l0 = c.symbolLayers && c.symbolLayers.getItemAt(0);
		if (l0) {
			var k = (m.size && l0.height ? m.size / l0.height : 1) * (m.scale || 1);
			if (k !== 1) { ['width', 'depth', 'height'].forEach(function (d) { if (l0[d]) { l0[d] = l0[d] * k; } }); }
			l0.heading = m.heading || 0;
			l0.anchor = 'bottom';
		}
		g.symbol = g._mxnBase = c;
	})['catch'](function (e) { if (window.console) { console.warn('mxn: ArcGIS web style ' + key + ': ' + e.message); } });
}
mxn.esriModels = { symbol: modelSymbol, fit: function (g, m) { fitWebStyle(g, m); fitGltf(g, m); } };

function symbolFor(geomType, s, opacity, z) {
	if (z && z.height > 0) { var s3 = symbol3DFor(geomType, s, opacity, z); if (s3) { return s3; } }
	var t = geomType.replace('Multi', '');
	if (t === 'Point') {
		if (ESRI_SYMBOL[s.symbol || 'circle']) {
			return { type: 'simple-marker', style: ESRI_SYMBOL[s.symbol || 'circle'], color: rgba(s.selected ? s.color : s.fillColor, opacity),
				size: (s.size || 12) * 0.75, outline: { color: s.selected ? [0, 59, 70, 1] : [255, 255, 255, opacity], width: 1 } };
		}
		return { type: 'picture-marker', url: mxn.symbols.dataUrl(s.symbol, s.selected ? s.color : s.fillColor, (s.size || 12) * 2, '#fff', 3),
			width: (s.size || 12) + 'px', height: (s.size || 12) + 'px' };
	}
	var line = { color: rgba(s.color, s.opacity * opacity), width: s.width * 0.75, style: s.dash ? 'dash' : 'solid' };
	if (t === 'LineString') { return { type: 'simple-line', color: line.color, width: line.width, style: line.style }; }
	return { type: 'simple-fill', color: rgba(s.fillColor, s.fillOpacity * opacity), outline: line };
}

function esriGeometry(g, withZ) {
	if (withZ) {
		var zc = function (c) { return [c[0], c[1], c[2] || 0]; };
		switch (g.type) {
			case 'Point': return { type: 'point', longitude: g.coordinates[0], latitude: g.coordinates[1], z: g.coordinates[2] || 0, hasZ: true };
			case 'LineString': return { type: 'polyline', paths: [g.coordinates.map(zc)], hasZ: true, spatialReference: { wkid: 4326 } };
			case 'MultiLineString': return { type: 'polyline', paths: g.coordinates.map(function (p) { return p.map(zc); }), hasZ: true, spatialReference: { wkid: 4326 } };
		}
	}
	switch (g.type) {
		case 'Point': return { type: 'point', longitude: g.coordinates[0], latitude: g.coordinates[1] };
		case 'MultiPoint': return { type: 'multipoint', points: g.coordinates, spatialReference: { wkid: 4326 } };
		case 'LineString': return { type: 'polyline', paths: [g.coordinates], spatialReference: { wkid: 4326 } };
		case 'MultiLineString': return { type: 'polyline', paths: g.coordinates, spatialReference: { wkid: 4326 } };
		case 'Polygon': return { type: 'polygon', rings: g.coordinates, spatialReference: { wkid: 4326 } };
		case 'MultiPolygon': return { type: 'polygon', rings: g.coordinates.reduce(function (a, p) { return a.concat(p); }, []), spatialReference: { wkid: 4326 } };
	}
	return null;
}

function rendererFor(layer, geomType, is3D) {
	var s = mxn.util.merge({}, layer.style);
	s.fillColor = s.fillColor || s.color;
	// feature layers in a SceneView: extrusion by a field (style.height = 'FIELD') through a size visual variable
	var ext = is3D && s.height !== null && s.height !== undefined && s.height !== false && geomType !== 'LineString';
	var field = ext && typeof s.height === 'string' ? s.height.replace(/^\{|\}$/g, '') : null;
	var z = ext ? { height: field ? 10 : Number(s.height) * (s.heightScale || 1), symbol: s.symbol3D, radius: s.radius } : null;
	var sym = function (st) { return symbolFor(geomType, st, layer.opacity, z); };
	var r;
	if (layer.classes) {
		var c = layer.classes;
		if (c.method === 'unique') {
			r = { type: 'unique-value', field: c.field, defaultSymbol: sym(s),
				uniqueValueInfos: c.legend.map(function (e) { return { value: e.label, label: e.label, symbol: sym(mxn.util.merge(mxn.util.merge({}, s), { color: e.color, fillColor: e.color })) }; }) };
		}
		else {
			r = { type: 'class-breaks', field: c.field, classBreakInfos: c.legend.map(function (e) {
				var parts = e.label.split(' – ').map(function (x) { return Number(String(x).replace(/[^0-9.\-eE]/g, '')); });
				return { minValue: parts[0], maxValue: parts[1], label: e.label, symbol: sym(mxn.util.merge(mxn.util.merge({}, s), { color: e.color, fillColor: e.color })) };
			}) };
		}
	}
	else { r = { type: 'simple', symbol: sym(s) }; }
	if (field) {
		r.visualVariables = [{ type: 'size', valueExpression: '$feature["' + field.replace(/"/g, '') + '"] * ' + (s.heightScale || 1), valueUnit: 'meters' }];
		if (geomType === 'Point') { r.visualVariables[0].axis = 'height'; r.visualVariables.push({ type: 'size', axis: 'width-and-depth', useSymbolValue: true }); }
	}
	return r;
}

function labelingFor(layer) {
	if (!layer.label) { return null; }
	return [{ labelExpressionInfo: { expression: '$feature["' + String(layer.label.field).replace(/"/g, '') + '"]' },
		symbol: { type: 'text', color: layer.label.color || '#1f2937', haloColor: layer.label.halo || '#ffffff', haloSize: 1.5,
			font: { size: (layer.label.size || 12) * 0.75, weight: 'bold' } } }];
}

function esriGeomName(t) {
	return { point: 'Point', multipoint: 'Point', polyline: 'LineString', polygon: 'Polygon' }[t] || 'Polygon';
}

mxn.register('esriv4', {
Mapstraction: {

	// ---- client-side data: graphics
	dataDraw: function (layer) {
		var E = mxn.esri, ms = this;
		var h = layer.handle;
		if (!h) {
			h = new E.GraphicsLayer({ title: layer.name });
			h.mxnLayer = layer;
			this.esriMap.add(h);
			if (!this.esriDataClick) {
				this.esriDataClick = this.maps[this.api].on('click', function (evt) {
					var gls = (ms.dataLayers || []).filter(function (l) { return l.handle && l.handle.mxnLayer; }).map(function (l) { return l.handle; });
					ms.maps[ms.api].hitTest(evt, { include: gls }).then(function (res) {
						var hit = res.results && res.results[0] && res.results[0].graphic;
						if (hit && hit.mxnFeature && hit.layer && hit.layer.mxnLayer) {
							var p = evt.mapPoint;
							hit.layer.mxnLayer._clicked(hit.mxnFeature, new mxn.LatLonPoint(p.latitude, p.longitude));
						}
					});
				});
			}
		}
		h.removeAll();
		var graphics = [];
		var is3D = this.maps[this.api].type === '3d', absolute = layer.style.elevation === 'absolute';
		h.elevationInfo = is3D && absolute ? { mode: 'absolute-height' } : (is3D && layer.style.model ? { mode: 'relative-to-ground' } : null);
		layer.visibleFeatures().forEach(function (f) {
			var mdl = is3D ? layer.modelFor(f) : null;
			if (mdl && (mdl.url || (mdl.webStyle && mdl.name))) {
				var popupM = layer.popupFor(f);
				var gm = new E.Graphic({ geometry: { type: 'point', longitude: mdl.lon, latitude: mdl.lat, z: mdl.altitude, hasZ: true }, symbol: modelSymbol(mdl),
					attributes: mxn.util.merge({}, f.properties), popupTemplate: popupM ? { title: layer.name, content: popupM } : null });
				fitWebStyle(gm, mdl);
				fitGltf(gm, mdl);
				gm.mxnFeature = f;
				graphics.push(gm);
				return;
			}
			var geom = esriGeometry(f.geometry, is3D && absolute);
			if (!geom) { return; }
			var s = layer.styleFor(f);
			var popup = layer.popupFor(f);
			var z = is3D ? layer.heightFor(f) : null;
			var g = new E.Graphic({ geometry: geom, symbol: symbolFor(f.geometry.type, s, layer.opacity, z), attributes: mxn.util.merge({}, f.properties),
				popupTemplate: popup ? { title: layer.name, content: popup } : null });
			g.mxnFeature = f;
			graphics.push(g);
			var label = layer.labelFor(f);
			if (label) {
				var c = mxn.geo.center(f.geometry);
				var lz = z && z.height > 0 ? { z: z.base + z.height + 3, hasZ: true } : {};
				graphics.push(new E.Graphic({ geometry: mxn.util.merge({ type: 'point', longitude: c[0], latitude: c[1] }, lz),
					symbol: { type: 'text', text: label, color: layer.label.color || '#1f2937', haloColor: layer.label.halo || '#fff', haloSize: 1.5,
						yoffset: f.geometry.type === 'Point' ? 12 : 0, font: { size: (layer.label.size || 12) * 0.75, weight: 'bold' } } }));
			}
		});
		h.addMany(graphics);
		h.visible = layer.visible && layer.inZoomRange();
		return h;
	},

	dataVisible: function (layer, on) {
		if (layer.handle) { layer.handle.visible = on; }
		else if (layer.tileMap) { layer.tileMap.prop_tilemap.visible = on; }
	},

	dataOpacity: function (layer, op) {
		if (layer.handle) {
			if (layer.native) { layer.handle.opacity = op; }
			else { layer.redraw(); }
		}
	},

	dataRemove: function (layer) {
		if (layer.handle) { this.esriMap.remove(layer.handle); }
		if (layer.esriHighlight) { layer.esriHighlight.remove(); }
		layer.handle = null;
	},

	// ---- server-side layers: ArcGIS services, WMS, WFS, KML, CSV
	dataNative: function (layer) {
		var E = mxn.esri, o = layer.options;
		var h;
		switch (layer.type) {
			case 'featureservice':
				h = new E.FeatureLayer({ url: o.url, outFields: ['*'], title: layer.name, opacity: layer.opacity, definitionExpression: o.where || null,
					popupEnabled: layer.popup !== false });
				break;
			case 'mapservice':
				h = /\/\d+\/?$/.test(o.url) ? new E.FeatureLayer({ url: o.url, title: layer.name }) : null;
				if (!h) {
					return (window.$arcgis ? window.$arcgis.import(['esri/layers/MapImageLayer']) : new Promise(function (r) { window.require(['esri/layers/MapImageLayer'], function (M) { r([M]); }); }))
						.then((function (ms) { return function (mods) {
							var M = mods[0]['default'] || mods[0];
							layer.handle = new M({ url: o.url, title: layer.name, opacity: layer.opacity });
							ms.esriMap.add(layer.handle);
							return layer.handle;
						}; })(this));
				}
				break;
			case 'wms':
				// only set what was given: an explicit undefined (e.g. imageFormat) overrides the value ArcGIS reads from the capabilities
				var wo = { url: o.url, opacity: layer.opacity, title: layer.name };
				if (o.layers || o.layer) { wo.sublayers = String(o.layers || o.layer).split(',').map(function (n) { return { name: n }; }); }
				if (o.format) { wo.imageFormat = o.format; }
				if (o.transparent === false) { wo.imageTransparency = false; }
				if (o.params) { wo.customLayerParameters = o.params; }
				h = new E.WMSLayer(wo);
				break;
			case 'kml': h = new E.KMLLayer({ url: o.url, title: layer.name }); break;
			default: return undefined;
		}
		h.mxnLayer = layer;
		layer.handle = h;
		this.esriMap.add(h);
		var ms = this;
		return h.load().then(function () {
			if (h.fields) {
				layer.nativeFields = h.fields.map(function (f) {
					return { name: f.name, type: /integer|double|single|small|oid/i.test(f.type) ? 'number' : (/date/i.test(f.type) ? 'date' : 'string'), alias: f.alias };
				});
			}
			layer.esriGeometry = h.geometryType ? esriGeomName(h.geometryType) : null;
			layer.esriOid = h.objectIdField;
			if (layer.type === 'featureservice') { ms.providerHook('dataNativeUpdate', [layer]); }
			return h;
		});
	},

	/** apply mxn layer state (style, classes, label, filter, selection highlight) to a FeatureLayer */
	dataNativeUpdate: function (layer) {
		var h = layer.handle, view = this.maps[this.api];
		if (!h || layer.type !== 'featureservice' || !h.loaded) { return; }
		var gt = layer.esriGeometry || 'Point';
		h.renderer = rendererFor(layer, gt, view.type === '3d');
		var li = labelingFor(layer);
		h.labelingInfo = li;
		h.labelsVisible = !!li;
		h.definitionExpression = layer.filterWhere || (layer.options.where || null);
		h.opacity = layer.opacity;
		var ids = Object.keys(layer.selection).map(Number).filter(function (n) { return !isNaN(n); });
		view.whenLayerView(h).then(function (lv) {
			if (layer.esriHighlight) { layer.esriHighlight.remove(); layer.esriHighlight = null; }
			if (ids.length) { layer.esriHighlight = lv.highlight(ids); }
		})['catch'](function () { /* the layer was removed before its view existed ("cancelled:layerview-create") */ });
	},

	/** server-side query; returns GeoJSON-like features with __mxnId = objectid */
	dataNativeQuery: function (layer, whereClause, opts) {
		var h = layer.handle;
		if (!h || !h.queryFeatures) { return Promise.resolve([]); }
		if (whereClause) { mxn.where.validate(whereClause); }
		var q = h.createQuery();
		q.where = [whereClause || '1=1', layer.filterWhere].filter(Boolean).map(function (w) { return '(' + w + ')'; }).join(' AND ');
		q.outFields = ['*'];
		q.returnGeometry = true;
		q.outSpatialReference = { wkid: 4326 };
		if (opts && opts.limit) { q.num = opts.limit; }
		return h.queryFeatures(q).then(function (res) {
			return res.features.map(function (g) {
				var geo = g.geometry, gj = null;
				if (geo) {
					if (geo.type === 'point') { gj = { type: 'Point', coordinates: [geo.longitude !== undefined ? geo.longitude : geo.x, geo.latitude !== undefined ? geo.latitude : geo.y] }; }
					else if (geo.type === 'polyline') { gj = { type: 'MultiLineString', coordinates: geo.paths }; }
					else if (geo.type === 'polygon') { gj = { type: 'Polygon', coordinates: geo.rings }; }
				}
				return { type: 'Feature', geometry: gj, properties: g.attributes, __mxnId: String(g.attributes[layer.esriOid || h.objectIdField]) };
			});
		});
	},

	/** edits on a server-drawn FeatureLayer go to the server at once (FeatureLayer.applyEdits) */
	dataNativeEdit: function (layer, edits) {
		var E = mxn.esri, h = layer.handle;
		if (!h || !h.applyEdits) { return Promise.reject(mxn.ProviderError('This ArcGIS layer cannot be edited', 'unsupported')); }
		var oid = h.objectIdField;
		var graphic = function (f, withId) {
			var a = {};
			Object.keys(f.properties || {}).forEach(function (k) { if (k.indexOf('__mxn') !== 0 && (withId || k !== oid)) { a[k] = f.properties[k]; } });
			if (withId) { a[oid] = Number(f.__mxnId); }
			var g = mxn.data.esriJSONGeometry(f.geometry);
			g.type = f.geometry.type === 'Point' ? 'point' : (/Polygon/.test(f.geometry.type) ? 'polygon' : (/Line/.test(f.geometry.type) ? 'polyline' : 'multipoint'));
			return new E.Graphic({ geometry: g, attributes: a });
		};
		return h.applyEdits({
			addFeatures: (edits.adds || []).map(function (f) { return graphic(f, false); }),
			updateFeatures: (edits.updates || []).map(function (f) { return graphic(f, true); }),
			deleteFeatures: (edits.deletes || []).map(function (f) { return { objectId: Number(f.__mxnId) }; })
		}).then(function (r) {
			var bad = [].concat(r.addFeatureResults || [], r.updateFeatureResults || [], r.deleteFeatureResults || []).filter(function (x) { return x.error; });
			if (bad.length) { throw new Error('ArcGIS: ' + bad[0].error.message); }
			(edits.adds || []).forEach(function (f, i) { var x = r.addFeatureResults[i]; if (x) { f.__mxnId = String(x.objectId); f.properties[oid] = x.objectId; } });
			return { adds: edits.adds || [], response: r };
		});
	},

	/** the ArcGIS Editor widget for a server-drawn feature layer (create, move, reshape, attributes, delete) */
	dataEditWidget: function (layer, on) {
		var view = this.maps[this.api];
		if (!on) {
			if (layer._esriEditor) { view.ui.remove(layer._esriEditor); layer._esriEditor.destroy(); layer._esriEditor = null; }
			return true;
		}
		if (!layer.native || !layer.handle || !layer.handle.applyEdits) { return false; }
		var load = window.$arcgis && window.$arcgis.import ? window.$arcgis.import(['esri/widgets/Editor']) :
			new Promise(function (resolve) { window.require(['esri/widgets/Editor'], function (Ed) { resolve([Ed]); }); });
		return load.then(function (mods) {
			var Editor = mods[0]['default'] || mods[0];
			layer._esriEditor = new Editor({ view: view, layerInfos: [{ layer: layer.handle }] });
			view.ui.add(layer._esriEditor, 'top-right');
			return true;
		});
	},

	dataNativeZoomTo: function (layer) {
		var h = layer.handle, view = this.maps[this.api];
		if (h && h.queryExtent) {
			var q = h.createQuery();
			q.where = layer.filterWhere || '1=1';
			return h.queryExtent(q).then(function (r) { if (r.extent) { view.goTo(r.extent); } });
		}
		if (h && h.fullExtent) { return view.goTo(h.fullExtent); }
	},

	dataHeatmap: function (layer, pts, opts) {
		var E = mxn.esri, view = this.maps[this.api], me = this;
		var cols = mxn.ramps.sequential(opts.from, opts.to, opts.stops);
		var stops = [{ ratio: 0, color: 'rgba(0,0,0,0)' }].concat(cols.map(function (c, i) { return { ratio: (i + 1) / cols.length, color: c }; }));
		var renderer = { type: 'heatmap', colorStops: stops, radius: opts.radius * 0.75, maxDensity: opts.max || 0.04, minDensity: opts.min || 0 };
		if (layer.native && layer.handle && layer.handle.renderer) {
			var old = layer.handle.renderer;
			layer.handle.renderer = renderer;
			layer.visible = true;
			return { remove: function () { layer.handle.renderer = old; }, native: layer.handle };
		}
		var blob = new Blob([JSON.stringify({ type: 'FeatureCollection', features: pts.map(function (f) { return { type: 'Feature', geometry: f.geometry, properties: {} }; }) })], { type: 'application/json' });
		var url = URL.createObjectURL(blob);
		var h = new E.GeoJSONLayer({ url: url, renderer: renderer, title: layer.name + ' heat map' });
		this.esriMap.add(h);
		return { remove: function () { me.esriMap.remove(h); URL.revokeObjectURL(url); }, native: h };
	}
}
});

})();
