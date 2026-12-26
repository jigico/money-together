import { fireEvent, render, screen } from '@testing-library/react'
import CardImportReviewsPage from './page'
import * as api from '@/lib/supabase/card-import'

jest.mock('@/lib/supabase/card-import')
jest.mock('next/navigation', () => ({ useRouter: () => ({ back: jest.fn() }) }))
const mocked = api as jest.Mocked<typeof api>

const review = {
    id: 'r1', reason: 'unreadable' as const, source: '문자', raw_text: '가상페이 12,300원 결제',
    amount: 12300, payee: null, used_on: null, received_at: '2026-12-26T05:30:00Z',
}

describe('확인 필요한 카드 결제 화면', () => {
    beforeEach(() => jest.resetAllMocks())

    it('등록 화면으로 연결하고, 모두 지우면 빈 안내가 나온다', async () => {
        window.confirm = jest.fn(() => true)
        mocked.getCardImportReviews.mockResolvedValue([review])
        mocked.deleteCardImportReview.mockResolvedValue(true)
        render(<CardImportReviewsPage />)
        expect((await screen.findByText('내역 등록')).getAttribute('href')).toBe('/add?import=r1')
        fireEvent.click(screen.getByText('지우기'))
        expect(await screen.findByText('확인할 카드 결제가 없어요')).toBeTruthy()
        expect(screen.queryByText(review.raw_text)).toBeNull()
    })

    it('취소 건은 마이너스로 등록하는 버튼이 나온다', async () => {
        mocked.getCardImportReviews.mockResolvedValue([{ ...review, reason: 'cancel' }])
        render(<CardImportReviewsPage />)
        expect((await screen.findByText('마이너스로 등록')).getAttribute('href')).toBe('/add?import=r1')
        expect(screen.queryByText('내역 등록')).toBeNull()
    })
})
