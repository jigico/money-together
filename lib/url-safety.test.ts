import { getSafeRedirect, hasUrlSecret } from './url-safety'

const origin = 'https://app.example'

describe('getSafeRedirect', () => {
    it.each(['//evil.example', '/\\evil.example', '/\t/evil.example', 'https://evil.example', 'javascript:alert(1)', 'http://', '',
        'https://app.example.evil.example', 'https://app.example@evil.example', 'https://u:p@app.example/', 'blob:https://app.example/abc'])(
        '%j 는 거부한다', (value) => expect(getSafeRedirect(value, origin)).toBeNull()
    )

    it.each(['/dashboard', '/onboarding?code=ABCD1234', '/.//evil.example'])(
        '%j 는 같은 사이트 안에 머문다', (value) => {
            const result = getSafeRedirect(value, origin)
            expect(new URL(result!, origin).origin).toBe(origin)
        }
    )

    it('쿼리를 유지한다', () => {
        expect(getSafeRedirect('/onboarding?code=ABCD1234', origin)).toBe(`${origin}/onboarding?code=ABCD1234`)
    })
})

describe('hasUrlSecret', () => {
    it.each([
        '/onboarding?code=ABCD1234',
        '/login?redirect=%2Fonboarding%3Fcode%3DABCD1234',
        '/reset-password?token_hash=abc&type=recovery',
        '/reset-password#access_token=abc',
    ])('%s 를 찾아낸다', (path) => expect(hasUrlSecret(origin + path)).toBe(true))

    it.each(['', '/login?redirect=%2Fdashboard', '/history?category=%EC%8B%9D%EB%B9%84&year=2026'])(
        '%j 는 통과한다', (path) => expect(hasUrlSecret(path)).toBe(false)
    )
})
