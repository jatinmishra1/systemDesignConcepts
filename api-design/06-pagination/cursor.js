import express from 'express';

const app = express();
const PORT = 3000;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

// 250 sample bookings, with ids 1 to 250
const bookings = Array.from({ length: 250 }, (_, i) => ({
  id: i + 1, eventId: 1, userId: 7, seats: 2,
}));

function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

app.get('/bookings', (req, res) => {
  const cursor = Number(req.query.cursor ?? 0); // last id the client saw
  const requestedLimit = Number(req.query.limit ?? DEFAULT_LIMIT);

  if (!Number.isInteger(cursor) || cursor < 0 || !Number.isInteger(requestedLimit) || requestedLimit <= 0) {
    return sendError(res, 400, 'INVALID_PAGINATION', 'cursor or limit is not valid');
  }

  const limit = Math.min(requestedLimit, MAX_LIMIT);

  // Take one extra row, only to learn whether there is a next page
  const rows = bookings.filter((b) => b.id > cursor).slice(0, limit + 1);
  const hasMore = rows.length > limit;
  const data = rows.slice(0, limit);
  const nextCursor = hasMore ? data[data.length - 1].id : null;

  res.status(200).json({ data, pagination: { nextCursor, hasMore } });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});