# Principle 9: Make errors actionable

## The idea in one line

A good error says what went wrong **and** what to do next.

Think of an ATM:

| Message | Can you act on it? |
| --- | --- |
| "Transaction failed" | No. Try again? Call the bank? |
| "Daily limit is ₹20,000. Enter a smaller amount." | Yes |

## Key concepts

**The parts of an error**

```
409
{
  "error": {
    "code": "NOT_ENOUGH_SEATS",
    "message": "Seats left: 3. Choose 3 or fewer.",
    "details": { "availableSeats": 3 }
  }
}
```

| Part | Who uses it | Can it change? |
| --- | --- | --- |
| status | tools and retry logic. It gives the category. | no |
| `code` | programs. It says exactly what happened. | no |
| `message` | people | yes, you can reword or translate it |
| `details` | programs, as data to act on | only by adding fields |

**4xx or 5xx?**

| | 4xx | 5xx |
| --- | --- | --- |
| Meaning | you messed up | we messed up |
| What the client does | fix the request | wait, then retry |
| What we do | usually nothing | alert the engineers |

In principle 5, `client.js` retries only when there is no reply or a 5xx. It can do that because the status codes are honest.

**Our error codes**

| Status | Code | When |
| --- | --- | --- |
| 400 | `INVALID_SEATS` | seats is 0, -5, text or missing |
| 400 | `INVALID_JSON` | the body is broken JSON |
| 404 | `EVENT_NOT_FOUND` | no such event |
| 404 | `ROUTE_NOT_FOUND` | no such URL |
| 409 | `NOT_ENOUGH_SEATS` | the request is fine, but the seats are gone |
| other 4xx | `BAD_REQUEST` | for example, 413 when the body is too large |
| 500 | `INTERNAL_ERROR` | a bug on our side |

## The important code

**One class for the errors we expect:**

```js
class ApiError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
```

**Throw it from anywhere, even from a helper:**

```js
function findEvent(id) {
  const event = events.find((e) => e.id === Number(id));
  if (!event) {
    throw new ApiError(404, 'EVENT_NOT_FOUND', 'Event not found. Check the id, or list all events with GET /events.');
  }
  return event;
}
```

`throw` stops the whole request. A `return sendError(...)` inside a helper would stop only the helper, and the route would carry on.

**One error handler, placed last:**

```js
app.use((err, req, res, next) => {
  // 1. Our own errors
  if (err instanceof ApiError) {
    return sendError(res, err.status, err.code, err.message, err.details);
  }
```

Next, it handles broken JSON and other 4xx errors from Express. Anything left is a bug on our side:

```js
// 4. A bug on our side: full details go to the log, only an id goes to the client
const requestId = crypto.randomUUID();
console.error(requestId, err);
sendError(res, 500, 'INTERNAL_ERROR', 'Something failed on our side. Please try again later.', { requestId });
```

| | Gets |
| --- | --- |
| Our log | the `requestId`, the full error and the stack trace |
| The client | a short message and the `requestId` |

The `requestId` is like a **complaint number**. The user gives it to support, and we find the exact error in the log.

## Interview questions

**How do you design errors in your API?**
> "Every error has the same shape: the right status class, a stable code for programs, and a clear message for people. 4xx means fix the request, and 5xx means retry later. For 5xx, I log the details with a request id and never send internals to the client."

**Why isn't the status code enough?**
> "One status can mean several things. 409 could be not enough seats, or a payment that was already made. The code tells the client which one, so it can show the right screen."

**Why should clients check the code and not the message?**
> "The message can be reworded or translated at any time. If the app compares text, it breaks. The code stays the same."

**The database is down. What do you return?**
> "A 5xx, because it is our problem. 503 is more exact than 500, since it says the problem is temporary. The client waits and retries with the same idempotency key, so nobody is booked twice."

**What must never appear in an error reply?**
> "Stack traces, SQL and file paths. They don't help the user, and they show an attacker how the system is built."

## Gotchas

- **A wrong message is worse than a vague one.** "Seats are full" for a request with 0 seats sends the user in the wrong direction.
- **Bad input must not become a 500.** The client retries a request that can never work, and engineers get false alerts.
- **The error handler needs all 4 parameters**, even if you don't use `next`. With 3, Express treats it as normal middleware.
- **The error handler goes last**, after the routes and the catch-all.
- **Async errors:** Express 5 passes them to the error handler. In Express 4 you must catch them and call `next(err)`.
- **429 is a 4xx that you can retry**, but only after the time in `Retry-After` (principle 7).

## Important discussions

**Someone books 0 seats. Is it "seats are full"?**
No. These are two different problems:

| | 0 seats | 10 seats when 3 are left |
| --- | --- | --- |
| What is wrong? | the request | the request is fine, but the event can't take it |
| Reply | 400 `INVALID_SEATS` | 409 `NOT_ENOUGH_SEATS` |
| Helpful details | which field, and what is accepted | how many seats are left |

**What happened to the broken JSON problem from principle 3?**
Broken JSON gave an HTML page with a stack trace, because `express.json()` fails before any route runs. The error handler now catches it and replies with `INVALID_JSON` in our own shape.

**How can I see a 500?**
Open `GET /bug`. It has a real `TypeError`. Compare the reply with the log: the same `requestId` is in both.

## Quick self-test

1. Improve this error: `{ "error": "Invalid" }`, sent when seats is -5.
2. Which part should the app check to show a seat picker: status, code or message?
3. `POST` with a missing body gives a 500. Name two bad results.
4. What goes in the log for a 500, and what goes to the client?
5. Your error handler is `(err, req, res) => { ... }`, and it never runs as an error handler. Why?
6. The database is down for a minute. Which status, and what should the client do?

<br><br><br>

### Answers

1. 400 with the code `INVALID_SEATS`, the message "seats must be a whole number above 0" and the details `{ "field": "seats" }`.
2. The code.
3. The client retries for nothing, and engineers get a false alert. It should be a 400.
4. The log gets the full error and the `requestId`. The client gets a short message and the same `requestId`.
5. It has 3 parameters. Express needs 4.
6. 503. Wait, then retry with the same idempotency key.
