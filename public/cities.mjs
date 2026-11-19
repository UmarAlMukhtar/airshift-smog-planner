export const cities = {
  delhi: ['New Delhi', 28.6139, 77.2090, 183],
  mumbai: ['Mumbai', 19.0760, 72.8777, 121],
  kolkata: ['Kolkata', 22.5726, 88.3639, 154],
  lucknow: ['Lucknow', 26.8467, 80.9462, 167],
  bengaluru: ['Bengaluru', 12.9716, 77.5946, 74],
  chennai: ['Chennai', 13.0827, 80.2707, 94],
  hyderabad: ['Hyderabad', 17.3850, 78.4867, 111],
  kochi: ['Kochi', 9.9312, 76.2673, 68]
};

export function band(aqi) {
  return aqi <= 50 ? ['Good', 'good'] :
    aqi <= 100 ? ['Moderate', 'moderate'] :
    aqi <= 150 ? ['Unhealthy for sensitive groups', 'sensitive'] :
    aqi <= 200 ? ['Unhealthy', 'unhealthy'] :
    aqi <= 300 ? ['Very unhealthy', 'very-unhealthy'] : ['Hazardous', 'hazardous'];
}
