import { ingredientById, recipeById, type Ingredient, type Recipe } from './campDinner'
import {supper} from '../home/supper'

const svgUri = (body: string) =>
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="320" viewBox="0 0 80 80">${body}</svg>`,
  )

const ingredientCache = new Map<string, string>()
const dishCache = new Map<string, string>()

function drawIngredientSvg(item: Ingredient): string {
  switch (item.id) {
    case 'shrimp':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff3e6"/>
        <path d="M54 24c-14-3-28 7-28 21 0 11 9 17 19 15 6-1 9-6 8-11-1-4-6-6-10-4" fill="none" stroke="#ff7c57" stroke-width="11" stroke-linecap="round"/>
        <path d="M53 23l9-5m-7 8l10 1" stroke="#ff5e3a" stroke-width="3.2" stroke-linecap="round"/>
        <path d="M36 33l4 6m-9 4l7 3m-4 9l6-3" stroke="#fff2e2" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="49" cy="23" r="2.2" fill="#4f332c"/>
      `)
    case 'clam':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#edf6f8"/>
        <path d="M18 46c2-16 14-24 22-24s20 8 22 24c-4 9-14 14-22 14s-18-5-22-14z" fill="#89bccd" stroke="#538192" stroke-width="2.5"/>
        <path d="M40 23v34M31 25l4 31M49 25l-4 31M23 32l8 22M57 32l-8 22" stroke="#d9eff5" stroke-width="2" stroke-linecap="round"/>
        <ellipse cx="40" cy="56" rx="10" ry="4" fill="#5e8c9e"/>
      `)
    case 'beef-skewer':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fdf0eb"/>
        <line x1="18" y1="62" x2="62" y2="18" stroke="#c89260" stroke-width="4" stroke-linecap="round"/>
        <rect x="24" y="42" width="14" height="12" rx="4" transform="rotate(-45 31 48)" fill="#a8493b"/>
        <circle cx="41" cy="39" r="6.5" fill="#eb5f56"/>
        <rect x="42" y="24" width="14" height="12" rx="4" transform="rotate(-45 49 30)" fill="#b95645"/>
        <circle cx="34" cy="45" r="2" fill="#f5c690"/>
        <circle cx="51" cy="28" r="2" fill="#f5c690"/>
      `)
    case 'sausage':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff0ea"/>
        <path d="M23 50c4 9 20 12 31 3 8-7 9-19 2-26" fill="none" stroke="#d4634b" stroke-width="14" stroke-linecap="round"/>
        <path d="M29 48l6-4m4 6l6-5m3-5l6-4" stroke="#ffe1cc" stroke-width="2.4" stroke-linecap="round"/>
      `)
    case 'tomato':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff0f0"/>
        <circle cx="34" cy="46" r="14" fill="#ef5b5b"/>
        <circle cx="49" cy="41" r="11" fill="#ff736a"/>
        <ellipse cx="30" cy="41" rx="3.5" ry="2" transform="rotate(-25 30 41)" fill="#ffd1cc"/>
        <ellipse cx="46" cy="36" rx="2.6" ry="1.5" transform="rotate(-25 46 36)" fill="#ffd9d4"/>
        <path d="M34 32c-2-5 1-8 5-7m-5 7c4-4 7-3 9-1m6 0c-1-4 2-6 5-5" fill="none" stroke="#5c9b52" stroke-width="2.8" stroke-linecap="round"/>
      `)
    case 'asparagus':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#eff8ec"/>
        <path d="M26 59L43 22M36 61L52 25M46 60L59 32" stroke="#6db356" stroke-width="6.5" stroke-linecap="round"/>
        <path d="M40 28l5-8 3 8M49 30l5-8 3 8M56 36l4-7 3 7" fill="#4f8f43"/>
      `)
    case 'rosemary':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#edf7ee"/>
        <path d="M24 58C34 48 45 35 55 20" stroke="#5b8e58" stroke-width="3.6" stroke-linecap="round"/>
        <path d="M31 51l-8-4m8 4l3 9m4-16l-9-3m9 3l4 8m4-15l-8-3m8 3l4 8m3-14l-7-3m7 3l3 7" stroke="#6aa868" stroke-width="3.2" stroke-linecap="round"/>
      `)
    case 'garlic-butter':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff8e3"/>
        <rect x="20" y="34" width="38" height="22" rx="6" fill="#ffd966" stroke="#dfaa39" stroke-width="2.5"/>
        <path d="M20 42h38" stroke="#ffe999" stroke-width="3"/>
        <circle cx="51" cy="29" r="9" fill="#fffaf0" stroke="#d8c3a5" stroke-width="2.2"/>
        <path d="M51 20v18m-5-14c1 5 1 9 0 12m10-12c-1 5-1 9 0 12" stroke="#e4d2ba" stroke-width="1.6"/>
        <circle cx="31" cy="45" r="2.2" fill="#67a85b"/>
        <circle cx="41" cy="48" r="2" fill="#67a85b"/>
      `)
    case 'strawberry':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff0f3"/>
        <path d="M40 60c-12-4-19-16-16-27 2-7 8-10 16-10s14 3 16 10c3 11-4 23-16 27z" fill="#f25c78"/>
        <path d="M28 24c4 3 8 3 12 0 4 3 8 3 12 0-4-5-9-6-12-3-3-3-8-2-12 3z" fill="#6ab55d"/>
        <circle cx="33" cy="36" r="1.7" fill="#ffe4b5"/><circle cx="46" cy="37" r="1.7" fill="#ffe4b5"/>
        <circle cx="40" cy="44" r="1.7" fill="#ffe4b5"/><circle cx="35" cy="50" r="1.5" fill="#ffe4b5"/>
        <circle cx="45" cy="49" r="1.5" fill="#ffe4b5"/>
      `)
    case 'shine-muscat':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#f0f9ec"/>
        <path d="M40 16v8" stroke="#7c563a" stroke-width="3" stroke-linecap="round"/>
        <circle cx="33" cy="31" r="8" fill="#8fd168"/><circle cx="47" cy="31" r="8" fill="#9be072"/>
        <circle cx="29" cy="43" r="8" fill="#82c45c"/><circle cx="40" cy="42" r="8.5" fill="#95db6c"/>
        <circle cx="51" cy="43" r="8" fill="#82c45c"/><circle cx="40" cy="54" r="8" fill="#78ba52"/>
      `)
    case 'milk-bread':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff6ea"/>
        <path d="M20 35c0-10 8-14 20-14s20 4 20 14v21a5 5 0 0 1-5 5H25a5 5 0 0 1-5-5V35z" fill="#d99a5b"/>
        <path d="M24 36c0-7 6-10 16-10s16 3 16 10v19a2 2 0 0 1-2 2H26a2 2 0 0 1-2-2V36z" fill="#fff6e5"/>
      `)
    case 'croissant':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff4e4"/>
        <path d="M18 48c3-14 14-22 22-22s19 8 22 22c-6 4-13 5-22 5s-16-1-22-5z" fill="#de944b"/>
        <path d="M29 29c-2 7-2 15 0 23M51 29c2 7 2 15 0 23M40 26v27" stroke="#b97230" stroke-width="2.4" stroke-linecap="round"/>
      `)
    case 'whipped-cream':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff9f0"/>
        <ellipse cx="40" cy="54" rx="20" ry="8" fill="#fff" stroke="#ead4be" stroke-width="2.2"/>
        <ellipse cx="40" cy="45" rx="15" ry="7" fill="#fff" stroke="#ead4be" stroke-width="2"/>
        <path d="M31 40c2-11 9-16 12-19 0 7 6 10 6 18" fill="#fff" stroke="#ead4be" stroke-width="2"/>
      `)
    case 'warm-tea':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff3eb"/>
        <path d="M24 34h26v16c0 7-6 12-13 12s-13-5-13-12V34z" fill="#fff" stroke="#d8b59c" stroke-width="2.5"/>
        <path d="M50 38h5a5 5 0 0 1 0 10h-5" fill="none" stroke="#d8b59c" stroke-width="3"/>
        <ellipse cx="37" cy="34" rx="13" ry="4.5" fill="#c9714d"/>
        <path d="M33 25c-2-3 2-5 0-8m9 8c-2-3 2-5 0-8" stroke="#e2a88a" stroke-width="2.2" fill="none" stroke-linecap="round"/>
      `)
    case 'egg-salad':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fffbe8"/>
        <ellipse cx="40" cy="46" rx="22" ry="13" fill="#fff4c4" stroke="#e5c87a" stroke-width="2.2"/>
        <circle cx="34" cy="43" r="6" fill="#f7cf48"/><circle cx="46" cy="45" r="5.5" fill="#ffd95e"/>
        <circle cx="40" cy="39" r="3" fill="#6fb05d"/>
      `)
    case 'ham-cheese':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff2ee"/>
        <rect x="20" y="34" width="32" height="22" rx="4" transform="rotate(-8 36 45)" fill="#ffcf54" stroke="#e0a932" stroke-width="2"/>
        <ellipse cx="46" cy="44" rx="16" ry="12" fill="#f08580" stroke="#d3625c" stroke-width="2"/>
      `)
    case 'han-noodle':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff2eb"/>
        <path d="M18 38h44l-4 18a7 7 0 0 1-7 5H29a7 7 0 0 1-7-5l-4-18z" fill="#e85d3f"/>
        <ellipse cx="40" cy="38" rx="22" ry="7" fill="#f7b24d"/>
        <path d="M25 38c4-4 8 4 12 0s8 4 12 0 6 3 8 0" fill="none" stroke="#fff3c4" stroke-width="2.8" stroke-linecap="round"/>
      `)
    case 'egg-scallion':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff9e8"/>
        <ellipse cx="36" cy="44" rx="16" ry="13" fill="#fff" stroke="#e3d2bc" stroke-width="2"/>
        <circle cx="36" cy="44" r="7" fill="#ffb703"/>
        <circle cx="52" cy="33" r="4.5" fill="#68b05d"/><circle cx="55" cy="45" r="4" fill="#7ec472"/>
      `)
    case 'tuna-gimbap':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#f2f4f6"/>
        <circle cx="34" cy="44" r="14" fill="#3e4652"/><circle cx="34" cy="44" r="10.5" fill="#fffdf8"/>
        <circle cx="32" cy="42" r="3" fill="#f26b5b"/><circle cx="37" cy="45" r="3" fill="#f5c94c"/><circle cx="33" cy="47" r="2.5" fill="#6eb060"/>
        <circle cx="50" cy="36" r="11" fill="#3e4652"/><circle cx="50" cy="36" r="8" fill="#fffdf8"/>
        <circle cx="49" cy="35" r="2.5" fill="#f5c94c"/><circle cx="52" cy="38" r="2.2" fill="#6eb060"/>
      `)
    case 'fried-dumpling':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff5e6"/>
        <path d="M20 48c2-13 12-20 20-20s18 7 20 20c-6 6-34 6-40 0z" fill="#e6a856" stroke="#c78332" stroke-width="2.2"/>
        <path d="M26 36l4 4m6-7l3 5m7-5l-2 5m8-2l-4 4" stroke="#b97224" stroke-width="2" stroke-linecap="round"/>
      `)
    case 'crispy-chicken':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff4e4"/>
        <path d="M26 48c-5-8-1-20 10-23 11-3 21 3 21 13 0 9-9 16-20 16-5 0-8-2-11-6z" fill="#d9853b"/>
        <path d="M25 50l-7 7" stroke="#fff6e5" stroke-width="6" stroke-linecap="round"/>
      `)
    case 'tteokbokki':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#ffefed"/>
        <ellipse cx="40" cy="45" rx="22" ry="13" fill="#e54d42"/>
        <rect x="25" y="39" width="14" height="6" rx="3" transform="rotate(-18 32 42)" fill="#fff3e2"/>
        <rect x="41" y="42" width="14" height="6" rx="3" transform="rotate(14 48 45)" fill="#fff3e2"/>
        <circle cx="38" cy="38" r="2.4" fill="#6fb05d"/>
      `)
    case 'sparkling-ade':
    case 'iced-coffee':
    case 'lime-mint':
    case 'tropical-syrup':
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#eef9f3"/>
        <path d="M26 24h28l-4 34a4 4 0 0 1-4 4H34a4 4 0 0 1-4-4l-4-34z" fill="${item.accent}" opacity="0.88"/>
        <line x1="45" y1="14" x2="40" y2="34" stroke="#d96b52" stroke-width="3.2" stroke-linecap="round"/>
        <rect x="31" y="31" width="8" height="8" rx="2" fill="#fff" opacity="0.72"/>
        <rect x="41" y="38" width="8" height="8" rx="2" fill="#fff" opacity="0.65"/>
      `)
    default:
      return svgUri(`
        <circle cx="40" cy="40" r="34" fill="#fff7eb"/>
        <circle cx="40" cy="40" r="18" fill="${item.accent}"/>
        <circle cx="34" cy="34" r="5" fill="#fff" opacity="0.35"/>
      `)
  }
}

function drawDishSvg(recipe: Recipe): string {
  const dinner=supper(recipe.id)
  if(dinner)return svgUri(dinner)
  const [c1, c2, c3] = recipe.palette
  if (recipe.cookStyle === 'sandwich') {
    return svgUri(`
      <circle cx="40" cy="40" r="35" fill="#fff6ef"/>
      <ellipse cx="40" cy="54" rx="24" ry="9" fill="#eed7c2" opacity="0.5"/>
      <polygon points="18,48 40,22 62,48" fill="${c1}" stroke="#d9a672" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="40" cy="41" r="6" fill="${c2}"/>
      <circle cx="31" cy="44" r="3.5" fill="${c3}"/>
      <circle cx="49" cy="44" r="3.5" fill="${c3}"/>
    `)
  }
  if (recipe.cookStyle === 'tart') {
    return svgUri(`
      <circle cx="40" cy="40" r="35" fill="#fff5ee"/>
      <ellipse cx="40" cy="48" rx="23" ry="12" fill="${c1}"/>
      <ellipse cx="40" cy="44" rx="19" ry="9" fill="#fff6e6"/>
      <circle cx="33" cy="42" r="5" fill="${c2}"/>
      <circle cx="46" cy="42" r="5" fill="${c3}"/>
      <circle cx="40" cy="36" r="4.5" fill="${c2}"/>
    `)
  }
  if (recipe.cookStyle === 'drink') {
    return svgUri(`
      <circle cx="40" cy="40" r="35" fill="#fff5f0"/>
      <path d="M26 26h28l-4 28a5 5 0 0 1-5 5H35a5 5 0 0 1-5-5l-4-28z" fill="${c1}"/>
      <ellipse cx="40" cy="26" rx="14" ry="4.5" fill="${c2}"/>
      <line x1="47" y1="15" x2="42" y2="30" stroke="${c3}" stroke-width="3" stroke-linecap="round"/>
    `)
  }
  if (recipe.cookStyle === 'ramen') {
    return svgUri(`
      <circle cx="40" cy="40" r="35" fill="#fff3ea"/>
      <path d="M16 37h48l-5 19a7 7 0 0 1-7 5H28a7 7 0 0 1-7-5l-5-19z" fill="#e59a4b"/>
      <ellipse cx="40" cy="37" rx="23" ry="8" fill="${c1}"/>
      <circle cx="36" cy="36" r="6" fill="#fff"/><circle cx="36" cy="36" r="3.2" fill="${c2}"/>
      <circle cx="48" cy="37" r="3" fill="${c3}"/>
      <path d="M31 24c-2-4 2-6 0-9m10 9c-2-4 2-6 0-9m9 9c-2-4 2-6 0-9" stroke="#e5b08c" stroke-width="2.2" fill="none" stroke-linecap="round"/>
    `)
  }
  if (recipe.cookStyle === 'bento') {
    return svgUri(`
      <circle cx="40" cy="40" r="35" fill="#fff6eb"/>
      <rect x="17" y="25" width="46" height="32" rx="8" fill="#d99a62" stroke="#b6753f" stroke-width="2.4"/>
      <rect x="21" y="29" width="18" height="24" rx="4" fill="#fff8ec"/>
      <rect x="42" y="29" width="17" height="11" rx="3" fill="${c2}"/>
      <rect x="42" y="42" width="17" height="11" rx="3" fill="${c3}"/>
      <circle cx="30" cy="41" r="6" fill="${c1}"/>
    `)
  }
  if (recipe.cookStyle === 'pot') {
    return svgUri(`
      <circle cx="40" cy="40" r="35" fill="#fff6eb"/>
      <ellipse cx="40" cy="56" rx="23" ry="8" fill="#d8b99f" opacity="0.45"/>
      <rect x="19" y="33" width="42" height="23" rx="10" fill="#596375"/>
      <rect x="13" y="36" width="8" height="5" rx="2.5" fill="#464f5e"/>
      <rect x="59" y="36" width="8" height="5" rx="2.5" fill="#464f5e"/>
      <ellipse cx="40" cy="34" rx="20" ry="7.5" fill="${c1}"/>
      <circle cx="32" cy="33" r="5" fill="${c2}"/>
      <circle cx="44" cy="35" r="5" fill="${c2}"/>
      <circle cx="38" cy="31" r="3" fill="${c3}"/>
      <path d="M32 22c-2-4 2-6 0-10m9 9c-2-4 2-6 0-10m9 10c-2-4 2-6 0-10" stroke="#e5b899" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    `)
  }
  if (recipe.cookStyle === 'skewer') {
    return svgUri(`
      <circle cx="40" cy="40" r="35" fill="#fff5ea"/>
      <ellipse cx="40" cy="47" rx="26" ry="15" fill="#fffdf8" stroke="#e5cbb3" stroke-width="2.6"/>
      <line x1="20" y1="53" x2="58" y2="33" stroke="#c78f5c" stroke-width="3.2" stroke-linecap="round"/>
      <line x1="22" y1="43" x2="60" y2="25" stroke="#c78f5c" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="30" cy="48" r="5" fill="${c1}"/>
      <circle cx="40" cy="43" r="4.5" fill="${c2}"/>
      <circle cx="49" cy="38" r="5" fill="${c1}"/>
      <circle cx="32" cy="38" r="4.8" fill="${c1}"/>
      <circle cx="42" cy="33" r="4.5" fill="${c3}"/>
      <circle cx="51" cy="29" r="4.8" fill="${c1}"/>
    `)
  }
  if (recipe.cookStyle === 'skillet') {
    return svgUri(`
      <circle cx="40" cy="40" r="35" fill="#fff5ea"/>
      <rect x="55" y="45" width="16" height="6" rx="3" transform="rotate(24 55 45)" fill="#4b4f5c"/>
      <circle cx="38" cy="42" r="22" fill="#4f5463"/>
      <circle cx="38" cy="42" r="18" fill="${c1}"/>
      <circle cx="31" cy="37" r="5.2" fill="${c2}"/>
      <circle cx="44" cy="40" r="5.2" fill="${c2}"/>
      <circle cx="36" cy="48" r="4.5" fill="${c2}"/>
      <circle cx="43" cy="33" r="3" fill="${c3}"/>
      <circle cx="29" cy="47" r="3" fill="${c3}"/>
      <circle cx="39" cy="41" r="2.2" fill="#fff6d6"/>
    `)
  }
  return svgUri(`
    <circle cx="40" cy="40" r="35" fill="#fff6ec"/>
    <ellipse cx="40" cy="44" rx="26" ry="17" fill="#fffdf8" stroke="#e4c8ad" stroke-width="2.6"/>
    <ellipse cx="40" cy="44" rx="20" ry="12" fill="#fff1dd"/>
    <circle cx="31" cy="41" r="6" fill="${c1}"/>
    <circle cx="44" cy="40" r="6" fill="${c2}"/>
    <circle cx="39" cy="48" r="5.5" fill="${c3}"/>
    <circle cx="49" cy="47" r="4.2" fill="${c1}"/>
    <circle cx="28" cy="47" r="3.6" fill="${c3}"/>
  `)
}

export function ingredientImage(itemOrId: Ingredient | string): string {
  const item = typeof itemOrId === 'string' ? ingredientById(itemOrId) : itemOrId
  if (!item) return ''
  if (item.asset) return item.asset
  let cached = ingredientCache.get(item.id)
  if (!cached) {
    cached = drawIngredientSvg(item)
    ingredientCache.set(item.id, cached)
  }
  return cached
}

export function dishImage(recipeOrId: Recipe | string): string {
  const recipe = typeof recipeOrId === 'string' ? recipeById(recipeOrId) : recipeOrId
  if (!recipe) return ''
  if (recipe.dishAsset) return recipe.dishAsset
  let cached = dishCache.get(recipe.id)
  if (!cached) {
    cached = drawDishSvg(recipe)
    dishCache.set(recipe.id, cached)
  }
  return cached
}
