/** @jest-environment node */
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'
import { generateKeyPairSync, sign } from 'crypto'
import { NextRequest } from 'next/server'
import { config, middleware } from './middleware'

const matches = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url })

describe('로그인 검사 대상 경로', () => {
    it.each(['/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-icon.png', '/api/card-import'])(
        '%s 는 로그인 없이 읽힌다', (url) => expect(matches(url)).toBe(false)
    )

    it.each(['/dashboard', '/profile', '/manifest.webmanifest/x', '/manifest', '/card-import', '/api/card-import/x'])(
        '%s 는 로그인 검사를 거친다', (url) => expect(matches(url)).toBe(true)
    )
})

describe('로그인·그룹 확인', () => {
    const USER_ID = '11111111-1111-1111-1111-111111111111'
    const SESSION_COOKIE = 'sb-test-auth-token'
    const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')

    const session = (expiresIn: number, metadata = {}) => {
        const exp = Math.floor(Date.now() / 1000) + expiresIn
        const body = `${encode({ alg: 'ES256', typ: 'JWT', kid: 'k1' })}.${encode({ sub: USER_ID, exp })}`
        const signature = sign('sha256', Buffer.from(body), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')
        return {
            access_token: `${body}.${signature}`, refresh_token: 'r1', token_type: 'bearer',
            expires_in: expiresIn, expires_at: exp, user: { id: USER_ID, user_metadata: metadata },
        }
    }

    let hasGroup: boolean
    let refreshed: object
    let calls: string[]

    beforeEach(() => {
        process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co'
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon'
        hasGroup = true
        refreshed = session(3600)
        calls = []
        global.fetch = jest.fn(async (input) => {
            const path = new URL(String(input)).pathname
            // 공개 키는 서버가 켜진 뒤 한 번만 받으므로 요청 수에서 뺀다
            if (path.endsWith('/jwks.json')) {
                return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'ES256', key_ops: ['verify'] }] })
            }
            calls.push(path)
            if (path.endsWith('/token')) return Response.json(refreshed)
            return Response.json(hasGroup ? [{ id: 'm1' }] : [])
        }) as typeof fetch
    })

    const run = (path: string, current: object | null, groupCookie?: string) => {
        const cookies = [
            current && `${SESSION_COOKIE}=base64-${encode(current)}`,
            groupCookie && `group_member=${groupCookie}`,
        ].filter(Boolean).join('; ')
        return middleware(new NextRequest(`http://localhost${path}`, { headers: { cookie: cookies } }))
    }
    const location = (response: Response) => response.headers.get('location')?.replace('http://localhost', '')

    it('확인된 사용자는 Supabase를 기다리지 않는다', async () => {
        const response = await run('/dashboard', session(3600), USER_ID)
        expect(calls).toEqual([])
        expect(location(response)).toBeUndefined()
    })

    it('처음에는 그룹을 조회하고 결과를 쿠키에 저장한다', async () => {
        const response = await run('/dashboard', session(3600))
        expect(calls).toEqual(['/rest/v1/members'])
        expect(response.cookies.get('group_member')).toMatchObject({ value: USER_ID, httpOnly: true })
    })

    it('다른 사용자의 그룹 쿠키는 믿지 않는다', async () => {
        hasGroup = false
        const response = await run('/dashboard', session(3600), 'other-user')
        expect(calls).toEqual(['/rest/v1/members'])
        expect(location(response)).toBe('/onboarding')
        expect(response.cookies.get('group_member')).toBeUndefined()
    })

    it('토큰이 만료되면 갱신만 하고, 이동할 때도 새 쿠키를 전달한다', async () => {
        const response = await run('/', session(-100), USER_ID)
        expect(calls).toEqual(['/auth/v1/token'])
        expect(location(response)).toBe('/dashboard')
        expect(response.cookies.get(SESSION_COOKIE)?.value).toMatch(/^base64-/)
    })

    it('여러 조각으로 나뉜 쿠키를 모두 전달한다', async () => {
        refreshed = session(3600, { pad: 'x'.repeat(3500) })
        const response = await run('/dashboard', session(-100), USER_ID)
        expect(response.cookies.get(`${SESSION_COOKIE}.0`)?.value).toBeTruthy()
        expect(response.cookies.get(`${SESSION_COOKIE}.1`)?.value).toBeTruthy()
    })

    it.each([
        ['로그인하지 않음', null],
        ['서명이 위조된 토큰', { ...session(3600), access_token: session(3600).access_token.replace(/[^.]+$/, 'A'.repeat(86)) }],
        ['내용이 손상된 토큰', { ...session(3600), access_token: 'YQ.YQ.YQ' }],
    ])('%s: 로그인 화면으로 보낸다', async (_, current) => {
        const response = await run('/history?year=2026', current, USER_ID)
        expect(location(response)).toBe('/login?redirect=%2Fhistory%3Fyear%3D2026')
    })

    it('그룹이 없으면 초대 코드를 들고 온보딩으로 간다', async () => {
        hasGroup = false
        const response = await run('/login?redirect=%2Fonboarding%3Fcode%3DABC', session(3600))
        expect(location(response)).toBe('/onboarding?code=ABC')
    })
})
