import { createHash } from 'node:crypto'
export const image = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA'
export const betaKey = (name) => 'synthetic-test-only-' + name
export const invites = (...names) =>
  names
    .map((name) =>
      createHash('sha256')
        .update(name + ':' + betaKey(name))
        .digest('hex'),
    )
    .join(',')
