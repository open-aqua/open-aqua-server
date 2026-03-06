/**
 * parameters.js — Marine aquarium parameter definitions, units, and thresholds
 */

export const PARAMETERS = {
    ph:          { name: 'pH',              unit: 'pH',  optimal: [7.8, 8.5],    critical: [7.4, 8.8]   },
    temperature: { name: 'Temperature',     unit: '°C',  optimal: [24.0, 26.5],  critical: [22.0, 29.0] },
    salinity:    { name: 'Salinity',        unit: 'ppt', optimal: [33.0, 36.0],  critical: [30.0, 40.0] },
    sg:          { name: 'Specific Gravity', unit: 'SG', optimal: [1.023, 1.026], critical: [1.020, 1.028] },
    calcium:     { name: 'Calcium',         unit: 'ppm', optimal: [380, 450],    critical: [320, 500]   },
    alkalinity:  { name: 'Alkalinity',      unit: 'dKH', optimal: [7.0, 11.0],   critical: [5.0, 14.0]  },
    magnesium:   { name: 'Magnesium',       unit: 'ppm', optimal: [1250, 1350],  critical: [1100, 1500] },
    phosphate:   { name: 'Phosphate',       unit: 'ppm', optimal: [0.01, 0.1],   critical: [0.0, 0.5]   },
    nitrate:     { name: 'Nitrate',         unit: 'ppm', optimal: [0.5, 5.0],    critical: [0.0, 25.0]  },
    nitrite:     { name: 'Nitrite',         unit: 'ppm', optimal: [0.0, 0.0],    critical: [0.0, 0.1]   },
    ammonia:     { name: 'Ammonia',         unit: 'ppm', optimal: [0.0, 0.0],    critical: [0.0, 0.25]  },
    potassium:   { name: 'Potassium',       unit: 'ppm', optimal: [380, 420],    critical: [350, 450]   },
    strontium:   { name: 'Strontium',       unit: 'ppm', optimal: [8, 10],       critical: [6, 14]      },
    iodine:      { name: 'Iodine',          unit: 'ppm', optimal: [0.04, 0.08],  critical: [0.02, 0.12] },
    silicate:    { name: 'Silicate',        unit: 'ppm', optimal: [0.0, 0.5],    critical: [0.0, 2.0]   },
    orp:         { name: 'ORP',             unit: 'mV',  optimal: [300, 450],    critical: [200, 500]   },
};

export const VALID_PARAMETERS = Object.keys(PARAMETERS);

export const VALID_UNITS = [...new Set(Object.values(PARAMETERS).map(p => p.unit))];

export const CHANGELOG_CATEGORIES = [
    'note', 'water_change', 'dosing', 'equipment',
    'livestock', 'issue', 'maintenance', 'observation',
];

export const AQUARIUM_TYPES = [
    'reef', 'fish_only', 'nano_reef', 'soft_coral',
    'lps', 'sps', 'mixed_reef', 'lagoon',
];

export function getParameterStatus(parameter, value) {
    const p = PARAMETERS[parameter];
    if (!p) return 'unknown';
    if (value >= p.optimal[0] && value <= p.optimal[1]) return 'optimal';
    if (value >= p.critical[0] && value <= p.critical[1]) return 'warning';
    return 'critical';
}
