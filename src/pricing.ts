// Keep the original catalogue value for saves created before configurable prices.
const originals = new WeakMap<object, number>()
export function basePrice(item: { price: number }) {
  return originals.get(item) ?? item.price
}
export function setPrice(item: { price: number }, value: number) {
  originals.set(item, basePrice(item))
  item.price = value
}
export function adjustment(item: { price: number }) {
  return item.price - basePrice(item)
}
