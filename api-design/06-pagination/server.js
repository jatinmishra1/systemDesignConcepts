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
  const page = Number(req.query.page ?? 1);
  const requestedLimit = Number(req.query.limit ?? DEFAULT_LIMIT);

  // A. Check the input
  if (!Number.isInteger(page) || page <= 0 || !Number.isInteger(requestedLimit) || requestedLimit <= 0) {
    return sendError(res, 400, 'INVALID_PAGINATION', 'page and limit must be whole numbers above 0');
  }

  const limit = Math.min(requestedLimit, MAX_LIMIT); // B. cap
  const start = (page - 1) * limit;                  // C. rows to skip
  const data = bookings.slice(start, start + limit); // D. one page

  // E. Reply
  res.status(200).json({ data, pagination: { page, limit, total: bookings.length } });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});