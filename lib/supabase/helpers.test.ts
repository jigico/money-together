import { supabase } from './client'

const maybeSingle = jest.fn()
jest.mock('./client', () => ({
    supabase: {
        auth: { getSession: jest.fn() },
        from: jest.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle }) }) })),
    },
}))
const getSession = supabase.auth.getSession as jest.Mock

describe('현재 멤버 조회', () => {
    let helpers: typeof import('./helpers')

    beforeEach(() => {
        jest.clearAllMocks()
        jest.spyOn(console, 'error').mockImplementation(() => {})
        jest.isolateModules(() => {
            jest.doMock('./client', () => ({ supabase }))
            helpers = require('./helpers')
        })
        getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } })
        maybeSingle.mockResolvedValue({ data: { id: 'm1', group_id: 'g1' }, error: null })
    })

    it('그룹 ID와 멤버 ID를 동시에 요청해도 한 번만 조회한다', async () => {
        const { getCurrentGroupId, getCurrentUserMemberId } = helpers
        expect(await Promise.all([getCurrentGroupId(), getCurrentUserMemberId(), getCurrentGroupId()])).toEqual(['g1', 'm1', 'g1'])
        expect(maybeSingle).toHaveBeenCalledTimes(1)
    })

    it.each([
        ['세션이 없으면', () => getSession.mockResolvedValueOnce({ data: { session: null } })],
        ['조회가 실패하면', () => maybeSingle.mockResolvedValueOnce({ data: null, error: { message: 'timeout' } })],
        ['요청이 끊기면', () => getSession.mockRejectedValueOnce(new Error('network'))],
    ])('%s null을 반환하고 다음 호출에서 다시 조회한다', async (_, fail) => {
        fail()
        expect(await helpers.getCurrentGroupId()).toBeNull()
        expect(await helpers.getCurrentGroupId()).toBe('g1')
    })
})
