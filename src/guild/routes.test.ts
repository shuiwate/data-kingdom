import { describe, expect, it } from 'vitest'
import { guildRoute } from './routes'
import { gate, mapAt, missions } from './world'

describe('公会地址与解锁边界', () => {
  it('保留入口、手册、带空格的咒名和旧错误码', () => {
    expect(guildRoute('', 0).page).toBe('')
    expect(guildRoute('journal/', 2).page).toBe('journal')
    for (const arg of ['GROUP BY', 'DIFF', '未知词条']) {
      expect(guildRoute('book/' + arg, 2)).toMatchObject({ page: 'book', arg })
    }
  })

  it('所有节点可预览，只有已解锁的试炼可以进入', () => {
    for (const unlocked of missions.keys()) {
      for (const id of missions.keys()) {
        expect(guildRoute('map/' + (id + 1), unlocked)).toEqual({ page: 'map', id })
        const target = guildRoute('trial/' + (id + 1), unlocked)
        if (id <= unlocked) expect(target).toEqual({ page: 'trial', id })
        else expect(target).toMatchObject({ redirect: mapAt(unlocked), locked: id })
      }
    }
  })

  it('固定省略关号的入口，保留带前导零的旧链接', () => {
    expect(guildRoute('trial', 2).redirect).toBe(gate(2))
    expect(guildRoute('map', 2).redirect).toBe(mapAt(2))
    expect(guildRoute('trial/01', 2)).toEqual({ page: 'trial', id: 0 })
  })

  it.each(['trial/0', 'map/13', 'trial/1.0', 'trial/1e0', 'map/0x1', 'trial/1/reward',
    'journal/1', 'reward', 'unknown'])('%s 回到可继续的星图节点', path => {
    expect(guildRoute(path, 4)).toEqual({ page: 'redirect', id: 4, redirect: mapAt(4) })
  })
})
