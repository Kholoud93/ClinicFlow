// Psychological tests (MMPI-2, Conners, Stanford-Binet…) are the services of the "test" kind,
// or told apart by their names, as the clinic's screens do.
const testName = /assessment|\btests?\b|scales?\b|inventory|اختبار|مقياس|مقاييس|تقييم/i

export function isTestService(service) {
  return Boolean(service) && (service.visitType === 'test' || testName.test(service.name ?? ''))
}
