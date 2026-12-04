// Quality presets. View range = fog distance: nothing is drawn past the fog.
// Chromebooks: Low/Balanced use Lambert shading, no shadow maps and 1x pixels;
// the render scale adapts downward if the frame rate drops.
export const QUALITY = {
  low: { label: 'Low', pixelRatio: 1, minRatio: .7, antialias: false, fogFar: 560, detail: .45, shadows: false, carKind: 'lambert', trafficRange: 540, clouds: false, liteCar: true, density: 1 },
  balanced: { label: 'Balanced', pixelRatio: 1, minRatio: .8, antialias: true, fogFar: 820, detail: .75, shadows: false, carKind: 'lambert', trafficRange: 780, clouds: true, liteCar: false, density: 1 },
  high: { label: 'High', pixelRatio: 1.5, minRatio: 1, antialias: true, fogFar: 1250, detail: 1, shadows: true, carKind: 'standard', trafficRange: 1100, clouds: true, liteCar: false, density: 1 },
};
// Traffic density in cars per km per lane.
export const DENSITY = { light: 6.5, busy: 10.5, heavy: 15 };
