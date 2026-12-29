# Principle 6: Paginate anything that can grow

## The idea in one line

Never return a whole list. Return one page, with a default size and a maximum size.

## Key concepts

**What goes wrong without pagination?** With 50 rows, nothing. With 5 million rows, everything suffers:

| Part | Problem |
| --- | --- |
| Database | reads millions of rows for one request |
| Server | holds them all in memory and can crash |
| Network | sends a huge response |
| Phone | freezes, and the user sees only the first few rows anyway |

**Two limits:** a **default** (20) for when the client sends nothing, and a **cap** (100) for when it asks for too much.

**Add it from day one.** Clients that expect the full list will break if you start sending pages later.

**Query parameters** come after `?` and are separated by `&`:

```
/bookings?page=3&limit=20
```

Express puts them in `req.query`, always as **text**: `{ page: '3', limit: '20' }`.

### Two ways to paginate

| | Offset | Cursor |
| --- | --- | --- |
| The client says | "give me page 3" | "give me what comes after id 40" |
| Request | `?page=3&limit=20` | `?cursor=40&limit=20` |
| Jump to any page | yes | no, only the next one |
| Far pages | slow | fast, with an index on the id |
| List changes while reading | can repeat or miss items | stays correct |
| Good for | small admin tables, page numbers | feeds, chats, huge or fast-changing lists |

## The important code

### Reading the parameters

```js
const page = Number(req.query.page ?? 1);
const requestedLimit = Number(req.query.limit ?? DEFAULT_LIMIT);
```

`??` gives the default when the value is missing. `Number()` turns the text into a number.

```js
const limit = Math.min(requestedLimit, MAX_LIMIT); // B. cap
```

`?limit=100000` becomes 100.

### Offset (`server.js`)

```js
const start = (page - 1) * limit;                  // C. rows to skip
const data = bookings.slice(start, start + limit); // D. one page
```

`(page - 1)` is the number of pages **before** this one. Multiply by the rows per page, and you get the rows to skip.

With 10 rows and 3 per page:

| page | rows to skip | ids returned |
| --- | --- | --- |
| 1 | (1 - 1) * 3 = 0 | 1, 2, 3 |
| 2 | (2 - 1) * 3 = 3 | 4, 5, 6 |
| 3 | (3 - 1) * 3 = 6 | 7, 8, 9 |
| 4 | (4 - 1) * 3 = 9 | 10 |

In SQL, page 3 with 20 rows per page is:

```sql
SELECT * FROM bookings ORDER BY id LIMIT 20 OFFSET 40;
```

### Cursor (`cursor.js`)

```js
// Take one extra row, only to learn whether there is a next page
const rows = bookings.filter((b) => b.id > cursor).slice(0, limit + 1);
const hasMore = rows.length > limit;
const data = rows.slice(0, limit);
const nextCursor = hasMore ? data[data.length - 1].id : null;
```

- The cursor is the **last id the client saw**.
- We take `limit + 1` rows. If the extra one exists, there is a next page. We don't send it.
- `nextCursor` is the last id we return, or `null` at the end.

With 10 rows and 3 per page:

| Request | Rows taken | ids returned | `nextCursor` |
| --- | --- | --- | --- |
| no cursor | 1, 2, 3, 4 | 1, 2, 3 | 3 |
| `cursor=3` | 4, 5, 6, 7 | 4, 5, 6 | 6 |
| `cursor=6` | 7, 8, 9, 10 | 7, 8, 9 | 9 |
| `cursor=9` | 10 | 10 | `null` |

In SQL, with 20 rows per page:

```sql
SELECT * FROM bookings WHERE id > 40 ORDER BY id LIMIT 21;
```

## Interview questions

**Why paginate from day one?**
> "A list that is fine with 50 rows fails at 5 million. Adding pagination later is a breaking change, because clients already expect the full list. So every list endpoint starts with a default limit and a maximum."

**Offset or cursor?**
> "Offset is simple and lets users jump to a page, so I use it for small admin tables. For feeds, chats and very large lists I use a cursor, because it stays fast and doesn't skip or repeat items when the data changes."

**Why is offset slow on far pages?**
> "The database still reads the rows it skips. Page 50,000 with 20 rows per page reads about a million rows to return 20. A cursor uses the index to go straight to the right place."

**A chat has 1 million messages. How do you load them?**
> "I'd use cursor pagination: `GET /chats/{chatId}/messages?limit=20`. With no cursor, it returns the newest 20. When the user scrolls up, the app sends the oldest message id it has as the cursor, and the server returns the 20 messages before it. New messages don't disturb this, because it follows ids and not positions. The user comes from the token, and I check that they belong to this chat."

Pseudocode:

```
GET /chats/{chatId}/messages?limit=20&cursor=30

user = user from the token
if user is not in this chat: return 403

limit = min(limit or 20, 100)

rows = messages of this chat
       where id < cursor          (skip this line if there is no cursor)
       order by id, newest first
       take limit + 1

hasMore    = rows.length > limit
data       = first `limit` rows
nextCursor = hasMore ? id of the last row in data : null

return { data, pagination: { nextCursor, hasMore } }
```

A list that reads **forward** uses `id > cursor`. A chat that reads **backward** uses `id < cursor`, newest first.

## Gotchas

- **Never calculate `cursor - limit`.** Ids have gaps. With ids 5, 9, 14, 22, 28, 30, a cursor of 30 and a limit of 3:
  - Wrong: ids from 27 to 29 give only 28.
  - Right: `id < 30`, newest first, take 3 gives 28, 22, 14.
- **Too large is not the same as wrong.** Reduce `limit=100000` to 100, but return 400 for `limit=abc` or `limit=-5`.
- **An empty page is 200 with `[]`**, not 404. The list exists, but this page has nothing in it.
- **Sort by something unique.** Two messages can have the same time, and one could be missed. Sort by time **and** id, so the order is always the same.
- **`total` is expensive** on huge tables, because the database has to count the rows. Offset pages often show it. Our cursor reply sends `hasMore` instead.
- Values in `req.query` are text. Use `Number()` before you calculate.
- **A client loop must also stop when `nextCursor` is missing.** `while (cursor !== null)` never ends if the value is `undefined`. Use `while (cursor)`.

## Important discussions

**Does the cursor load data by itself?**
No. The server only answers requests. The **app** decides when to ask for more. With infinite scroll:

1. The app loads the first page and keeps `nextCursor`.
2. The user reaches the end of the list.
3. The app sends a new request with `?cursor=<nextCursor>`.
4. It adds the new rows to the screen, and repeats until `nextCursor` is `null`.

**Who keeps the cursor, and does it make the API stateful?**
The **client** keeps it. The server reads it from `req.query.cursor`, returns `nextCursor`, and stores nothing. You can see this in `client.js`:

```js
cursor = pagination.nextCursor; // save it for the next request
```

The next request does depend on the old reply, but only the client needs to remember it. The server doesn't, because each request carries the cursor. So any server can answer, and a restart changes nothing. The JWT works the same way: the client keeps it and sends it each time.

| | Request | Who remembers your place? |
| --- | --- | --- |
| Stateless (ours) | "give me what comes after id 40" | the client |
| Stateful | "give me the next page" | the server, for every user |

Think of a bookmark. The **reader** keeps it, not the librarian.

> "The server returns nextCursor, the client keeps it and sends it with the next request, so pagination stays stateless."

**How can offset miss an item?**
There are 3 rows per page.

1. You read page 1: ids 1, 2, 3.
2. Someone deletes booking 2. Everything after it moves up by one place.
3. You ask for page 2. The server skips 3 rows, which are now 1, 3, 4.
4. You get 5, 6, 7. **You never see booking 4.**

If a new row is added at the front instead, you see one row **twice**. A cursor asks for "after id 3", so it gives 4, 5, 6 and misses nothing.

**In the chat design, why `/messages` and not `/user`?**
The URL names what you get back, and that is messages (principle 1). The user comes from the token (principle 4).

## Quick self-test

1. `page=5&limit=10`: how many rows are skipped, and which ids come back?
2. `cursor=50&limit=10`: which ids come back, and what is `nextCursor`? (Our list has 250 rows.)
3. Why do we take `limit + 1` rows?
4. What do you return for `limit=100000`, and for `limit=abc`?
5. In a chat, is it `id < cursor` or `id > cursor` when the user scrolls up?
6. You are building an Instagram-style feed. Offset or cursor?

<br><br><br>

### Answers

1. 40 rows are skipped. Ids 41 to 50 come back.
2. Ids 51 to 60, and `nextCursor` is 60.
3. To learn whether there is a next page.
4. 100 rows, because of the cap. For `abc`, a 400.
5. `id < cursor`, because older messages have smaller ids.
6. Cursor. The feed is huge and changes all the time.
