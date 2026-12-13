export function parsePagination(query) {
  const page = Math.max(1, Number(query.page) || 1)
  // Up to 500 a page: a clinic's few thousand patients load in a handful of requests, not dozens.
  const limit = Math.min(500, Math.max(1, Number(query.limit) || 20))
  const skip = (page - 1) * limit
  return { page, limit, skip }
}

export function buildMeta({ page, limit, total }) {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  }
}
