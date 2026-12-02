// Standard self-report questionnaires. Each item is answered 0–3
// (not at all, several days, more than half the days, nearly every day).
// Question wording lives in the web app; the server only scores answers.

export const MEASURES = {
  phq9: {
    items: 9,
    // [lowest score of the band, band name]
    bands: [
      [0, 'minimal'],
      [5, 'mild'],
      [10, 'moderate'],
      [15, 'moderately-severe'],
      [20, 'severe'],
    ],
    // Item 9 asks about thoughts of self-harm or being better off dead.
    safetyItem: 9,
  },
  gad7: {
    items: 7,
    bands: [
      [0, 'minimal'],
      [5, 'mild'],
      [10, 'moderate'],
      [15, 'severe'],
    ],
    safetyItem: null,
  },
}

export const MEASURE_IDS = Object.keys(MEASURES)

export function scoreMeasure(measure, answers) {
  const definition = MEASURES[measure]
  const score = answers.reduce((sum, value) => sum + value, 0)
  const severity = definition.bands.filter(([from]) => score >= from).at(-1)[1]
  const safetyAnswer = definition.safetyItem ? answers[definition.safetyItem - 1] : 0
  return { score, severity, safetyAnswer }
}
