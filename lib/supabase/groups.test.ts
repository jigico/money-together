import { createGroup } from './groups'
import { supabase } from './client'

jest.mock('./client', () => ({ supabase: { rpc: jest.fn() } }))
const rpc = supabase.rpc as unknown as jest.Mock

describe('createGroup', () => {
    it('create_group RPC 결과를 반환한다', async () => {
        rpc.mockResolvedValue({ data: [{ group_id: 'g1', invite_code: 'ABCD1234' }], error: null })

        expect(await createGroup('u1', '우리 가족', '아내')).toEqual({
            success: true, groupId: 'g1', inviteCode: 'ABCD1234',
        })
        expect(rpc).toHaveBeenCalledWith('create_group', { p_group_name: '우리 가족', p_member_name: '아내' })
    })

    it('RPC가 실패하면 실패를 반환한다', async () => {
        jest.spyOn(console, 'error').mockImplementation(() => {})
        rpc.mockResolvedValue({ data: null, error: { message: 'denied' } })

        expect((await createGroup('u1', '우리 가족', '아내')).success).toBe(false)
    })
})
