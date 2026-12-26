import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import CardImportPage from './page'
import * as api from '@/lib/supabase/card-import'

jest.mock('@/lib/supabase/card-import')
const mocked = api as jest.Mocked<typeof api>

const review = {
    id: 'r1', reason: 'unreadable' as const, source: '문자', raw_text: '가상페이 12,300원 결제',
    amount: 12300, payee: null, used_on: null, received_at: '2026-12-26T05:30:00Z',
}

describe('카드 결제 자동 등록 화면', () => {
    beforeEach(() => {
        jest.resetAllMocks()
        mocked.getCardImportConnection.mockResolvedValue(null)
        mocked.getCardImportReviews.mockResolvedValue([])
    })

    it('처음에는 바로 발급하고 토큰을 보여준다', async () => {
        window.confirm = jest.fn()
        mocked.issueCardImportToken.mockResolvedValue('mt_test')
        render(<CardImportPage />)
        fireEvent.click(await screen.findByText('토큰 발급'))
        expect(await screen.findByText('mt_test')).toBeTruthy()
        expect(window.confirm).not.toHaveBeenCalled()
    })

    it('발급했지만 아직 연결 전이면 묻지 않고 다시 발급한다', async () => {
        window.confirm = jest.fn()
        mocked.getCardImportConnection.mockResolvedValue({ last_used_at: null })
        mocked.issueCardImportToken.mockResolvedValue('mt_again')
        render(<CardImportPage />)
        fireEvent.click(await screen.findByText('토큰 다시 발급'))
        expect(await screen.findByText('mt_again')).toBeTruthy()
        expect(window.confirm).not.toHaveBeenCalled()
    })

    it('앱으로 돌아오면 연결 상태를 새로 읽는다', async () => {
        mocked.getCardImportConnection.mockResolvedValueOnce({ last_used_at: null })
        mocked.getCardImportConnection.mockResolvedValue({ last_used_at: '2026-12-26T05:30:00Z' })
        render(<CardImportPage />)
        await screen.findByText(/첫 연결을 기다리고/)
        fireEvent(document, new Event('visibilitychange'))
        expect(await screen.findByText(/마지막 수신/)).toBeTruthy()
    })

    it('이미 연결했으면 확인을 받고, 취소하면 발급하지 않는다', async () => {
        window.confirm = jest.fn(() => false)
        mocked.getCardImportConnection.mockResolvedValue({ last_used_at: '2026-12-26T05:30:00Z' })
        render(<CardImportPage />)
        fireEvent.click(await screen.findByText('토큰 다시 발급'))
        expect(mocked.issueCardImportToken).not.toHaveBeenCalled()
    })

    it('확인 필요 건을 등록 화면으로 연결하고 지울 수 있다', async () => {
        window.confirm = jest.fn(() => true)
        mocked.getCardImportReviews.mockResolvedValue([review])
        mocked.deleteCardImportReview.mockResolvedValue(true)
        render(<CardImportPage />)
        expect((await screen.findByText('내역 등록')).getAttribute('href')).toBe('/add?import=r1')
        fireEvent.click(screen.getByText('지우기'))
        await waitFor(() => expect(screen.queryByText(review.raw_text)).toBeNull())
    })

    it('취소 건은 마이너스로 등록하는 버튼이 나온다', async () => {
        mocked.getCardImportReviews.mockResolvedValue([{ ...review, reason: 'cancel' }])
        render(<CardImportPage />)
        expect((await screen.findByText('마이너스로 등록')).getAttribute('href')).toBe('/add?import=r1')
        expect(screen.queryByText('내역 등록')).toBeNull()
    })
})
