import { render, screen, fireEvent } from '@testing-library/react'
import LoginPage from './page'
import { signUp } from '@/lib/supabase/auth'
import { supabase } from '@/lib/supabase/client'

jest.mock('next/navigation', () => ({
    useRouter: () => ({}),
    useSearchParams: () => new URLSearchParams(),
}))
jest.mock('@/lib/supabase/auth', () => ({ signUp: jest.fn(), signIn: jest.fn() }))
jest.mock('@/lib/supabase/client', () => ({ supabase: { auth: { resend: jest.fn() } } }))

const signUpMock = signUp as jest.Mock
const resendMock = supabase.auth.resend as unknown as jest.Mock

function submitSignUp() {
    render(<LoginPage />)
    fireEvent.click(screen.getByText('계정이 없으신가요? 회원가입'))
    document.querySelectorAll('form input').forEach((input) => {
        fireEvent.change(input, { target: { value: 'test@example.com' } })
    })
    fireEvent.submit(document.querySelector('form')!)
}

describe('회원가입 메일 발송', () => {
    it('한도 초과를 한국어로 알린다', async () => {
        signUpMock.mockResolvedValue({ success: false, error: { message: 'email rate limit exceeded' } })
        submitSignUp()

        expect(await screen.findByText('요청이 너무 많습니다. 잠시 후 다시 시도해주세요.')).toBeTruthy()
    })

    it('재발송에 실패하면 성공으로 표시하지 않고, 다시 성공하면 오류를 지운다', async () => {
        signUpMock.mockResolvedValue({ success: true })
        submitSignUp()

        resendMock.mockResolvedValue({ error: { message: 'email rate limit exceeded' } })
        fireEvent.click(await screen.findByText('인증 메일 다시 보내기'))
        expect(await screen.findByText(/메일을 보내지 못했습니다/)).toBeTruthy()
        expect(screen.queryByText(/다시 보냈습니다/)).toBeNull()

        resendMock.mockResolvedValue({ error: null })
        fireEvent.click(await screen.findByText('인증 메일 다시 보내기'))
        expect(await screen.findByText(/다시 보냈습니다/)).toBeTruthy()
        expect(screen.queryByText(/메일을 보내지 못했습니다/)).toBeNull()
    })
})
