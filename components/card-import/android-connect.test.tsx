import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import CardImportPage from '@/app/(main)/card-import/page'
import * as api from '@/lib/supabase/card-import'

jest.mock('@/lib/supabase/card-import')
const mocked = api as jest.Mocked<typeof api>

function installApp() {
    const state = {
        connected: false, notificationAccess: false, batteryUnrestricted: false,
        apps: [
            { id: 'game', name: '가상게임', sms: false, enabled: false },
            { id: 'card', name: '가상카드', sms: false, enabled: false },
            { id: 'sms', name: '메시지', sms: true, enabled: false },
        ],
    }
    const app = {
        status: () => JSON.stringify(state),
        connect: jest.fn(() => { state.connected = true }),
        disconnect: jest.fn(),
        setApp: jest.fn((id: string, enabled: boolean) => { state.apps.find((a) => a.id === id)!.enabled = enabled }),
        openNotificationAccess: jest.fn(), openAppInfo: jest.fn(), allowBackground: jest.fn(),
    }
    Object.assign(window, { MoneyTogetherApp: app })
    return { app, state }
}

describe('Android 앱에서 연 카드 결제 자동 등록 화면', () => {
    beforeEach(() => {
        jest.resetAllMocks()
        mocked.getCardImportConnection.mockResolvedValue(null)
        mocked.getCardImportReviews.mockResolvedValue([])
    })
    afterEach(() => { delete (window as { MoneyTogetherApp?: unknown }).MoneyTogetherApp })

    it('발급한 토큰을 화면에 보이지 않고 앱에 넘긴다', async () => {
        const { app } = installApp()
        mocked.issueCardImportToken.mockResolvedValue('mt_test')
        render(<CardImportPage />)
        fireEvent.click(await screen.findByText('이 휴대폰 연결'))
        await waitFor(() => expect(app.connect).toHaveBeenCalledWith('mt_test'))
        expect(await screen.findByText('다시 연결')).toBeTruthy()
        expect(screen.queryByText('mt_test')).toBeNull()
        expect(screen.queryByText(/단축어/)).toBeNull()
    })

    it('발급에 실패하거나 취소하면 앱의 연결을 바꾸지 않는다', async () => {
        const { app } = installApp()
        window.alert = jest.fn()
        mocked.issueCardImportToken.mockResolvedValue(null)
        render(<CardImportPage />)
        fireEvent.click(await screen.findByText('이 휴대폰 연결'))
        await waitFor(() => expect(window.alert).toHaveBeenCalled())
        expect(app.connect).not.toHaveBeenCalled()
    })

    it('문자와 카드 앱을 먼저 보여주고, 고른 앱을 저장한다', async () => {
        const { app } = installApp()
        render(<CardImportPage />)
        const boxes = await screen.findAllByRole('checkbox')
        expect(boxes.map((b) => b.closest('label')!.textContent)).toEqual(['메시지 (문자)', '가상카드'])
        fireEvent.click(boxes[0])
        expect(app.setApp).toHaveBeenCalledWith('sms', true)
        expect((screen.getAllByRole('checkbox')[0] as HTMLInputElement).checked).toBe(true)
        fireEvent.click(screen.getByText('다른 앱 모두 보기'))
        expect(screen.getByText('가상게임')).toBeTruthy()
    })

    it('설정에서 돌아오면 허용 상태를 새로 읽는다', async () => {
        const { state } = installApp()
        render(<CardImportPage />)
        await screen.findByText('알림 읽기 설정 열기')
        state.notificationAccess = true
        fireEvent(document, new Event('visibilitychange'))
        await waitFor(() => expect(screen.queryByText('알림 읽기 설정 열기')).toBeNull())
    })
})
