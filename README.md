# GOLFFELLAS World Tour

A MexGaming game. Fly the tour jet over a pixel world map, land at any golf course on Earth and play its real holes with the crew: Big Jesse, Brandon, Load, Eric, Weezy, Lil Jesse, Max, Matt, Pablo, Jerald, Allen, Christian, Joel, Zach and Curtis.

Plain HTML, CSS and JavaScript. No build step.

## How it plays

- **World map:** drag to fly, tap a flag, search any course, tap *Surprise me*, or look for courses below the plane. The course loads while you fly.
- **Play a round:** 3 holes, 9 or 18, up to 15 golfers.
- **Season:** 6 or 10 stops around the world with points for the whole crew. You play each stop in a small group, the rest of the field is simulated, majors pay double and the final pays triple. Rules are in `season.js`.
- **Cart Dash:** race carts on the course's own holes.
- **Golf Adventure:** ring shots on every hole.
- **Practice:** any hole.
- **Passport:** finish a round to stamp it. Best scores are kept on the device.
- **Home course:** Rancho Vista, all 18 holes built in, no connection needed.

## Where the courses come from

- `world.js` finds courses with Photon and Nominatim, then builds holes from OpenStreetMap data served by public Overpass servers. Courses with only an outline mapped get nine made-up holes inside it, and the game says so. These are free community servers with fair-use limits, so a busy launch would need its own server.
- The famous stops can load from `data/courses`, saved copies of the same map data. The *Save famous courses* job (Actions tab) runs `tools/fetch_courses.mjs`, skips what is already saved, and lists what it found in `data/courses/report.json`. That data stays under the OpenStreetMap license (ODbL).
- `env.js` picks turf, trees, houses and season from two years of climate data, and draws the skyline from real elevation.
- Weather, time and wind are live for each course, from Open-Meteo.
- `data/vista.js` (Rancho Vista) is built by `tools/import_vista.py`.
- `tour.js` holds the map, the famous stops and the passport.

- `adventure.js` holds the rules for the Golf Adventure side games: Bingo Bango Bongo, Wolf, Three-Club Challenge, Worst Ball and Tee-Box Croquet.
- `tools/make_adventure_banners.py` draws the Golf Adventure banners and menu scenery from the Mode Select art and the crew sprites.
- `app.js` and `sw.js` make it installable: the Add to Home Screen button, and a copy kept on the phone for playing with no signal.
- `light.js` is the lighting engine: procedural noise, normal, roughness and occlusion maps per surface, a high-range sky that lights the water, planar reflections, soft shadows, light through leaves, relit golfers (`tools/add_golfer.py` adds a new one from an art pack), sun shafts, motion blur, motes and a colour grade per kind of course. The pause menu has a Rich lighting switch, and it steps down by itself if a device runs slow.
- Walls, fences and hedges come from OpenStreetMap too. `whole.js` cuts them into panels with openings at paths and lines of play; the ball bounces off them and carts stop at them.
- `life.js` draws birds, petals, leaves, fireflies, northern lights, the Cart Dash countdown and the win fireworks, with art packed from pixelfx by `tools/make_pixelfx.py`.

Keep the OpenStreetMap credit in the search box, round setup and pause menu.

## Run it locally

```sh
python3 -m http.server 8000
```

## Credits

See [CREDITS.txt](CREDITS.txt).

## One connected course

`whole.js` puts every hole of a course on one shared piece of ground: terrain, hills, trees, houses and flags. Neighboring holes are really there, balls and carts can reach them, and a cart ride links each green to the next tee.
