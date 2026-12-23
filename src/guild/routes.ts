import { gate, mapAt, missions } from './world'

type GuildRoute = {
  page: '' | 'book' | 'journal' | 'map' | 'trial' | 'redirect'
  id: number
  arg?: string
  redirect?: string
  locked?: number
}

// React Router has already decoded the wildcard, including spaces in spell names.
export function guildRoute(path: string, unlocked: number): GuildRoute {
  const [page, arg, ...rest] = path.replace(/\/$/, '').split('/')
  const fallback: GuildRoute = { page: 'redirect', id: unlocked, redirect: mapAt(unlocked) }
  if (rest.length) return fallback
  if (page === 'book') return { page, arg, id: 0 }
  if (page === '' || page === 'journal') return arg == null ? { page, id: 0 } : fallback
  if (page !== 'map' && page !== 'trial') return fallback
  // Resolve a shortcut once. Passing a trial must not change its URL or unmount its result.
  if (!arg) return page === 'trial' ? { ...fallback, redirect: gate(unlocked) } : fallback
  const id = /^\d{1,2}$/.test(arg) ? Number(arg) - 1 : -1
  if (!missions[id]) return fallback
  if (page === 'trial' && id > unlocked) return { ...fallback, locked: id }
  return { page, id }
}
