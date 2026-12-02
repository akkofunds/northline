// Smooth, deterministic bends shared by scenery, traffic and all convoy clients.
export const roadX=s=>105*Math.sin(s/410)+62*Math.sin(s/237)-.518*dampStart(s);
function dampStart(s){return 170*Math.tanh(s/170);}
export const roadSlope=s=>105/410*Math.cos(s/410)+62/237*Math.cos(s/237)-.518/(Math.cosh(s/170)**2);
export const roadHeading=s=>Math.atan(roadSlope(s));
