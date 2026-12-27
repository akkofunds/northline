"""Encode upper hemispheres of the three 4K Poly Haven panoramas.
blender -b -P scripts/bake-sky.py -- /path/to/hdrs
Writes 4096 x 1024 RGB buffers beside the inputs for scripts/pack-skies.mjs.
"""
from pathlib import Path
import sys
import bpy
import numpy as np

base = Path(sys.argv[-1]).resolve()
for name, label in [('kloofendal_48d_partly_cloudy_puresky','midday'),('kloppenheim_06_puresky','evening'),
                    ('overcast_soil_puresky','overcast')]:
    img = bpy.data.images.load(str(base / (name+'_4k.hdr')))
    w, h = img.size
    assert (w,h)==(4096,2048)
    data = np.empty(w*h*4, dtype=np.float32)
    img.pixels.foreach_get(data)
    sky = data.reshape(h,w,4)[::-1][:h//2,:,:3]
    # Enough headroom for silver linings. Leave the very bright disc
    # to the directional sun rather than clipping each cloud to white.
    encoded = np.log2(1+8*np.maximum(0,sky))/7
    np.rint(255*np.clip(encoded,0,1)).astype(np.uint8).tofile(base / (label+'.rgb'))
    bpy.data.images.remove(img)
