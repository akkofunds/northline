# Alpenpass terrain

The road is fictional. Its valleys and passes reshape an elevation sample from the Valais Alps.

- [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) by Mapzen, accessed 2026-12-20. Europe terrain data produced using Copernicus data and information funded by the European Union – EU-DEM layers. Global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey. [Provider credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
- The 1024 × 1024 elevation raster combines the 16 Terrarium PNGs from `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/{x}/{y}.png` for x = 2134…2137, y = 1455…1458. For each source pixel, round `256*R + G + B/256 - 32768` to metres. Store the quotient and remainder after division by 32 as red and green in a lossless RGB PNG. Blue is zero.
- [Rock Face 03](https://polyhaven.com/a/rock_face_03) by Dario Barresi and Rico Cilliers and [Aerial Grass Rock](https://polyhaven.com/a/aerial_grass_rock) by Rob Tuytel, [Poly Haven CC0](https://polyhaven.com/license). The 2K diffuse maps were resized to 1536 and 1024 pixels respectively and encoded as WebP at quality 87. The terrain shader combines these at different scales and angles.
