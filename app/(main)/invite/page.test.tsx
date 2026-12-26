import { render, screen, fireEvent } from '@testing-library/react'
import InvitePage from './page'
import { regenerateInviteCode } from '@/lib/supabase/group-info'

const router = { push: jest.fn() }
jest.mock('next/navigation', () => ({ useRouter: () => router }))
jest.mock('@/lib/supabase/group-info', () => ({
    getCurrentGroupInfo: jest.fn().mockResolvedValue({ name: '우리 가족', invite_code: 'OLDCODE1' }),
    regenerateInviteCode: jest.fn(),
}))
const regenerate = regenerateInviteCode as jest.Mock

describe('초대 코드 재발급', () => {
    beforeEach(() => regenerate.mockReset())

    it('확인하면 새 코드로 바뀐다', async () => {
        window.confirm = jest.fn(() => true)
        regenerate.mockResolvedValue('NEWCODE12345')
        render(<InvitePage />)

        fireEvent.click(await screen.findByText('초대 코드 재발급'))

        expect(await screen.findByText('NEWCODE12345')).toBeTruthy()
        expect(screen.queryByText('OLDCODE1')).toBeNull()
    })

    it('취소하면 재발급하지 않는다', async () => {
        window.confirm = jest.fn(() => false)
        render(<InvitePage />)

        fireEvent.click(await screen.findByText('초대 코드 재발급'))

        expect(regenerate).not.toHaveBeenCalled()
        expect(screen.getByText('OLDCODE1')).toBeTruthy()
    })

    it('실패하면 기존 코드를 유지하고 알린다', async () => {
        window.confirm = jest.fn(() => true)
        window.alert = jest.fn()
        regenerate.mockResolvedValue(null)
        render(<InvitePage />)

        fireEvent.click(await screen.findByText('초대 코드 재발급'))
        await screen.findByText('초대 코드 재발급')

        expect(window.alert).toHaveBeenCalled()
        expect(screen.getByText('OLDCODE1')).toBeTruthy()
    })
})
