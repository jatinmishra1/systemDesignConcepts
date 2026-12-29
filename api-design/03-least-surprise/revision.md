# Principle 3: Follow the principle of least surprise

## The idea in one line

Use HTTP the way every developer expects, so nobody has to learn your special rules.

## Key concepts

| Expectation | What breaks it |
| --- | --- |
| `GET` never changes data | `GET /bookings/1/cancel` |
| `DELETE` deletes | a deleted booking that still shows up |
| 200 means success | 200 with `{ "success": false }` |
| 4xx means the request is the problem | 500 because a field was missing |
| 5xx means the server is the problem | 400 when our database is down |

**Soft delete is fine.** You can keep the row and mark it as deleted. To the client it must look gone, so `GET` on it returns 404.

**Which code when a payment fails?**

| What happened | Code |
| --- | --- |
| Card declined | 402 |
| Bad input, such as a missing card number | 400 |
| A bug in our server | 500 |
| The payment provider failed or is unavailable | 502 or 503 |

## The important code

**A missing body should be a 400, not a 500:**

```js
const seats = req.body?.seats;
```

With no body, `req.body` is `undefined`. Then `req.body.seats` crashes and the client gets a 500, as if we had failed. With `?.`, `seats` becomes `undefined`, and our normal check returns 400.

**Unknown URLs reply in our usual shape:**

```js
// No route matched, so reply in our usual error shape
app.use((req, res) => {
  sendError(res, 404, 'ROUTE_NOT_FOUND', 'Route not found');
});
```

Express checks routes from top to bottom. This matches **everything**, so it must come after all the routes.

## Interview questions

A good pattern for these answers is **problem, consequence, fix**.

**What is wrong with `GET /bookings/1/cancel`?**
> "GET must not change data. Link previews, browser prefetching and crawlers open GET links on their own, so a booking could be cancelled without anyone clicking. I'd use `DELETE /bookings/1`."

**Why not return 200 with `success: false`?**
> "Clients, retries and monitoring all look at the status code. With 200, a failure looks like a success, so nobody gets an alert. I'd return a real 4xx or 5xx with an error body."

**What is the difference between 4xx and 5xx?**
> "4xx means the client should change the request. 5xx means the server failed, and the same request may work later. That also tells the client whether a retry makes sense."

**A user's card is declined. What do you return?**
> "402 with a clear error code. Our server worked correctly, so it isn't a 500."

## Gotchas

- If the catch-all sits above your routes, every route below it returns 404.
- `req.body?.seats` only prevents the crash. You still need the check that returns 400.
- **Malformed JSON**, such as `{bad`, still gives an HTML error page. The status is correctly 400, but the body isn't our shape. `express.json()` fails before any route runs, and the catch-all doesn't handle errors. We fix this in principle 9.

## Important discussions

**Who opens a GET link without the user?**
Chat apps load a link to show a preview, and browsers prefetch pages to feel faster. Both assume that GET is safe.

**Does DELETE have to remove the row?**
No. Many companies keep it for history or audits. The client only needs to see that it is gone.

## Quick self-test

1. Someone sends a cancel link in a chat app, and it uses `GET`. What can go wrong?
2. A client sends `POST` with no body. Should it get 400 or 500?
3. Where does the `ROUTE_NOT_FOUND` handler go, and why?
4. The payment provider is down. Which codes fit?
5. A soft-deleted booking is requested with `GET /bookings/1`. What do you return?

<br><br><br>

### Answers

1. The app opens the link to build a preview, and the booking is cancelled.
2. 400. The request is the problem.
3. After all the routes, because it matches everything.
4. 502 or 503.
5. 404.
