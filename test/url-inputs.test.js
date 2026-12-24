'use strict';
// URL inputs are fetched by contourist itself: the SVG equals the one traced from the same bytes,
// and request headers do not follow a redirect to another origin. Two local servers stand in for
// two origins (different ports are different origins).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const potrace = require('../js/index.js');
const { pngBuffer, SQUARE } = require('./helpers');

let png;
let imageServer;
let redirectServer;
let imageOrigin;
let redirectOrigin;
const seenAuthorization = [];

function listen(handler) {
  const server = http.createServer(handler);
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const origin = (server) => `http://127.0.0.1:${server.address().port}`;

before(async () => {
  png = await pngBuffer(SQUARE);
  imageServer = await listen((req, res) => {
    seenAuthorization.push(req.headers.authorization);
    if (req.url === '/square.png') {
      res.writeHead(200, { 'content-type': 'image/png' });
      res.end(png);
    } else {
      res.writeHead(404, { 'content-type': 'text/html' });
      res.end('<html>not found</html>');
    }
  });
  imageOrigin = origin(imageServer);
  redirectServer = await listen((req, res) => {
    res.writeHead(302, { location: `${imageOrigin}/square.png` });
    res.end();
  });
  redirectOrigin = origin(redirectServer);
});

after(() => {
  imageServer.close();
  redirectServer.close();
});

const traceAsync = (input) =>
  new Promise((resolve, reject) => potrace.trace(input, (err, svg) => (err ? reject(err) : resolve(svg))));

test('a URL string traces to the same SVG as its bytes', async () => {
  assert.equal(await traceAsync(`${imageOrigin}/square.png`), await traceAsync(png));
});

test('a { url, headers } object traces to the same SVG as its bytes', async () => {
  const svg = await traceAsync({ url: `${imageOrigin}/square.png`, headers: { 'x-test': '1' } });
  assert.equal(svg, await traceAsync(png));
});

test('an Authorization header does not follow a redirect to another origin', async () => {
  seenAuthorization.length = 0;
  const svg = await traceAsync({ url: `${redirectOrigin}/go`, headers: { authorization: 'Bearer secret' } });
  assert.equal(svg, await traceAsync(png));
  assert.deepEqual(seenAuthorization, [undefined]);
});

test('a URL whose body is not an image reaches the callback as err', async () => {
  await assert.rejects(traceAsync(`${imageOrigin}/missing.png`), Error);
});

test('a URL nobody answers reaches the callback as err', async () => {
  const closed = await listen(() => {});
  const url = `${origin(closed)}/square.png`;
  await new Promise((resolve) => closed.close(resolve));
  await assert.rejects(traceAsync(url), Error);
});
