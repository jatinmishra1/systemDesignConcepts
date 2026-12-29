const BASE_URL = 'http://localhost:3000';
let cursor = null; // the CLIENT remembers it here

do {
  const query = cursor === null ? '' : `&cursor=${cursor}`;
  const res = await fetch(`${BASE_URL}/bookings?limit=100${query}`);
  const { data, pagination } = await res.json();

  console.log(`sent cursor ${cursor}, got ids ${data[0].id} to ${data[data.length - 1].id}`);

  cursor = pagination.nextCursor; // save it for the next request
} while (cursor); // stops on null and on undefined
