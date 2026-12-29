import express from 'express';

const app = express();
const PORT = 3000;

// One set of data, shared by both versions
const events = [
  { id: 1, title: 'Delhi Concert', city: 'Delhi', availableSeats: 500 },
  { id: 2, title: 'Mumbai Concert', city: 'Mumbai', availableSeats: 800 },
];

function sendData(res, status, data) {
  res.status(status).json({ data });
}

function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

// Each version has its own response shape.
// v2 renamed name to title, which would break v1 clients.
const toV1 = (e) => ({ id: e.id, name: e.title, availableSeats: e.availableSeats });
const toV2 = (e) => ({ id: e.id, title: e.title, city: e.city, availableSeats: e.availableSeats });

// Version 1: old clients keep using it until the sunset date
const v1 = express.Router();

v1.use((req, res, next) => {
  res.set('Sunset', 'Fri, 31 Dec 2027 23:59:59 GMT'); // when v1 will be switched off
  console.log(`v1 used: ${req.method} ${req.path}`);  // measure how much v1 is still used
  next();
});

v1.get('/events', (req, res) => {
  sendData(res, 200, events.map(toV1));
});

v1.get('/events/:id', (req, res) => {
  const event = events.find((e) => e.id === Number(req.params.id));
  if (!event) {
    return sendError(res, 404, 'EVENT_NOT_FOUND', 'Event not found');
  }
  sendData(res, 200, toV1(event));
});

// Version 2: new clients use this
const v2 = express.Router();

v2.get('/events', (req, res) => {
  sendData(res, 200, events.map(toV2));
});

v2.get('/events/:id', (req, res) => {
  const event = events.find((e) => e.id === Number(req.params.id));
  if (!event) {
    return sendError(res, 404, 'EVENT_NOT_FOUND', 'Event not found');
  }
  sendData(res, 200, toV2(event));
});

// The version is the first part of the URL
app.use('/v1', v1);
app.use('/v2', v2);

// No route matched, so reply in our usual error shape
app.use((req, res) => {
  sendError(res, 404, 'ROUTE_NOT_FOUND', 'Route not found');
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
