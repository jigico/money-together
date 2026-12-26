"use client"

import { useEffect, useState } from "react"
import { GoogleAnalytics } from "@next/third-parties/google"
import { hasUrlSecret } from "@/lib/url-safety"

// GA는 현재 주소와 referrer를 쿼리까지 전송하므로, 초대 코드·인증 토큰이 있으면 불러오지 않는다
export function Analytics({ gaId }: { gaId: string }) {
    const [enabled, setEnabled] = useState(false)

    useEffect(() => {
        setEnabled(!hasUrlSecret(window.location.href) && !hasUrlSecret(document.referrer))
    }, [])

    return enabled ? <GoogleAnalytics gaId={gaId} /> : null
}
