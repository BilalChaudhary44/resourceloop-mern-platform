const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

const parsePagination = (query = {}) => {
  const parsedLimit = parseInt(query.limit, 10);
  const parsedPage = parseInt(query.page, 10);
  const limit = Number.isFinite(parsedLimit)
    ? Math.min(Math.max(parsedLimit, 1), MAX_LIMIT)
    : DEFAULT_LIMIT;
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  return { page, limit, skip: (page - 1) * limit };
};

const paginationMeta = (totalItems, page, limit) => {
  const totalPages = Math.max(Math.ceil(totalItems / limit), 1);
  return {
    currentPage: Math.min(page, totalPages),
    totalPages,
    totalItems,
    limit
  };
};

module.exports = { parsePagination, paginationMeta };
