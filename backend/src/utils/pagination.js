const parsePagination = (
  query = {},
  { defaultLimit = 20, maxLimit = 100, optional = false } = {}
) => {
  const hasPagination =
    query.page !== undefined || query.limit !== undefined;

  if (optional && !hasPagination) {
    return null;
  }

  const page = query.page === undefined ? 1 : Number(query.page);
  const limit =
    query.limit === undefined ? defaultLimit : Number(query.limit);

  const skip = (page - 1) * limit;

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > maxLimit ||
    !Number.isSafeInteger(skip)
  ) {
    return {
      error: `Invalid pagination. Page must be positive and limit must be between 1 and ${maxLimit}.`,
    };
  }

  return {
    page,
    limit,
    skip,
  };
};

module.exports = parsePagination;