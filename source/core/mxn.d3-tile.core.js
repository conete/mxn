mxn.register('d3-tile', {	

	Mapstraction: {
	
	init: function(element, api){
		// must use <meta name="referrer" content="no-referrer" /> in HTML
		var self = this;
		
		/*if (typeof jump === 'undefined') {
			throw new Error(api + ' map script not imported');
		}*/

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
		window.pi = Math.PI,
		window.tau = 2 * pi;

		console.log(document.getElementById(element.id).width)
		window.width = Math.max(600, window.innerWidth),
		window.height = Math.max(400, window.innerHeight);

		// Initialize the projection to fit the world in a 1×1 square centered at the origin.
		window.projection = d3.geoMercator().scale(1 / window.tau).translate([0, 0]);

		window.path = d3.geoPath().projection(window.projection);

		window.tile = d3.tile().size([window.width, window.height]);

		window.zoom = d3.zoom().scaleExtent([1 << 11, 1 << 14]).on("zoom", window.zoomed);
		//console.log(d3.select(element.id))
		window.svg = d3.select("body").append("svg")
			.attr("width", window.width)
			.attr("height", window.height);
		window.raster = window.svg.append("g");
		window.vector = window.svg.append("path");
		//console.log(d3.select("svg"))
		d3.json("us.json", function(error, us) { //http://bl.ocks.org/mbostock/raw/4090846/us.json"
		  if (error) throw error;

		  window.vector.datum(topojson.mesh(us, us.objects.states));

		  // Compute the projected initial center.
		  var center = window.projection([-98.5, 39.5]);

		  // Apply a zoom transform equivalent to projection.{scale,translate,center}.
		  window.svg
			  .call(zoom)
			  .call(zoom.transform, d3.zoomIdentity
				  .translate(window.width / 2, window.height / 2)
				  .scale(1 << 12)
				  .translate(-center[0], -center[1]));
		});

		window.zoomed = function () {
		  var transform = d3.event.transform;

		  var tiles = window.tile
			  .scale(transform.k)
			  .translate([transform.x, transform.y])
			  ();

		  window.projection
			  .scale(transform.k / tau)
			  .translate([transform.x, transform.y]);

		  window.vector.attr("d", path);

		  var image = window.raster
				.attr("transform", window.stringify(tiles.scale, tiles.translate))
				.selectAll("image")
				.data(tiles, function(d) { return d; });

		  image.exit().remove();

		  image.enter().append("image")
			  .attr("xlink:href", function(d) { return "http://" + "abc"[d[1] % 3] + ".tile.openstreetmap.org/" + d[2] + "/" + d[0] + "/" + d[1] + ".png"; })
			  .attr("x", function(d) { return d[0] * 256; })
			  .attr("y", function(d) { return d[1] * 256; })
			  .attr("width", 256)
			  .attr("height", 256);
		}

		window.stringify = function(scale, translate) {
		  var k = scale / 256, r = scale % 1 ? Number : Math.round;
		  return "translate(" + r(translate[0] * scale) + "," + r(translate[1] * scale) + ") scale(" + k + ")";
		}

		
		this.maps[api] = window.svg;
		this.layers = {};		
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