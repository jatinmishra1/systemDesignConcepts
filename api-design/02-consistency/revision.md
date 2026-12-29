# Principle 2: Be consistent everywhere

## The idea in one line

Someone who has used one of your endpoints should be able to guess the rest.

## Key concepts

| Be consistent in | Inconsistent | Consistent |
| --- | --- | --- |
| Names | `/events`, `/booking` | `/events`, `/bookings` |
| Field style | `eventId`, `user_id` | `eventId`, `userId` |
| Parameters | `?status=paid`, `?state=paid` | `?status=paid` everywhere |
| Errors | `{ "error": "..." }`, `{ "message": "..." }` | one error shape |

`camelCase` and `snake_case` are both fine. Mixing them is not. We use `camelCase`.

**Our one response shape**

```
Success:  { "data": ... }
Error:    { "error": { "code": "EVENT_NOT_FOUND", "message": "Event not found" } }
```

- `code` is for **programs**. It stays the same, so client code can check it.
- `message` is for **people**. You can reword it without breaking anyone.

| Status | Our codes |
| --- | --- |
| 400 | `INVALID_SEATS` |
| 404 | `EVENT_NOT_FOUND`, `BOOKING_NOT_FOUND` |
| 409 | `NOT_ENOUGH_SEATS` |

## The important code

**Helpers:** the shape lives in one place, so no route can get it wrong.

```js
function sendData(res, status, data) {
  res.status(status).json({ data });
}

function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}
```

**Filters that combine:** start with everything, and let each filter narrow the list.

```js
const { eventId, userId } = req.query;
let result = bookings;

if (eventId !== undefined) {
  result = result.filter((b) => b.eventId === Number(eventId));
}

if (userId !== undefined) {
  result = result.filter((b) => b.userId === Number(userId));
}
```

`/bookings?eventId=1&userId=5` applies both. With no filter, you get the whole list.

**find, filter and splice**

| Method | Returns | If nothing matches | Changes the array? |
| --- | --- | --- | --- |
| `find` | the first matching item | `undefined` | no |
| `filter` | a new array of all matches | `[]` | no |
| `splice` | an array of the removed items | takes a position, not a test | **yes** |

`findIndex` gives the position that `splice` needs, or `-1` if nothing matches.

## Interview questions

**How do you keep an API consistent?**
> "I use one naming style, the same query parameters and one response format on every endpoint, so clients can handle every response the same way."

**Why have both a code and a message in an error?**
> "The code is stable, so the app can act on it, for example by showing a seat picker on `NOT_ENOUGH_SEATS`. The message is for people, and its wording can change."

**A filter matches nothing. 404 or 200?**
> "200 with an empty list. The list exists, it is just empty. I use 404 when the resource named in the path doesn't exist."

## Gotchas

- `/bookings?eventId=99` gives **200 with `[]`**. `/events/99` gives **404**.
- 204 has **no body**, so `DELETE` doesn't use `sendData`.
- Query values are text too, so use `Number(eventId)`.
- An empty array is truthy in JavaScript. `if (!result)` never catches an empty list. Use `result.length === 0`.
- `const` stops you giving a variable a new value. `result` changes, so it needs `let`.

## Important discussions

**Is wrapping success in `data` a rule?**
No. Many companies don't do it. What matters is choosing one format and keeping it.

**Our own code was inconsistent.**
In principle 1 we had both `'event not found'` and `'Event not found'`. Small differences like this slip in when each route writes its own errors. Helpers prevent them.

## Quick self-test

1. Which part of an error should client code check, `code` or `message`?
2. What do `find` and `filter` each return when nothing matches?
3. What does `GET /bookings?userId=99` return if user 99 has no bookings?
4. Payments filter with `?status=paid`. What should bookings use to filter by status?
5. Why write `sendError` once instead of building the error in each route?

<br><br><br>

### Answers

1. `code`. The message can change.
2. `find` gives `undefined`, and `filter` gives `[]`.
3. 200 with `{ "data": [] }`.
4. `?status=...`, the same name.
5. The format lives in one place, so every route matches, and a change is made once.
