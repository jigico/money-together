/** @jest-environment node */
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server'
import { config } from './middleware'

const matches = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url })

describe('로그인 검사 대상 경로', () => {
    it.each(['/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-icon.png', '/api/card-import'])(
        '%s 는 로그인 없이 읽힌다', (url) => expect(matches(url)).toBe(false)
    )

    it.each(['/dashboard', '/profile', '/manifest.webmanifest/x', '/manifest', '/card-import', '/api/card-import/x'])(
        '%s 는 로그인 검사를 거친다', (url) => expect(matches(url)).toBe(true)
    )
})
