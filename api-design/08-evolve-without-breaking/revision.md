# Principle 8: Evolve without breaking clients

## The idea in one line

You can't force clients to update, so new servers must keep working with old apps.

## Key concepts

Old mobile apps stay on phones for years. If the server renames `name` to `title`, an old app still reads `event.name` and shows `undefined`.

**One test for every change:** will last year's app still work, unchanged?

| Safe | Breaking |
| --- | --- |
| add a new field to the response | rename a field |
| add a new **optional** input | remove a field |
| | change a field's type (`500` to `"500"`) |
| | change a field's **meaning** |
| | add a new **required** input |

**A changed meaning is the most dangerous.** Nothing crashes, so nobody notices. Examples: a price changes from rupees to paise, or a time changes from Indian time to UTC.

### First choice: add, don't change

| You want to | Do this |
| --- | --- |
| rename `name` to `title` | send **both** |
| ask for a new input | make it optional |
| send the date in UTC | add `dateUtc` and keep `date` |

### Second choice: a new version

Use a version when you can't avoid breaking something.

| | URL version | Header version |
| --- | --- | --- |
| Looks like | `/v2/events` | `API-Version: 2` |
| Good | easy to see, test and explain | the URL stays the same |
| Bad | the URL changes with each version | easy to miss, harder to test in a browser |

The URL version is the common default.

### Retiring v1

1. **Announce** an end date.
2. Send the **`Sunset` header** with that date on every v1 reply.
3. **Measure** who still uses v1, and contact them.
4. Switch it off and return **410 Gone**.

## The important code

**One source of data, and one small translator per version:**

```js
const toV1 = (e) => ({ id: e.id, name: e.title, availableSeats: e.availableSeats });
const toV2 = (e) => ({ id: e.id, title: e.title, city: e.city, availableSeats: e.availableSeats });
```

Both versions read the same `events` array. Two separate arrays would drift apart, like the bookings on our two servers in principle 4.

**A router for each version:**

```js
const v1 = express.Router();

v1.use((req, res, next) => {
  res.set('Sunset', 'Fri, 31 Dec 2027 23:59:59 GMT'); // when v1 will be switched off
  console.log(`v1 used: ${req.method} ${req.path}`);  // measure how much v1 is still used
  next();
});

v1.get('/events', (req, res) => {
  sendData(res, 200, events.map(toV1));
});
```

The middleware is on `v1`, so it runs only for v1 requests.

**Connect the routers to the app:**

```js
app.use('/v1', v1);
app.use('/v2', v2);
```

The same event in both versions:

```
GET /v1/events/1  ->  { "data": { "id": 1, "name": "Delhi Concert", "availableSeats": 500 } }
GET /v2/events/1  ->  { "data": { "id": 1, "title": "Delhi Concert", "city": "Delhi", "availableSeats": 500 } }
```

## Interview questions

**How do you change an API without breaking clients?**
> "I can't force old mobile apps to update, so I avoid breaking changes. Adding fields is safe, but renaming, removing or changing a field's meaning isn't. If I must break something, I add `/v2` and keep `/v1` running on the same data. I announce an end date, measure usage, and then switch it off."

**URL or header versioning?**
> "I use the URL by default, because it is easy to see, test and route. A header keeps the URL the same, but it is easier to miss."

**How do you support two versions without writing everything twice?**
> "Both versions share the same data and logic. Each has only a small function that turns the data into its own response shape."

**How do you know when it is safe to switch off v1?**
> "I measure its usage by client, for example by API key or app version. I contact the ones still using it, and switch it off after the announced date."

## Gotchas

- **Adding `city` alone doesn't need v2.** A new field is safe. The rename from `name` to `title` is what needs it.
- **The `Sunset` header only announces the date.** Nothing switches off by itself.
- **Our log counts v1 calls, but it doesn't say who made them.** A real system also records the client.
- **`/events` without a version gives 404** in our API.
- **`app.use('/v1', v1)` must come before the catch-all.** Otherwise every v1 request gets a 404.

## Important discussions

**Why `express.Router()` and not just `app.get`?**
`app.get('/v1/events', ...)` works too. But a router is a **group** of routes:

- The prefix is written once.
- Middleware can cover only that group, like `Sunset` for v1.
- In real projects, each resource can have its own router in its own file.

**What does `app.use('/v1', v1)` do?**
It connects the router to the app. This is called **mounting**. Express removes `/v1` before it passes the request on:

| The client asks for | The router sees |
| --- | --- |
| `/v1/events` | `/events` |
| `/v1/events/1` | `/events/1` |

That is why the routes inside say `/events`, and why our log prints no `/v1`.

Think of a building. `app` is the main gate, and each router is a floor. The gate sends you to the right floor, and the floor finds the room.

**Why are those lines near the end?**
- `v1` is a `const`, so it must be created before you use it. Otherwise you get `Cannot access 'v1' before initialization`.
- They must come before the catch-all.
- The order of v1 and v2 between themselves doesn't matter.

**Why is adding `imageUrl` safe?**
Old apps **ignore** fields they don't know. The server doesn't filter anything for them. It sends the new field to everyone.

## Quick self-test

Safe or breaking? Say why.

1. You add `imageUrl` to the event response.
2. `availableSeats` changes from `500` to `"500"`.
3. `phoneNumber` becomes required when booking.
4. `date` has the same name and format, but is now in UTC instead of Indian time.

Then answer:

5. You want to rename `name` to `title` without a new version. How?
6. Why do both versions read the same `events` array?
7. Inside the v1 router, why is the route `/events` and not `/v1/events`?

<br><br><br>

### Answers

1. Safe. Old apps ignore the new field.
2. Breaking. The type changed, so `"500" + 1` gives `"5001"` and not `501`.
3. Breaking. Old apps don't send it, so their bookings get a 400.
4. Breaking, and hard to notice. Times are wrong by 5 hours 30 minutes, and nothing crashes. Add `dateUtc` instead.
5. Send both fields.
6. So they can't drift apart. Only the shape of the reply is different.
7. Express removes `/v1` when it passes the request to the router.
