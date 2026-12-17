/*
 * mxn.basemap.js -- tile basemap catalogue for the raster-based implementations (Leaflet, OpenLayers, Cesium ...)
 * and the canonical basemap names used by map.setBasemap(name) on every provider.
 *
 * Shape of each entry (unchanged from 2016): { url, options: { label, attribution, maxZoom, subdomains, keyName }, variants }
 * {key} in a url is filled from mxn.keys.get(options.keyName). Usage rules of each tile service are in docs/LICENSING.md:
 * OpenStreetMap's own tile servers may not be bulk-downloaded or used for heavy traffic; CARTO, Stadia, OneMap and OS need
 * attribution and (for production) an account; Esri tiles need "Powered by Esri" attribution.
 *
 * Dead services from the 2016 list were removed: MapQuest Open (2016), toolserver.org, Acetate/GeoIQ, CloudMade,
 * OpenWeatherMap without key, tile.stamen.com (moved to Stadia Maps in 2023), maps-{s}.onemap.sg/v2.
 */
(function () {

var OSM_ATTR = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
var ESRI_ATTR = 'Tiles &copy; Esri &mdash; Powered by <a href="https://www.esri.com">Esri</a>';

var BaseMapProviders = mxn.BaseMapProviders = {

	OpenStreetMap: {
		url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
		options: {
			label: 'OpenStreetMap',
			maxZoom: 19,
			attribution: OSM_ATTR
		},
		variants: {
			HOT: {
				url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
				options: { label: 'OSM Humanitarian', subdomains: 'abc', attribution: OSM_ATTR + ', Tiles style by <a href="https://www.hotosm.org/">HOT</a>' }
			},
			France: {
				url: 'https://{s}.tile.openstreetmap.fr/osmfr/{z}/{x}/{y}.png',
				options: { label: 'OSM France', subdomains: 'abc', maxZoom: 20 }
			},
			DE: {
				url: 'https://tile.openstreetmap.de/{z}/{x}/{y}.png',
				options: { label: 'OSM DE', maxZoom: 18 }
			},
			CyclOSM: {
				url: 'https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png',
				options: { label: 'CyclOSM', subdomains: 'abc', maxZoom: 20 }
			}
		}
	},

	OpenTopoMap: {
		url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
		options: {
			label: 'OpenTopoMap',
			subdomains: 'abc',
			maxZoom: 17,
			attribution: OSM_ATTR + ', SRTM | Map style: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)'
		}
	},

	CartoDB: {
		url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key={key}',
		options: {
			label: 'CARTO Voyager',
			keyName: 'carto',   // free key, https://www.carto.com/basemaps/apikey/ (keyless tiles carry an "API KEY REQUIRED" watermark)
			subdomains: 'abcd',
			maxZoom: 20,
			attribution: OSM_ATTR + ' &copy; <a href="https://carto.com/attributions">CARTO</a>'
		},
		variants: {
			Positron: { url: 'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png?key={key}', options: { label: 'CARTO Positron' } },
			DarkMatter: { url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png?key={key}', options: { label: 'CARTO Dark Matter' } },
			PositronOnlyLabels: { url: 'https://{s}.basemaps.cartocdn.com/light_only_labels/{z}/{x}/{y}.png?key={key}', options: { label: 'CARTO labels' } }
		}
	},

	Esri: {
		url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
		options: {
			label: 'Esri Streets',
			maxZoom: 19,
			attribution: ESRI_ATTR,
			owner: 'esri'
		},
		variants: {
			WorldTopoMap: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', options: { label: 'Esri Topographic' } },
			WorldImagery: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', options: { label: 'Esri Imagery', attribution: ESRI_ATTR + ', Maxar, Earthstar Geographics' } },
			WorldTerrain: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Terrain_Base/MapServer/tile/{z}/{y}/{x}', options: { label: 'Esri Terrain', maxZoom: 13 } },
			WorldShadedRelief: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Shaded_Relief/MapServer/tile/{z}/{y}/{x}', options: { label: 'Esri Shaded Relief', maxZoom: 13 } },
			WorldPhysical: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Physical_Map/MapServer/tile/{z}/{y}/{x}', options: { label: 'Esri Physical', maxZoom: 8 } },
			OceanBasemap: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Ocean/World_Ocean_Base/MapServer/tile/{z}/{y}/{x}', options: { label: 'Esri Ocean', maxZoom: 13 } },
			NatGeoWorldMap: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/NatGeo_World_Map/MapServer/tile/{z}/{y}/{x}', options: { label: 'Esri National Geographic (retired style)', maxZoom: 16 } },
			WorldGrayCanvas: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', options: { label: 'Esri Light Gray', maxZoom: 16 } },
			WorldDarkGrayCanvas: { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', options: { label: 'Esri Dark Gray', maxZoom: 16 } }
		}
	},

	OneMap: {
		url: 'https://www.onemap.gov.sg/maps/tiles/Default/{z}/{x}/{y}.png',
		options: {
			label: 'OneMap',
			minZoom: 11,
			maxZoom: 19,
			bounds: [[1.144, 103.535], [1.494, 104.502]],
			attribution: '<img src="https://www.onemap.gov.sg/web-assets/images/logo/om_logo.png" style="height:20px;width:20px;vertical-align:middle"/>&nbsp;<a href="https://www.onemap.gov.sg/" target="_blank" rel="noopener noreferrer">OneMap</a>&nbsp;&copy;&nbsp;contributors&nbsp;&#124;&nbsp;<a href="https://www.sla.gov.sg/" target="_blank" rel="noopener noreferrer">Singapore Land Authority</a>'
		},
		variants: {
			Night: { url: 'https://www.onemap.gov.sg/maps/tiles/Night/{z}/{x}/{y}.png', options: { label: 'OneMap Night' } },
			Grey: { url: 'https://www.onemap.gov.sg/maps/tiles/Grey/{z}/{x}/{y}.png', options: { label: 'OneMap Grey' } },
			Original: { url: 'https://www.onemap.gov.sg/maps/tiles/Original/{z}/{x}/{y}.png', options: { label: 'OneMap Original' } },
			LandLot: { url: 'https://www.onemap.gov.sg/maps/tiles/LandLot/{z}/{x}/{y}.png', options: { label: 'OneMap Land Lot' } }
		}
	},

	OSMaps: {
		url: 'https://api.os.uk/maps/raster/v1/zxy/Road_3857/{z}/{x}/{y}.png?key={key}',
		options: {
			label: 'OS Road',
			keyName: 'osmaps',
			minZoom: 7,
			maxZoom: 20,
			attribution: 'Contains OS data &copy; Crown copyright and database rights ' + new Date().getFullYear()
		},
		variants: {
			Outdoor: { url: 'https://api.os.uk/maps/raster/v1/zxy/Outdoor_3857/{z}/{x}/{y}.png?key={key}', options: { label: 'OS Outdoor' } },
			Light: { url: 'https://api.os.uk/maps/raster/v1/zxy/Light_3857/{z}/{x}/{y}.png?key={key}', options: { label: 'OS Light' } }
		}
	},

	Stadia: {
		url: 'https://tiles.stadiamaps.com/tiles/stamen_toner/{z}/{x}/{y}{r}.png?api_key={key}',
		options: {
			label: 'Stamen Toner',
			keyName: 'stadia',
			maxZoom: 20,
			attribution: '&copy; <a href="https://stadiamaps.com/">Stadia Maps</a> &copy; <a href="https://stamen.com/">Stamen Design</a> &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> ' + OSM_ATTR
		},
		variants: {
			StamenTerrain: { url: 'https://tiles.stadiamaps.com/tiles/stamen_terrain/{z}/{x}/{y}{r}.png?api_key={key}', options: { label: 'Stamen Terrain' } },
			StamenWatercolor: { url: 'https://tiles.stadiamaps.com/tiles/stamen_watercolor/{z}/{x}/{y}.jpg?api_key={key}', options: { label: 'Stamen Watercolor', maxZoom: 16 } },
			AlidadeSmooth: { url: 'https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png?api_key={key}', options: { label: 'Alidade Smooth' } },
			AlidadeSmoothDark: { url: 'https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}{r}.png?api_key={key}', options: { label: 'Alidade Smooth Dark' } },
			OSMBright: { url: 'https://tiles.stadiamaps.com/tiles/osm_bright/{z}/{x}/{y}{r}.png?api_key={key}', options: { label: 'OSM Bright' } }
		}
	},

	// ---- national mapping agencies (free, no key unless noted) -- local maps that work on every raster engine
	GSI: {
		url: 'https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png',
		options: { label: 'GSI Standard (Japan)', minZoom: 5, maxZoom: 18,
			attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank" rel="noopener">地理院タイル</a> (GSI Japan)' },
		variants: {
			Pale: { url: 'https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png', options: { label: 'GSI Pale' } },
			Photo: { url: 'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg', options: { label: 'GSI Aerial photos', minZoom: 2 } },
			Relief: { url: 'https://cyberjapandata.gsi.go.jp/xyz/relief/{z}/{x}/{y}.png', options: { label: 'GSI Shaded relief', maxZoom: 15 } }
		}
	},
	Swisstopo: {
		url: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-farbe/default/current/3857/{z}/{x}/{y}.jpeg',
		options: { label: 'swisstopo National Map', maxZoom: 18, attribution: '&copy; <a href="https://www.swisstopo.admin.ch/" target="_blank" rel="noopener">swisstopo</a>' },
		variants: {
			Grey: { url: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.pixelkarte-grau/default/current/3857/{z}/{x}/{y}.jpeg', options: { label: 'swisstopo National Map (grey)' } },
			Photo: { url: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg', options: { label: 'SWISSIMAGE', maxZoom: 20 } }
		}
	},
	IGN: {
		url: 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}',
		options: { label: 'Plan IGN v2 (France)', maxZoom: 19, attribution: '&copy; <a href="https://www.ign.fr/" target="_blank" rel="noopener">IGN</a> Géoplateforme' },
		variants: {
			Photo: { url: 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}', options: { label: 'IGN Orthophotos', maxZoom: 20 } }
		}
	},
	BasemapAT: {
		url: 'https://mapsneu.wien.gv.at/basemap/geolandbasemap/normal/google3857/{z}/{y}/{x}.png',
		options: { label: 'basemap.at (Austria)', maxZoom: 19, attribution: 'Datenquelle: <a href="https://www.basemap.at" target="_blank" rel="noopener">basemap.at</a>' },
		variants: {
			Grey: { url: 'https://mapsneu.wien.gv.at/basemap/bmapgrau/normal/google3857/{z}/{y}/{x}.png', options: { label: 'basemap.at grey' } },
			Photo: { url: 'https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg', options: { label: 'basemap.at orthophoto', maxZoom: 20 } }
		}
	},
	PDOK: {
		url: 'https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/standaard/EPSG:3857/{z}/{x}/{y}.png',
		options: { label: 'BRT Achtergrondkaart (Netherlands)', minZoom: 6, maxZoom: 19, attribution: 'Kaartgegevens &copy; <a href="https://www.kadaster.nl" target="_blank" rel="noopener">Kadaster</a>' },
		variants: {
			Grey: { url: 'https://service.pdok.nl/brt/achtergrondkaart/wmts/v2_0/grijs/EPSG:3857/{z}/{x}/{y}.png', options: { label: 'BRT grey' } },
			Photo: { url: 'https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg', options: { label: 'PDOK aerial photo', maxZoom: 19 } }
		}
	},
	Kartverket: {
		url: 'https://cache.kartverket.no/v1/wmts/1.0.0/topo/default/webmercator/{z}/{y}/{x}.png',
		options: { label: 'Kartverket Topo (Norway)', maxZoom: 18, attribution: '&copy; <a href="https://www.kartverket.no/" target="_blank" rel="noopener">Kartverket</a>' },
		variants: {
			Grey: { url: 'https://cache.kartverket.no/v1/wmts/1.0.0/topograatone/default/webmercator/{z}/{y}/{x}.png', options: { label: 'Kartverket grey' } }
		}
	},
	USGS: {
		url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',
		options: { label: 'USGS Topo', maxZoom: 16, attribution: 'USGS The National Map (public domain)' },
		variants: {
			Imagery: { url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}', options: { label: 'USGS Imagery' } },
			Relief: { url: 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSShadedReliefOnly/MapServer/tile/{z}/{y}/{x}', options: { label: 'USGS Shaded relief' } }
		}
	},
	Tianditu: {
		url: 'https://t{s}.tianditu.gov.cn/vec_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=vec&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk={key}',
		options: { label: 'Tianditu (China)', keyName: 'tianditu', subdomains: '01234567', maxZoom: 18, attribution: '&copy; <a href="https://www.tianditu.gov.cn/" target="_blank" rel="noopener">天地图</a>' },
		variants: {
			Img: { url: 'https://t{s}.tianditu.gov.cn/img_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=img&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk={key}', options: { label: 'Tianditu imagery' } },
			Ter: { url: 'https://t{s}.tianditu.gov.cn/ter_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ter&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk={key}', options: { label: 'Tianditu terrain', maxZoom: 14 } },
			Labels: { url: 'https://t{s}.tianditu.gov.cn/cva_w/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=cva&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk={key}', options: { label: 'Tianditu labels (overlay)' } }
		}
	},

	OpenSeaMap: {
		url: 'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png',
		options: { label: 'OpenSeaMap (overlay)', maxZoom: 18, attribution: 'Map data: &copy; <a href="http://www.openseamap.org">OpenSeaMap</a> contributors' }
	}
};

/**
 * Canonical basemap names (what map.setBasemap() and the AI command catalogue accept) for the raster implementations.
 * Vector/commercial providers map the same names to their own styles in their command modules.
 */
mxn.Basemaps = {
	raster: {
		osm: 'mxn.BaseMapProviders.OpenStreetMap',
		streets: 'mxn.BaseMapProviders.OpenStreetMap',
		topo: 'mxn.BaseMapProviders.OpenTopoMap',
		topographic: 'mxn.BaseMapProviders.OpenTopoMap',
		voyager: 'mxn.BaseMapProviders.CartoDB',
		light: 'mxn.BaseMapProviders.CartoDB.Positron',
		dark: 'mxn.BaseMapProviders.CartoDB.DarkMatter',
		satellite: 'mxn.BaseMapProviders.Esri.WorldImagery',
		imagery: 'mxn.BaseMapProviders.Esri.WorldImagery',
		hybrid: 'mxn.BaseMapProviders.Esri.WorldTopoMap',
		terrain: 'mxn.BaseMapProviders.Esri.WorldPhysical',
		physical: 'mxn.BaseMapProviders.Esri.WorldPhysical',
		oceans: 'mxn.BaseMapProviders.Esri.OceanBasemap',
		humanitarian: 'mxn.BaseMapProviders.OpenStreetMap.HOT',
		cycle: 'mxn.BaseMapProviders.OpenStreetMap.CyclOSM',
		'esri-streets': 'mxn.BaseMapProviders.Esri',
		'esri-topo': 'mxn.BaseMapProviders.Esri.WorldTopoMap',
		'esri-light': 'mxn.BaseMapProviders.Esri.WorldGrayCanvas',
		'esri-dark': 'mxn.BaseMapProviders.Esri.WorldDarkGrayCanvas',
		onemap: 'mxn.BaseMapProviders.OneMap',
		'onemap-night': 'mxn.BaseMapProviders.OneMap.Night',
		'onemap-grey': 'mxn.BaseMapProviders.OneMap.Grey',
		'onemap-original': 'mxn.BaseMapProviders.OneMap.Original',
		'onemap-landlot': 'mxn.BaseMapProviders.OneMap.LandLot',
		'os-road': 'mxn.BaseMapProviders.OSMaps',
		'os-outdoor': 'mxn.BaseMapProviders.OSMaps.Outdoor',
		'os-light': 'mxn.BaseMapProviders.OSMaps.Light',
		'stamen-toner': 'mxn.BaseMapProviders.Stadia',
		'stamen-terrain': 'mxn.BaseMapProviders.Stadia.StamenTerrain',
		'stamen-watercolor': 'mxn.BaseMapProviders.Stadia.StamenWatercolor',
		'alidade-smooth': 'mxn.BaseMapProviders.Stadia.AlidadeSmooth',
		'alidade-smooth-dark': 'mxn.BaseMapProviders.Stadia.AlidadeSmoothDark',
		'osm-bright': 'mxn.BaseMapProviders.Stadia.OSMBright',
		gsi: 'mxn.BaseMapProviders.GSI',
		'gsi-pale': 'mxn.BaseMapProviders.GSI.Pale',
		'gsi-photo': 'mxn.BaseMapProviders.GSI.Photo',
		'gsi-relief': 'mxn.BaseMapProviders.GSI.Relief',
		swisstopo: 'mxn.BaseMapProviders.Swisstopo',
		'swisstopo-grey': 'mxn.BaseMapProviders.Swisstopo.Grey',
		'swisstopo-photo': 'mxn.BaseMapProviders.Swisstopo.Photo',
		ign: 'mxn.BaseMapProviders.IGN',
		'ign-photo': 'mxn.BaseMapProviders.IGN.Photo',
		basemapat: 'mxn.BaseMapProviders.BasemapAT',
		'basemapat-grey': 'mxn.BaseMapProviders.BasemapAT.Grey',
		'basemapat-photo': 'mxn.BaseMapProviders.BasemapAT.Photo',
		pdok: 'mxn.BaseMapProviders.PDOK',
		'pdok-grey': 'mxn.BaseMapProviders.PDOK.Grey',
		'pdok-photo': 'mxn.BaseMapProviders.PDOK.Photo',
		kartverket: 'mxn.BaseMapProviders.Kartverket',
		'kartverket-grey': 'mxn.BaseMapProviders.Kartverket.Grey',
		usgs: 'mxn.BaseMapProviders.USGS',
		'usgs-imagery': 'mxn.BaseMapProviders.USGS.Imagery',
		'usgs-relief': 'mxn.BaseMapProviders.USGS.Relief',
		tianditu: 'mxn.BaseMapProviders.Tianditu',
		'tianditu-img': 'mxn.BaseMapProviders.Tianditu.Img',
		'tianditu-ter': 'mxn.BaseMapProviders.Tianditu.Ter',
		'tianditu-labels': 'mxn.BaseMapProviders.Tianditu.Labels'
	},

	/** Esri-owned tiles: the 'esri' rule of mxn.policy (Esri basemaps on ArcGIS (esri) / Esri Leaflet only when strictLicensing). */
	esriOnly: ['esri-streets', 'esri-topo', 'esri-light', 'esri-dark'],

	/**
	 * Resolves a canonical name to a tile description {url, label, attribution, subdomains, minZoom, maxZoom, keyName}.
	 */
	tile: function (name) {
		var path = mxn.Basemaps.raster[String(name).toLowerCase()] || name;
		var parts = String(path).split('.');
		if (parts[0] !== 'mxn' || parts[1] !== 'BaseMapProviders' || !BaseMapProviders[parts[2]]) { return null; }
		var base = BaseMapProviders[parts[2]];
		var variant = parts[3] ? (base.variants || {})[parts[3]] : null;
		if (parts[3] && !variant) { return null; }
		var o = mxn.util.merge(mxn.util.merge({}, base.options), variant ? variant.options : {});
		var url = (variant && variant.url) || base.url;
		var key = o.keyName ? mxn.keys.get(o.keyName) : '';
		url = url.replace('{key}', encodeURIComponent(key)).replace('{r}', (typeof window !== 'undefined' && window.devicePixelRatio > 1) ? '@2x' : '');
		if (o.keyName && !key) { url = url.replace(/[?&]api_key=$/, '').replace(/[?&]key=$/, ''); }
		return {
			name: name, path: path, url: url, label: o.label, attribution: o.attribution || '',
			subdomains: o.subdomains || null, minZoom: o.minZoom || 0, maxZoom: o.maxZoom || 19, keyName: o.keyName || null,
			owner: o.owner || null, bounds: o.bounds || null
		};
	},

	/** XYZ url with {s} already expanded (for SDKs without subdomain support). */
	expandSubdomains: function (url, subdomains) {
		if (url.indexOf('{s}') === -1 || !subdomains) { return [url]; }
		var list = typeof subdomains === 'string' ? subdomains.split('') : subdomains;
		return list.map(function (s) { return url.replace('{s}', s); });
	},

	/** true when OpenStreetMap's own tile servers will refuse this page (they require a Referer, file:// pages send none) */
	osmBlocked: function () {
		return typeof location !== 'undefined' && location.protocol === 'file:';
	}
};

// tile.openstreetmap.org answers "403 Access blocked" without a Referer header, which pages opened from file:// never
// send (https://operations.osmfoundation.org/policies/tiles/). There the default street map is OpenStreetMap France's
// server (same data, OSM-France style, no Referer needed). Pages served over http(s), e.g. the mxn CDN, keep OSM.
if (mxn.Basemaps.osmBlocked()) {
	mxn.Basemaps.raster.osm = mxn.Basemaps.raster.streets = 'mxn.BaseMapProviders.OpenStreetMap.France';
}

})();
