import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// 그룹이 있다고 확인된 사용자 ID. 이동할 화면만 정하고, 데이터 접근 권한은 RLS가 확인한다
const GROUP_COOKIE = 'group_member'

export async function middleware(request: NextRequest) {
    const response = NextResponse.next()

    // 갱신된 로그인 쿠키를 잃지 않도록 이동 응답에도 옮겨 담는다
    const redirect = (url: URL) => {
        const redirectResponse = NextResponse.redirect(url)
        response.cookies.getAll().forEach((cookie) => redirectResponse.cookies.set(cookie))
        return redirectResponse
    }

    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll: () => request.cookies.getAll(),
                // 서버에서 쿠키를 읽는 화면이 없어 응답에만 넣는다
                setAll: (cookies) => cookies.forEach(({ name, value, options }) =>
                    response.cookies.set(name, value, options)),
            },
        }
    )

    // 토큰 서명을 여기서 검증해 Auth 서버를 기다리지 않는다. 손상된 토큰은 오류를 던지므로 로그인하지 않은 것으로 본다
    const { data } = await supabase.auth.getClaims().catch(() => ({ data: null }))
    const userId = data?.claims.sub
    const path = request.nextUrl.pathname

    const isDev = process.env.NODE_ENV === 'development'
    isDev && console.log('[Middleware] Path:', path, 'User:', userId)

    const publicPaths = ['/login', '/forgot-password', '/reset-password', '/']
    const isPublicPath = publicPaths.some(p => path === p || (path.startsWith(p) && p !== '/'))

    // 1. 미인증 사용자 처리
    if (!userId) {
        if (!isPublicPath) {
            isDev && console.log('[Middleware] No user, redirect to /login')
            const loginUrl = new URL('/login', request.url)
            const originalPath = path + request.nextUrl.search
            if (path !== '/') {
                loginUrl.searchParams.set('redirect', originalPath)
            }
            return redirect(loginUrl)
        }
        return response
    }

    // 2. 인증된 사용자 - 그룹 확인
    let hasGroup = request.cookies.get(GROUP_COOKIE)?.value === userId

    if (!hasGroup) {
        const { data: memberData } = await supabase
            .from('members')
            .select('id')
            .eq('user_id', userId)
            .maybeSingle()

        hasGroup = !!memberData
        if (hasGroup) {
            response.cookies.set(GROUP_COOKIE, userId, {
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
                path: '/',
                maxAge: 60 * 60 * 24 * 7,
            })
        }
    }

    if (hasGroup) {
        // 그룹이 있는 경우, 로그인/온보딩/루트 접근 시 대시보드로 이동
        if (path === '/' || path === '/login' || path === '/onboarding') {
            isDev && console.log('[Middleware] Logged in & has group, redirect to /dashboard')
            return redirect(new URL('/dashboard', request.url))
        }
    } else {
        // 그룹이 없는 사용자 (온보딩 필요)
        if (path === '/login') {
            const redirectParam = request.nextUrl.searchParams.get('redirect')
            const onboardingUrl = new URL('/onboarding', request.url)
            if (redirectParam) {
                const redirectUrl = new URL(redirectParam, request.url)
                const code = redirectUrl.searchParams.get('code')
                if (code) onboardingUrl.searchParams.set('code', code)
            }
            isDev && console.log('[Middleware] Logged in but no group, redirect to /onboarding')
            return redirect(onboardingUrl)
        }
        
        // 온보딩 페이지가 아닌 곳으로 갈 경우 온보딩으로 강제 이동
        // (비밀번호 재설정 플로우는 그룹 없이도 접근 가능해야 함)
        if (path !== '/onboarding' && path !== '/reset-password' && path !== '/forgot-password') {
            isDev && console.log('[Middleware] No group, redirect to /onboarding')
            return redirect(new URL('/onboarding', request.url))
        }
    }

    isDev && console.log('[Middleware] No redirect, continue')
    return response
}

export const config = {
    matcher: [
        /*
         * Match all request paths except for the ones starting with:
         * - _next/static (static files)
         * - _next/image (image optimization files)
         * - favicon.ico (favicon file)
         * - manifest.webmanifest (홈 화면 앱 설정, 로그인 없이 읽혀야 함)
         * - api/card-import (휴대폰이 로그인 없이 호출, 본문의 토큰으로 확인)
         * - public files (public directory)
         */
        '/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest$|api/card-import$|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
    ],
}
