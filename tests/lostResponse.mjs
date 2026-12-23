import assert from 'node:assert/strict'

// Deliver a real request to the server, then lose only its response.
export async function loseReply(page, matches, failures = 1, beforeSend = false, endpoint = '**/api/pair') {
  const attempts = []
  let error
  const route = async (handler) => {
    const data = handler.request().postDataJSON()
    if (!matches(data)) return handler.continue()
    attempts.push(data.requestId)
    if (attempts.length > failures) return handler.continue()
    if (beforeSend) return handler.abort('failed')
    const response = await handler.fetch()
    if (response.status() !== 200) error = 'unexpected status ' + response.status()
    await handler.abort('failed')
  }
  await page.route(endpoint, route)
  return async () => {
    await page.unroute(endpoint, route)
    assert.equal(error, undefined)
    assert.equal(attempts.length, failures + 1)
    assert.ok(attempts[0])
    assert.equal(new Set(attempts).size, 1)
  }
}
