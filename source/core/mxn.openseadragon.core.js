mxn.register('openseadragon', {	

	Mapstraction: {
	
		init: function(element, api){
			// must use <meta name="referrer" content="no-referrer" /> in HTML
			var self = this;
			
			if (typeof OpenSeadragon === 'undefined') {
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
			
			
	OpenSeadragon({
    id: "map",
    prefixUrl: "https://openseadragon.github.io/openseadragon/images/",
    navigatorSizeRatio: 0.25,
    wrapHorizontal: true,
    // debugMode: true,
    tileSources: {
        height: 512 * 256 * 256 * 2,
        width: 512 * 256 * 256 * 2,
        tileSize: 256,
        minLevel: 0,
        maxLevel: 18,
        getTileUrl: function (level, x, y) {
        		if (level < 8)
              return 'http://m3.mapserver.mapy.cz/base-m/' + level + '-' + x + '-' + y + '';
              
        		if (level < 12)
	            return 'http://m3.mapserver.mapy.cz/wturist-m/' + level + '-' + x + '-' + y + '';
            // popisky jsou v hybrid-border
            return 'http://m3.mapserver.mapy.cz/ophoto-m/' + level + '-' + x + '-' + y + '';
            // return "http://s3.amazonaws.com/com.modestmaps.bluemarble/" + (level-8) + "-r" + y + "-c" + x + ".jpg";
        }
    }
});
			
			
			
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

			this.maps[api] = viewer;
			this.loaded[api] = true;
			
			this.resizeTo(200,100);
		},		

		getVersion: function() {
			return Cesium.version;
		},
		
		applyOptions: function(){
			
		},


		enableScrollWheelZoom: function () {
			this.maps[this.api].scene.screenSpaceCameraController.enableZoom = true;
		},

		disableScrollWheelZoom: function () {
			/*var pageStep = 25;
			document.getElementById(element.id).addEventListener("wheel", function(event) {
				if (event.deltaY < 0) {
					window.scroll(0, window.pageYOffset - pageStep);
				} else {
					window.scroll(0, window.pageYOffset + pageStep);
				}
			});	*/
			this.maps[this.api].scene.screenSpaceCameraController.enableZoom = false;  //TODO: uncoment, I need this for testing
		},

		enableDragging: function () {
			this.maps[this.api].scene.screenSpaceCameraController.enableLook = true;
			//this.controls.navigation.activate();
		},

		disableDragging: function () {
			this.maps[this.api].scene.screenSpaceCameraController.enableLook = false;   //TODO: uncoment, I need this for testing
			//TODO: This seems heavy handed and may disabled the scrollwheelzoom as well - what is documentdrag on navigation control?
			//this.controls.navigation.deactivate();
		},

		enableDoubleClickZoom: function () {
			
			this.maps[this.api].screenSpaceEventHandler.setInputAction(
				function (position){
					//this.maps[this.api].scene.camera.zoomIn(10000)
				},
				Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
			//null function as this is handled by checking the options in the event handler
		},

		disableDoubleClickZoom: function () {
			//this.maps[this.api].scene.viewer.screenSpaceEventHandler.removeInputAction(Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
			//null function as this is handled by checking the options in the event handler
		},

		resizeTo: function(width, height){	
			this.currentElement.style.width = width;
			this.currentElement.style.height = height;
			this.maps[this.api].forceResize();
		},
		
		
		addControls: function( args ) {
			/* args = { 
			 *     pan:      true,
			 *     zoom:     'large' || 'small',
			 *     overview: true,
			 *     scale:    true,
			 *     map_type: true,
			 * }
			 */

			var map = this.maps[this.api];
			
			/*No zoom/scale/pan controls in base api, only by extensions:
				https://github.com/alberto-acevedo/cesium-navigation
				http://larcius.github.io/cesium-navigation/
				https://github.com/TerriaJS/terriajs/	scale
			*/
			if ('zoom' in args) {
				if (args.zoom == 'large') {
					this.controls.zoom = this.addLargeControls();
				}
				
				else if (args.zoom == 'small') {
					this.controls.zoom = this.addSmallControls();
				}
			}
			else {
				if (this.controls.zoom !== null) {
					this.controls.zoom.deactivate();
					//map.removeControl(this.controls.zoom);
					this.controls.zoom = null;
				}
			}

			// See notes for addSmallControls and addLargeControls for why we suppress
			// the PanPanel if the 'zoom' arg is set ...
			if ('pan' in args && args.pan && ((!'zoom' in args) || ('zoom' in args && args.zoom == 'small'))) {
				if (this.controls.pan === null) {
					this.controls.pan = new OpenLayers.Control.PanPanel();
					//map.addControl(this.controls.pan);
				}
			}

			else {
				if (this.controls.pan !== null) {
					this.controls.pan.deactivate();
					//map.removeControl(this.controls.pan);
					this.controls.pan = null;
				}
			}
			
			if ('overview' in args && args.overview) {

			}else {
				if (this.controls.overview !== null) {
					this.controls.overview.deactivate();
					//map.removeControl(this.controls.overview);
					this.controls.overview = null;
				}
			}
			
			
			if ('map_type' in args && args.map_type) {
				this.controls.map_type = this.addMapTypeControls();
			}
			
			else {
				if (this.controls.map_type !== null) {
					this.controls.map_type.deactivate();
					//map.removeControl(this.controls.map_type);
					this.controls.map_type = null;
				}
			}
			

			if ('scale' in args && args.scale) {
				if (this.controls.scale === null) {
					//this.controls.scale = new OpenLayers.Control.ScaleLine();
					//map.addControl(this.controls.scale);
				}
			}else {
				if (this.controls.scale !== null) {
					this.controls.scale.deactivate();
					//map.removeControl(this.controls.scale);
					this.controls.scale = null;
				}
			}
		},


		addControl: function (control) {
			var map = this.maps[this.api];
			if (control !== null && typeof (control) !== "undefined" && !control.active) { 
				//map.addControl(control);
			}
			return control;
		},

		removeControl: function (control) {
			var map = this.maps[this.api];
			if (control !== null && typeof (control) !== "undefined" && control.active) {
				control.deactivate();
				//map.removeControl(control);
			}
		},

		addSmallControls: function() {
			this.removeSmallControls();
			// ZoomPanel == ZoomIn + ZoomOut + ZoomToMaxExtent
			//this.controls.zoom = this.addControl(new OpenLayers.Control.ZoomPanel());
		},

		removeSmallControls: function () {
			this.removeControl(this.controls.zoom);
		},

		addLargeControls: function() {
			this.removeLargeControls();
			// PanZoomBar == PanPanel + ZoomBar
			//this.controls.zoom = this.addControl(new OpenLayers.Control.PanZoomBar());
			this.maps[this.api].cesiumLogo = true;
			this.maps[this.api].HomeButton = true;
			this.maps[this.api].InfoBox = true;			
			this.maps[this.api].sceneModePicker = true;
			this.maps[this.api].baseLayerPicker = true;
			 
		},

		removeLargeControls: function () {
			this.maps[this.api].animation = false;
			this.maps[this.api].timeline = false;
			this.maps[this.api].cesiumLogo = false;
			this.maps[this.api].HomeButton = false;
			this.maps[this.api].InfoBox = false;			
			this.maps[this.api].readonlynavigationHelpButton = false;
			this.maps[this.api].sceneModePicker = false;
			this.maps[this.api].baseLayerPicker = false;
			this.removeControl(this.controls.zoom);
		},

		addMapTypeControls: function () {
			this.maps[this.api].baseLayerPicker = true;
		},

		removeMapTypeControls: function () {
			this.maps[this.api].baseLayerPicker = false;
		},

		addScaleControls: function () {
			// NA , only with extension 	https://github.com/TerriaJS/terriajs/	scale
			
		},

		removeScaleControls: function () {
			this.removeControl(this.controls.scale);
		},

		addPanControls: function () {
			//NA
			//this.controls.pan = this.addControl(new OpenLayers.Control.PanPanel());
		},

		removePanControls: function () {
			//NA
			this.removeControl(this.controls.pan);
		},

		addOverviewControls: function (zoomOffset) {
			//NA
			/*this.controls.overview = this.addControl(new OpenLayers.Control.OverviewMap({
					maximized: true,
					mapoptions: {
						projection: 'EPSG:4326',
						crossOriginKeyword: null
					}
				}));*/
		},

		removeOverviewControls: function () {
			//NA
			this.removeControl(this.controls.overview);
		},

		setCenterAndZoom: function(point, zoom) { 
			var viewer = this.maps[this.api];
			console.log("zoom:"+zoom);
			console.log("point:"+point);
			var pt = point.toProprietary(this.api);
			console.log("pt:"+pt);
		
						
			/*viewer.scene.camera.lookAt(
				new Cesium.Cartesian3.fromDegrees( point.lon,point.lat, zoom*15000),
				Cesium.Cartesian3.ZERO,
				Cesium.Cartesian3.UNIT_Z
			);	*/
			viewer.camera.flyTo({
				destination : Cesium.Cartesian3.fromDegrees(point.lon, point.lat,  zoom*15000)
			});		
			/*viewer.zoomTo(pt);
			var e = this.maps[this.api].entities.add({
					position : Cesium.Cartesian3.fromDegrees(-122.1958, 46.1915),
					point : {
						color : Cesium.Color.SKYBLUE,
						pixelSize : 10,
						outlineColor : Cesium.Color.YELLOW,
						outlineWidth : 3,
						heightReference : Cesium.HeightReference.CLAMP_TO_GROUND
					}
				});

			this.maps[this.api].trackedEntity = e;
			this.maps[this.api].zoomTo(e);
			
			this.maps[this.api].camera.setView({
				destination : Cesium.Cartesian3.fromDegrees(point.lat, point.lon, 1000.0),
				orientation: {
					heading : -Cesium.Math.PI_OVER_TWO,
					pitch : 0.2,
					roll : 0.0
				}
			});*/
		},

		addMarker: function(marker, old) {
			var viewer = this.maps[this.api];
			console.log(marker);
			var pin = marker.toProprietary(this.api);
			console.log(pin);			
			var entity = viewer.entities.add(pin);
			console.log(entity);
			viewer.trackedEntity = entity;	
			viewer.zoomTo(entity);	

			/*var e = viewer.entities.add({
				position : Cesium.Cartesian3.fromDegrees(-122.1958, 46.1915),
				billboard : {
					image : 'http://openlayers.org/en/v3.2.1/examples/data/icon.png',
					heightReference : Cesium.HeightReference.CLAMP_TO_GROUND
				}
			});*/
			//viewer.trackedEntity = e;
			//viewer.zoomTo(e);

			
			//this.layers.markers.addFeatures([pin]); 
			return marker; //pin
		},

		removeMarker: function(marker) {
			var pin = marker.proprietary_marker;
			var viewer = this.maps[this.api];
			viewer.entities.remove(marker)
		},
		removeAllMarkers: function() {
			var viewer = this.maps[this.api];
			viewer.entities.removeAll()
			//this.layers.markers.clearMarkers();
		},
		declutterMarkers: function(opts) {
			// NA, only with extesion http://webiks.com/cesium-clustering/ http://webiks.com/blog/ngcesium/#/home/clustering
			// http://webiks.com/blog/ngcesium/#/home/clustering  http://webiks.com/blog/ngcesium/app/components/ngCesium/ngCesiumClustering/ngCesiumClustering.js
			throw new Error('Mapstraction.declutterMarkers is not currently supported by provider ' + this.api);
		},

		addPolyline: function(polyline, old) {
			var viewer = this.maps[this.api];
			var pl = polyline.toProprietary(this.api);
			console.log(pl);			
			var entity = viewer.entities.add(pl);
			console.log(entity);
			viewer.trackedEntity = entity;	
			viewer.zoomTo(entity);	
			
			
			var map = this.maps[this.api];
			var pl = polyline.toProprietary(this.api);
			/*if (!this.layers.polylines) {
				this.layers.polylines = new OpenLayers.Layer.Vector('polylines');
				map.addLayer(this.layers.polylines);
			}
			this.layers.polylines.addFeatures([pl]);*/
			
			return pl;
		},

		removePolyline: function(polyline) {
			var pl = polyline.proprietary_polyline;
			this.layers.polylines.removeFeatures([pl]);
		},
		
		removeAllPolylines: function() {
			var olpolylines = [];
			for (var i = 0, length = this.polylines.length; i < length; i++) {
				olpolylines.push(this.polylines[i].proprietary_polyline);
			}
			if (this.layers.polylines) {
				this.layers.polylines.removeFeatures(olpolylines);
			}
		},

		getCenter: function() {
			
			
			var camera = this.maps[this.api].scene.camera;
			console.log(camera.position);
			console.log(this.maps[this.api].scene.camera.getRectangleCameraCoordinates());	
			
			var carto = new Cesium.Cartographic.fromCartesian(camera.position);
			var mxnPt = new mxn.LatLonPoint(carto.longitude,carto.latitude); 
			//var mxnPt = new mxn.LatLonPoint(camera.position.x,camera.position.y); //? Cesium.Cartesian3.toDegrees   ????			
			//mxnPt.fromProprietary(this.api, pt);
			
			return mxnPt;
		},

		setCenter: function(point, options) {
			var viewer = this.maps[this.api];
			/*var pt = point.toProprietary(this.api);
		
			viewer.scene.camera.lookAt(
				new Cesium.Cartesian3.fromDegrees(point.lat, point.lon),
				Cesium.Cartesian3.ZERO,
				Cesium.Cartesian3.UNIT_Z
			);	*/
			var height = (Cesium.Cartographic.fromCartesian(viewer.camera.position)).height;
			viewer.camera.flyTo({
				destination : Cesium.Cartesian3.fromDegrees(point.lon, point.lat, height)
			});		

			console.log(viewer.camera.getRectangleCameraCoordinates());			
			
		},

		setZoom: function(zoom) {

			var camera = this.maps[this.api].scene.camera;
			//var height = (Cesium.Cartographic.fromCartesian(camera.position)).height;	// camera.position.z;
			var height = (Cesium.Cartographic.fromCartesian(camera.position)).height;	// camera.position.z;
								
			var A = 40487.57;
			var B = 0.00007096758;
			var C = 91610.74;
			var D = -40467.74;
			//zoomL =  D+(A-D)/(1+Math.pow(height/C, B));			
			zHeight = C * Math.pow((A-D)/(zoom-D) -1, 1/B);
			
			console.log("cam height:"+height+",zoom:"+zoom,",zHeight"+zHeight);	
			if (height < zHeight)
				camera.zoomIn(height - zHeight);
			else
				camera.zoomOut(zHeight - height);
			height = (Cesium.Cartographic.fromCartesian(camera.position)).height;
			console.log("cam height:"+height+",zoom:"+zoom,",zHeight"+zHeight);
		},

		getZoom: function() {
			
			var camera = this.maps[this.api].scene.camera;
			var height = (Cesium.Cartographic.fromCartesian(camera.position)).height;	// camera.position.z;
								
			var A = 40487.57;
			var B = 0.00007096758;
			var C = 91610.74;
			var D = -40467.74;
			zoomL =  D+(A-D)/(1+Math.pow(height/C, B));	
			return Math.round(zoomL);
		},

		getZoomLevelForBoundingBox: function( bbox ) {
			var viewer = this.maps[this.api];

			var sw = bbox.getSouthWest();
			var ne = bbox.getNorthEast();

			if(sw.lon > ne.lon) {
				sw.lon -= 360;
			}
			
			var e = viewer.entities.add({
				rectangle : {
						coordinates : Cesium.Rectangle.fromDegrees(-122.3, 46.0, -122.0, 46.3),
						material : Cesium.Color.RED.withAlpha(0.5)
					}
			});

			viewer.zoomTo(e);		

			/*var obounds = new OpenLayers.Bounds();			
			obounds.extend(new mxn.LatLonPoint(sw.lat,sw.lon).toProprietary(this.api));
			obounds.extend(new mxn.LatLonPoint(ne.lat,ne.lon).toProprietary(this.api));					
			var zoom = map.getZoomForExtent(obounds);*/
			
			//
			
			return this.getZoom();
		},

		setMapType: function (mapType) {
			var i;
			var name = null;

				//Cesium.BaseLayerPicker(widget.baseLayerPickerContainer, imageryLayers, providerViewModels);   


			for (i = 0; i < this.defaultBaseMaps.length; i++) {
				if (this.defaultBaseMaps[i].mxnType === mapType) {
					if (this.currentMapType === this.defaultBaseMaps[i].mxnType) {
						return;
					}
					name = this.defaultBaseMaps[i].providerType;
					break;
				}
			}

			if (name === null) {
				name = mapType;
			}

			var layers = [];
			var map = this.maps[this.api];
			var fn = function (elem, index, array) {
				if (elem === this.customBaseMaps[i].tileMap.prop_tilemap) {
					layers.push(elem);
				}
			};

			for (i = 0; i < this.customBaseMaps.length; i++) {
				if (this.customBaseMaps[i].name === name) {
					map.addLayer(this.customBaseMaps[i].tileMap.prop_tilemap, true);
				}
				else {
					map.layers.forEach(fn, this);
				}
			}

			for (i = 0; i < layers.length; i++) {
				map.removeLayer(layers[i]);
			}
		},

		getMapType: function () {
			return this.currentMapType;
		},

		getBounds: function () {
			var viewer = this.maps[this.api];
			var boxRect;
			viewer.camera.computeViewRectangle("Ellipsoid.WGS84", boxRect);			
			return new mxn.BoundingBox(boxRect.south, boxRect.west, boxRect.north, boxRect.east);
		},

		setBounds: function(bounds) {
			var viewer = this.maps[this.api];
			var sw = bounds.getSouthWest();
			var ne = bounds.getNorthEast();

			if(sw.lon > ne.lon) {
				sw.lon -= 360;
			}
			var west = sw.lon;
			var south = sw.lat;
			var east = ne.lon;
			var north = ne.lat;
			
			var rectangle = Cesium.Rectangle.fromDegrees(west, south, east, north);
			viewer.camera.setView({
				destination: rectangle
			});
		},

		addImageOverlay: function(id, src, opacity, west, south, east, north, oContext) {
			var map = this.maps[this.api];
			/*var bounds = new OpenLayers.Bounds();
			bounds.extend(new mxn.LatLonPoint(south,west).toProprietary(this.api));
			bounds.extend(new mxn.LatLonPoint(north,east).toProprietary(this.api));
			var overlay = new OpenLayers.Layer.Image(
				id, 
				src,
				bounds,
				new OpenLayers.Size(oContext.imgElm.width, oContext.imgElm.height),
				{'isBaseLayer': false, 'alwaysInRange': true}
			);
			map.addLayer(overlay);
			this.setImageOpacity(overlay.div.id, opacity);*/
		},

		setImagePosition: function(id, oContext) {
			throw new Error('Mapstraction.setImagePosition is not currently supported by provider ' + this.api);
		},

		addOverlay: function(url, autoCenterAndZoom) {
			var map = this.maps[this.api];
			var kml = new OpenLayers.Layer.GML("kml", url,{
				'format'	   : OpenLayers.Format.KML,
				'formatOptions': new OpenLayers.Format.KML({
					'extractStyles'	: true,
					'extractAttributes': true
				}),
				'projection'   : new OpenLayers.Projection('EPSG:4326')
			});
			if (autoCenterAndZoom) {
				var setExtent = function() {
					dataExtent = this.getDataExtent();
					map.zoomToExtent(dataExtent);
				};
				kml.events.register('loadend', kml, setExtent); 
			}
			map.addLayer(kml);
		},

		addTileMap: function (tileMap) {
			return tileMap.toProprietary(this.api);
		},

		getPixelRatio: function() {
			throw new Error('Mapstraction.getPixelRatio is not currently supported by provider ' + this.api);
		},

		mousePosition: function(element) {
			var map = this.maps[this.api];
			var locDisp = document.getElementById(element);
			if (locDisp !== null) {
				map.events.register('mousemove', map, function (evt) {
					var lonlat = map.getLonLatFromViewPortPx(evt.xy);
					var point = new mxn.LatLonPoint();
					point.fromProprietary(this.api, lonlat);
					var loc = point.lat.toFixed(4) + ' / ' + point.lon.toFixed(4);
					locDisp.innerHTML = loc;
				});
			}
			locDisp.innerHTML = '0.0000 / 0.0000';
		}
	},

	LatLonPoint: {

		toProprietary: function() {	
			return new Cesium.Entity({ position : Cesium.Cartesian3.fromDegrees(this.lat, this.lon)	});
		},

		fromProprietary: function(entity) {			
			this.lon = entity.position.x;
			this.lat = entity.position.y;
		}
	},

	Marker: {

		toProprietary: function() {
			var size, anchor, style, mark, position;
			/*if (!!this.iconSize) {
				size = new OpenLayers.Size(this.iconSize[0], this.iconSize[1]);
			}
			else {
				size = new OpenLayers.Size(21, 25);
			}

			if (!!this.iconAnchor) {
				anchor = new OpenLayers.Pixel(-this.iconAnchor[0], -this.iconAnchor[1]);
			}
			else {
				anchor = new OpenLayers.Pixel(-(size.w / 2), -size.h);
			}

			if (!!this.iconUrl) {
				this.icon = new OpenLayers.Icon(this.iconUrl, size, anchor);
			}
			else {
				this.icon = new OpenLayers.Icon('http://openlayers.org/en/v3.2.1/examples/data/icon.png', size, anchor);
			}
			
			if(this.zIndex){
				this.attributes.zIndex = this.zIndex;
			}*/			
			
			
			//position = this.location.toProprietary(this.api);					
			

			
			var pinBuilder = new Cesium.PinBuilder();
			var entity = new Cesium.Entity({
				position :Cesium.Cartesian3.fromDegrees(this.location.lon, this.location.lat),
				label : {
					text : this.label,
					verticalOrigin : Cesium.VerticalOrigin.TOP
				},
				billboard : {
					image : pinBuilder.fromColor(Cesium.Color.SALMON, 48).toDataURL(),
					//image : 'http://openlayers.org/en/v3.2.1/examples/data/icon.png',
					//verticalOrigin : Cesium.VerticalOrigin.BOTTOM,
					heightReference : Cesium.HeightReference.CLAMP_TO_GROUND
				}
			});

			return entity;
		},

		

		
		openBubble: function() {		
			
			var entity = new Cesium.Entity('Title to put in the infobox');
			entity.description = {
				getValue : function() {
					return 'HTML to display in the infobox';
				}
			};
			viewer.selectedEntity = entity;

		
			/*if (!!this.infoBubble) {
				var that = this;
				var closeCallback = function(e) {
					that.closeBubble();
				};
				this.popup = new OpenLayers.Popup.FramedCloud(
					null,
					this.location.toProprietary(this.api),
					new OpenLayers.Size(100, 100),
					this.infoBubble,
					this.icon,
					true,
					closeCallback);
								
				this.popup.autoSize = true;
				this.popup.panMapIfOutOfView = true;
				this.popup.fixedRelativePosition = false;
				this.popup.feature = this.propriety_marker;
			}

			if (!!this.popup) {
				this.map.addPopup(this.popup, true);
				this.popup.show();
			}
			this.openInfoBubble.fire( { 'marker': this } );*/
		},

		closeBubble: function() {
			if (!!this.popup) {
				this.popup.hide();
				
				viewer.selectedEntity = null;
				
				//this.map.removePopup(this.popup);
				//this.popup.destroy();
				//this.popup = null;
				/*
				TODO NEW for fire unselect event if possible ?
				//console.log('marker id is : '+this.attributes.id);
				for (var i = 0; i < this.mapstraction.layers.markers.features.length; ++i) {
					if (this.mapstraction.layers.markers.features[i].mapstraction_marker.attributes.id == this.attributes.id) {
						//console.log('marker id selected is : '+this.mapstraction.layers.markers.features[i].mapstraction_marker.attributes.id);
						//this.map.controls.select(this.mapstraction.layers.markers.features[i]);
						//selectControl.select(visibleLayer.features[i]);
					}
				}
				*/
			}
			this.closeInfoBubble.fire( { 'marker': this } );
		},

		hide: function() {
			//this.proprietary_marker.setOptions({visible:false});
			delete this.proprietary_marker.style.display;
			this.proprietary_marker.layer.redraw();		
		},

		show: function() {
			//this.proprietary_marker.setOptions({visible:true});
			this.proprietary_marker.style.display = 'true';
			this.proprietary_marker.layer.redraw();
		},
	


		update: function() {
			var locPoint = this.proprietary_marker.geometry; // get the OpenLayers.Geometry.Point
			//var locLatLon = new OpenLayers.LonLat(locPoint.x, locPoint.y); // convert to LonLat
			var point = new mxn.LatLonPoint();
			point.fromProprietary(this.api, locLatLon); // convert to LatLonPoint
			
			this.location = point;
		}
	},

	Polyline: {

		toProprietary: function() {
			var coords = [];
			var ring;
			var style = {
				strokeColor  : this.color,
				strokeOpacity: this.opacity,
				strokeWidth  : this.width,
				fillColor	: this.fillColor,
				fillOpacity  : this.opacity
			};
			
			for (var i = 0, length = this.points.length ; i< length; i++){
				var point = this.points[i].toProprietary(this.api);
				coords.push(point);
				//coords.push(new OpenLayers.Geometry.Point(point.lon, point.lat));
			}
			if (this.closed) {
				if (!(this.points[0].equals(this.points[this.points.length - 1]))) {
					coords.push(coords[0]);
				}
			} else if (this.points[0].equals(this.points[this.points.length - 1])) {
				this.closed = true;
			}
			
			var entity;
			
			if (this.closed) {
				var lColor = new mxn.util.Color();
				lColor.setHexColor(this.color);
				var fColor = new mxn.util.Color();
				fColor.setHexColor(this.fillColor);
				entity = new Cesium.Entity({
					polyline : {
						hierarchy : {
							positions : coords,
							width: this.width,
							color: new Cesium.Color(lColor.red, lColor.green, lColor.blue, 1),
							followSurface : true
						},
						material : new Cesium.Color(fColor.red, fColor.green, fColor.blue, this.opacity) //Cesium.Color.BLUE.withAlpha(0.5)	
					}
				});
			} else {
				var lColor = new mxn.util.Color();
				lColor.setHexColor(this.color);
				entity = new Cesium.Entity({
					polyline : {
						hierarchy : {
							positions : coords,
							width: this.width,
							color: new Cesium.Color(lColor.red, lColor.green, lColor.blue, 1) ,
							followSurface : true
						}
					}
				});
			}
				
			this.proprietary_polyline = entity;
			return this.proprietary_polyline;
		},

		show: function() {
			delete this.proprietary_polyline.style.display;
			this.proprietary_polyline.layer.redraw();		
			},

		hide: function() {
			this.proprietary_polyline.style.display = 'none';
			this.proprietary_polyline.layer.redraw();		
		}
	},

	TileMap: {
		addToMapTypeControl: function () {
			if (this.proprietary_tilemap === null) {
				throw new Error(this.api + ': A TileMap must be added to the map before calling addControl()');
			}

			if (!this.mxn.customBaseMaps[this.index].inControl) {
				this.mxn.customBaseMaps[this.index].inControl = true;
				this.mxn.layers[this.properties.options.label] = this.proprietary_tilemap;
				if (this.mxn.controls.map_type !== null && typeof (this.mxn.controls.map_type) !== "undefined") {
					this.mxn.maps[this.mxn.api].setBaseLayer(this.toProprietary());//this.proprietary_tilemap) ; //, this.properties.options.label);
					if (this.mxn.controls.overview !== null && typeof (this.mxn.controls.overview) !== "undefined") {
						var zoomOffset = //TODO: Unused at present:   -this.mxn.controls.overview.options.zoomLevelOffset;
						this.mxn.removeOverviewControls();
						var that = this;
						setTimeout(function () { //Needs time for the basemap layer to be loaded, as the overview map deaults to use it.
							that.mxn.addOverviewControls(zoomOffset);
						}, 50);
					}
				}
			}
		},

		removeFromMapTypeControl: function () {
			if (this.proprietary_tilemap === null) {
				throw new Error(this.api + ': A TileMap must be added to the map before calling removeControl()');
			}

			if (this.mxn.customBaseMaps[this.index].inControl) {
				this.mxn.customBaseMaps[this.index].inControl = false;
				delete this.mxn.layers[this.properties.options.label];
				if (typeof (this.mxn.controls.map_type) !== "undefined") {
					this.mxn.controls.map_type.removeLayer(this.proprietary_tilemap);
				}
			}
		},

		hide: function () {
			if (this.proprietary_tilemap === null) {
				throw new Error(this.api + ': A TileMap must be added to the map before calling hide()');
			}

			if (this.properties.type === mxn.Mapstraction.TileType.OVERLAY) {
				if (this.mxn.overlayMaps[this.index].visible) {
					this.mxn.overlayMaps[this.index].visible = false;
					this.map.removeLayer(this.proprietary_tilemap);
				}
			}
		},

		show: function () {
			if (this.proprietary_tilemap === null) {
				throw new Error(this.api + ': A TileMap must be added to the map before calling show()');
			}

			if (this.properties.type === mxn.Mapstraction.TileType.OVERLAY) {
				if (!this.mxn.overlayMaps[this.index].visible) {
					this.mxn.overlayMaps[this.index].visible = true;
					this.map.addLayer(this.proprietary_tilemap, false);
				}
			}
		},

		toProprietary: function () {
			var urls = null;
			var url = mxn.util.sanitizeTileURL(this.properties.url);
			url = url.replace(/\{/g, '\/${'); //ol2 seems to need this format to do substitutions: '/mqopen/${Z}/${X}/${Y}.jpeg'
			var subdomains = this.properties.options.subdomains;

			//TODO: This is duplicated in Leaflet, ol2, ol3 move it to utils.
			//TODO: Actually ol probably copes with the domain parameter
			if (this.properties.options.subdomains !== null) {
				var pos = url.search('{s}');
				if (pos !== -1) {
					var i = 0;
					var domain;
					urls = [];

					for (i = 0; i < subdomains.length; i++) {
						if (typeof subdomains === 'string') {
							domain = subdomains.substring(i, i + 1);
						}

						else {
							domain = subdomains[i];
						}

						if (typeof domain !== 'undefined') {
							urls.push(url.replace(/\{s\}/g, domain));
						}
					}
				}
			}

			//OSM Layer works better than XYZ Layer for what we are doing here.
			var overlay = new OpenLayers.Layer.OSM(this.properties.options.label, urls || url);

			if(!this.properties.opacity) {
				overlay.addOptions({opacity: this.properties.opacity});
			}

			if(!this.properties.options.attribution) {
				overlay.addOptions({ attribution: this.properties.attribution });
			}
			
			/* if(!map_type) {
				overlay.addOptions({displayInLayerSwitcher: false, isBaseLayer: false});
			} */
			//map.addLayer(overlay);		
			//this.tileLayers.push( [tile_url, overlay, true] );		

			return overlay;
		}
	}
});