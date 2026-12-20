/** Portable v2 contract (docs/ENGINE.md). No UI, browser APIs, storage, network, or hidden defaults. */
export const energyUnits = ['kcal/100g', 'kJ/100g', 'kcal/kg', 'kJ/kg'];
export const chronicMedicalFlags = ['ckd', 'diabetes', 'hyperthyroid', 'gi', 'pancreatitis', 'urinary', 'cancer', 'prescription-diet', 'other'];
export const acuteMedicalFlags = ['hepatic-lipidosis', 'hospitalised', 'not-eating', 'clinical-signs'];
export const medicalFlags = [...chronicMedicalFlags, ...acuteMedicalFlags];
/** Optional picture for a cat; display names are `icon.*` in shared/messages.json. Keep identical to Swift `CatIcon`. */
export const catIcons = ['moon', 'scale', 'dango', 'stripes', 'bolt', 'paw', 'fish', 'yarn', 'star', 'heart', 'leaf', 'bow'];
