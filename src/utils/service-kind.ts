// Psychological tests (MMPI-2, Conners, Stanford-Binet…) are told apart by their names.
const testName = /assessment|\btests?\b|scales?\b|inventory|اختبار|مقياس|مقاييس|تقييم/i

export function isTestService(name: string) {
  return testName.test(name)
}
