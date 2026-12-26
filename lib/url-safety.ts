// 로그인 후 이동할 주소. 외부 사이트로 해석되는 주소면 null
export function getSafeRedirect(redirectTo: string, origin: string): string | null {
    if (!redirectTo) return null
    try {
        const { href } = new URL(redirectTo, origin)
        // pathname만 돌려주면 '/.//host'가 '//host'로 바뀌므로 전체 주소를 반환
        return href.startsWith(origin + '/') ? href : null
    } catch {
        return null
    }
}

// 초대 코드·인증 토큰이 담긴 주소인지 (redirect 파라미터 안에 인코딩된 것 포함)
export function hasUrlSecret(url: string): boolean {
    return /(code|token_hash|access_token)(=|%3D)/i.test(url)
}
