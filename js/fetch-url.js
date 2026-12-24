'use strict';
// Fetches an image URL with Node's fetch. Jimp 0.14 would fetch it through phin and, on a redirect,
// send the same request headers to the new location whatever its origin; fetch drops credentials
// on a redirect to another origin. As in Jimp, the body is used whatever the status, so a page that
// is not an image fails where Jimp's would: at decoding.

/** Calls `done(err, bytes)` once with the response body of `url`. */
function fetchBytes(url, headers, done) {
  fetch(url, { headers, redirect: 'follow' })
    .then((response) => response.arrayBuffer())
    .then(
      (body) => queueMicrotask(() => done(null, Buffer.from(body))),
      (err) => queueMicrotask(() => done(err instanceof Error ? err : new Error(String(err)))),
    );
}

module.exports = { fetchBytes };
