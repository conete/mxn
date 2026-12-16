mxn.register('tomtom', {

Mapstraction: {
		
	init: function(element, api, properties) {
		if (typeof tomtom === 'undefined') {
			throw new Error(api + ' map script not imported');
		}

		var self = this;
		this.layers = {};
		this.overlays = {};
		this.features = [];
		this.currentMap = {};
		this.currentMap.type = mxn.Mapstraction.ROAD;

		this.defaultBaseMaps = [
			{
				mxnType: mxn.Mapstraction.ROAD,
				providerType: 'mxn.BaseMapProviders.OpenStreetMap',
				nativeType: false
			},
			{
				mxnType: mxn.Mapstraction.SATELLITE,
				providerType: 'mxn.BaseMapProviders.Esri.WorldImagery',
				nativeType: false
			},
			{
				mxnType: mxn.Mapstraction.HYBRID,
				providerType: 'mxn.BaseMapProviders.Esri.WorldTopoMap',
				nativeType: false
			},
			{
				mxnType: mxn.Mapstraction.PHYSICAL,
				providerType: 'mxn.BaseMapProviders.Esri.WorldPhysical',
				nativeType: false
			}
		];
		this.initBaseMaps();

		for (var i=0; i<this.customBaseMaps.length; i++) {
			this.layers[this.customBaseMaps[i].label] = this.customBaseMaps[i].tileMap.prop_tilemap;
			if (this.customBaseMaps[i].label == this.currentMap.type) {
				this.currentMap.baselayer = this.customBaseMaps[i];
			}
		}
		
		// Code Health Warning
		// The ZoomSlide and Pan controls add themselves into any new instance of L.Map
		// by default. Clever but stupidly frustrating. So we need to disable them by
		// default and only add them in when requested.
		// See https://github.com/kartena/Leaflet.Pancontrol/issues/11
		
		var options = {
			zoomControl: false,			// 'pure' Leaflet
			zoomsliderControl: false,	// added in as default by Leaflet.zoomslider
			panControl: false			// added in as default by Leaflet.Pancontrol
		};

		// Code Health Warning
		// Note that Leaflet (plus the loaded plugins) only allow the zoom, zoom slide
		// and pan controls to be added via options; you need to have the instance of
		// the control stored away if you want to subsequently remove it. So we're not
		// using the options method of adding these controls, but we create them, store
		// them and then add them after we've instantiated L.Map.

		var hasOptions = (typeof properties !== 'undefined' && properties !== null);
		if (hasOptions) {
			if (properties.hasOwnProperty('center') && null !== properties.center) {
				options.center = properties.center.toProprietary(this.api);
			}
			
			if (properties.hasOwnProperty('map_type') && null !== properties.map_type) {
				this.currentMap.type = properties.map_type;
			}
			
			var defaultMap = this.getDefaultBaseMap(this.currentMap.type);
			if (defaultMap !== null)
			{
				this.currentMap.baselayer = this.getCustomBaseMap(defaultMap.providerType);
				options.layers = [this.currentMap.baselayer.tileMap.prop_tilemap];
			}

			if (properties.hasOwnProperty('zoom')  && null !== properties.zoom) {
				options.zoom = properties.zoom;
			}
		}

		//var map = this.maps[api] = new L.Map(element.id, options);
		
		
		tomtom.key("xfa3j8wm25b26g7rv3g4d5pc");		
		var map = this.maps[api] = new L.map(element.id, options );//.setView([51.505, -0.09], 13);
		
		// TODO: add this through the basemap, currentlu initBaseMaps use addTileMap->v0:mapTyle:toProprietory  L.TileLayer(		
		/*L.tileLayer('http://{s}.tile.osm.org/{z}/{x}/{y}.png', {
			attribution: '&copy; <a href="http://osm.org/copyright">OpenStreetMap</a> contributors'
		}).addTo(map);*/

		if (hasOptions && properties.hasOwnProperty('controls') && null !== properties.controls) {
			self.addControls(properties.controls);
		}

		map.addEventListener('moveend', function(){
			self.endPan.fire();
		}); 
		map.on("click", function(e) {
			self.click.fire({'location': new mxn.LatLonPoint(e.latlng.lat, e.latlng.lng)});
		});
		map.on("popupopen", function(e) {
			if (e.popup._source.mxnMarker) {
			  e.popup._source.mxnMarker.openInfoBubble.fire({'bubbleContainer': e.popup._container});
			}
		});
		map.on("popupclose", function(e) {
			if (e.popup._source.mxnMarker) {
			  e.popup._source.mxnMarker.closeInfoBubble.fire({'bubbleContainer': e.popup._container});
			}
		});
		map.on('zoomend', function(e) {
			self.changeZoom.fire();
		});
		
		var layerHandler = function(e) {

			var currmap = {};
			for (var c=0; c<self.customBaseMaps.length; c++) {
				if (e.type === 'baselayerchange' && self.customBaseMaps[c].label === e.name) {
					currmap.map = self.customBaseMaps[c];
					currmap.type = currmap.map.name;
					break;
				}
				
				else {
					if (e.type === 'layeradd' && self.customBaseMaps[c].tileMap.prop_tilemap == e.layer) {
						currmap.map = self.customBaseMaps[c];
						currmap.type = currmap.map.name;
						break;
					}
				}
			}
			
			for (var d=0; d<self.defaultBaseMaps.length; d++) {
				if (self.defaultBaseMaps[d].providerType === e.layerName) {
					currmap.map = self.defaultBaseMaps[d];
					currmap.type = currmap.mxnType;
				}
			}
			
			self.currentMap = currmap;
		};
		
		map.on('baselayerchange', layerHandler);
		map.on('layeradd', layerHandler);
		
		this.loaded[api] = true;
		//leaflet does have a map.load event but its timing is not useful for mxn.
		setTimeout(function () { self.load.fire(); }, 50);	
		
	}
},

LatLonPoint: {		
},

Marker: {	
},

Polyline: {	
},

TileMap: {
}
});