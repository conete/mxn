mxn.register('modestmaps', {	

	Mapstraction: {
	
		init: function(element, api){
			// must use <meta name="referrer" content="no-referrer" /> in HTML
			var self = this;
			
			if (typeof MM === 'undefined') {
				throw new Error(api + ' map script not imported');
			}


			this.controls = {
				pan: null,
				zoom: null,
				overview: null,
				scale: null,
				map_type: null
			};
			
			/*
			this.layers = {};
			this.overlays = {};
			*/
			//TODO: add the proper maps
			this.currentMapType = mxn.Mapstraction.ROAD;
			this.defaultBaseMaps = [
				{
					mxnType: mxn.Mapstraction.ROAD,
					providerType: 'mxn.BaseMapProviders.Esri',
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
			
			//this.initBaseMaps();
			
			//add class for right-click
			/*OpenLayers.Control.Click = OpenLayers.Class(OpenLayers.Control, {
				defaultHandlerOptions: {
					'single': true,
					'double': true,
					'pixelTolerance': null,
					'stopSingle': false,
					'stopDouble': false
				},
				handleRightClicks:true,
				initialize: function(options) {
					this.handlerOptions = OpenLayers.Util.extend({}, this.defaultHandlerOptions);
					OpenLayers.Control.prototype.initialize.apply(this, arguments);
					this.handler = new OpenLayers.Handler.Click(this, this.eventMethods, this.handlerOptions);
				},
				CLASS_NAME: "OpenLayers.Control.Click"
			});*/
			

		//var MM = com.modestmaps;
		var map;
        var tileurl = 'http://tile.openstreetmap.org/{Z}/{X}/{Y}.png';
        var tilelayer = new MM.Layer(new MM.TemplatedMapProvider(tileurl));
        map = new MM.Map('map', tilelayer);
        map.setCenterZoom(new MM.Location(41, -94), 4);



		
			
			
			
			// initialize layers map (this was previously in mxn.core.js)
			this.layers = {};

			// create OSM layer using all 3 hostnames
			/*this.layers.osm = new OpenLayers.Layer.OSM("OpenStreetMap", 
				["http://a.tile.openstreetmap.org/${z}/${x}/${y}.png",
				"http://b.tile.openstreetmap.org/${z}/${x}/${y}.png",
				"http://c.tile.openstreetmap.org/${z}/${x}/${y}.png"]);*/

			
			/*this.layers.osm = new OpenLayers.Layer.TMS(
				'OpenStreetMap',
				[
					"http://a.tile.openstreetmap.org/",
					"http://b.tile.openstreetmap.org/",
					"http://c.tile.openstreetmap.org/"
				],
				{
					type:'png',
					getURL: function (bounds) {
						var res = this.map.getResolution();
						var x = Math.round ((bounds.left - this.maxExtent.left) / (res * this.tileSize.w));
						var y = Math.round ((this.maxExtent.top - bounds.top) / (res * this.tileSize.h));
						var z = this.map.getZoom();
						var limit = Math.pow(2, z);
						if (y < 0 || y >= limit) {
							return null;
						} else {
							x = ((x % limit) + limit) % limit;
							var path = z + "/" + x + "/" + y + "." + this.type;
							var url = this.url;
							if (url instanceof Array) {
								url = this.selectUrl(path, url);
							}
							return url + path;
						}
					},
					displayOutsideMaxExtent: true
				}
			);*/
						
			// deal with click
			/*map.events.register('click', map, function(evt){
				var lonlat = map.getLonLatFromViewPortPx(evt.xy);
				var point = new mxn.LatLonPoint();
				point.fromProprietary(api, lonlat);
				self.click.fire({'location': point });
			});

			// deal with zoom change
			map.events.register('zoomend', map, function(evt){
				self.changeZoom.fire();
			});
			
			// deal with map movement
			map.events.register('moveend', map, function(evt){
				self.moveendHandler(self);
				self.endPan.fire();
			});*/
			
			// deal with initial tile loading
			var loadfire = function(e) {
				self.load.fire();
				this.events.unregister('loadend', this, loadfire);
			};
			
			for (var layerName in this.layers) {
				if (this.layers.hasOwnProperty(layerName)) {
					if (this.layers[layerName].visibility === true) {
						this.layers[layerName].events.register('loadend', this.layers[layerName], loadfire);
					}
				}
			}
			
			//add svg layer for Openlayers
			/*if (jQuery) {
				jQuery("<style type='text/css'>#"+element.id+" svg { position: absolute; }</style>").appendTo("head");
			}*/
			
			//map.addLayer(this.layers.osm);
			//this.tileLayers.push(["http://a.tile.openstreetmap.org/", this.layers.osm, true]);

			this.loaded[api] = true;
			
		},
	
	disableScrollWheelZoom: function () {
		//this.controls.navigation.disableZoomWheel();
	},

	enableDragging: function () {
		//this.controls.navigation.activate();
	},
	
	enableDoubleClickZoom: function () {
		//null function as this is handled by checking the options in the event handler
	},
	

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