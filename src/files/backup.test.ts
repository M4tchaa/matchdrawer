import { describe, expect, it } from 'vitest'
import { parseBackupData } from './backup'

describe('parseBackupData', () => {
  it('accepts a valid backup', () => {
    const backup = {
      app: 'matchdrawer-backup',
      version: 1,
      workspace: {
        version: 1,
        tabIds: ['tab-1'],
        activeTabId: 'tab-1',
        theme: 'light',
      },
      tabs: [
        {
          id: 'tab-1',
          name: 'Board',
          createdAt: 1,
          updatedAt: 2,
          scene: '',
        },
      ],
    }

    expect(parseBackupData(backup)).toEqual(backup)
  })

  it('rejects a non-backup object', () => {
    expect(() => parseBackupData({ app: 'something-else' })).toThrow(
      'not a MatchDrawer backup',
    )
  })

  it('rejects malformed tabs', () => {
    expect(() =>
      parseBackupData({
        app: 'matchdrawer-backup',
        version: 1,
        tabs: [{ id: 'tab-1' }],
      }),
    ).toThrow('not a MatchDrawer backup')
  })
})
