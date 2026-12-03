export const QUALITY={
 low:{label:'Low-end',pixelRatio:.7,minRatio:.45,shadows:false,chunks:4,detail:.38,traffic:12,trafficRange:420,mirror:false},
 balanced:{label:'Balanced',pixelRatio:1,minRatio:.75,shadows:true,chunks:6,detail:.65,traffic:24,trafficRange:700,mirror:false},
 high:{label:'High',pixelRatio:1.6,minRatio:1,shadows:true,chunks:9,detail:1,traffic:44,trafficRange:1000,mirror:true}
};
export function adaptiveRatio(current,fps,preset){if(fps<52)return Math.max(preset.minRatio,current-.05);if(fps>62)return Math.min(preset.pixelRatio,current+.025);return current;}
