// Vérifie que fr.json et en.json ont exactement les mêmes clés (règle du projet).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

function flatten(object, prefix = '') {
  return Object.entries(object).flatMap(([key, value]) =>
    value !== null && typeof value === 'object' ? flatten(value, `${prefix}${key}.`) : [`${prefix}${key}`],
  )
}

function load(lang) {
  const file = fileURLToPath(new URL(`../src/i18n/locales/${lang}.json`, import.meta.url))
  return new Set(flatten(JSON.parse(readFileSync(file, 'utf8'))))
}

const fr = load('fr')
const en = load('en')
const onlyFr = [...fr].filter((k) => !en.has(k))
const onlyEn = [...en].filter((k) => !fr.has(k))

if (onlyFr.length === 0 && onlyEn.length === 0) {
  console.log(`i18n : ${fr.size} clés identiques en fr et en.`)
} else {
  for (const k of onlyFr) console.error(`Manque dans en.json : ${k}`)
  for (const k of onlyEn) console.error(`Manque dans fr.json : ${k}`)
  process.exit(1)
}
